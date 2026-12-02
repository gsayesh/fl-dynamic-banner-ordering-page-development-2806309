<?php
declare(strict_types=1);

/** Admin panel: sign-in screen, then the single-page editor (assets/bnr-admin.js talks to api.php). */

require dirname(__DIR__) . '/lib/bootstrap.php';

use Bnr\Auth;
use function Bnr\e;

if (!Bnr\is_installed()) {
    header('Location: ../install.php');
    exit;
}
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');
header('Cache-Control: no-store');
header('X-Content-Type-Options: nosniff');

if (isset($_GET['logout'])) {
    if (Auth::verifyCsrf($_GET['t'] ?? null)) {
        Auth::logout();
    }
    header('Location: index.php');
    exit;
}

$error = null;
if (!Auth::check() && ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
    $error = Auth::attempt(trim((string) ($_POST['username'] ?? '')), (string) ($_POST['password'] ?? ''));
    if ($error === null) {
        header('Location: index.php');
        exit;
    }
}
$signedIn = Auth::check();
$version = Bnr\VERSION;
?><!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Banner admin</title>
<link rel="stylesheet" href="../assets/bnr-admin.css?v=<?= e($version) ?>">
</head>
<?php if (!$signedIn): ?>
<body class="bnra-body bnra-auth">
<main class="bnra-authcard">
  <p class="bnra-eyebrow">Banner ordering page</p>
  <h1>Sign in</h1>
  <?php if ($error !== null): ?><div class="bnra-alert bnra-alert--error"><?= e($error) ?></div><?php endif; ?>
  <form method="post" class="bnra-form">
    <label class="bnra-field"><span>Username</span><input name="username" autocomplete="username" required autofocus></label>
    <label class="bnra-field"><span>Password</span><input name="password" type="password" autocomplete="current-password" required></label>
    <p class="bnra-actions"><button class="bnra-btn bnra-btn--primary bnra-btn--block" type="submit">Sign in</button></p>
  </form>
</main>
</body>
<?php else: ?>
<body class="bnra-body">
<div id="bnr-admin"></div>
<script src="../assets/bnr-pricing.js?v=<?= e($version) ?>"></script>
<script src="../assets/bnr-admin.js?v=<?= e($version) ?>"></script>
<script>
BannerAdmin.mount(document.getElementById('bnr-admin'), {
  adapter: BannerAdmin.httpAdapter({ api: 'api.php', download: 'download.php', csrf: <?= Bnr\json_script(Auth::csrf()) ?> }),
  user: <?= Bnr\json_script(Auth::username()) ?>,
  storeUrl: '../index.php',
  logoutUrl: 'index.php?logout=1&t=' + encodeURIComponent(<?= Bnr\json_script(Auth::csrf()) ?>)
});
</script>
</body>
<?php endif; ?>
</html>
