<?php
declare(strict_types=1);

namespace Bnr;

/** Server-side validation of an order. The browser checks the same rules, but only this copy counts. */
final class Validator
{
    /** Digits only => int, anything else => null. */
    public static function int($value): ?int
    {
        return (is_string($value) || is_int($value)) && preg_match('/^\d{1,9}$/', (string) $value) ? (int) $value : null;
    }

    private static function text($value, int $max): string
    {
        $s = trim((string) preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/', '', is_scalar($value) ? (string) $value : ''));
        return function_exists('mb_substr') ? mb_substr($s, 0, $max) : substr($s, 0, $max);
    }

    private static function cm(int $mm): string
    {
        return rtrim(rtrim(number_format($mm / 10, 1, '.', ''), '0'), '.') . ' cm';
    }

    /** Turn an engine error code into a sentence for the customer. */
    public static function message(string $field, array $e): string
    {
        switch ($e['code']) {
            case 'not_a_number': return "Enter the $field as a number.";
            case 'too_small': return ucfirst($field) . ' must be at least ' . self::cm($e['min']) . '.';
            case 'too_large':
                return !empty($e['material_limit'])
                    ? 'This material is available up to ' . self::cm($e['max']) . " in $field."
                    : ucfirst($field) . ' can be at most ' . self::cm($e['max']) . '.';
            case 'quantity': return 'Quantity must be between 1 and ' . $e['max'] . '.';
            case 'material_missing': return 'Please choose a material.';
            default: return 'A finishing option is no longer available. Please review your selection.';
        }
    }

    /**
     * Clean and check the order form.
     * Returns ['sel' => engine selection, 'clean' => safe values, 'errors' => [field => message]].
     */
    public static function order(array $post, array $cfg, int $fileCount): array
    {
        $ids = [];
        foreach ((array) ($post['finishing_ids'] ?? []) as $id) {
            $id = self::int($id);
            if ($id !== null && !in_array($id, $ids, true)) {
                $ids[] = $id;
            }
        }
        $sel = [
            'width_mm' => self::int($post['width_mm'] ?? null),
            'height_mm' => self::int($post['height_mm'] ?? null),
            'quantity' => self::int($post['quantity'] ?? null),
            'material_id' => self::int($post['material_id'] ?? null),
            'finishing_ids' => $ids,
        ];
        $errors = [];
        foreach (Pricing::check($cfg, $sel) as $field => $e) {
            $errors[$field] = self::message($field, $e);
        }

        $clean = [
            'unit' => in_array($post['unit'] ?? '', Store::UNITS, true) ? (string) $post['unit'] : 'cm',
            'artwork_mode' => ($post['artwork_mode'] ?? '') === 'brief' ? 'brief' : 'file',
            'artwork_notes' => self::text($post['artwork_notes'] ?? '', 2000),
            'name' => self::text($post['customer_name'] ?? '', 120),
            'email' => self::text($post['customer_email'] ?? '', 190),
            'phone' => self::text($post['customer_phone'] ?? '', 40),
            'notes' => self::text($post['customer_notes'] ?? '', 1000),
        ];
        if ($clean['name'] === '') {
            $errors['customer_name'] = 'Please enter your name.';
        }
        if (!filter_var($clean['email'], FILTER_VALIDATE_EMAIL)) {
            $errors['customer_email'] = 'Please enter a valid email address so we can confirm your order.';
        }
        if ($clean['artwork_mode'] === 'file' && $fileCount === 0) {
            $errors['artwork'] = 'Attach your artwork, or switch to "Send guidelines" and tell us what you need.';
        }
        if ($clean['artwork_mode'] === 'brief' && $fileCount === 0 && $clean['artwork_notes'] === '') {
            $errors['artwork'] = 'Describe what you need or attach a reference file.';
        }
        if ($fileCount > $cfg['artwork']['max_files']) {
            $errors['artwork'] = 'You can attach up to ' . $cfg['artwork']['max_files'] . ' files per order.';
        }
        return ['sel' => $sel, 'clean' => $clean, 'errors' => $errors];
    }
}
