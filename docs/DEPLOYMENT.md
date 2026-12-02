# Deployment guide

About ten minutes on ordinary shared hosting (cPanel, Plesk and similar). You need: FTP or File Manager access, and permission to create a MySQL database.

## 1. Create a database

In your hosting control panel open **MySQL Databases** and:

1. Create a database, for example `yoursite_banners`. An existing database is fine too: every table of this app starts with `bnr_`, so nothing collides.
2. Create a database user with a strong password.
3. Add the user to the database with **All privileges**.

Keep the database name, user and password at hand.

## 2. Upload the folder

Upload the whole `banner-order` folder into your web root (usually `public_html`). The page will then live at `https://yoursite.com/banner-order/`. You may rename the folder, for example to `custom-banners`.

## 3. Run the installer

Open `https://yoursite.com/banner-order/install.php` and fill in the one form:

- **Database:** MySQL / MariaDB, host (almost always `localhost`), database name, user, password.
- **Your admin login:** a username and a password of at least 10 characters.
- **Your shop:** shop name and the email address that should receive new orders.

Press **Install**. It creates the tables, loads sample materials and writes `config.php`.

The checklist at the top of the installer tells you if something is missing on the server. The usual one is "folder is not writable": set the `banner-order` and `banner-order/storage` folders to permission 755 (or 775) in File Manager and reload.

Prefer to create the tables by hand? Import `sql/schema.mysql.sql` in phpMyAdmin first; the installer will then only add the sample rows and your login.

## 4. Lock it down

1. **Delete `install.php`.** It refuses to run again while `config.php` exists, but there is no reason to keep it.
2. Open `https://yoursite.com/banner-order/storage/` in a browser. You must get "403 Forbidden". On Apache this is automatic (`.htaccess`). On **nginx** add this to the site configuration:

   ```nginx
   location ~ ^/banner-order/(storage|lib|sql|tests)/ { deny all; }
   ```

3. Best practice, optional: move uploads outside the web root. Create a folder next to `public_html`, then add one line to `config.php`:

   ```php
   'storage' => '/home/youraccount/banner-storage',
   ```

## 5. Put it in your theme

Pick whichever suits your site.

**A. Wrap the page in your own header and footer.** If your site has `header.php` and `footer.php` files, name them in `config.php`:

```php
'theme' => [
    'header' => '/home/youraccount/public_html/includes/header.php',
    'footer' => '/home/youraccount/public_html/includes/footer.php',
],
```

`banner-order/index.php` then prints your header, the configurator, your footer.

**B. Drop the configurator into an existing page.** Add one line where it should appear:

```php
<?php include $_SERVER['DOCUMENT_ROOT'] . '/banner-order/embed.php'; ?>
```

**C. Not a PHP page (a site builder, a static page)?** Use an iframe:

```html
<iframe src="/banner-order/" title="Custom banner" style="width:100%;min-height:1400px;border:0"></iframe>
```

**Matching your look.** The configurator inherits the fonts of the page around it. Set your accent colour in **Admin → Store settings**. For deeper changes add a few lines to your own stylesheet:

```css
.bnr { --bnr-accent: #e4002b; --bnr-radius: 6px; --bnr-font-display: "Your Heading Font"; }
```

The full list of variables is at the top of `assets/bnr-configurator.css`.

## 6. Upload size

The admin panel lets you set the largest artwork file. PHP has its own ceiling, shown next to that field in **Admin → Artwork rules**. To raise it, set these in the PHP settings of your control panel (MultiPHP INI Editor in cPanel):

```
upload_max_filesize = 128M
post_max_size = 140M
max_execution_time = 300
```

## 7. Email

New orders are emailed with PHP's `mail()` to the address in **Admin → Store settings**; the customer gets a copy if that box is ticked. Mail from shared hosting sometimes lands in spam. If so, add this line to `config.php` with an address on your own domain:

```php
'mail_from' => 'orders@yoursite.com',
```

Every order is also in **Admin → Orders**, whatever happens to the email. To switch emails off: `'mail' => false`.

## 8. Connect your checkout (optional)

Out of the box the customer gets a confirmation and you get the order: no payment on the page. To send the customer on to your existing cart or a payment link, copy `hooks.sample.php` to `hooks.php` and return a URL from `bnr_after_order()`. The order has already been validated, priced by the server and saved at that point. `quote.php` returns the server-side price as JSON if your cart wants to double-check an amount.

## 9. Backups and moving

- **Data:** the `bnr_` tables and the `storage/uploads` folder.
- **Moving to another server:** copy the folder and the tables, then edit the `db` block and `base_url` in `config.php`.
- **Reinstalling:** delete `config.php` and open `install.php` again. Existing tables and orders are kept.

## 10. If something looks wrong

| You see | Cause and fix |
|---|---|
| Blank page or "Something went wrong" | Open `storage/logs/error.log`. For details on screen, set `'debug' => true` in `config.php` for a moment. |
| "The database did not accept those details" | Wrong host, name, user or password, or the user was not added to the database. |
| Styles are missing when embedded | `base_url` in `config.php` must be the web path of the folder, for example `/banner-order`. |
| "larger than this server accepts" on upload | Raise the PHP limits in step 6. |
| Signed out of the admin right away | The site must be reached consistently on `https://`; mixed http and https drops the session cookie. |
