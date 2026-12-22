<?php
// Local testing only:  FCUB_DEV=1 php -S localhost:8000 -t public bin/dev-router.php
// Mimics public/.htaccess (API routing + security headers) so pages can be tested the way Apache serves them.
$root = realpath(__DIR__ . '/../public');
$path = rawurldecode((string)parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
if (str_starts_with($path, '/api/')) { require $root . '/api/index.php'; return true; }

$csp = '';
foreach (file($root . '/.htaccess') as $line) {
    if (preg_match('/Content-Security-Policy "(.*)"/', $line, $m)) $csp = $m[1];
}
header("Content-Security-Policy: $csp");
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: strict-origin-when-cross-origin');

$file = realpath($root . $path);
if ($file && is_dir($file)) {
    if (!str_ends_with($path, '/')) { header('Location: ' . $path . '/', true, 301); return true; }
    $file = realpath($file . '/index.html');
}
if (!$file || !str_starts_with($file, $root . '/') || !is_file($file) || basename($file)[0] === '.' || str_ends_with($file, '.php')) {
    http_response_code(404); echo 'Not found'; return true;
}
$types = ['html' => 'text/html; charset=utf-8', 'css' => 'text/css', 'js' => 'text/javascript', 'png' => 'image/png', 'jpg' => 'image/jpeg',
          'mp4' => 'video/mp4', 'svg' => 'image/svg+xml', 'txt' => 'text/plain'];
header('Content-Type: ' . ($types[pathinfo($file, PATHINFO_EXTENSION)] ?? 'application/octet-stream'));
readfile($file);
return true;
