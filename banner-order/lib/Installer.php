<?php
declare(strict_types=1);

namespace Bnr;

/** One-time setup used by install.php: requirement checks, config.php and clearly labelled sample data. */
final class Installer
{
    public static function requirements(): array
    {
        $storage = BNR_ROOT . '/storage';
        return [
            'PHP 8.0 or newer (this server: ' . PHP_VERSION . ')' => PHP_VERSION_ID >= 80000,
            'PDO database extension' => extension_loaded('pdo'),
            'MySQL driver (pdo_mysql)' => extension_loaded('pdo_mysql'),
            'File type detection (fileinfo)' => extension_loaded('fileinfo'),
            'The storage folder is writable' => is_dir($storage) && is_writable($storage),
            'This folder is writable, so config.php can be created' => is_writable(BNR_ROOT),
        ];
    }

    public static function configFile(array $db, string $baseUrl): string
    {
        $config = [
            'db' => $db,
            'secret' => bin2hex(random_bytes(32)),
            'base_url' => $baseUrl,
            'theme' => ['header' => null, 'footer' => null],
            'debug' => false,
        ];
        return "<?php\n"
            . "// Created by install.php. Keep this file private: it holds your database password.\n"
            . "//\n"
            . "// theme.header / theme.footer: full server paths to your site's own header.php and footer.php.\n"
            . "//   Set them and the ordering page is wrapped in your existing theme. Or include embed.php in any page.\n"
            . "// storage: add 'storage' => '/full/path/outside/public_html' to keep uploads out of the web root.\n"
            . "// base_url: the address path of this folder, e.g. /banner-order\n\n"
            . 'return ' . var_export($config, true) . ";\n";
    }

    /** Sample materials and finishing options so the page works straight away. Edit or delete them in the admin panel. */
    public static function seed(): void
    {
        $now = Db::now();
        if ((int) Db::value('SELECT COUNT(*) FROM ' . Db::t('materials')) === 0) {
            $materials = [
                ['Standard vinyl · 13 oz', 'Everyday 440 gsm PVC, indoors and out.', '14.00', null, null, 'gloss'],
                ['Heavy-duty vinyl · 18 oz', 'Thick blockout PVC that lasts outdoors.', '19.50', null, null, 'matte'],
                ['Mesh vinyl', 'Wind passes through. Made for fences.', '17.00', null, null, 'mesh'],
                ['Polyester fabric', 'Soft and glare-free, for indoor displays.', '24.00', null, 150, 'fabric'],
            ];
            foreach ($materials as $i => $m) {
                Db::run(
                    'INSERT INTO ' . Db::t('materials') . ' (name, description, rate_per_sqm, max_width_cm, max_height_cm, texture, is_active, sort_order, updated_at) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)',
                    [$m[0], $m[1], $m[2], $m[3], $m[4], $m[5], $i, $now]
                );
            }
        }
        if ((int) Db::value('SELECT COUNT(*) FROM ' . Db::t('finishings')) === 0) {
            $finishings = [
                ['Hemmed edges', 'Stitched on all four sides.', 'per_metre', '1.50', 'all', null, 'hem', 1, 1],
                ['Pole pockets', 'Sleeves at top and bottom.', 'per_metre', '3.00', 'top_bottom', null, 'pocket', 0, 1],
                // "I may add eyelets later": already here, switched off. Tick "Active" in the admin panel when you are ready.
                ['Eyelets', 'One at least every 50 cm.', 'per_piece', '0.40', 'all', 50, 'eyelet', 0, 0],
            ];
            foreach ($finishings as $i => $f) {
                Db::run(
                    'INSERT INTO ' . Db::t('finishings') . ' (name, description, charge_type, amount, edges, spacing_cm, style, is_default, is_active, sort_order, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                    [$f[0], $f[1], $f[2], $f[3], $f[4], $f[5], $f[6], $f[7], $f[8], $i, $now]
                );
            }
        }
    }
}
