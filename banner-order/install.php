<?php
declare(strict_types=1);

/**
 * One-time installer. Open it in a browser after uploading the folder:
 * it creates the tables, sample data, your admin login and config.php,
 * then locks itself (it refuses to run again while config.php exists).
 */

require __DIR__ . '/lib/bootstrap.php';

use Bnr\Auth;
use Bnr\Db;
use Bnr\Installer;
use function Bnr\e;

$installed = Bnr\is_installed();
$errors = [];
$done = false;
$manualConfig = null;
$in = [
    'driver' => 'mysql', 'host' => 'localhost', 'port' => '3306', 'name' => '', 'user' => '', 'pass' => '', 'prefix' => 'bnr_',
    'admin_user' => 'admin', 'admin_pass' => '', 'shop_name' => 'Custom Banners', 'notify_email' => '',
];

if (!$installed && ($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'POST') {
    foreach ($in as $key => $default) {
        $in[$key] = trim((string) ($_POST[$key] ?? $default));
    }
    $in['admin_pass'] = (string) ($_POST['admin_pass'] ?? '');
    $in['pass'] = (string) ($_POST['pass'] ?? '');

    if (!preg_match('/^[A-Za-z0-9_]{0,20}$/', $in['prefix'])) {
        $errors[] = 'The table prefix may only contain letters, numbers and underscores.';
    }
    if (!preg_match('/^[A-Za-z0-9_.@-]{3,60}$/', $in['admin_user'])) {
        $errors[] = 'Choose an admin username of 3 to 60 letters or numbers.';
    }
    if (strlen($in['admin_pass']) < 10) {
        $errors[] = 'Choose an admin password of at least 10 characters.';
    }
    if ($in['notify_email'] !== '' && !filter_var($in['notify_email'], FILTER_VALIDATE_EMAIL)) {
        $errors[] = 'The notification email does not look right.';
    }

    if ($in['driver'] === 'sqlite') {
        $db = ['driver' => 'sqlite', 'path' => BNR_ROOT . '/storage/banner.sqlite', 'prefix' => $in['prefix']];
    } else {
        $db = ['driver' => 'mysql', 'host' => $in['host'], 'port' => (int) $in['port'], 'name' => $in['name'], 'user' => $in['user'], 'pass' => $in['pass'], 'prefix' => $in['prefix']];
        if ($in['name'] === '' || $in['user'] === '') {
            $errors[] = 'Enter the database name and user from your hosting control panel.';
        }
    }

    if (!$errors) {
        try {
            Bnr\Uploads::protect();
            $pdo = Db::connect($db);
            Db::createSchema($pdo, $db['driver'], $db['prefix']);
            Db::boot($db, $pdo);
            Installer::seed();
            if (Db::value('SELECT id FROM ' . Db::t('admins') . ' WHERE username = ?', [$in['admin_user']]) === null) {
                Auth::createAdmin($in['admin_user'], $in['admin_pass']);
            }
            foreach (['shop_name' => $in['shop_name'] !== '' ? $in['shop_name'] : 'Custom Banners', 'notify_email' => $in['notify_email']] as $name => $value) {
                Db::run('DELETE FROM ' . Db::t('settings') . ' WHERE name = ?', [$name]);
                Db::run('INSERT INTO ' . Db::t('settings') . ' (name, value) VALUES (?, ?)', [$name, $value]);
            }
            $baseUrl = rtrim(str_replace('\\', '/', dirname((string) ($_SERVER['SCRIPT_NAME'] ?? '/'))), '/');
            $file = Installer::configFile($db, $baseUrl);
            if (@file_put_contents(BNR_ROOT . '/config.php', $file, LOCK_EX) === false) {
                $manualConfig = $file;
            }
            $done = true;
        } catch (\PDOException $ex) {
            $errors[] = 'The database did not accept those details: ' . $ex->getMessage();
        } catch (\Throwable $ex) {
            $errors[] = 'Setup stopped: ' . $ex->getMessage();
        }
    }
}
$checks = Installer::requirements();
?><!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Install · Banner ordering page</title>
<link rel="stylesheet" href="assets/bnr-admin.css?v=<?= e(Bnr\VERSION) ?>">
</head>
<body class="bnra-body bnra-auth">
<main class="bnra-authcard bnra-authcard--wide">
  <p class="bnra-eyebrow">Banner ordering page · setup</p>
<?php if ($installed): ?>
  <h1>Already installed</h1>
  <p class="bnra-muted">config.php exists, so the installer is locked. To start again, delete config.php (and the bnr_ tables if you want a clean slate). You can delete install.php now.</p>
  <p class="bnra-actions"><a class="bnra-btn bnra-btn--primary" href="admin/">Open the admin panel</a> <a class="bnra-btn" href="index.php">View the ordering page</a></p>
<?php elseif ($done): ?>
  <h1>All set</h1>
  <p class="bnra-muted">The tables, sample materials and your admin login have been created.</p>
  <?php if ($manualConfig !== null): ?>
    <div class="bnra-alert bnra-alert--warn">This folder is not writable, so config.php could not be saved. Create a file named <b>config.php</b> next to install.php with exactly this content:</div>
    <textarea class="bnra-code" rows="14" readonly><?= e($manualConfig) ?></textarea>
  <?php endif; ?>
  <ol class="bnra-steps">
    <li>Sign in to the admin panel and replace the sample materials and prices with your own.</li>
    <li>Delete <b>install.php</b> from the server.</li>
    <li>Link to the ordering page from your menu, or include <b>embed.php</b> inside one of your own pages.</li>
  </ol>
  <p class="bnra-actions"><a class="bnra-btn bnra-btn--primary" href="admin/">Open the admin panel</a> <a class="bnra-btn" href="index.php">View the ordering page</a></p>
<?php else: ?>
  <h1>Set up your banner ordering page</h1>
  <p class="bnra-muted">Takes about a minute. You need the database details from your hosting control panel.</p>
  <ul class="bnra-checks">
    <?php foreach ($checks as $label => $ok): ?>
      <li class="<?= $ok ? 'is-ok' : 'is-bad' ?>"><?= e($label) ?></li>
    <?php endforeach; ?>
  </ul>
  <?php foreach ($errors as $error): ?>
    <div class="bnra-alert bnra-alert--error"><?= e($error) ?></div>
  <?php endforeach; ?>
  <form method="post" class="bnra-form" autocomplete="off">
    <h2>1 · Database</h2>
    <div class="bnra-radio-row">
      <label><input type="radio" name="driver" value="mysql" <?= $in['driver'] !== 'sqlite' ? 'checked' : '' ?>> MySQL / MariaDB <span class="bnra-muted">(your live site)</span></label>
      <label><input type="radio" name="driver" value="sqlite" <?= $in['driver'] === 'sqlite' ? 'checked' : '' ?>> SQLite <span class="bnra-muted">(quick local trial, nothing to configure)</span></label>
    </div>
    <div class="bnra-grid2" data-mysql>
      <label class="bnra-field"><span>Host</span><input name="host" value="<?= e($in['host']) ?>"></label>
      <label class="bnra-field"><span>Port</span><input name="port" value="<?= e($in['port']) ?>" inputmode="numeric"></label>
      <label class="bnra-field"><span>Database name</span><input name="name" value="<?= e($in['name']) ?>"></label>
      <label class="bnra-field"><span>Database user</span><input name="user" value="<?= e($in['user']) ?>"></label>
      <label class="bnra-field"><span>Database password</span><input name="pass" type="password" value=""></label>
      <label class="bnra-field"><span>Table prefix</span><input name="prefix" value="<?= e($in['prefix']) ?>"></label>
    </div>
    <h2>2 · Your admin login</h2>
    <div class="bnra-grid2">
      <label class="bnra-field"><span>Username</span><input name="admin_user" value="<?= e($in['admin_user']) ?>" required></label>
      <label class="bnra-field"><span>Password <small>at least 10 characters</small></span><input name="admin_pass" type="password" minlength="10" required></label>
    </div>
    <h2>3 · Your shop</h2>
    <div class="bnra-grid2">
      <label class="bnra-field"><span>Shop name</span><input name="shop_name" value="<?= e($in['shop_name']) ?>"></label>
      <label class="bnra-field"><span>Send new orders to <small>optional</small></span><input name="notify_email" type="email" value="<?= e($in['notify_email']) ?>" placeholder="orders@yourshop.com"></label>
    </div>
    <p class="bnra-actions"><button class="bnra-btn bnra-btn--primary" type="submit">Install</button></p>
  </form>
  <script>
    (function () {
      var box = document.querySelector('[data-mysql]');
      function sync() { box.style.display = document.querySelector('input[name=driver]:checked').value === 'sqlite' ? 'none' : ''; }
      document.querySelectorAll('input[name=driver]').forEach(function (r) { r.addEventListener('change', sync); });
      sync();
    })();
  </script>
<?php endif; ?>
</main>
</body>
</html>
