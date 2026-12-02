<?php
declare(strict_types=1);

namespace Bnr;

/** Plain-text order emails through PHP's mail(). Swap send() for SMTP if your host needs it. */
final class Mailer
{
    public static function orderPlaced(string $ref, array $clean, array $quote, array $files): void
    {
        $s = Store::settings();
        $cur = ['symbol' => $s['currency_symbol'], 'position' => $s['currency_position']];
        $lines = [];
        $lines[] = 'Order ' . $ref;
        $lines[] = str_repeat('-', 40);
        $lines[] = sprintf('Size:      %s x %s cm (%s m2)', self::num($quote['width_mm'] / 10), self::num($quote['height_mm'] / 10), number_format($quote['area_mm2'] / 1000000, 2));
        foreach ($quote['lines'] as $line) {
            $lines[] = sprintf('%-10s %s  %s', $line['kind'] === 'material' ? 'Material:' : 'Finishing:', $line['name'], Pricing::money($line['cents'], $cur));
        }
        $lines[] = 'Per banner: ' . Pricing::money($quote['unit_cents'], $cur);
        $lines[] = 'Quantity:   ' . $quote['quantity'];
        if ($quote['min_adjust_cents'] > 0) {
            $lines[] = 'Minimum order adjustment: ' . Pricing::money($quote['min_adjust_cents'], $cur);
        }
        $lines[] = 'TOTAL:      ' . Pricing::money($quote['total_cents'], $cur) . ' ' . $s['currency_code'];
        $lines[] = '';
        $lines[] = 'Artwork:   ' . ($clean['artwork_mode'] === 'brief' ? 'Guidelines sent - design needed' : 'Finished artwork uploaded');
        foreach ($files as $f) {
            $lines[] = '  - ' . $f['original_name'] . ' (' . number_format($f['size_bytes'] / 1048576, 1) . ' MB)';
        }
        if ($clean['artwork_notes'] !== '') {
            $lines[] = 'Artwork notes: ' . $clean['artwork_notes'];
        }
        $lines[] = '';
        $lines[] = 'Customer:  ' . $clean['name'] . ' <' . $clean['email'] . '>' . ($clean['phone'] !== '' ? ', ' . $clean['phone'] : '');
        if ($clean['notes'] !== '') {
            $lines[] = 'Notes:     ' . $clean['notes'];
        }
        $summary = implode("\n", $lines);

        if ($s['notify_email'] !== '') {
            self::send($s['notify_email'], 'New banner order ' . $ref, $summary . "\n\nOpen the admin panel to download the artwork.", $clean['email']);
        }
        if ($s['customer_email_copy'] === '1') {
            $intro = 'Thank you, ' . $clean['name'] . ". We have received your order.\n" . $s['checkout_note'] . "\n\n";
            self::send($clean['email'], 'Your banner order ' . $ref . ' - ' . $s['shop_name'], $intro . $summary, $s['notify_email'] ?: null);
        }
    }

    private static function num(float $value): string
    {
        return rtrim(rtrim(number_format($value, 1, '.', ''), '0'), '.');
    }

    /** Never throws: an email problem must not lose an order. Failures are written to storage/logs/error.log. */
    private static function send(string $to, string $subject, string $body, ?string $replyTo): void
    {
        if (config('mail') === false || !filter_var($to, FILTER_VALIDATE_EMAIL)) {
            return;
        }
        $host = preg_replace('/[^a-z0-9.\-]/i', '', (string) ($_SERVER['SERVER_NAME'] ?? 'localhost'));
        $from = (string) config('mail_from', 'no-reply@' . ($host ?: 'localhost'));
        $headers = ['From: ' . $from, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8'];
        if ($replyTo !== null && filter_var($replyTo, FILTER_VALIDATE_EMAIL)) {
            $headers[] = 'Reply-To: ' . $replyTo;
        }
        $subject = trim((string) preg_replace('/[\r\n]+/', ' ', $subject));
        try {
            if (!@mail($to, $subject, $body, implode("\r\n", $headers))) {
                log_error('mail() could not send "' . $subject . '" to ' . $to);
            }
        } catch (\Throwable $ex) {
            log_error('mail() failed: ' . $ex->getMessage());
        }
    }
}
