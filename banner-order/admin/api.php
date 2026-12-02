<?php
declare(strict_types=1);

/**
 * JSON API behind the admin panel. Every call needs a signed-in session; every change also
 * needs the CSRF token. All validation lives in lib/Store.php, never in the browser alone.
 */

require dirname(__DIR__) . '/lib/bootstrap.php';

use Bnr\Auth;
use Bnr\Orders;
use Bnr\Store;
use function Bnr\json_out;

if (!Bnr\is_installed() || !Auth::check()) {
    json_out(['ok' => false, 'code' => 'auth', 'error' => 'Your session has ended. Please sign in again.'], 401);
}

$action = (string) ($_GET['action'] ?? '');
$method = (string) ($_SERVER['REQUEST_METHOD'] ?? 'GET');

if ($method === 'GET' && $action === 'load') {
    json_out(['ok' => true, 'config' => Store::adminConfig(), 'orders' => Orders::recent()]);
}
if ($method !== 'POST') {
    json_out(['ok' => false, 'error' => 'Unknown request.'], 400);
}
if (!Auth::verifyCsrf($_SERVER['HTTP_X_CSRF_TOKEN'] ?? null)) {
    json_out(['ok' => false, 'code' => 'csrf', 'error' => 'Security check failed. Reload the page and try again.'], 403);
}
$body = json_decode((string) file_get_contents('php://input'), true);
if (!is_array($body)) {
    json_out(['ok' => false, 'error' => 'The request could not be read.'], 400);
}

switch ($action) {
    case 'save_materials':
        $errors = Store::saveMaterials((array) ($body['rows'] ?? []), (array) ($body['deleted'] ?? []));
        break;
    case 'save_finishings':
        $errors = Store::saveFinishings((array) ($body['rows'] ?? []), (array) ($body['deleted'] ?? []));
        break;
    case 'save_settings':
        $errors = Store::saveSettings((string) ($body['group'] ?? ''), (array) ($body['values'] ?? []));
        if ($errors) {
            $errors = isset($errors['form']) ? $errors : ['fields' => $errors];
        }
        break;
    case 'order_status':
        $ok = Orders::setStatus((int) ($body['id'] ?? 0), (string) ($body['status'] ?? ''));
        json_out(['ok' => $ok, 'error' => $ok ? null : 'Unknown status.'], $ok ? 200 : 422);
        // no break: json_out() exits
    case 'change_password':
        $problem = Auth::changePassword((string) ($body['current'] ?? ''), (string) ($body['new'] ?? ''));
        json_out(['ok' => $problem === null, 'error' => $problem], $problem === null ? 200 : 422);
        // no break: json_out() exits
    default:
        json_out(['ok' => false, 'error' => 'Unknown action.'], 400);
}

json_out(['ok' => !$errors, 'errors' => $errors ?: null, 'config' => Store::adminConfig()], $errors ? 422 : 200);
