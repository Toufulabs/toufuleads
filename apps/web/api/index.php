<?php

// Prevent Symfony/Laravel from stripping "/api" as the base URL when Vercel sets
// SCRIPT_NAME to "/api/index.php", which otherwise causes /api/v1/* routes to 404.
$_SERVER['SCRIPT_NAME'] = '/index.php';
$_SERVER['PHP_SELF'] = '/index.php';

// Forward Vercel serverless requests to Laravel's standard front controller.
require __DIR__.'/../public/index.php';
