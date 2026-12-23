<?php

use App\Http\Middleware\HandleInertiaRequests;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

$appBuilder = Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware) {
        $middleware->trustProxies(at: '*');
        $middleware->web(append: [
            HandleInertiaRequests::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions) {
        $exceptions->respond(function (Response $response, Throwable $exception, Request $request) {
            if ($response->getStatusCode() >= 500) {
                error_log(sprintf(
                    '[ToufuLeads 500] %s: %s in %s:%d',
                    $exception::class,
                    $exception->getMessage(),
                    $exception->getFile(),
                    $exception->getLine()
                ));
            }

            if ($request->expectsJson() || $request->is('api/*')) {
                return $response;
            }

            $status = $response->getStatusCode();
            $renderable = in_array($status, [403, 404, 405, 419, 503], true)
                || ($status === 500 && ! app()->hasDebugModeEnabled());

            if ($renderable) {
                return Inertia::render('Errors/Status', [
                    'status' => $status,
                    'isAuthenticated' => (bool) $request->user(),
                ])->toResponse($request)->setStatusCode($status);
            }

            return $response;
        });
    });

$app = $appBuilder->create();

// Redirect Laravel writable storage to /tmp on Vercel read-only serverless filesystem.
if (getenv('VERCEL') || isset($_ENV['VERCEL']) || isset($_SERVER['VERCEL'])) {
    $vercelStorage = '/tmp/storage';
    foreach ([
        $vercelStorage.'/app/private',
        $vercelStorage.'/app/public',
        $vercelStorage.'/framework/cache/data',
        $vercelStorage.'/framework/sessions',
        $vercelStorage.'/framework/views',
        $vercelStorage.'/fonts',
        $vercelStorage.'/logs',
    ] as $dir) {
        if (! is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
    }
    $app->useStoragePath($vercelStorage);
}

return $app;
