<?php
declare(strict_types=1);

namespace Bnr;

/** Orders and their artwork files. Each order keeps a full snapshot of the quote, so later price edits never change it. */
final class Orders
{
    public const STATUSES = ['new', 'confirmed', 'in_production', 'completed', 'cancelled'];

    /** Short reference without look-alike characters, e.g. BN-7K4M2Q. */
    public static function newRef(): string
    {
        $alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        do {
            $ref = 'BN-';
            for ($i = 0; $i < 6; $i++) {
                $ref .= $alphabet[random_int(0, strlen($alphabet) - 1)];
            }
        } while (Db::value('SELECT id FROM ' . Db::t('orders') . ' WHERE order_ref = ?', [$ref]) !== null);
        return $ref;
    }

    /** Store the order and its files in one transaction. Returns the new order id. */
    public static function create(string $ref, array $clean, array $quote, array $files, string $currency): int
    {
        return (int) Db::transaction(static function () use ($ref, $clean, $quote, $files, $currency): int {
            $finishing = [];
            foreach ($quote['lines'] as $line) {
                if ($line['kind'] === 'finishing') {
                    $finishing[] = $line['name'];
                }
            }
            $row = [
                'order_ref' => $ref, 'status' => 'new',
                'customer_name' => $clean['name'], 'customer_email' => $clean['email'],
                'customer_phone' => $clean['phone'], 'customer_notes' => $clean['notes'],
                'width_mm' => $quote['width_mm'], 'height_mm' => $quote['height_mm'], 'unit' => $clean['unit'],
                'quantity' => $quote['quantity'],
                'material_id' => $quote['lines'][0]['id'], 'material_name' => $quote['lines'][0]['name'],
                'finishing_summary' => substr(implode(', ', $finishing), 0, 255),
                'artwork_mode' => $clean['artwork_mode'], 'artwork_notes' => $clean['artwork_notes'],
                'unit_cents' => $quote['unit_cents'], 'total_cents' => $quote['total_cents'], 'currency' => $currency,
                'quote_json' => json_encode($quote, JSON_UNESCAPED_UNICODE),
                'ip_address' => client_ip(), 'created_at' => Db::now(),
            ];
            $columns = array_keys($row);
            Db::run(
                'INSERT INTO ' . Db::t('orders') . ' (' . implode(', ', $columns) . ') VALUES (' . implode(', ', array_fill(0, count($columns), '?')) . ')',
                array_values($row)
            );
            $orderId = Db::lastId();
            foreach ($files as $f) {
                Db::run(
                    'INSERT INTO ' . Db::t('order_files') . ' (order_id, original_name, stored_name, mime, size_bytes, width_px, height_px, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                    [$orderId, $f['original_name'], $f['stored_name'], $f['mime'], $f['size_bytes'], $f['width_px'], $f['height_px'], Db::now()]
                );
            }
            return $orderId;
        });
    }

    /** Latest orders with their files, shaped for the admin panel. */
    public static function recent(int $limit = 200): array
    {
        $orders = Db::all('SELECT * FROM ' . Db::t('orders') . ' ORDER BY id DESC LIMIT ' . max(1, min(500, $limit)));
        if (!$orders) {
            return [];
        }
        $ids = array_map(static function (array $o): int {
            return (int) $o['id'];
        }, $orders);
        $filesByOrder = [];
        $marks = implode(', ', array_fill(0, count($ids), '?'));
        foreach (Db::all('SELECT * FROM ' . Db::t('order_files') . " WHERE order_id IN ($marks) ORDER BY id", $ids) as $f) {
            $filesByOrder[(int) $f['order_id']][] = [
                'id' => (int) $f['id'], 'name' => (string) $f['original_name'], 'size_bytes' => (int) $f['size_bytes'],
                'width_px' => $f['width_px'] === null ? null : (int) $f['width_px'],
                'height_px' => $f['height_px'] === null ? null : (int) $f['height_px'],
            ];
        }
        $out = [];
        foreach ($orders as $o) {
            $id = (int) $o['id'];
            $out[] = [
                'id' => $id, 'ref' => (string) $o['order_ref'], 'status' => (string) $o['status'],
                'created_at' => str_replace(' ', 'T', (string) $o['created_at']) . 'Z',
                'customer' => [
                    'name' => (string) $o['customer_name'], 'email' => (string) $o['customer_email'],
                    'phone' => (string) $o['customer_phone'], 'notes' => (string) $o['customer_notes'],
                ],
                'width_mm' => (int) $o['width_mm'], 'height_mm' => (int) $o['height_mm'], 'unit' => (string) $o['unit'],
                'quantity' => (int) $o['quantity'], 'material' => (string) $o['material_name'],
                'finishing' => (string) $o['finishing_summary'],
                'artwork_mode' => (string) $o['artwork_mode'], 'artwork_notes' => (string) $o['artwork_notes'],
                'unit_cents' => (int) $o['unit_cents'], 'total_cents' => (int) $o['total_cents'], 'currency' => (string) $o['currency'],
                'quote' => json_decode((string) $o['quote_json'], true),
                'files' => $filesByOrder[$id] ?? [],
            ];
        }
        return $out;
    }

    public static function setStatus(int $id, string $status): bool
    {
        if (!in_array($status, self::STATUSES, true)) {
            return false;
        }
        Db::run('UPDATE ' . Db::t('orders') . ' SET status = ? WHERE id = ?', [$status, $id]);
        return true;
    }

    public static function file(int $fileId): ?array
    {
        return Db::one('SELECT * FROM ' . Db::t('order_files') . ' WHERE id = ?', [$fileId]);
    }
}
