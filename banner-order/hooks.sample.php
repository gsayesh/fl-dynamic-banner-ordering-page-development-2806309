<?php
/**
 * OPTIONAL - connect banner orders to your existing cart or payment page.
 *
 * Rename this file to hooks.php. bnr_after_order() then runs right after an order has been
 * validated, priced on the server and saved. Return a URL and the customer is sent there
 * (your checkout, a payment link ...); return null to show the built-in confirmation.
 *
 * $order = [
 *   'id' => 12, 'ref' => 'BN-7K4M2Q', 'total_cents' => 14400, 'currency' => 'USD',
 *   'email' => 'customer@example.com', 'name' => 'Customer name',
 *   'quote' => [ ...full price breakdown, exactly as stored with the order... ],
 * ]
 */
function bnr_after_order(array $order): ?string
{
    // Example 1 - hand the order to your own checkout page:
    // return '/checkout.php?banner_order=' . urlencode($order['ref']);

    // Example 2 - add it to an existing session cart, then show the cart:
    // $_SESSION['cart'][] = ['sku' => 'BANNER-' . $order['ref'], 'price' => $order['total_cents'] / 100, 'qty' => 1];
    // return '/cart.php';

    return null;
}
