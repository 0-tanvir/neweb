<?php
declare(strict_types=1);

/* ---------- errors ---------- */
final class HttpError extends Exception {
    public function __construct(public int $status, public string $error, public array $extra = []) {
        parent::__construct($error);
    }
}
function fail(int $status, string $error, array $extra = []): never {
    throw new HttpError($status, $error, $extra);
}

/* ---------- config ---------- */
function cfg(string $key): mixed {
    static $c = null;
    if ($c === null) {
        $c = require __DIR__ . '/../config.php';
        $local = __DIR__ . '/../config.local.php';
        if (is_file($local)) $c = array_replace($c, require $local);
        // environment overrides (used by automated tests)
        if (($v = getenv('FCUB_STORAGE')) !== false) $c['storage'] = $v;
        if (($v = getenv('FCUB_MAIL_MODE')) !== false) $c['mail']['mode'] = $v;
        if (($v = getenv('FCUB_REG_OPEN')) !== false) $c['registration_open'] = ($v === '1');
        if (getenv('FCUB_DEV') === '1') $c['dev'] = true;
    }
    return $c[$key];
}

/* ---------- request helpers ---------- */
function is_https(): bool {
    if (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') return true;
    return cfg('trust_proxy') && (($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https');
}
function client_ip(): string {
    if (cfg('trust_proxy') && !empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
        $parts = array_reverse(array_map('trim', explode(',', $_SERVER['HTTP_X_FORWARDED_FOR'])));
        foreach ($parts as $p) if (filter_var($p, FILTER_VALIDATE_IP)) return $p;
    }
    return $_SERVER['REMOTE_ADDR'] ?? '0.0.0.0';
}
function body_json(): array {
    $ct = strtolower($_SERVER['CONTENT_TYPE'] ?? '');
    if (!str_starts_with($ct, 'application/json')) fail(415, 'bad_content_type');
    $len = (int)($_SERVER['CONTENT_LENGTH'] ?? 0);
    if ($len > 16384) fail(413, 'too_large');
    $raw = file_get_contents('php://input', false, null, 0, 16385);
    if ($raw === false || strlen($raw) > 16384) fail(413, 'too_large');
    $d = json_decode($raw, true);
    if (!is_array($d) || array_is_list($d) && $d !== []) fail(400, 'bad_json');
    return $d;
}
/** Reject cross-site requests that change data. */
function check_origin(): void {
    if (in_array($_SERVER['REQUEST_METHOD'], ['GET', 'HEAD'], true)) return;
    $sfs = $_SERVER['HTTP_SEC_FETCH_SITE'] ?? null;
    if ($sfs !== null && !in_array($sfs, ['same-origin', 'none'], true)) fail(403, 'forbidden');
    $o = $_SERVER['HTTP_ORIGIN'] ?? null;
    if ($o !== null) {
        $p = parse_url($o);
        $oh = strtolower(($p['host'] ?? '') . (isset($p['port']) ? ':' . $p['port'] : ''));
        if ($oh === '' || $oh !== strtolower($_SERVER['HTTP_HOST'] ?? '')) fail(403, 'forbidden');
    }
}

/* ---------- database ---------- */
function db(): PDO {
    static $pdo = null;
    if ($pdo) return $pdo;
    $dir = rtrim((string)cfg('storage'), '/');
    foreach ([$dir, "$dir/photos", "$dir/logs"] as $d) if (!is_dir($d)) mkdir($d, 0750, true);
    if (!is_file("$dir/.htaccess")) @file_put_contents("$dir/.htaccess", "Require all denied\nDeny from all\n");
    $file = "$dir/app.sqlite";
    $isNew = !is_file($file);
    $pdo = new PDO('sqlite:' . $file, null, null, [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    $pdo->exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=8000; PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;');
    migrate($pdo);
    if ($isNew) @chmod($file, 0640);
    return $pdo;
}
function migrate(PDO $db): void {
    $db->exec("
    CREATE TABLE IF NOT EXISTS users(
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      role TEXT NOT NULL DEFAULT 'graduate',
      name TEXT NOT NULL,
      roll TEXT UNIQUE COLLATE NOCASE,
      mobile TEXT NOT NULL UNIQUE,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      pass_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS sessions(
      id_hash TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      csrf TEXT NOT NULL, created_at INTEGER NOT NULL, last_seen INTEGER NOT NULL,
      expires_at INTEGER NOT NULL, ip TEXT, ua TEXT);
    CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
    CREATE TABLE IF NOT EXISTS resets(
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL, expires_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS registrations(
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      batch INTEGER, department TEXT, session TEXT, gown TEXT, workplace TEXT,
      guests INTEGER NOT NULL DEFAULT 0, guest1 TEXT, guest2 TEXT, photo TEXT,
      pay_method TEXT, pay_from TEXT, txn TEXT COLLATE NOCASE UNIQUE,
      total INTEGER, status TEXT NOT NULL DEFAULT 'draft', ref TEXT UNIQUE, admin_note TEXT,
      submitted_at INTEGER, reviewed_at INTEGER, reviewed_by INTEGER,
      updated_at INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS graduates(
      roll TEXT PRIMARY KEY COLLATE NOCASE, name TEXT, session TEXT, department TEXT);
    CREATE TABLE IF NOT EXISTS rate(
      k TEXT NOT NULL, bucket INTEGER NOT NULL, n INTEGER NOT NULL, exp INTEGER NOT NULL,
      PRIMARY KEY(k, bucket));
    CREATE TABLE IF NOT EXISTS audit(
      id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER NOT NULL, actor INTEGER,
      action TEXT NOT NULL, detail TEXT);
    ");
}

/* ---------- rate limiting (fixed windows kept in the database) ---------- */
function rate_ok(string $key, int $max, int $window): bool {
    $db = db();
    $b = intdiv(time(), $window);
    $db->prepare('INSERT INTO rate(k,bucket,n,exp) VALUES(?,?,1,?) ON CONFLICT(k,bucket) DO UPDATE SET n=n+1')
       ->execute([$key, $b, ($b + 1) * $window]);
    $st = $db->prepare('SELECT n FROM rate WHERE k=? AND bucket=?');
    $st->execute([$key, $b]);
    if (random_int(1, 40) === 1) $db->prepare('DELETE FROM rate WHERE exp < ?')->execute([time()]);
    return (int)$st->fetchColumn() <= $max;
}
function rate_clear(string $key): void {
    db()->prepare('DELETE FROM rate WHERE k=?')->execute([$key]);
}
function rate_or_fail(string $key, int $max, int $window): void {
    if (!rate_ok($key, $max, $window)) fail(429, 'rate_limited');
}

/* ---------- validation / normalising ---------- */
function ascii_digits(string $s): string {
    return strtr($s, ['০'=>'0','১'=>'1','২'=>'2','৩'=>'3','৪'=>'4','৫'=>'5','৬'=>'6','৭'=>'7','৮'=>'8','৯'=>'9']);
}
function norm_mobile(mixed $s): ?string {
    if (!is_string($s)) return null;
    $s = preg_replace('/[\s\-()]/', '', ascii_digits($s));
    $s = preg_replace('/^(\+?88)/', '', $s);
    return preg_match('/^01[3-9][0-9]{8}$/', $s) ? $s : null;
}
function norm_email(mixed $s): ?string {
    if (!is_string($s)) return null;
    $s = strtolower(trim($s));
    return (strlen($s) <= 100 && filter_var($s, FILTER_VALIDATE_EMAIL)) ? $s : null;
}
function norm_roll(mixed $s): ?string {
    if (!is_string($s)) return null;
    $s = trim(ascii_digits($s));
    return preg_match('/^[A-Za-z0-9][A-Za-z0-9\-_\/.]{1,29}$/', $s) ? $s : null;
}
/** Plain text field: trimmed, single-line, no control characters, length-limited. */
function clean_text(mixed $s, int $min, int $max): ?string {
    if (!is_string($s)) return null;
    $s = trim(preg_replace('/\s+/u', ' ', $s) ?? '');
    if (!mb_check_encoding($s, 'UTF-8') || preg_match('/[\p{C}]/u', $s)) return null;
    $n = mb_strlen($s);
    return ($n >= $min && $n <= $max) ? $s : null;
}
function check_password(mixed $pw, array $personal = []): bool {
    if (!is_string($pw)) return false;
    $n = mb_strlen($pw);
    if ($n < 8 || $n > 128) return false;
    $low = mb_strtolower($pw);
    $common = ['12345678','123456789','1234567890','password','password1','password123','qwertyui','qwerty123',
               '11111111','00000000','iloveyou','abcd1234','abc12345','admin123','welcome1','12341234','87654321',
               'fcub1234','fcub12345','bangladesh','chuadanga','01234567','1q2w3e4r'];
    if (in_array($low, $common, true) || preg_match('/^(.)\1+$/u', $pw)) return false;
    foreach ($personal as $p) {
        $p = mb_strtolower((string)$p);
        if ($p !== '' && mb_strlen($p) >= 4 && ($low === $p || str_contains($low, $p))) return false;
    }
    return true;
}
function hash_password(string $pw): string {
    return password_hash($pw, defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT);
}
function dummy_hash(): string {
    static $h = null;
    return $h ??= hash_password('not-a-real-password');
}

/* ---------- mail ---------- */
function send_mail(string $to, string $subject, string $text): bool {
    $m = cfg('mail');
    if (!filter_var($to, FILTER_VALIDATE_EMAIL) || preg_match('/[\r\n]/', $to . $subject)) return false;
    if ($m['mode'] === 'log') {
        @file_put_contents(rtrim((string)cfg('storage'), '/') . '/logs/mail.log',
            "--- " . date('c') . "\nTo: $to\nSubject: $subject\n\n$text\n\n", FILE_APPEND | LOCK_EX);
        return true;
    }
    $headers = ['From: ' . $m['from'], 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8',
                'Content-Transfer-Encoding: base64'];
    return @mail($to, '=?UTF-8?B?' . base64_encode($subject) . '?=', chunk_split(base64_encode($text)),
                 implode("\r\n", $headers), '-f' . $m['from']);
}
function audit(?int $actor, string $action, string $detail = ''): void {
    db()->prepare('INSERT INTO audit(ts,actor,action,detail) VALUES(?,?,?,?)')->execute([time(), $actor, $action, $detail]);
}

/* ---------- sessions ---------- */
function cookie_name(): string {
    return (is_https() && !cfg('dev')) ? '__Host-fcub' : 'fcub_sid';
}
function put_cookie(string $value, int $expires): void {
    setcookie(cookie_name(), $value, [
        'expires' => $expires, 'path' => '/', 'secure' => is_https() && !cfg('dev'),
        'httponly' => true, 'samesite' => 'Strict',
    ]);
}
function new_session(int $uid, string $role): string {
    $db = db();
    if (random_int(1, 20) === 1) $db->prepare('DELETE FROM sessions WHERE expires_at < ?')->execute([time()]);
    $tok = bin2hex(random_bytes(32));
    $csrf = bin2hex(random_bytes(24));
    $now = time();
    $life = $role === 'admin' ? 8 * 3600 : 7 * 86400;
    $db->prepare('INSERT INTO sessions(id_hash,user_id,csrf,created_at,last_seen,expires_at,ip,ua) VALUES(?,?,?,?,?,?,?,?)')
       ->execute([hash('sha256', $tok), $uid, $csrf, $now, $now, $now + $life, client_ip(), substr($_SERVER['HTTP_USER_AGENT'] ?? '', 0, 200)]);
    put_cookie($tok, $role === 'admin' ? 0 : $now + $life);
    load_session(true);
    return $csrf;
}
function current_cookie_hash(): ?string {
    $v = $_COOKIE[cookie_name()] ?? '';
    return (is_string($v) && preg_match('/^[a-f0-9]{64}$/', $v)) ? hash('sha256', $v) : null;
}
function load_session(bool $reset = false): ?array {
    static $cache = null, $loaded = false;
    if ($reset) { $cache = null; $loaded = false; return null; }
    if ($loaded) return $cache;
    $loaded = true;
    $h = current_cookie_hash();
    if (!$h) return null;
    $st = db()->prepare('SELECT s.id_hash,s.csrf,s.last_seen,s.expires_at,u.id AS uid,u.role,u.name,u.roll,u.mobile,u.email
                         FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id_hash=?');
    $st->execute([$h]);
    $r = $st->fetch();
    $now = time();
    $idle = ($r['role'] ?? '') === 'admin' ? 2 * 3600 : 24 * 3600;
    if (!$r || $r['expires_at'] < $now || $now - $r['last_seen'] > $idle) {
        if ($r) db()->prepare('DELETE FROM sessions WHERE id_hash=?')->execute([$h]);
        return null;
    }
    if ($now - $r['last_seen'] > 60) db()->prepare('UPDATE sessions SET last_seen=? WHERE id_hash=?')->execute([$now, $h]);
    return $cache = $r;
}
function auth(): array {
    $s = load_session();
    if (!$s) fail(401, 'unauthorized');
    if (!in_array($_SERVER['REQUEST_METHOD'], ['GET', 'HEAD'], true)) {
        if (!hash_equals($s['csrf'], (string)($_SERVER['HTTP_X_CSRF_TOKEN'] ?? ''))) fail(403, 'csrf');
    }
    return $s;
}
function admin_auth(): array {
    $s = auth();
    if ($s['role'] !== 'admin') fail(403, 'forbidden');
    return $s;
}
function end_session(): void {
    if ($h = current_cookie_hash()) db()->prepare('DELETE FROM sessions WHERE id_hash=?')->execute([$h]);
    put_cookie('', 1);
    load_session(true);
}
