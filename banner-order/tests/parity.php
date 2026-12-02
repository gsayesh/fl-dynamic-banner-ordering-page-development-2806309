<?php
declare(strict_types=1);

/**
 * Pricing parity test, part 1 of 2 (see run.sh).
 * Prices N random banners with the server engine (lib/Pricing.php) and prints one JSON line each.
 * parity.js then re-prices every line with the browser engine and compares to the cent.
 *
 *   php tests/parity.php 5000 | node tests/parity.js
 */

if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
require dirname(__DIR__) . '/lib/bootstrap.php';

use Bnr\Pricing;

$count = max(1, (int) ($argv[1] ?? 2000));
mt_srand(20261201);
$types = ['flat', 'per_sqm', 'per_metre', 'per_piece'];
$edges = ['all', 'top_bottom', 'left_right', 'top', 'corners'];

for ($n = 0; $n < $count; $n++) {
    $finishings = [];
    for ($i = 0, $k = mt_rand(0, 4); $i < $k; $i++) {
        $finishings[] = [
            'id' => $i + 1, 'name' => 'Option ' . ($i + 1), 'type' => $types[mt_rand(0, 3)],
            'amount_cents' => mt_rand(0, 3) === 0 ? mt_rand(0, 999999) : mt_rand(0, 2500),
            'edges' => $edges[mt_rand(0, 4)], 'spacing_mm' => mt_rand(0, 5) === 0 ? null : mt_rand(1, 20) * 50,
        ];
    }
    $big = mt_rand(0, 9) === 0;
    $in = [
        'width_mm' => $big ? mt_rand(1, 50000) : mt_rand(100, 12000),
        'height_mm' => $big ? mt_rand(1, 50000) : mt_rand(100, 5000),
        'quantity' => mt_rand(1, 60),
        'material' => ['id' => 1, 'name' => 'Material', 'rate_cents' => $big ? mt_rand(1, 999999) : mt_rand(100, 9000)],
        'finishings' => $finishings,
        'min_order_cents' => mt_rand(0, 2) === 0 ? mt_rand(0, 10000) : 0,
    ];
    $cfg = [
        'limits' => ['min_w_mm' => 300, 'max_w_mm' => 10000, 'min_h_mm' => 300, 'max_h_mm' => 3000, 'max_qty' => 50],
        'materials' => [['id' => 1, 'max_w_mm' => null, 'max_h_mm' => mt_rand(0, 1) ? 1500 : null]],
        'finishings' => [['id' => 1], ['id' => 2]],
    ];
    $sel = ['width_mm' => $in['width_mm'], 'height_mm' => $in['height_mm'], 'quantity' => $in['quantity'], 'material_id' => mt_rand(0, 9) === 0 ? 7 : 1, 'finishing_ids' => mt_rand(0, 4) === 0 ? [1, 3] : [1]];
    echo json_encode(['in' => $in, 'quote' => Pricing::quote($in), 'cfg' => $cfg, 'sel' => $sel, 'check' => (object) Pricing::check($cfg, $sel), 'money' => Pricing::money(Pricing::quote($in)['total_cents'])]), "\n";
}
