<?php
declare(strict_types=1);

/**
 * Read-only price check as JSON - the server-side twin of the live price in the browser.
 * Example: quote.php?width_mm=3000&height_mm=1000&quantity=2&material_id=1&finishing_ids[]=1&finishing_ids[]=2
 * Handy for your own cart or checkout code: never trust a price sent by a browser, ask this instead.
 */

require __DIR__ . '/lib/bootstrap.php';

use Bnr\Pricing;
use Bnr\Store;
use Bnr\Validator;

$cfg = Store::publicConfig();
$result = Bnr\quote_request($_GET + $_POST, $cfg);
if ($result['errors']) {
    Bnr\json_out(['ok' => false, 'errors' => $result['errors']], 422);
}
Bnr\json_out(['ok' => true, 'quote' => $result['quote'], 'total' => Pricing::money($result['quote']['total_cents'], $cfg['currency']), 'currency' => $cfg['currency']['code']]);
