<?php
declare(strict_types=1);

namespace Bnr;

/**
 * Settings, materials and finishing options - everything the admin panel edits.
 * All input is validated here before it reaches the database.
 */
final class Store
{
    public const TEXTURES = ['gloss', 'matte', 'mesh', 'fabric'];
    public const CHARGE_TYPES = ['flat', 'per_sqm', 'per_metre', 'per_piece'];
    public const EDGES = ['all', 'top_bottom', 'left_right', 'top', 'corners'];
    public const STYLES = ['hem', 'pocket', 'eyelet', 'none'];
    public const UNITS = ['cm', 'm', 'in', 'ft'];
    public const MAX_CM = 5000;          // 50 m: keeps every calculation inside exact integer range

    private static ?array $settings = null;

    /** Every setting with its default. Only these keys are ever read from or written to the database. */
    public static function defaults(): array
    {
        return [
            'shop_name' => 'Custom Banners',
            'page_title' => 'Custom banner',
            'page_intro' => 'Any size, printed and finished to order. Your price updates as you type.',
            'currency_symbol' => '$',
            'currency_code' => 'USD',
            'currency_position' => 'before',
            'min_order' => '25.00',
            'notify_email' => '',
            'customer_email_copy' => '1',
            'accent_color' => '#2B4DFF',
            'checkout_note' => 'No payment is taken on this page. We check your artwork first, then email you a secure payment link.',
            'min_width_cm' => '30',
            'max_width_cm' => '1000',
            'min_height_cm' => '30',
            'max_height_cm' => '300',
            'default_width_cm' => '300',
            'default_height_cm' => '100',
            'default_unit' => 'cm',
            'units' => 'cm,m,in,ft',
            'max_quantity' => '50',
            'size_presets' => '200x100, 300x100, 400x120, 600x150',
            'max_file_mb' => '100',
            'max_files' => '3',
            'artwork_formats' => 'pdf,ai,eps,tif,tiff,jpg,jpeg,png',
            'brief_formats' => 'pdf,doc,docx,txt,jpg,jpeg,png,zip',
            'min_dpi' => '50',
            'artwork_guidelines' => "Build your file at full size, or at 1:10 scale and 10x the resolution.\nKeep text and logos 3 cm away from every edge; hems and pole pockets use that space.\nSave as PDF with fonts outlined. CMYK is preferred, RGB is converted for you.\nPhotos should be at least 50 dpi at full size; 100 dpi if the banner is read up close.",
        ];
    }

    public static function settings(): array
    {
        if (self::$settings === null) {
            $s = self::defaults();
            foreach (Db::all('SELECT name, value FROM ' . Db::t('settings')) as $row) {
                if (array_key_exists($row['name'], $s)) {
                    $s[$row['name']] = (string) $row['value'];
                }
            }
            self::$settings = $s;
        }
        return self::$settings;
    }

    // ---------------------------------------------------------------- helpers

    /** "14.5" => 1450 cents. Returns null when the text is not a valid amount. No floating point involved. */
    public static function toCents($value): ?int
    {
        if (is_int($value) || is_float($value)) {
            $value = number_format((float) $value, 2, '.', '');
        }
        $s = str_replace([',', ' '], '', trim((string) $value));
        if (!preg_match('/^\d{1,7}(\.\d{1,2})?$/', $s)) {
            return null;
        }
        $parts = explode('.', $s);
        return (int) $parts[0] * 100 + (int) str_pad($parts[1] ?? '0', 2, '0');
    }

    public static function fromCents(int $cents): string
    {
        return intdiv($cents, 100) . '.' . str_pad((string) ($cents % 100), 2, '0', STR_PAD_LEFT);
    }

    /** "a, b,c" => ['a','b','c'] */
    public static function csv($value): array
    {
        $items = is_array($value) ? $value : explode(',', (string) $value);
        $items = array_map(static function ($v): string {
            return strtolower(trim((string) $v));
        }, $items);
        return array_values(array_unique(array_filter($items, 'strlen')));
    }

    /** "200x100, 300x100" => [[2000, 1000], [3000, 1000]] (mm) */
    public static function presets(string $text): array
    {
        $out = [];
        foreach (explode(',', $text) as $item) {
            if (preg_match('/^\s*(\d{1,4})\s*[x×]\s*(\d{1,4})\s*$/iu', $item, $m)) {
                $out[] = [(int) $m[1] * 10, (int) $m[2] * 10];
            }
        }
        return array_slice($out, 0, 6);
    }

    private static function text($value, int $max): string
    {
        $s = trim((string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', '', (string) $value));
        return function_exists('mb_substr') ? mb_substr($s, 0, $max) : substr($s, 0, $max);
    }

    private static function intIn($value, int $min, int $max): ?int
    {
        $s = trim((string) $value);
        if ($s === '' || !ctype_digit($s) || strlen($s) > 9) {
            return null;
        }
        $n = (int) $s;
        return ($n < $min || $n > $max) ? null : $n;
    }

    // -------------------------------------------------------------- materials

    public static function materials(bool $activeOnly = false): array
    {
        $rows = Db::all('SELECT * FROM ' . Db::t('materials') . ($activeOnly ? ' WHERE is_active = 1' : '') . ' ORDER BY sort_order, id');
        $out = [];
        foreach ($rows as $r) {
            $cents = (int) self::toCents($r['rate_per_sqm']);
            $out[] = [
                'id' => (int) $r['id'],
                'name' => (string) $r['name'],
                'description' => (string) $r['description'],
                'rate' => self::fromCents($cents),
                'rate_cents' => $cents,
                'max_width_cm' => $r['max_width_cm'] === null ? null : (int) $r['max_width_cm'],
                'max_height_cm' => $r['max_height_cm'] === null ? null : (int) $r['max_height_cm'],
                'texture' => (string) $r['texture'],
                'is_active' => (int) $r['is_active'] === 1,
            ];
        }
        return $out;
    }

    /**
     * Replace the material table with the rows sent by the admin panel.
     * Returns [] on success, otherwise ['form' => message] and/or ['rows' => [index => [field => message]]].
     */
    public static function saveMaterials(array $rows, array $deletedIds): array
    {
        $errors = [];
        $clean = [];
        $active = 0;
        foreach (array_values($rows) as $i => $row) {
            $row = (array) $row;
            $err = [];
            $name = self::text($row['name'] ?? '', 120);
            if ($name === '') {
                $err['name'] = 'Give this material a name.';
            }
            $cents = self::toCents($row['rate'] ?? '');
            if ($cents === null || $cents < 1 || $cents > 999999) {
                $err['rate'] = 'Enter a price per m² between 0.01 and 9,999.99.';
            }
            $max = [];
            foreach (['max_width_cm', 'max_height_cm'] as $key) {
                $raw = trim((string) ($row[$key] ?? ''));
                $max[$key] = $raw === '' ? null : self::intIn($raw, 1, self::MAX_CM);
                if ($raw !== '' && $max[$key] === null) {
                    $err[$key] = 'Leave empty, or enter 1 to ' . self::MAX_CM . ' cm.';
                }
            }
            $texture = in_array($row['texture'] ?? '', self::TEXTURES, true) ? (string) $row['texture'] : 'gloss';
            $isActive = !empty($row['is_active']);
            if ($isActive) {
                $active++;
            }
            if ($err) {
                $errors[$i] = $err;
            }
            $clean[] = [
                'id' => self::intIn($row['id'] ?? '', 1, PHP_INT_MAX), 'name' => $name,
                'description' => self::text($row['description'] ?? '', 255), 'rate' => self::fromCents((int) $cents),
                'max_width_cm' => $max['max_width_cm'], 'max_height_cm' => $max['max_height_cm'],
                'texture' => $texture, 'is_active' => $isActive ? 1 : 0,
            ];
        }
        if ($errors) {
            return ['rows' => $errors];
        }
        if ($active === 0) {
            return ['form' => 'Keep at least one material active, otherwise customers cannot order.'];
        }
        self::persist('materials', $clean, $deletedIds);
        return [];
    }

    // -------------------------------------------------------------- finishing

    public static function finishings(bool $activeOnly = false): array
    {
        $rows = Db::all('SELECT * FROM ' . Db::t('finishings') . ($activeOnly ? ' WHERE is_active = 1' : '') . ' ORDER BY sort_order, id');
        $out = [];
        foreach ($rows as $r) {
            $cents = (int) self::toCents($r['amount']);
            $out[] = [
                'id' => (int) $r['id'],
                'name' => (string) $r['name'],
                'description' => (string) $r['description'],
                'charge_type' => (string) $r['charge_type'],
                'amount' => self::fromCents($cents),
                'amount_cents' => $cents,
                'edges' => (string) $r['edges'],
                'spacing_cm' => $r['spacing_cm'] === null ? null : (int) $r['spacing_cm'],
                'style' => (string) $r['style'],
                'is_default' => (int) $r['is_default'] === 1,
                'is_active' => (int) $r['is_active'] === 1,
            ];
        }
        return $out;
    }

    public static function saveFinishings(array $rows, array $deletedIds): array
    {
        $errors = [];
        $clean = [];
        foreach (array_values($rows) as $i => $row) {
            $row = (array) $row;
            $err = [];
            $name = self::text($row['name'] ?? '', 120);
            if ($name === '') {
                $err['name'] = 'Give this option a name.';
            }
            $type = (string) ($row['charge_type'] ?? '');
            if (!in_array($type, self::CHARGE_TYPES, true)) {
                $err['charge_type'] = 'Choose how this option is charged.';
            }
            $cents = self::toCents($row['amount'] ?? '');
            if ($cents === null || $cents > 999999) {
                $err['amount'] = 'Enter an amount between 0.00 and 9,999.99.';
            }
            $edges = (string) ($row['edges'] ?? 'all');
            if (!in_array($edges, self::EDGES, true)) {
                $err['edges'] = 'Choose where this option is applied.';
            } elseif ($type === 'per_metre' && $edges === 'corners') {
                $err['edges'] = 'A per-metre charge needs edges, not corners.';
            }
            $spacing = null;
            if ($type === 'per_piece' && $edges !== 'corners') {
                $spacing = self::intIn($row['spacing_cm'] ?? '', 1, 1000);
                if ($spacing === null) {
                    $err['spacing_cm'] = 'Enter the spacing in cm (1 to 1000).';
                }
            }
            if ($err) {
                $errors[$i] = $err;
            }
            $clean[] = [
                'id' => self::intIn($row['id'] ?? '', 1, PHP_INT_MAX), 'name' => $name,
                'description' => self::text($row['description'] ?? '', 255), 'charge_type' => $type,
                'amount' => self::fromCents((int) $cents), 'edges' => $edges, 'spacing_cm' => $spacing,
                'style' => in_array($row['style'] ?? '', self::STYLES, true) ? (string) $row['style'] : 'none',
                'is_default' => empty($row['is_default']) ? 0 : 1, 'is_active' => empty($row['is_active']) ? 0 : 1,
            ];
        }
        if ($errors) {
            return ['rows' => $errors];
        }
        self::persist('finishings', $clean, $deletedIds);
        return [];
    }

    /** Insert / update the validated rows in their on-screen order and remove the deleted ones. */
    private static function persist(string $table, array $rows, array $deletedIds): void
    {
        $priceColumn = $table === 'materials' ? 'rate_per_sqm' : 'amount';
        Db::transaction(static function () use ($table, $rows, $deletedIds, $priceColumn): void {
            $t = Db::t($table);
            foreach ($deletedIds as $id) {
                Db::run("DELETE FROM $t WHERE id = ?", [(int) $id]);
            }
            foreach ($rows as $order => $row) {
                $id = $row['id'];
                unset($row['id']);
                if (isset($row['rate'])) {
                    $row[$priceColumn] = $row['rate'];
                    unset($row['rate']);
                }
                $row['sort_order'] = $order;
                $row['updated_at'] = Db::now();
                $columns = array_keys($row);
                if ($id !== null && Db::value("SELECT id FROM $t WHERE id = ?", [$id]) !== null) {
                    $set = implode(', ', array_map(static function (string $c): string {
                        return "$c = ?";
                    }, $columns));
                    Db::run("UPDATE $t SET $set WHERE id = ?", array_merge(array_values($row), [$id]));
                } else {
                    $marks = implode(', ', array_fill(0, count($columns), '?'));
                    Db::run("INSERT INTO $t (" . implode(', ', $columns) . ") VALUES ($marks)", array_values($row));
                }
            }
        });
    }

    // --------------------------------------------------------------- settings

    /**
     * Validate and store one group of settings ('limits', 'artwork' or 'store').
     * Returns [] on success, otherwise [field => message].
     */
    public static function saveSettings(string $group, array $in): array
    {
        $err = [];
        $out = [];
        if ($group === 'limits') {
            foreach (['min_width_cm', 'max_width_cm', 'min_height_cm', 'max_height_cm', 'default_width_cm', 'default_height_cm'] as $key) {
                $out[$key] = self::intIn($in[$key] ?? '', 1, self::MAX_CM);
                if ($out[$key] === null) {
                    $err[$key] = 'Enter a whole number of cm between 1 and ' . self::MAX_CM . '.';
                }
            }
            if (!$err) {
                foreach (['width', 'height'] as $side) {
                    if ($out["min_{$side}_cm"] >= $out["max_{$side}_cm"]) {
                        $err["max_{$side}_cm"] = "Maximum $side must be larger than the minimum.";
                    } elseif ($out["default_{$side}_cm"] < $out["min_{$side}_cm"] || $out["default_{$side}_cm"] > $out["max_{$side}_cm"]) {
                        $err["default_{$side}_cm"] = "The starting $side must sit between the minimum and maximum.";
                    }
                }
            }
            $units = array_values(array_intersect(self::UNITS, self::csv($in['units'] ?? '')));
            if (!$units) {
                $err['units'] = 'Offer at least one unit.';
            }
            $out['units'] = implode(',', $units);
            $out['default_unit'] = (string) ($in['default_unit'] ?? '');
            if (!in_array($out['default_unit'], $units, true)) {
                $err['default_unit'] = 'The default unit must be one of the units you offer.';
            }
            $out['max_quantity'] = self::intIn($in['max_quantity'] ?? '', 1, 10000);
            if ($out['max_quantity'] === null) {
                $err['max_quantity'] = 'Enter a quantity between 1 and 10,000.';
            }
            $presetText = self::text($in['size_presets'] ?? '', 120);
            $items = array_filter(array_map('trim', explode(',', $presetText)), 'strlen');
            if (count(self::presets($presetText)) !== count($items) || count($items) > 6) {
                $err['size_presets'] = 'Use up to six sizes in cm, e.g. 200x100, 300x100.';
            }
            $out['size_presets'] = $presetText;
        } elseif ($group === 'artwork') {
            $out['max_file_mb'] = self::intIn($in['max_file_mb'] ?? '', 1, 2048);
            if ($out['max_file_mb'] === null) {
                $err['max_file_mb'] = 'Enter a size between 1 and 2048 MB.';
            }
            $out['max_files'] = self::intIn($in['max_files'] ?? '', 1, 10);
            if ($out['max_files'] === null) {
                $err['max_files'] = 'Enter a number between 1 and 10.';
            }
            foreach (['artwork_formats', 'brief_formats'] as $key) {
                $formats = array_values(array_intersect(array_keys(Uploads::MIME), self::csv($in[$key] ?? '')));
                if (!$formats) {
                    $err[$key] = 'Allow at least one file format.';
                }
                $out[$key] = implode(',', $formats);
            }
            $out['min_dpi'] = self::intIn($in['min_dpi'] ?? '', 0, 600);
            if ($out['min_dpi'] === null) {
                $err['min_dpi'] = 'Enter 0 (no check) to 600 dpi.';
            }
            $out['artwork_guidelines'] = self::text($in['artwork_guidelines'] ?? '', 2000);
        } elseif ($group === 'store') {
            foreach (['shop_name' => 80, 'page_title' => 80] as $key => $max) {
                $out[$key] = self::text($in[$key] ?? '', $max);
                if ($out[$key] === '') {
                    $err[$key] = 'This cannot be empty.';
                }
            }
            $out['page_intro'] = self::text($in['page_intro'] ?? '', 200);
            $out['checkout_note'] = self::text($in['checkout_note'] ?? '', 300);
            $out['currency_symbol'] = self::text($in['currency_symbol'] ?? '', 4);
            if ($out['currency_symbol'] === '') {
                $err['currency_symbol'] = 'Enter a symbol such as $ or €.';
            }
            $out['currency_code'] = strtoupper(self::text($in['currency_code'] ?? '', 3));
            if (!preg_match('/^[A-Z]{3}$/', $out['currency_code'])) {
                $err['currency_code'] = 'Use a three-letter code such as USD.';
            }
            $out['currency_position'] = ($in['currency_position'] ?? '') === 'after' ? 'after' : 'before';
            $minOrder = self::toCents($in['min_order'] ?? '');
            if ($minOrder === null) {
                $err['min_order'] = 'Enter an amount such as 25.00 (0 for no minimum).';
            }
            $out['min_order'] = self::fromCents((int) $minOrder);
            $out['notify_email'] = self::text($in['notify_email'] ?? '', 190);
            if ($out['notify_email'] !== '' && !filter_var($out['notify_email'], FILTER_VALIDATE_EMAIL)) {
                $err['notify_email'] = 'This does not look like an email address.';
            }
            $out['customer_email_copy'] = empty($in['customer_email_copy']) ? '0' : '1';
            $out['accent_color'] = strtoupper(self::text($in['accent_color'] ?? '', 7));
            if (!preg_match('/^#[0-9A-F]{6}$/', $out['accent_color'])) {
                $err['accent_color'] = 'Use a hex colour such as #2B4DFF.';
            }
        } else {
            return ['form' => 'Unknown settings group.'];
        }
        if ($err) {
            return $err;
        }
        Db::transaction(static function () use ($out): void {
            $t = Db::t('settings');
            foreach ($out as $name => $value) {
                Db::run("DELETE FROM $t WHERE name = ?", [$name]);
                Db::run("INSERT INTO $t (name, value) VALUES (?, ?)", [$name, (string) $value]);
            }
        });
        self::$settings = null;
        return [];
    }

    // ---------------------------------------------------------------- configs

    /** Everything the ordering page needs, in millimetres and cents. Safe to expose to the browser. */
    public static function publicConfig(): array
    {
        $s = self::settings();
        $materials = [];
        foreach (self::materials(true) as $m) {
            $materials[] = [
                'id' => $m['id'], 'name' => $m['name'], 'description' => $m['description'], 'rate_cents' => $m['rate_cents'],
                'max_w_mm' => $m['max_width_cm'] ? $m['max_width_cm'] * 10 : null,
                'max_h_mm' => $m['max_height_cm'] ? $m['max_height_cm'] * 10 : null,
                'texture' => $m['texture'],
            ];
        }
        $finishings = [];
        foreach (self::finishings(true) as $f) {
            $finishings[] = [
                'id' => $f['id'], 'name' => $f['name'], 'description' => $f['description'], 'type' => $f['charge_type'],
                'amount_cents' => $f['amount_cents'], 'edges' => $f['edges'],
                'spacing_mm' => $f['spacing_cm'] ? $f['spacing_cm'] * 10 : null,
                'style' => $f['style'], 'is_default' => $f['is_default'],
            ];
        }
        return [
            'shop' => ['name' => $s['shop_name'], 'title' => $s['page_title'], 'intro' => $s['page_intro'], 'checkout_note' => $s['checkout_note']],
            'currency' => ['symbol' => $s['currency_symbol'], 'code' => $s['currency_code'], 'position' => $s['currency_position']],
            'limits' => [
                'min_w_mm' => (int) $s['min_width_cm'] * 10, 'max_w_mm' => (int) $s['max_width_cm'] * 10,
                'min_h_mm' => (int) $s['min_height_cm'] * 10, 'max_h_mm' => (int) $s['max_height_cm'] * 10,
                'max_qty' => (int) $s['max_quantity'],
            ],
            'units' => ['default' => $s['default_unit'], 'enabled' => self::csv($s['units'])],
            'defaults' => ['w_mm' => (int) $s['default_width_cm'] * 10, 'h_mm' => (int) $s['default_height_cm'] * 10],
            'presets' => self::presets($s['size_presets']),
            'min_order_cents' => (int) self::toCents($s['min_order']),
            'materials' => $materials,
            'finishings' => $finishings,
            'artwork' => [
                'max_file_mb' => (int) $s['max_file_mb'], 'max_files' => (int) $s['max_files'],
                'formats' => self::csv($s['artwork_formats']), 'brief_formats' => self::csv($s['brief_formats']),
                'min_dpi' => (int) $s['min_dpi'], 'guidelines' => $s['artwork_guidelines'],
            ],
            'theme' => ['accent' => $s['accent_color']],
        ];
    }

    /** Everything the admin panel edits, including switched-off rows. */
    public static function adminConfig(): array
    {
        return [
            'settings' => self::settings(),
            'materials' => self::materials(),
            'finishings' => self::finishings(),
            'meta' => [
                'formats' => array_keys(Uploads::MIME),
                'server_upload_mb' => Uploads::serverLimitMb(),
                'php' => PHP_VERSION,
                'database' => Db::driver(),
                'version' => VERSION,
            ],
        ];
    }
}
