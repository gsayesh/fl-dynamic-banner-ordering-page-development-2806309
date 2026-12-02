<?php
declare(strict_types=1);

namespace Bnr;

use PDO;

/**
 * Thin PDO wrapper. Every query goes through prepared statements.
 * MySQL / MariaDB in production; SQLite is supported for a zero-setup local trial.
 */
final class Db
{
    private static ?PDO $pdo = null;
    private static ?array $cfg = null;

    /** Use an explicit connection instead of config.php (the installer does this before config.php exists). */
    public static function boot(array $db, ?PDO $pdo = null): void
    {
        self::$cfg = $db;
        self::$pdo = $pdo ?? self::connect($db);
    }

    private static function cfg(): array
    {
        return self::$cfg ?? (array) config('db', []);
    }

    public static function connect(array $db): PDO
    {
        $options = [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
        ];
        if (($db['driver'] ?? 'mysql') === 'sqlite') {
            $pdo = new PDO('sqlite:' . $db['path'], null, null, $options);
            $pdo->exec('PRAGMA foreign_keys = ON');
            return $pdo;
        }
        $dsn = sprintf(
            'mysql:host=%s;port=%d;dbname=%s;charset=utf8mb4',
            $db['host'] ?? 'localhost',
            (int) ($db['port'] ?? 3306),
            $db['name'] ?? ''
        );
        return new PDO($dsn, (string) ($db['user'] ?? ''), (string) ($db['pass'] ?? ''), $options);
    }

    public static function pdo(): PDO
    {
        if (self::$pdo === null) {
            self::$pdo = self::connect(self::cfg());
        }
        return self::$pdo;
    }

    public static function driver(): string
    {
        return (self::cfg()['driver'] ?? 'mysql') === 'sqlite' ? 'sqlite' : 'mysql';
    }

    /** Prefixed table name, e.g. t('orders') => bnr_orders. */
    public static function t(string $table): string
    {
        $prefix = (string) (self::cfg()['prefix'] ?? 'bnr_');
        if (!preg_match('/^[A-Za-z0-9_]*$/', $prefix)) {
            throw new \RuntimeException('Invalid table prefix in config.php');
        }
        return $prefix . $table;
    }

    public static function run(string $sql, array $params = []): \PDOStatement
    {
        $stmt = self::pdo()->prepare($sql);
        $stmt->execute($params);
        return $stmt;
    }

    public static function all(string $sql, array $params = []): array
    {
        return self::run($sql, $params)->fetchAll();
    }

    public static function one(string $sql, array $params = []): ?array
    {
        $row = self::run($sql, $params)->fetch();
        return $row === false ? null : $row;
    }

    public static function value(string $sql, array $params = [])
    {
        $value = self::run($sql, $params)->fetchColumn();
        return $value === false ? null : $value;
    }

    public static function lastId(): int
    {
        return (int) self::pdo()->lastInsertId();
    }

    /** All timestamps are stored in UTC. */
    public static function now(): string
    {
        return gmdate('Y-m-d H:i:s');
    }

    public static function transaction(callable $work)
    {
        $pdo = self::pdo();
        $pdo->beginTransaction();
        try {
            $result = $work();
            $pdo->commit();
            return $result;
        } catch (\Throwable $ex) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $ex;
        }
    }

    /** Create the tables from sql/schema.<driver>.sql. Safe to run twice (IF NOT EXISTS). */
    public static function createSchema(PDO $pdo, string $driver, string $prefix): void
    {
        $sql = (string) file_get_contents(BNR_ROOT . '/sql/schema.' . ($driver === 'sqlite' ? 'sqlite' : 'mysql') . '.sql');
        if ($prefix !== 'bnr_') {
            $sql = str_replace('bnr_', $prefix, $sql);
        }
        $sql = (string) preg_replace('/^\s*--.*$/m', '', $sql);
        foreach (explode(';', $sql) as $statement) {
            if (trim($statement) !== '') {
                $pdo->exec($statement);
            }
        }
    }
}
