<?php
declare(strict_types=1);

/**
 * Loaded first by every entry point: class loading, config.php and a few helpers.
 * No framework and no Composer - plain PHP 8 with PDO.
 */

namespace Bnr;

const VERSION = '1.0.0';

if (!defined('BNR_ROOT')) {
    define('BNR_ROOT', dirname(__DIR__));
}

spl_autoload_register(static function (string $class): void {
    if (strncmp($class, 'Bnr\\', 4) !== 0) {
        return;
    }
    $file = __DIR__ . '/' . substr($class, 4) . '.php';
    if (is_file($file)) {
        require $file;
    }
});

/** Read config.php (written by install.php). config('db') returns one key, config() everything. */
function config(?string $key = null, $default = null)
{
    static $config = null;
    if ($config === null) {
        $file = BNR_ROOT . '/config.php';
        $config = is_file($file) ? (array) require $file : [];
    }
    return $key === null ? $config : ($config[$key] ?? $default);
}

function is_installed(): bool
{
    return is_file(BNR_ROOT . '/config.php');
}

/** Folder for uploads, logs and the optional SQLite file. Can be moved outside the web root in config.php. */
function storage_path(string $sub = ''): string
{
    $base = rtrim((string) config('storage', BNR_ROOT . '/storage'), '/');
    return $sub === '' ? $base : $base . '/' . ltrim($sub, '/');
}

/** URL path of this folder (e.g. "/banner-order"), used for asset and form URLs when the page is embedded. */
function base_url(): string
{
    $configured = config('base_url');
    if (is_string($configured) && $configured !== '') {
        return rtrim($configured, '/');
    }
    $dir = str_replace('\\', '/', dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '/')));
    if (substr($dir, -6) === '/admin') {
        $dir = substr($dir, 0, -6);
    }
    return rtrim($dir, '/');
}

/** Escape for HTML output. */
function e($value): string
{
    return htmlspecialchars((string) $value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

/** JSON that is safe to print inside a <script> block. */
function json_script($value): string
{
    return (string) json_encode($value, JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT | JSON_UNESCAPED_UNICODE);
}

/** Send a JSON response and stop. */
function json_out(array $payload, int $status = 200): void
{
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    echo json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}

function client_ip(): string
{
    return substr((string) ($_SERVER['REMOTE_ADDR'] ?? ''), 0, 45);
}

function log_error(string $message): void
{
    $dir = storage_path('logs');
    if (!is_dir($dir)) {
        @mkdir($dir, 0755, true);
    }
    @file_put_contents($dir . '/error.log', '[' . gmdate('Y-m-d H:i:s') . ' UTC] ' . $message . "\n", FILE_APPEND | LOCK_EX);
}

// Never show raw PHP errors to shoppers; write them to storage/logs/error.log instead.
ini_set('display_errors', config('debug') ? '1' : '0');
error_reporting(E_ALL);

set_exception_handler(static function (\Throwable $ex): void {
    log_error(get_class($ex) . ': ' . $ex->getMessage() . ' in ' . $ex->getFile() . ':' . $ex->getLine());
    $detail = config('debug') ? $ex->getMessage() : 'Something went wrong on our side. Please try again in a moment.';
    $wantsJson = stripos((string) ($_SERVER['HTTP_ACCEPT'] ?? ''), 'application/json') !== false
        || ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') === 'fetch';
    if (!headers_sent()) {
        http_response_code(500);
    }
    if ($wantsJson) {
        if (!headers_sent()) {
            header('Content-Type: application/json; charset=utf-8');
        }
        echo json_encode(['ok' => false, 'error' => $detail]);
    } else {
        echo '<p style="font:16px/1.5 system-ui,sans-serif;padding:24px">' . e($detail) . '</p>';
    }
    exit;
});

/**
 * Validate a size / material / finishing selection and price it with the server-side engine.
 * Used by quote.php (price check) and order.php (the authoritative price when an order is placed).
 */
function quote_request(array $input, array $cfg): array
{
    $ids = [];
    foreach ((array) ($input['finishing_ids'] ?? []) as $id) {
        $id = Validator::int($id);
        if ($id !== null && !in_array($id, $ids, true)) {
            $ids[] = $id;
        }
    }
    $sel = [
        'width_mm' => Validator::int($input['width_mm'] ?? null),
        'height_mm' => Validator::int($input['height_mm'] ?? null),
        'quantity' => Validator::int($input['quantity'] ?? '1'),
        'material_id' => Validator::int($input['material_id'] ?? null),
        'finishing_ids' => $ids,
    ];
    $errors = [];
    foreach (Pricing::check($cfg, $sel) as $field => $error) {
        $errors[$field] = Validator::message($field, $error);
    }
    return ['sel' => $sel, 'errors' => $errors, 'quote' => $errors ? null : price_selection($sel, $cfg)];
}

/** Run the pricing engine for an already validated selection. */
function price_selection(array $sel, array $cfg): array
{
    $material = null;
    foreach ($cfg['materials'] as $m) {
        if ($m['id'] === $sel['material_id']) {
            $material = $m;
        }
    }
    $finishings = [];
    foreach ($cfg['finishings'] as $f) {
        if (in_array($f['id'], $sel['finishing_ids'], true)) {
            $finishings[] = $f;
        }
    }
    return Pricing::quote([
        'width_mm' => $sel['width_mm'], 'height_mm' => $sel['height_mm'], 'quantity' => $sel['quantity'],
        'material' => $material, 'finishings' => $finishings, 'min_order_cents' => $cfg['min_order_cents'],
    ]);
}
