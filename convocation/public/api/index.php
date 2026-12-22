<?php
declare(strict_types=1);
ini_set('display_errors', '0');
// The "app" folder should sit outside the public web folder. Both common layouts are found automatically.
foreach ([__DIR__ . '/../../app', __DIR__ . '/../../../app'] as $dir) {
    if (is_file($dir . '/lib.php')) { require $dir . '/lib.php'; require $dir . '/routes.php'; run(); exit; }
}
http_response_code(500);
header('Content-Type: application/json');
echo '{"error":"server"}';
