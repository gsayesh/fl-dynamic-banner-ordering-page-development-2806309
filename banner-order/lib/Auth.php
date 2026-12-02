<?php
declare(strict_types=1);

namespace Bnr;

/** Admin login (sessions, hashed passwords, CSRF, login throttling) and the signed token of the public order form. */
final class Auth
{
    private const MAX_ATTEMPTS = 8;       // failed logins per IP address ...
    private const WINDOW_MINUTES = 15;    // ... inside this window

    public static function start(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }
        $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || ($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
        session_name('bnr_admin');
        session_set_cookie_params(['lifetime' => 0, 'path' => '/', 'secure' => $https, 'httponly' => true, 'samesite' => 'Lax']);
        session_start();
    }

    public static function check(): bool
    {
        self::start();
        return !empty($_SESSION['bnr_admin_id']);
    }

    public static function username(): string
    {
        return (string) ($_SESSION['bnr_admin_name'] ?? '');
    }

    /** Returns null on success, otherwise the message to show on the login form. */
    public static function attempt(string $username, string $password): ?string
    {
        self::start();
        $attempts = Db::t('login_attempts');
        $ip = client_ip();
        Db::run("DELETE FROM $attempts WHERE attempted_at < ?", [gmdate('Y-m-d H:i:s', time() - 86400)]);
        $since = gmdate('Y-m-d H:i:s', time() - self::WINDOW_MINUTES * 60);
        $recent = (int) Db::value("SELECT COUNT(*) FROM $attempts WHERE ip_address = ? AND attempted_at >= ?", [$ip, $since]);
        if ($recent >= self::MAX_ATTEMPTS) {
            return 'Too many attempts. Please wait ' . self::WINDOW_MINUTES . ' minutes and try again.';
        }
        $admin = Db::one('SELECT * FROM ' . Db::t('admins') . ' WHERE username = ?', [$username]);
        if ($admin === null || !password_verify($password, (string) $admin['password_hash'])) {
            Db::run("INSERT INTO $attempts (ip_address, attempted_at) VALUES (?, ?)", [$ip, Db::now()]);
            return 'That username and password do not match.';
        }
        session_regenerate_id(true);
        $_SESSION['bnr_admin_id'] = (int) $admin['id'];
        $_SESSION['bnr_admin_name'] = (string) $admin['username'];
        $_SESSION['bnr_csrf'] = bin2hex(random_bytes(32));
        Db::run('UPDATE ' . Db::t('admins') . ' SET last_login_at = ? WHERE id = ?', [Db::now(), (int) $admin['id']]);
        return null;
    }

    public static function logout(): void
    {
        self::start();
        $_SESSION = [];
        if (ini_get('session.use_cookies')) {
            $p = session_get_cookie_params();
            setcookie(session_name(), '', ['expires' => time() - 3600, 'path' => $p['path'], 'secure' => $p['secure'], 'httponly' => true, 'samesite' => 'Lax']);
        }
        session_destroy();
    }

    public static function csrf(): string
    {
        self::start();
        if (empty($_SESSION['bnr_csrf'])) {
            $_SESSION['bnr_csrf'] = bin2hex(random_bytes(32));
        }
        return (string) $_SESSION['bnr_csrf'];
    }

    public static function verifyCsrf(?string $token): bool
    {
        self::start();
        return is_string($token) && !empty($_SESSION['bnr_csrf']) && hash_equals((string) $_SESSION['bnr_csrf'], $token);
    }

    /** Returns null on success, otherwise a message. */
    public static function changePassword(string $current, string $new): ?string
    {
        $admin = Db::one('SELECT * FROM ' . Db::t('admins') . ' WHERE id = ?', [(int) ($_SESSION['bnr_admin_id'] ?? 0)]);
        if ($admin === null || !password_verify($current, (string) $admin['password_hash'])) {
            return 'Your current password is not correct.';
        }
        if (strlen($new) < 10) {
            return 'Use at least 10 characters for the new password.';
        }
        Db::run('UPDATE ' . Db::t('admins') . ' SET password_hash = ? WHERE id = ?', [password_hash($new, PASSWORD_DEFAULT), (int) $admin['id']]);
        return null;
    }

    public static function createAdmin(string $username, string $password): void
    {
        Db::run(
            'INSERT INTO ' . Db::t('admins') . ' (username, password_hash, created_at) VALUES (?, ?, ?)',
            [$username, password_hash($password, PASSWORD_DEFAULT), Db::now()]
        );
    }

    /**
     * Token for the public order form. Stateless (no session or cookie for shoppers): a timestamp signed
     * with the secret from config.php, valid for 24 hours. Stops other sites posting orders blindly.
     */
    public static function formToken(): string
    {
        $time = (string) time();
        return $time . '.' . hash_hmac('sha256', 'order-form|' . $time, (string) config('secret', ''));
    }

    public static function verifyFormToken($token): bool
    {
        if (!is_string($token) || strpos($token, '.') === false) {
            return false;
        }
        [$time, $signature] = explode('.', $token, 2);
        if (!ctype_digit($time) || abs(time() - (int) $time) > 86400) {
            return false;
        }
        return hash_equals(hash_hmac('sha256', 'order-form|' . $time, (string) config('secret', '')), $signature);
    }
}
