<?php
declare(strict_types=1);

/**
 * The banner configurator as a drop-in block.
 *
 * Put this line anywhere inside one of your own pages or templates:
 *
 *     <?php include '/full/path/to/banner-order/embed.php'; ?>
 *
 * It prints one <div> plus its stylesheet and scripts - no <html> or <body> - and inherits
 * the fonts of the page around it. Everything it shows comes from the admin panel.
 */

require_once __DIR__ . '/lib/bootstrap.php';

(static function (): void {
    $base = Bnr\base_url();
    $version = Bnr\VERSION;
    $options = [
        'config' => Bnr\Store::publicConfig(),
        'orderUrl' => $base . '/order.php',
        'token' => Bnr\Auth::formToken(),
    ];
    ?>
<link rel="stylesheet" href="<?= Bnr\e($base) ?>/assets/bnr-configurator.css?v=<?= Bnr\e($version) ?>">
<div id="bnr-app" class="bnr"><noscript>Please enable JavaScript to configure and price your banner.</noscript></div>
<script src="<?= Bnr\e($base) ?>/assets/bnr-pricing.js?v=<?= Bnr\e($version) ?>"></script>
<script src="<?= Bnr\e($base) ?>/assets/bnr-configurator.js?v=<?= Bnr\e($version) ?>"></script>
<script>
(function () {
  var options = <?= Bnr\json_script($options) ?>;
  BannerConfigurator.mount(document.getElementById('bnr-app'), {
    config: options.config,
    adapter: BannerConfigurator.httpAdapter({ url: options.orderUrl, token: options.token })
  });
})();
</script>
    <?php
})();
