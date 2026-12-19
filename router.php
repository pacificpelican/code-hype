<?php
declare(strict_types=1);

$requestPath = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$requestPath = rawurldecode(is_string($requestPath) ? $requestPath : '/');
$segments = explode('/', str_replace('\\', '/', $requestPath));
$blocked = ['.git', 'node_modules', 'config.local.php', 'router.php'];

foreach ($segments as $segment) {
    if ($segment === '..' || in_array(strtolower($segment), $blocked, true)) {
        http_response_code(404);
        exit;
    }
    if (strtolower($segments[1] ?? '') === 'storage') {
        http_response_code(404);
        exit;
    }
}

$relativePath = ltrim(implode(DIRECTORY_SEPARATOR, $segments), DIRECTORY_SEPARATOR);
$candidate = __DIR__ . DIRECTORY_SEPARATOR . $relativePath;
$realPath = realpath($candidate);
$rootPath = realpath(__DIR__);

if ($realPath !== false && $rootPath !== false && str_starts_with($realPath, $rootPath . DIRECTORY_SEPARATOR)) {
    if (is_dir($realPath) && is_file($realPath . DIRECTORY_SEPARATOR . 'index.html')) {
        return false;
    }
    if (is_file($realPath) && strtolower(pathinfo($realPath, PATHINFO_EXTENSION)) !== 'php') {
        return false;
    }
}

if ($requestPath === '/' && is_file(__DIR__ . DIRECTORY_SEPARATOR . 'index.html')) {
    return false;
}

http_response_code(404);
header('Content-Type: text/plain; charset=utf-8');
echo 'Not found';
