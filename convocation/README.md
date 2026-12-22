# FCUB First Convocation – website with secure registration

Graduates create an account, complete their profile, upload a photo (max 1 MB), pay by bKash / Nagad / Rocket
and submit. Staff verify payments in a staff panel. The site is bilingual (বাংলা / English).

* **Front end:** plain HTML/CSS/JS in `public/`
* **Back end:** PHP 8.1+ (no framework, no extra packages) + SQLite
* Needs PHP extensions `pdo_sqlite`, `gd`, `mbstring`, `fileinfo`, `sodium` or `argon2` (all standard on cPanel hosts), and **HTTPS**.

## 1. Folder layout on the server

```
(home folder)
├── app/            ← server code          (NOT inside the web folder)
├── bin/            ← command-line tools
├── storage/        ← database + uploaded photos (created automatically, NOT public)
├── config.php      ← settings
└── public_html/    ← contents of the "public" folder go here
    ├── index.html, style.css, app.js, config.js, registration/, admin/, api/, qr/, .htaccess
    ├── logo.png        ← add your logo
    └── building.mp4    ← add the hero video
```
If the website folder is a sub-folder (e.g. `public_html/convocation`), keep `app/`, `bin/`, `storage/` and `config.php`
one level above `public_html` – the code finds `app/` at either depth.

## 2. Settings (`config.php`)
* `site_url` – the real address, used in password-reset e-mails.
* `payment_methods` – put the three numbers; put the QR images in `public/qr/` as `bkash.png`, `nagad.png`, `rocket.png`.
* `fee_graduate`, `fee_guest` – amounts. The server always recalculates the total; the browser cannot change it.
* `registration_open` – set to `true` when you are ready. While `false`, accounts and submissions are refused.
* `mail.from` – a real address on your domain (so reset / confirmation e-mails are not marked as spam).
* `trust_proxy` – leave `false` unless the site sits behind a CDN/proxy (Cloudflare etc.).
Keep a private copy of changes in `config.local.php` (same format, only the keys you change) if you prefer.
The countdown date is set in `public/config.js`.

## 3. First-time setup (run in the hosting "Terminal" or over SSH, from the folder that has `bin/`)
```
php bin/admin.php create-admin "Office Staff" staff@fcub.edu.bd 01XXXXXXXXX     # asks for a 12+ character password
php bin/admin.php import-graduates graduates.csv                               # optional, strongly recommended
```
`graduates.csv` columns: `roll,name,session,department`. Once imported, **only roll numbers on the list can create an
account**, and session/department are pre-filled for them. Set `graduate_name_match` to `true` in `config.php` if the typed
name must also match the list.
Staff sign in at `/admin/`. Other commands: `set-password <e-mail>`, `stats`.

## 4. Web server
**Apache / cPanel:** `public/.htaccess` is already included (API routing + security headers).

**nginx + PHP-FPM:**
```
root /path/to/public;  index index.html;
location ^~ /api/ { include fastcgi_params; fastcgi_param SCRIPT_FILENAME $document_root/api/index.php; fastcgi_pass unix:/run/php/php-fpm.sock; }
location ~ /\. { deny all; }
add_header Content-Security-Policy "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'" always;
add_header X-Content-Type-Options nosniff always; add_header X-Frame-Options DENY always;
add_header Strict-Transport-Security "max-age=31536000" always;
```
The API refuses to work over plain HTTP (except in `dev` mode).

## 5. What protects the data
* Passwords: Argon2id hashes, never stored or logged in clear text; common/weak passwords refused.
* Sign-in: generic error messages, per-account and per-IP attempt limits (8 per 15 min per account), same limits for unknown accounts.
* Sessions: random 256-bit token in an `HttpOnly`, `SameSite=Strict`, `Secure` cookie; only its hash is stored. Graduates 7 days (24 h idle); staff 8 h (2 h idle).
* Forged requests: every change needs a per-session CSRF token plus same-origin checks; the API accepts JSON only.
* Password reset: single-use link valid 1 hour, token stored hashed, ends all sessions. The link never reveals whether an account exists.
* Photos: max 1 MB, type checked by content, **re-encoded** to a clean JPEG, stored outside the web folder under a random name and only served to the owner or staff.
* SQL: prepared statements only. Pages build text with `textContent` (no HTML injection). CSV export neutralises spreadsheet formulas.
* Staff actions (login, confirm/reject, export) are written to the `audit` table.
* Duplicate roll / mobile / e-mail / transaction ID are refused.

## 6. Known limits (please read)
* E-mail and mobile numbers are **not verified** at sign-up (the graduates list is what stops outsiders). Payments are verified by staff by hand.
* Staff sign in with a password only (no two-factor). Use long, unique passwords and only create accounts for people who need them.
* **Back up the `storage/` folder regularly** (it holds the database and photos).
* Review `storage/logs/error.log` now and then.

## 7. Testing on your own computer
```
FCUB_DEV=1 FCUB_STORAGE=/tmp/fcub FCUB_MAIL_MODE=log FCUB_REG_OPEN=1 php -S localhost:8000 -t public bin/dev-router.php
```
Then open http://localhost:8000/registration/ . Never use `FCUB_DEV` on the real site.
