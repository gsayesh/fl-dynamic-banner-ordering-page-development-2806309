<?php
declare(strict_types=1);

namespace Bnr;

/**
 * Banner pricing engine - the authoritative copy.
 *
 * assets/bnr-pricing.js mirrors this file line for line for instant updates in the
 * browser. The server always re-runs this class when an order is placed, so the
 * amount stored never depends on what the browser sends.
 *
 * Integer maths only (millimetres and cents): no floating point, no rounding drift.
 *
 *   material   = area (m2) x material rate per m2
 *   finishing  = flat fee | area x rate | edge length (m) x rate | pieces x rate
 *   per banner = material + all selected finishing
 *   total      = per banner x quantity   (raised to the minimum order value if lower)
 */
final class Pricing
{
    /** Integer division, rounded half up. */
    public static function divRound(int $a, int $b): int
    {
        return intdiv($a + intdiv($b, 2), $b);
    }

    /** Integer division, rounded up. */
    public static function ceilDiv(int $a, int $b): int
    {
        return intdiv($a + $b - 1, $b);
    }

    /** Length in mm of the edges a finishing option is applied to. */
    public static function edgeLength(string $edges, int $w, int $h): int
    {
        switch ($edges) {
            case 'all': return 2 * ($w + $h);
            case 'top_bottom': return 2 * $w;
            case 'left_right': return 2 * $h;
            case 'top': return $w;
            default: return 0;
        }
    }

    /** How many segments an edge is split into so that no gap exceeds $spacing mm. */
    public static function segments(int $len, int $spacing): int
    {
        return max(1, self::ceilDiv($len, $spacing));
    }

    /** Number of pieces (eyelets, clips ...) for a per-piece option. Corners are shared between edges. */
    public static function pieceCount(string $edges, int $w, int $h, int $spacing): int
    {
        if ($edges === 'corners' || $spacing <= 0) {
            return 4;
        }
        $nW = self::segments($w, $spacing);
        $nH = self::segments($h, $spacing);
        switch ($edges) {
            case 'all': return 2 * ($nW + $nH);
            case 'top_bottom': return 2 * ($nW + 1);
            case 'left_right': return 2 * ($nH + 1);
            case 'top': return $nW + 1;
            default: return 4;
        }
    }

    /** Cost in cents of one finishing option, plus the quantity it was charged on. */
    public static function finishingCost(array $f, int $w, int $h): array
    {
        $area = $w * $h;
        $qty = 0;
        $cents = 0;
        $amount = (int) $f['amount_cents'];
        switch ($f['type']) {
            case 'flat':
                $qty = 1;
                $cents = $amount;
                break;
            case 'per_sqm':
                $qty = $area;
                $cents = self::divRound($area * $amount, 1000000);
                break;
            case 'per_metre':
                $qty = self::edgeLength((string) $f['edges'], $w, $h);
                $cents = self::divRound($qty * $amount, 1000);
                break;
            case 'per_piece':
                $qty = self::pieceCount((string) $f['edges'], $w, $h, (int) ($f['spacing_mm'] ?? 0));
                $cents = $qty * $amount;
                break;
        }
        return ['qty' => $qty, 'cents' => $cents];
    }

    /**
     * Price a banner.
     * $in: width_mm, height_mm, quantity, material {id, name, rate_cents},
     *      finishings [{id, name, type, amount_cents, edges, spacing_mm}], min_order_cents
     */
    public static function quote(array $in): array
    {
        $w = (int) $in['width_mm'];
        $h = (int) $in['height_mm'];
        $q = (int) $in['quantity'];
        $area = $w * $h;
        $rate = (int) $in['material']['rate_cents'];
        $materialCents = self::divRound($area * $rate, 1000000);
        $lines = [[
            'kind' => 'material', 'id' => (int) $in['material']['id'], 'name' => (string) $in['material']['name'],
            'rate_cents' => $rate, 'qty' => $area, 'cents' => $materialCents,
        ]];
        $unit = $materialCents;
        foreach ($in['finishings'] as $f) {
            $c = self::finishingCost($f, $w, $h);
            $lines[] = [
                'kind' => 'finishing', 'id' => (int) $f['id'], 'name' => (string) $f['name'], 'type' => (string) $f['type'],
                'edges' => (string) $f['edges'], 'rate_cents' => (int) $f['amount_cents'], 'qty' => $c['qty'], 'cents' => $c['cents'],
            ];
            $unit += $c['cents'];
        }
        $subtotal = $unit * $q;
        $minOrder = (int) ($in['min_order_cents'] ?? 0);
        $total = $subtotal < $minOrder ? $minOrder : $subtotal;
        return [
            'width_mm' => $w, 'height_mm' => $h, 'area_mm2' => $area, 'quantity' => $q, 'lines' => $lines,
            'unit_cents' => $unit, 'subtotal_cents' => $subtotal,
            'min_adjust_cents' => $total - $subtotal, 'total_cents' => $total,
        ];
    }

    /**
     * Check a configuration against the shop's rules. Returns [field => [code, ...values]] (empty = valid).
     * $cfg is the public config (Store::publicConfig()); $sel = width_mm, height_mm, quantity, material_id, finishing_ids.
     */
    public static function check(array $cfg, array $sel): array
    {
        $errors = [];
        $L = $cfg['limits'];
        $m = null;
        foreach ($cfg['materials'] as $row) {
            if ($row['id'] === $sel['material_id']) {
                $m = $row;
            }
        }
        if ($m === null) {
            $errors['material'] = ['code' => 'material_missing'];
        }
        $maxW = ($m !== null && $m['max_w_mm']) ? min($L['max_w_mm'], $m['max_w_mm']) : $L['max_w_mm'];
        $maxH = ($m !== null && $m['max_h_mm']) ? min($L['max_h_mm'], $m['max_h_mm']) : $L['max_h_mm'];
        $dims = [['width', $sel['width_mm'], $L['min_w_mm'], $maxW, $L['max_w_mm']], ['height', $sel['height_mm'], $L['min_h_mm'], $maxH, $L['max_h_mm']]];
        foreach ($dims as $d) {
            $v = $d[1];
            if (!is_int($v) || $v <= 0) {
                $errors[$d[0]] = ['code' => 'not_a_number', 'min' => $d[2], 'max' => $d[3]];
            } elseif ($v < $d[2]) {
                $errors[$d[0]] = ['code' => 'too_small', 'min' => $d[2], 'max' => $d[3]];
            } elseif ($v > $d[3]) {
                $errors[$d[0]] = ['code' => 'too_large', 'min' => $d[2], 'max' => $d[3], 'material_limit' => $d[3] < $d[4]];
            }
        }
        $q = $sel['quantity'];
        if (!is_int($q) || $q < 1 || $q > $L['max_qty']) {
            $errors['quantity'] = ['code' => 'quantity', 'max' => $L['max_qty']];
        }
        foreach ($sel['finishing_ids'] as $id) {
            $found = false;
            foreach ($cfg['finishings'] as $f) {
                if ($f['id'] === $id) {
                    $found = true;
                }
            }
            if (!$found) {
                $errors['finishing'] = ['code' => 'finishing_missing'];
            }
        }
        return $errors;
    }

    /** Format cents with the shop's currency settings, e.g. 144000 => "$1,440.00". */
    public static function money(int $cents, array $cur = ['symbol' => '$', 'position' => 'before']): string
    {
        $s = number_format(intdiv(abs($cents), 100)) . '.' . str_pad((string) (abs($cents) % 100), 2, '0', STR_PAD_LEFT);
        $s = ($cur['position'] ?? 'before') === 'after' ? $s . ' ' . $cur['symbol'] : $cur['symbol'] . $s;
        return ($cents < 0 ? '-' : '') . $s;
    }
}
