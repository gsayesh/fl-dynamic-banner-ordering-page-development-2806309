<?php
declare(strict_types=1);

/**
 * Receives the order form (multipart POST) and answers with JSON.
 *
 * Nothing the browser calculated is trusted: sizes, material, finishing and files are validated
 * again and the price is recalculated here from the current tables before anything is saved.
 */

require __DIR__ . '/lib/bootstrap.php';

use Bnr\Auth;
use Bnr\Mailer;
use Bnr\Orders;
use Bnr\Store;
use Bnr\Uploads;
use Bnr\Validator;
use function Bnr\json_out;

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    json_out(['ok' => false, 'error' => 'This address only accepts the order form.'], 405);
}

// PHP silently discards the whole request when it is larger than post_max_size.
if (!$_POST && !$_FILES && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
    json_out(['ok' => false, 'errors' => ['artwork' => 'Your files are larger than this server accepts (' . Uploads::serverLimitMb() . ' MB in total). Please send smaller files.']], 413);
}
if (!Auth::verifyFormToken($_POST['token'] ?? null)) {
    json_out(['ok' => false, 'code' => 'expired', 'error' => 'This page has been open for a long time. Please reload it and place your order again.'], 419);
}
// Honeypot: a hidden field real customers never see. Bots that fill it get a polite fake success.
if (trim((string) ($_POST['website'] ?? '')) !== '') {
    json_out(['ok' => true, 'order_ref' => 'BN-000000', 'quote' => null, 'redirect' => null]);
}

$cfg = Store::publicConfig();
$files = Uploads::collect('artwork');
$result = Validator::order($_POST, $cfg, count($files));
$errors = $result['errors'];

$allowed = $result['clean']['artwork_mode'] === 'brief' ? $cfg['artwork']['brief_formats'] : $cfg['artwork']['formats'];
$fileProblems = [];
foreach ($files as $file) {
    $problem = Uploads::check($file, $allowed, $cfg['artwork']['max_file_mb']);
    if ($problem !== null) {
        $fileProblems[] = $problem;
    }
}
if ($fileProblems) {
    $errors['artwork'] = implode(' ', $fileProblems);
}
if ($errors) {
    json_out(['ok' => false, 'errors' => $errors], 422);
}

$quote = Bnr\price_selection($result['sel'], $cfg);

// The page shows a live price. If you changed a rate while the customer was configuring,
// they see the new total and confirm it before the order is saved.
$clientTotal = Validator::int($_POST['client_total_cents'] ?? null);
if ($clientTotal !== null && $clientTotal !== $quote['total_cents']) {
    json_out([
        'ok' => false, 'code' => 'price_changed', 'config' => $cfg, 'quote' => $quote,
        'error' => 'Our prices were updated while you were configuring. Please check the new total and place your order again.',
    ], 409);
}

$ref = Orders::newRef();
$stored = [];
foreach ($files as $file) {
    $stored[] = Uploads::store($file, $ref);
}
$orderId = Orders::create($ref, $result['clean'], $quote, $stored, $cfg['currency']['code']);
Mailer::orderPlaced($ref, $result['clean'], $quote, $stored);

// Optional hand-off to your own cart or payment page - see hooks.sample.php.
$redirect = null;
if (is_file(__DIR__ . '/hooks.php')) {
    require_once __DIR__ . '/hooks.php';
    if (function_exists('bnr_after_order')) {
        $redirect = bnr_after_order([
            'id' => $orderId, 'ref' => $ref, 'total_cents' => $quote['total_cents'], 'currency' => $cfg['currency']['code'],
            'email' => $result['clean']['email'], 'name' => $result['clean']['name'], 'quote' => $quote,
        ]);
    }
}

json_out(['ok' => true, 'order_ref' => $ref, 'quote' => $quote, 'redirect' => is_string($redirect) && $redirect !== '' ? $redirect : null]);
