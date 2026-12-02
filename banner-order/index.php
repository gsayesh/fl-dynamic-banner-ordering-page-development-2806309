<?php
declare(strict_types=1);

/**
 * The ordering page. If config.php names your site's header.php and footer.php it is wrapped
 * in your own theme; otherwise it uses the small neutral shell below.
 */

require __DIR__ . '/lib/bootstrap.php';

if (!Bnr\is_installed()) {
    header('Location: install.php');
    exit;
}

$bnrTheme = (array) Bnr\config('theme', []);
$bnrHeader = isset($bnrTheme['header']) && is_string($bnrTheme['header']) && is_file($bnrTheme['header']) ? $bnrTheme['header'] : null;
$bnrFooter = isset($bnrTheme['footer']) && is_string($bnrTheme['footer']) && is_file($bnrTheme['footer']) ? $bnrTheme['footer'] : null;
$bnrSettings = Bnr\Store::settings();

if ($bnrHeader !== null) {
    include $bnrHeader;
} else {
    ?><!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title><?= Bnr\e($bnrSettings['page_title']) ?> · <?= Bnr\e($bnrSettings['shop_name']) ?></title>
<style>
  body { margin: 0; font-family: system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background: #f6f4ef; color: #15171c; }
  .bnr-shell-head { display: flex; align-items: center; height: 64px; padding: 0 clamp(16px, 4vw, 40px); background: #fff; border-bottom: 1px solid #e6e2d9; font-weight: 700; font-size: 18px; letter-spacing: -.01em; }
  .bnr-shell-main { max-width: 1240px; margin: 0 auto; padding: clamp(16px, 3vw, 32px) clamp(16px, 4vw, 40px) 72px; }
</style>
</head>
<body>
<header class="bnr-shell-head"><?= Bnr\e($bnrSettings['shop_name']) ?></header>
<main class="bnr-shell-main">
    <?php
}

include __DIR__ . '/embed.php';

if ($bnrFooter !== null) {
    include $bnrFooter;
} else {
    echo "\n</main>\n</body>\n</html>\n";
}
