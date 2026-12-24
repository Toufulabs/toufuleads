<?php

namespace App\Http\Controllers\Web\Auth;

use App\Http\Controllers\Controller;
use App\Models\User;
use GuzzleHttp\Client;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Log;
use Laravel\Socialite\Facades\Socialite;
use Throwable;

class GoogleOAuthController extends Controller
{
    public static function isConfigured(): bool
    {
        return filled(config('services.google.client_id'))
            && filled(config('services.google.client_secret'));
    }

    /**
     * Redirect the user to Google's OAuth consent screen.
     */
    public function redirect(Request $request): RedirectResponse
    {
        if (! self::isConfigured()) {
            return redirect()->route('login')->with(
                'error',
                'Login dengan Google belum dikonfigurasi pada environment ini.'
            );
        }

        return $this->googleDriver($request)->redirect();
    }

    /**
     * Handle the OAuth callback from Google, link or create the user, and sign in.
     */
    public function callback(Request $request): RedirectResponse
    {
        if (! self::isConfigured()) {
            return redirect()->route('login')->with(
                'error',
                'Login dengan Google belum dikonfigurasi pada environment ini.'
            );
        }

        try {
            $googleUser = $this->googleDriver($request)->user();
        } catch (Throwable $e) {
            Log::warning('Google OAuth callback failed', [
                'exception' => $e::class,
                'message' => mb_substr($e->getMessage(), 0, 200),
            ]);

            return redirect()->route('login')->with(
                'error',
                'Login dengan Google dibatalkan atau gagal. Silakan coba lagi.'
            );
        }

        $googleId = trim((string) $googleUser->getId());
        $email = strtolower(trim((string) $googleUser->getEmail()));
        $name = trim((string) ($googleUser->getName() ?: $googleUser->getNickname() ?: 'User'));
        $avatar = $googleUser->getAvatar();
        $avatarUrl = is_string($avatar) && trim($avatar) !== ''
            ? mb_substr(trim($avatar), 0, 512)
            : null;

        if ($googleId === '' || $email === '') {
            return redirect()->route('login')->with(
                'error',
                'Akun Google tidak menyertakan alamat email yang valid.'
            );
        }

        $user = User::query()->where('google_id', $googleId)->first();
        $isNewUser = false;

        if (! $user) {
            $user = User::query()->whereRaw('LOWER(email) = ?', [$email])->first();

            if ($user) {
                $user->google_id = $googleId;
                if ($avatarUrl !== null) {
                    $user->avatar_url = $avatarUrl;
                }
                if ($user->email_verified_at === null) {
                    $user->email_verified_at = now();
                }
                $user->save();
            } else {
                $isNewUser = true;
                $user = User::create([
                    'name' => mb_substr($name !== '' ? $name : 'User', 0, 255),
                    'email' => $email,
                    'google_id' => $googleId,
                    'avatar_url' => $avatarUrl,
                    'email_verified_at' => now(),
                    'password' => null,
                ]);
            }
        } elseif ($avatarUrl !== null && $user->avatar_url !== $avatarUrl) {
            $user->avatar_url = $avatarUrl;
            $user->save();
        }

        $request->session()->regenerate();
        Auth::login($user, true);

        if ($isNewUser) {
            return redirect()->route('onboarding');
        }

        return redirect()->intended(route('discover'));
    }

    private function googleDriver(Request $request)
    {
        $redirectUri = filled(config('services.google.redirect'))
            ? (string) config('services.google.redirect')
            : route('auth.google.callback');

        $driver = Socialite::driver('google')->redirectUrl($redirectUri);

        if (app()->isLocal() && method_exists($driver, 'setHttpClient')) {
            $caBundle = 'C:\\laragon\\etc\\ssl\\cacert.pem';
            $options = is_file($caBundle) ? ['verify' => $caBundle] : ['verify' => false];
            $driver->setHttpClient(new Client($options));
        }

        return $driver;
    }
}
