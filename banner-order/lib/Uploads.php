<?php
declare(strict_types=1);

namespace Bnr;

/**
 * Artwork uploads. A file is accepted only if its extension is on the shop's list,
 * its real content matches that extension and it is within the size limit.
 * Files are stored under random names in a folder the web server never executes or lists.
 */
final class Uploads
{
    /** Extension => content types accepted for it (checked against the file's real bytes, not the browser's claim). */
    public const MIME = [
        'pdf' => ['application/pdf'],
        'ai' => ['application/pdf', 'application/postscript', 'application/illustrator'],
        'eps' => ['application/postscript', 'application/eps', 'image/x-eps', 'application/octet-stream'],
        'tif' => ['image/tiff'],
        'tiff' => ['image/tiff'],
        'jpg' => ['image/jpeg'],
        'jpeg' => ['image/jpeg'],
        'png' => ['image/png'],
        'psd' => ['image/vnd.adobe.photoshop', 'application/octet-stream'],
        'svg' => ['image/svg+xml', 'text/xml', 'application/xml'],
        'doc' => ['application/msword', 'application/x-ole-storage', 'application/cdfv2'],
        'docx' => ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/zip', 'application/octet-stream'],
        'txt' => ['text/plain'],
        'zip' => ['application/zip', 'application/x-zip-compressed'],
    ];

    /** "128M" => bytes */
    private static function iniBytes(string $value): int
    {
        $value = trim($value);
        $number = (int) $value;
        switch (strtolower(substr($value, -1))) {
            case 'g': return $number * 1073741824;
            case 'm': return $number * 1048576;
            case 'k': return $number * 1024;
            default: return $number;
        }
    }

    /** Largest upload this server accepts (php.ini), in MB. The admin panel shows it next to the shop's own limit. */
    public static function serverLimitMb(): int
    {
        $upload = self::iniBytes((string) ini_get('upload_max_filesize'));
        $post = self::iniBytes((string) ini_get('post_max_size'));
        $limit = $post > 0 ? min($upload, $post) : $upload;
        return (int) floor($limit / 1048576);
    }

    /** Normalise $_FILES[$field] (one file or many) into a simple list, skipping empty slots. */
    public static function collect(string $field): array
    {
        if (empty($_FILES[$field])) {
            return [];
        }
        $f = $_FILES[$field];
        $files = [];
        $names = (array) $f['name'];
        foreach ($names as $i => $name) {
            $error = (int) ((array) $f['error'])[$i];
            if ($error === UPLOAD_ERR_NO_FILE) {
                continue;
            }
            $files[] = [
                'name' => self::cleanName((string) $name),
                'tmp_name' => (string) ((array) $f['tmp_name'])[$i],
                'size' => (int) ((array) $f['size'])[$i],
                'error' => $error,
            ];
        }
        return $files;
    }

    public static function cleanName(string $name): string
    {
        $name = basename(str_replace('\\', '/', $name));
        $name = trim((string) preg_replace('/[\x00-\x1F\x7F<>:"|?*]/', '', $name));
        return $name === '' ? 'file' : substr($name, 0, 190);
    }

    public static function extension(string $name): string
    {
        return strtolower((string) pathinfo($name, PATHINFO_EXTENSION));
    }

    /** Returns null when the file is acceptable, otherwise a message for the customer. */
    public static function check(array $file, array $allowed, int $maxMb): ?string
    {
        $name = $file['name'];
        if ($file['error'] === UPLOAD_ERR_INI_SIZE || $file['error'] === UPLOAD_ERR_FORM_SIZE) {
            return "$name is larger than this server accepts (" . self::serverLimitMb() . ' MB).';
        }
        if ($file['error'] !== UPLOAD_ERR_OK || !is_uploaded_file($file['tmp_name'])) {
            return "$name did not upload completely. Please try again.";
        }
        $ext = self::extension($name);
        if ($ext === '' || !in_array($ext, $allowed, true) || !isset(self::MIME[$ext])) {
            return "$name: " . ($ext === '' ? 'this file type' : '.' . $ext) . ' is not accepted. Use ' . strtoupper(implode(', ', $allowed)) . '.';
        }
        if ($file['size'] > $maxMb * 1048576) {
            return "$name is " . number_format($file['size'] / 1048576, 1) . " MB. The limit is $maxMb MB per file.";
        }
        if ($file['size'] === 0) {
            return "$name is empty.";
        }
        if (class_exists('finfo')) {
            $mime = strtolower((string) (new \finfo(FILEINFO_MIME_TYPE))->file($file['tmp_name']));
            if (!in_array($mime, self::MIME[$ext], true)) {
                return "$name does not look like a real ." . $ext . ' file. Please export it again and re-upload.';
            }
        }
        return null;
    }

    /** Move an already checked upload into storage/uploads/<order ref>/ under a random name. */
    public static function store(array $file, string $orderRef): array
    {
        $dir = storage_path('uploads/' . $orderRef);
        self::protect();
        if (!is_dir($dir) && !mkdir($dir, 0755, true) && !is_dir($dir)) {
            throw new \RuntimeException('Upload folder is not writable: ' . $dir);
        }
        $ext = self::extension($file['name']);
        $stored = $orderRef . '/' . bin2hex(random_bytes(12)) . '.' . $ext;
        if (!move_uploaded_file($file['tmp_name'], storage_path('uploads/' . $stored))) {
            throw new \RuntimeException('Could not save the uploaded file.');
        }
        $path = storage_path('uploads/' . $stored);
        @chmod($path, 0644);
        $mime = class_exists('finfo') ? (string) (new \finfo(FILEINFO_MIME_TYPE))->file($path) : '';
        $size = in_array($ext, ['jpg', 'jpeg', 'png'], true) ? @getimagesize($path) : false;
        return [
            'original_name' => $file['name'], 'stored_name' => $stored, 'mime' => substr($mime, 0, 100),
            'size_bytes' => (int) filesize($path),
            'width_px' => $size ? (int) $size[0] : null, 'height_px' => $size ? (int) $size[1] : null,
        ];
    }

    /** Make sure the upload folder exists and can never be browsed or executed (Apache; see docs for nginx). */
    public static function protect(): void
    {
        $dir = storage_path('uploads');
        if (!is_dir($dir)) {
            @mkdir($dir, 0755, true);
        }
        $htaccess = storage_path('.htaccess');
        if (!is_file($htaccess)) {
            @file_put_contents($htaccess, "# Nothing in this folder is served directly. Artwork is downloaded through admin/download.php only.\n<IfModule mod_authz_core.c>\n  Require all denied\n</IfModule>\n<IfModule !mod_authz_core.c>\n  Deny from all\n</IfModule>\n");
        }
    }
}
