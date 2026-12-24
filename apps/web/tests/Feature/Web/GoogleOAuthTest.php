<?php

namespace Tests\Feature\Web;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Laravel\Socialite\Contracts\User as SocialiteUser;
use Laravel\Socialite\Facades\Socialite;
use Mockery;
use Tests\TestCase;

class GoogleOAuthTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config([
            'services.google.client_id' => 'test-google-client-id',
            'services.google.client_secret' => 'test-google-client-secret',
            'services.google.redirect' => 'http://localhost:8000/auth/google/callback',
        ]);
    }

    public function test_login_and_register_expose_google_auth_enabled_prop(): void
    {
        $this->get('/login')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Auth/Login')
                ->where('googleAuthEnabled', true)
            );

        config(['services.google.client_id' => null]);

        $this->get('/register')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Auth/Register')
                ->where('googleAuthEnabled', false)
            );
    }

    public function test_redirect_returns_error_when_google_not_configured(): void
    {
        config(['services.google.client_id' => null]);

        $this->get('/auth/google/redirect')
            ->assertRedirect('/login')
            ->assertSessionHas('error');
    }

    public function test_redirect_sends_guest_to_google_oauth(): void
    {
        $provider = Mockery::mock();
        $provider->shouldReceive('redirectUrl')->andReturnSelf();
        $provider->shouldReceive('redirect')->once()->andReturn(redirect('https://accounts.google.com/o/oauth2/auth'));

        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($provider);

        $this->get('/auth/google/redirect')
            ->assertRedirect('https://accounts.google.com/o/oauth2/auth');
    }

    public function test_new_google_user_is_created_logged_in_and_redirected_to_onboarding(): void
    {
        $googleUser = Mockery::mock(SocialiteUser::class);
        $googleUser->shouldReceive('getId')->andReturn('google-uid-123');
        $googleUser->shouldReceive('getEmail')->andReturn('NewUser@Example.com');
        $googleUser->shouldReceive('getName')->andReturn('Budi Santoso');
        $googleUser->shouldReceive('getNickname')->andReturn(null);
        $googleUser->shouldReceive('getAvatar')->andReturn('https://lh3.googleusercontent.com/a/avatar.png');

        $provider = Mockery::mock();
        $provider->shouldReceive('redirectUrl')->andReturnSelf();
        $provider->shouldReceive('user')->once()->andReturn($googleUser);

        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($provider);

        $this->get('/auth/google/callback')
            ->assertRedirect('/onboarding');

        $this->assertAuthenticated();

        $user = User::query()->where('email', 'newuser@example.com')->first();
        $this->assertNotNull($user);
        $this->assertSame('google-uid-123', $user->google_id);
        $this->assertNull($user->password);
        $this->assertNotNull($user->email_verified_at);
        $this->assertSame('https://lh3.googleusercontent.com/a/avatar.png', $user->avatar_url);
    }

    public function test_existing_manual_user_links_google_id_without_duplicating_account(): void
    {
        $existing = User::factory()->create([
            'email' => 'owner@agency.id',
            'google_id' => null,
        ]);

        $googleUser = Mockery::mock(SocialiteUser::class);
        $googleUser->shouldReceive('getId')->andReturn('google-uid-999');
        $googleUser->shouldReceive('getEmail')->andReturn('owner@agency.id');
        $googleUser->shouldReceive('getName')->andReturn('Owner Agency');
        $googleUser->shouldReceive('getNickname')->andReturn(null);
        $googleUser->shouldReceive('getAvatar')->andReturn('https://lh3.googleusercontent.com/a/owner.png');

        $provider = Mockery::mock();
        $provider->shouldReceive('redirectUrl')->andReturnSelf();
        $provider->shouldReceive('user')->once()->andReturn($googleUser);

        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($provider);

        $this->get('/auth/google/callback')
            ->assertRedirect('/discover');

        $this->assertAuthenticatedAs($existing);
        $this->assertSame(1, User::query()->where('email', 'owner@agency.id')->count());

        $existing->refresh();
        $this->assertSame('google-uid-999', $existing->google_id);
        $this->assertSame('https://lh3.googleusercontent.com/a/owner.png', $existing->avatar_url);
    }

    public function test_oauth_callback_exception_redirects_to_login_with_error(): void
    {
        $provider = Mockery::mock();
        $provider->shouldReceive('redirectUrl')->andReturnSelf();
        $provider->shouldReceive('user')->once()->andThrow(new \RuntimeException('Access denied'));

        Socialite::shouldReceive('driver')->with('google')->once()->andReturn($provider);

        $this->get('/auth/google/callback')
            ->assertRedirect('/login')
            ->assertSessionHas('error');

        $this->assertGuest();
    }

    public function test_authenticated_users_cannot_access_google_oauth_guest_routes(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)->get('/auth/google/redirect')->assertRedirect();
        $this->actingAs($user)->get('/auth/google/callback')->assertRedirect();
    }
}
