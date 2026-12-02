# Custom banner ordering page (PHP + MySQL)

A drop-in ordering page for custom banners: the customer enters any width and height inside your limits, picks a material and finishing, uploads artwork (or sends guidelines) and sees the price change as they type. Every number comes from an admin panel, so you never touch code to change a rate, a limit or a finishing charge.

**Try it in the browser:** [`index.html`](index.html) is the order page and [`admin.html`](admin.html) is the admin panel. Both run the real front-end with sample data stored in your browser. Change a rate in the admin, save, and the order page re-prices.

![Order page](assets/screenshots/order-page.png)

| Admin panel: materials and rates with live price check | On a phone |
|---|---|
| ![Admin panel](assets/screenshots/admin-materials.png) | ![Mobile](assets/screenshots/mobile-configure.png) |

## What the brief asked for, and where it is

| Brief | In this build |
|---|---|
| Any width and height within limits I define | Size step with cm / m / in / ft. Limits are set in **Admin → Size limits**; each material can also have its own maximum. |
| Material from a list I maintain | **Admin → Materials & rates**: add, rename, reorder, switch off, price per m². |
| Hemmed edges or pole pockets now, eyelets later | **Admin → Finishing options**. Eyelets are already in the table, switched off. Tick *Active* when you want them: no code. |
| Upload finished artwork or artwork guidelines | Artwork step with two modes: *I have finished artwork* / *Send guidelines instead*. |
| Price per m² by material plus finishing surcharges, calculated at checkout | One pricing engine in two places: JavaScript for the instant price, PHP for the price that is stored. The server recalculates every order from the current tables. |
| Admin panel for price tables, size limits, finishing charges | Six screens: Orders, Materials & rates, Finishing options, Size limits, Artwork rules, Store settings. A live *Price check* shows what customers will pay before you save. |
| Stop orders outside the limits, flag bad uploads | Checked in the browser as the customer types and again on the server: size, quantity, material, file format, real file content, file size. |
| Deployment instructions and hand-off | [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) and [`docs/HANDOFF.md`](docs/HANDOFF.md). The installer sets everything up from one form. |
| Lightweight and responsive | No framework, no build step, no jQuery. About 18 KB of JavaScript and 5 KB of CSS after gzip. The layout responds to the width of its container, so it also fits a narrow content column. |

## How the price is built

```
material    = width x height (m2) x material rate per m2
finishing   = flat fee | area x rate | edge length (m) x rate | pieces x rate
per banner  = material + every selected finishing option
total       = per banner x quantity      (raised to your minimum order value if lower)
```

Example: 300 x 100 cm in standard vinyl at $14.00/m2 = $42.00. Hemmed edges on all four sides: 8.00 m x $1.50 = $12.00. Pole pockets top and bottom: 6.00 m x $3.00 = $18.00. Per banner $72.00; two banners $144.00.

All sums are done in whole millimetres and whole cents, so the browser and the server always agree to the cent.

## Try the PHP build locally in one minute

Needs PHP 8.0 or newer. No database server required for a trial.

```
cd banner-order
php -S localhost:8080
```

Open <http://localhost:8080/install.php>, choose **SQLite (quick local trial)**, pick an admin password, and you are in. For your live site choose **MySQL / MariaDB** instead: see [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Folder map

```
banner-order/            upload this folder to your site
  index.php              the ordering page (wrapped in your header and footer if you name them in config.php)
  embed.php              the same configurator as a block you can include inside any existing page
  order.php              receives the order: validates, re-prices, stores files, saves, emails
  quote.php              read-only price check as JSON (for your own cart code)
  install.php            one-time installer: tables, sample data, admin login, config.php
  hooks.sample.php       optional hand-off to your own cart or payment page
  admin/                 sign-in, admin panel, JSON API, artwork download
  assets/                bnr-pricing.js, bnr-configurator.js/.css, bnr-admin.js/.css
  lib/                   Pricing, Store, Validator, Uploads, Orders, Auth, Mailer, Db
  sql/                   schema.mysql.sql (also importable by hand in phpMyAdmin), schema.sqlite.sql
  storage/               uploads and logs, blocked from direct web access
  tests/                 pricing parity test (PHP against JavaScript)
index.html, admin.html   browser demo of the same front-end with sample data
demo/                    demo data layer and sample artwork (not needed on your server)
docs/                    DEPLOYMENT.md, HANDOFF.md
```

## What was tested

Run on PHP 8.3 and PHP 8.0 against MariaDB 10.11, and on PHP 8.0 against SQLite:

- **Pricing parity:** 20,000 random banners priced by PHP and by JavaScript, identical to the cent. Run it yourself with `sh banner-order/tests/run.sh`.
- **Server checks (40):** valid order, size below and above the limits, per-material limit, wrong file type, a renamed file whose content is not what its extension says, file too large, too many files, missing artwork, bad email, a tampered price, an expired form token, a switched-off option, minimum order, admin login and CSRF, every admin save and its validation.
- **Browser run (23):** configure, switch units, hit a limit, upload, check out, find the order in the admin with its artwork, change a rate and see the order page use it, switch eyelets on and see 16 eyelets priced and drawn, mobile layout at 390 px without sideways scrolling.

## Security in short

Prepared statements for every query. Passwords stored with `password_hash`. Admin sessions with CSRF tokens and login throttling. Order form protected by a signed token and a honeypot field. Uploads are accepted by extension **and** real content, stored under random names in a folder that is never served or executed, and downloaded only by a signed-in admin. All output is escaped.

## Good to know

- **Payment** is not taken on the page. Orders are saved and emailed; `hooks.sample.php` shows how to pass the saved order to your existing cart or a payment link. Tell me which gateway you use and I will wire it in.
- **Your theme:** the configurator inherits your site's fonts and takes its accent colour from the admin panel. Final fitting into your header and footer is done on your site after award; I need the site address and file access for that.
- **Sample data:** the four materials, the prices and the limits are examples. Replace them in the admin panel.
- Requirements: PHP 8.0+, MySQL 5.7+ or MariaDB 10.3+, the `pdo_mysql` and `fileinfo` extensions (standard on shared hosting).
