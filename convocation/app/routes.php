<?php
declare(strict_types=1);

/* ================= helpers ================= */
function json_out(array $d, int $code = 200): void {
    http_response_code($code);
    echo json_encode($d, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
}
function reg_row(int $uid): array {
    $st = db()->prepare('SELECT * FROM registrations WHERE user_id=?');
    $st->execute([$uid]);
    $r = $st->fetch();
    if (!$r) {
        db()->prepare('INSERT OR IGNORE INTO registrations(user_id,updated_at) VALUES(?,?)')->execute([$uid, time()]);
        $st->execute([$uid]);
        $r = $st->fetch();
    }
    return $r;
}
function reg_public(array $r): array {
    return [
        'status' => $r['status'], 'batch' => $r['batch'], 'department' => $r['department'], 'session' => $r['session'],
        'gown' => $r['gown'], 'workplace' => $r['workplace'], 'guests' => (int)$r['guests'],
        'guest1' => $r['guest1'], 'guest2' => $r['guest2'], 'has_photo' => $r['photo'] !== null,
        'photo_v' => (int)$r['updated_at'], 'pay_method' => $r['pay_method'], 'pay_from' => $r['pay_from'],
        'txn' => $r['txn'], 'total' => $r['total'], 'ref' => $r['ref'],
        'admin_note' => $r['status'] === 'rejected' ? $r['admin_note'] : null,
        'submitted_at' => $r['submitted_at'],
    ];
}
function me_payload(int $uid, array $u, string $csrf): array {
    return [
        'user' => ['name' => $u['name'], 'roll' => $u['roll'], 'mobile' => $u['mobile'], 'email' => $u['email'], 'role' => $u['role']],
        'csrf' => $csrf,
        'registration' => $u['role'] === 'admin' ? null : reg_public(reg_row($uid)),
    ];
}
function find_user(string $id): ?array {
    $id = trim($id);
    if ($id === '' || strlen($id) > 200) return null;
    if (str_contains($id, '@')) { $col = 'email'; $val = norm_email($id); }
    elseif (($m = norm_mobile($id)) !== null) { $col = 'mobile'; $val = $m; }
    else { $col = 'roll'; $val = norm_roll($id); }
    if ($val === null) return null;
    $st = db()->prepare("SELECT * FROM users WHERE $col=?");
    $st->execute([$val]);
    return $st->fetch() ?: null;
}
function is_open(): bool { return (bool)cfg('registration_open'); }
function need_open(): void { if (!is_open()) fail(403, 'closed'); }
function photo_dir(): string { return rtrim((string)cfg('storage'), '/') . '/photos'; }
function photo_file(?string $name): ?string {
    if ($name === null || !preg_match('/^[a-f0-9]{32}\.jpg$/', $name)) return null;
    $p = photo_dir() . '/' . $name;
    return is_file($p) ? $p : null;
}
function total_for(int $guests): int { return (int)cfg('fee_graduate') + $guests * (int)cfg('fee_guest'); }
function bn_digits(string $s): string { return strtr($s, '0123456789', '০১২৩৪৫৬৭৮৯'); }

/** Re-encode the upload as a clean JPEG (drops metadata and anything hidden inside the file). */
function process_photo(string $bin): string {
    $info = @getimagesizefromstring($bin);
    if (!$info) fail(422, 'photo_invalid');
    [$w, $h, $type] = $info;
    if (!in_array($type, [IMAGETYPE_JPEG, IMAGETYPE_PNG, IMAGETYPE_WEBP], true)) fail(422, 'photo_type');
    if ($w < 150 || $h < 150) fail(422, 'photo_small');
    if ($w * $h > 16000000) fail(422, 'photo_invalid');
    if (!function_exists('imagecreatefromstring')) fail(500, 'server');
    @ini_set('memory_limit', '256M');
    $im = @imagecreatefromstring($bin);
    if (!$im) fail(422, 'photo_invalid');
    $scale = min(1.0, 1000 / max($w, $h));
    $nw = max(1, (int)round($w * $scale));
    $nh = max(1, (int)round($h * $scale));
    $out = imagecreatetruecolor($nw, $nh);
    imagefill($out, 0, 0, imagecolorallocate($out, 255, 255, 255));
    imagecopyresampled($out, $im, 0, 0, 0, 0, $nw, $nh, $w, $h);
    ob_start();
    imagejpeg($out, null, 88);
    return (string)ob_get_clean();
}

/* ================= public ================= */
function h_config(): void {
    json_out([
        'registration_open' => is_open(),
        'fee_graduate' => (int)cfg('fee_graduate'), 'fee_guest' => (int)cfg('fee_guest'), 'max_guests' => (int)cfg('max_guests'),
        'sessions' => cfg('sessions'), 'gowns' => cfg('gowns'), 'photo_max_bytes' => (int)cfg('photo_max_bytes'),
        'payment_methods' => array_map(fn($m) => ['name' => $m['name'], 'number' => $m['number'], 'qr' => $m['qr'], 'color' => $m['color']],
                                       cfg('payment_methods')),
    ]);
}

function h_signup(): void {
    need_open();
    rate_or_fail('signup:ip:' . client_ip(), 10, 3600);
    $b = body_json();
    $name = clean_text($b['name'] ?? null, 3, 80) ?? fail(422, 'invalid', ['field' => 'name']);
    $roll = norm_roll($b['roll'] ?? null) ?? fail(422, 'invalid', ['field' => 'roll']);
    $mobile = norm_mobile($b['mobile'] ?? null) ?? fail(422, 'invalid', ['field' => 'mobile']);
    $email = norm_email($b['email'] ?? null) ?? fail(422, 'invalid', ['field' => 'email']);
    $pw = $b['password'] ?? null;
    if (!check_password($pw, [$roll, $mobile, $email, strstr($email, '@', true)])) fail(422, 'invalid', ['field' => 'password']);

    $db = db();
    $grad = null;
    $need = cfg('require_graduate_list');
    $listed = (int)$db->query('SELECT COUNT(*) FROM graduates')->fetchColumn() > 0;
    if ($need === true || ($need === 'auto' && $listed)) {
        $st = $db->prepare('SELECT * FROM graduates WHERE roll=?');
        $st->execute([$roll]);
        $grad = $st->fetch();
        $norm = fn(string $s) => mb_strtolower(preg_replace('/\s+/u', ' ', trim($s)));
        if (!$grad || (cfg('graduate_name_match') && $grad['name'] !== null && $norm($grad['name']) !== $norm($name))) {
            fail(403, 'not_graduate');
        }
    }
    foreach (['roll' => $roll, 'mobile' => $mobile, 'email' => $email] as $col => $val) {
        $st = $db->prepare("SELECT 1 FROM users WHERE $col=?");
        $st->execute([$val]);
        if ($st->fetchColumn()) fail(409, 'exists', ['field' => $col]);
    }
    try {
        $db->beginTransaction();
        $db->prepare('INSERT INTO users(role,name,roll,mobile,email,pass_hash,created_at) VALUES(?,?,?,?,?,?,?)')
           ->execute(['graduate', $name, $roll, $mobile, $email, hash_password($pw), time()]);
        $uid = (int)$db->lastInsertId();
        $db->prepare('INSERT INTO registrations(user_id,session,department,updated_at) VALUES(?,?,?,?)')
           ->execute([$uid, ($grad['session'] ?? null) ?: null, ($grad['department'] ?? null) ?: null, time()]);
        $db->commit();
    } catch (PDOException $e) {
        if ($db->inTransaction()) $db->rollBack();
        fail(409, 'exists');
    }
    if ($h = current_cookie_hash()) $db->prepare('DELETE FROM sessions WHERE id_hash=?')->execute([$h]);
    $csrf = new_session($uid, 'graduate');
    $u = ['name' => $name, 'roll' => $roll, 'mobile' => $mobile, 'email' => $email, 'role' => 'graduate'];
    json_out(me_payload($uid, $u, $csrf), 201);
}

function h_login(): void {
    $b = body_json();
    $id = $b['id'] ?? null;
    $pw = $b['password'] ?? null;
    if (!is_string($id) || !is_string($pw) || $id === '' || $pw === '' || strlen($pw) > 1024) fail(422, 'invalid', ['field' => 'id']);
    rate_or_fail('login:ip:' . client_ip(), 40, 900);
    $idk = 'login:id:' . hash('sha256', mb_strtolower(trim($id)));
    rate_or_fail($idk, 8, 900);
    $u = find_user($id);
    $ok = password_verify($pw, $u['pass_hash'] ?? dummy_hash()) && $u;
    if (!$ok) fail(401, 'bad_credentials');
    $algo = defined('PASSWORD_ARGON2ID') ? PASSWORD_ARGON2ID : PASSWORD_BCRYPT;
    if (password_needs_rehash($u['pass_hash'], $algo)) {
        db()->prepare('UPDATE users SET pass_hash=? WHERE id=?')->execute([hash_password($pw), $u['id']]);
    }
    rate_clear($idk);
    if ($h = current_cookie_hash()) db()->prepare('DELETE FROM sessions WHERE id_hash=?')->execute([$h]);
    $csrf = new_session((int)$u['id'], $u['role']);
    if ($u['role'] === 'admin') audit((int)$u['id'], 'admin_login', client_ip());
    json_out(me_payload((int)$u['id'], $u, $csrf));
}

function h_logout(): void {
    auth();
    end_session();
    json_out(['ok' => true]);
}

function h_me(): void {
    $s = auth();
    json_out(me_payload((int)$s['uid'], $s, $s['csrf']));
}

function h_forgot(): void {
    $b = body_json();
    $id = $b['id'] ?? null;
    if (!is_string($id) || trim($id) === '') fail(422, 'invalid', ['field' => 'id']);
    rate_or_fail('forgot:ip:' . client_ip(), 6, 3600);
    rate_or_fail('forgot:id:' . hash('sha256', mb_strtolower(trim($id))), 3, 3600);
    $u = find_user($id);
    if ($u && $u['role'] === 'graduate') {
        $raw = bin2hex(random_bytes(32));
        db()->prepare('INSERT INTO resets(user_id,token_hash,expires_at) VALUES(?,?,?)
                       ON CONFLICT(user_id) DO UPDATE SET token_hash=excluded.token_hash, expires_at=excluded.expires_at')
            ->execute([$u['id'], hash('sha256', $raw), time() + 3600]);
        $link = rtrim((string)cfg('site_url'), '/') . '/registration/#reset=' . $raw;
        send_mail($u['email'], 'পাসওয়ার্ড রিসেট / Password reset - FCUB',
            "আপনার পাসওয়ার্ড রিসেট করতে নিচের লিংকে যান (১ ঘণ্টা বৈধ):\n$link\n\n" .
            "To reset your password, open this link (valid for 1 hour):\n$link\n\n" .
            "আপনি অনুরোধ না করলে এই ইমেইল উপেক্ষা করুন। / If you did not ask for this, ignore this e-mail.");
    }
    json_out(['ok' => true]);
}

function h_reset(): void {
    $b = body_json();
    rate_or_fail('reset:ip:' . client_ip(), 10, 3600);
    $tok = $b['token'] ?? null;
    if (!is_string($tok) || !preg_match('/^[a-f0-9]{64}$/', $tok)) fail(400, 'bad_token');
    $st = db()->prepare('SELECT r.user_id,u.roll,u.mobile,u.email FROM resets r JOIN users u ON u.id=r.user_id
                         WHERE r.token_hash=? AND r.expires_at>?');
    $st->execute([hash('sha256', $tok), time()]);
    $r = $st->fetch();
    if (!$r) fail(400, 'bad_token');
    $pw = $b['password'] ?? null;
    if (!check_password($pw, [$r['roll'], $r['mobile'], $r['email'], strstr($r['email'], '@', true)])) fail(422, 'invalid', ['field' => 'password']);
    $db = db();
    $db->prepare('UPDATE users SET pass_hash=? WHERE id=?')->execute([hash_password($pw), $r['user_id']]);
    $db->prepare('DELETE FROM resets WHERE user_id=?')->execute([$r['user_id']]);
    $db->prepare('DELETE FROM sessions WHERE user_id=?')->execute([$r['user_id']]);
    json_out(['ok' => true]);
}

/* ================= graduate ================= */
function h_password(): void {
    $s = auth();
    rate_or_fail('pwchange:' . $s['uid'], 10, 3600);
    $b = body_json();
    $cur = $b['current'] ?? null;
    $st = db()->prepare('SELECT pass_hash FROM users WHERE id=?');
    $st->execute([$s['uid']]);
    if (!is_string($cur) || !password_verify($cur, (string)$st->fetchColumn())) fail(422, 'invalid', ['field' => 'current']);
    if (!check_password($b['password'] ?? null, [$s['roll'], $s['mobile'], $s['email']])) fail(422, 'invalid', ['field' => 'password']);
    db()->prepare('UPDATE users SET pass_hash=? WHERE id=?')->execute([hash_password($b['password']), $s['uid']]);
    db()->prepare('DELETE FROM sessions WHERE user_id=? AND id_hash<>?')->execute([$s['uid'], $s['id_hash']]);
    json_out(['ok' => true]);
}

function graduate_auth(): array {
    $s = auth();
    if ($s['role'] !== 'graduate') fail(403, 'forbidden');
    return $s;
}
function need_editable(array $reg): void {
    if (!in_array($reg['status'], ['draft', 'rejected'], true)) fail(409, 'locked');
}

function h_reg_save(): void {
    $s = graduate_auth();
    need_open();
    $reg = reg_row((int)$s['uid']);
    need_editable($reg);
    $in = body_json();
    $u = [];
    if (array_key_exists('batch', $in)) {
        $v = $in['batch'];
        if (is_string($v) && ctype_digit($v)) $v = (int)$v;
        if (!is_int($v) || $v < 1 || $v > 20) fail(422, 'invalid', ['field' => 'batch']);
        $u['batch'] = $v;
    }
    if (array_key_exists('department', $in)) $u['department'] = clean_text($in['department'], 2, 80) ?? fail(422, 'invalid', ['field' => 'department']);
    if (array_key_exists('session', $in)) {
        if (!is_string($in['session']) || !in_array($in['session'], cfg('sessions'), true)) fail(422, 'invalid', ['field' => 'session']);
        $u['session'] = $in['session'];
    }
    if (array_key_exists('gown', $in)) {
        if (!is_string($in['gown']) || !in_array($in['gown'], cfg('gowns'), true)) fail(422, 'invalid', ['field' => 'gown']);
        $u['gown'] = $in['gown'];
    }
    if (array_key_exists('workplace', $in)) {
        $w = is_string($in['workplace']) ? trim($in['workplace']) : null;
        $u['workplace'] = $w === '' ? null : (clean_text($w, 1, 120) ?? fail(422, 'invalid', ['field' => 'workplace']));
    }
    $guests = (int)$reg['guests'];
    if (array_key_exists('guests', $in)) {
        $g = $in['guests'];
        if (is_string($g) && ctype_digit($g)) $g = (int)$g;
        if (!is_int($g) || $g < 0 || $g > (int)cfg('max_guests')) fail(422, 'invalid', ['field' => 'guests']);
        $u['guests'] = $guests = $g;
    }
    foreach ([1, 2] as $i) {
        $k = "guest$i";
        if (array_key_exists($k, $in)) {
            $v = is_string($in[$k]) ? trim($in[$k]) : null;
            $u[$k] = $v === '' ? null : (clean_text($v, 2, 80) ?? fail(422, 'invalid', ['field' => $k]));
        }
        if ($i > $guests) $u[$k] = null;
    }
    if ($u) {
        $u['updated_at'] = time();
        $set = implode(',', array_map(fn($k) => "$k=?", array_keys($u)));
        db()->prepare("UPDATE registrations SET $set WHERE user_id=?")->execute([...array_values($u), $s['uid']]);
    }
    json_out(['ok' => true, 'registration' => reg_public(reg_row((int)$s['uid']))]);
}

function h_photo_put(): void {
    $s = graduate_auth();
    need_open();
    $reg = reg_row((int)$s['uid']);
    need_editable($reg);
    $ct = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
    if (!in_array($ct, ['image/jpeg', 'image/png', 'image/webp'], true)) fail(415, 'photo_type');
    $max = (int)cfg('photo_max_bytes');
    if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > $max) fail(413, 'photo_too_large');
    $bin = file_get_contents('php://input', false, null, 0, $max + 1);
    if ($bin === false || $bin === '') fail(422, 'photo_invalid');
    if (strlen($bin) > $max) fail(413, 'photo_too_large');
    $jpg = process_photo($bin);
    $name = bin2hex(random_bytes(16)) . '.jpg';
    $path = photo_dir() . '/' . $name;
    if (file_put_contents($path, $jpg, LOCK_EX) === false) fail(500, 'server');
    @chmod($path, 0640);
    $old = $reg['photo'];
    db()->prepare('UPDATE registrations SET photo=?, updated_at=? WHERE user_id=?')->execute([$name, time(), $s['uid']]);
    if ($f = photo_file($old)) @unlink($f);
    json_out(['ok' => true, 'registration' => reg_public(reg_row((int)$s['uid']))]);
}

function send_photo(?string $name): void {
    $f = photo_file($name);
    if (!$f) fail(404, 'not_found');
    header('Content-Type: image/jpeg');
    header('Content-Length: ' . filesize($f));
    header('Cache-Control: private, no-store');
    header("Content-Security-Policy: default-src 'none'; sandbox");
    readfile($f);
}
function h_photo_get(): void {
    $s = auth();
    send_photo(reg_row((int)$s['uid'])['photo']);
}

function h_submit(): void {
    $s = graduate_auth();
    need_open();
    $reg = reg_row((int)$s['uid']);
    need_editable($reg);
    $b = body_json();

    $missing = [];
    foreach (['batch', 'department', 'session', 'gown'] as $k) if ($reg[$k] === null || $reg[$k] === '') $missing[] = $k;
    foreach ([1, 2] as $i) if ($i <= (int)$reg['guests'] && !$reg["guest$i"]) $missing[] = "guest$i";
    if (!photo_file($reg['photo'])) $missing[] = 'photo';
    if ($missing) fail(422, 'incomplete', ['missing' => $missing]);

    $method = $b['pay_method'] ?? null;
    $names = array_column(cfg('payment_methods'), 'name');
    if (!is_string($method) || !in_array($method, $names, true)) fail(422, 'invalid', ['field' => 'pay_method']);
    $from = norm_mobile($b['pay_from'] ?? null) ?? fail(422, 'invalid', ['field' => 'pay_from']);
    $txn = is_string($b['txn'] ?? null) ? strtoupper(trim($b['txn'])) : '';
    if (!preg_match('/^[A-Z0-9]{6,30}$/', $txn)) fail(422, 'invalid', ['field' => 'txn']);

    $db = db();
    $db->exec('BEGIN IMMEDIATE');
    try {
        $st = $db->prepare('SELECT 1 FROM registrations WHERE txn=? AND user_id<>?');
        $st->execute([$txn, $s['uid']]);
        if ($st->fetchColumn()) fail(409, 'duplicate_txn');
        $ref = $reg['ref'] ?: 'FCUB-' . strtoupper(bin2hex(random_bytes(4)));
        $db->prepare("UPDATE registrations SET pay_method=?, pay_from=?, txn=?, total=?, status='submitted', ref=?, admin_note=NULL,
                      submitted_at=?, updated_at=? WHERE user_id=?")
           ->execute([$method, $from, $txn, total_for((int)$reg['guests']), $ref, time(), time(), $s['uid']]);
        $db->exec('COMMIT');
    } catch (Throwable $e) {
        if ($db->inTransaction()) $db->exec('ROLLBACK');
        throw $e;
    }
    send_mail($s['email'], 'নিবন্ধন জমা হয়েছে / Registration received - FCUB',
        "প্রিয় {$s['name']},\nআপনার নিবন্ধন জমা হয়েছে। রেফারেন্স: $ref\nপেমেন্ট যাচাইয়ের পর নিশ্চিত করা হবে।\n\n" .
        "Dear {$s['name']},\nYour registration was received. Reference: $ref\nIt will be confirmed after we verify your payment.");
    json_out(me_payload((int)$s['uid'], $s, $s['csrf']));
}

/* ================= staff ================= */
function csv_cell(mixed $v): string {
    $v = (string)$v;
    if ($v !== '' && strpbrk($v[0], "=+-@\t\r") !== false) $v = "'" . $v; // stops spreadsheet formulas
    return '"' . str_replace('"', '""', $v) . '"';
}
const ADMIN_SELECT = 'SELECT u.id AS uid,u.name,u.roll,u.mobile,u.email,r.batch,r.department,r.session,r.gown,r.workplace,r.guests,
    r.guest1,r.guest2,r.pay_method,r.pay_from,r.txn,r.total,r.status,r.ref,r.admin_note,r.submitted_at,r.updated_at,
    (r.photo IS NOT NULL) AS has_photo FROM users u JOIN registrations r ON r.user_id=u.id WHERE u.role=\'graduate\'';

function admin_filter(): array {
    $sql = '';
    $args = [];
    $status = $_GET['status'] ?? '';
    if (in_array($status, ['draft', 'submitted', 'confirmed', 'rejected'], true)) { $sql .= ' AND r.status=?'; $args[] = $status; }
    $q = trim((string)($_GET['q'] ?? ''));
    if ($q !== '') {
        $like = '%' . addcslashes(mb_substr($q, 0, 60), '%_\\') . '%';
        $sql .= " AND (u.name LIKE ? ESCAPE '\\' OR u.roll LIKE ? ESCAPE '\\' OR u.mobile LIKE ? ESCAPE '\\' OR u.email LIKE ? ESCAPE '\\'
                       OR r.ref LIKE ? ESCAPE '\\' OR r.txn LIKE ? ESCAPE '\\')";
        array_push($args, $like, $like, $like, $like, $like, $like);
    }
    return [$sql, $args];
}

function h_admin_summary(): void {
    admin_auth();
    $db = db();
    $counts = ['draft' => 0, 'submitted' => 0, 'confirmed' => 0, 'rejected' => 0];
    foreach ($db->query("SELECT status, COUNT(*) c FROM registrations r JOIN users u ON u.id=r.user_id WHERE u.role='graduate' GROUP BY status") as $r) $counts[$r['status']] = (int)$r['c'];
    $amt = (int)$db->query("SELECT COALESCE(SUM(total),0) FROM registrations WHERE status='confirmed'")->fetchColumn();
    json_out(['counts' => $counts, 'confirmed_amount' => $amt]);
}
function h_admin_list(): void {
    admin_auth();
    [$sql, $args] = admin_filter();
    $page = max(1, (int)($_GET['page'] ?? 1));
    $per = 50;
    $st = db()->prepare('SELECT COUNT(*) FROM users u JOIN registrations r ON r.user_id=u.id WHERE u.role=\'graduate\'' . $sql);
    $st->execute($args);
    $total = (int)$st->fetchColumn();
    $st = db()->prepare(ADMIN_SELECT . $sql . ' ORDER BY COALESCE(r.submitted_at, r.updated_at) DESC LIMIT ? OFFSET ?');
    $st->execute([...$args, $per, ($page - 1) * $per]);
    $rows = array_map(fn($r) => array_intersect_key($r, array_flip(['uid', 'name', 'roll', 'mobile', 'batch', 'session', 'pay_method', 'txn', 'total', 'status', 'ref', 'submitted_at', 'updated_at'])), $st->fetchAll());
    json_out(['rows' => $rows, 'total' => $total, 'page' => $page, 'per' => $per]);
}
function h_admin_detail(array $p): void {
    admin_auth();
    $st = db()->prepare(ADMIN_SELECT . ' AND u.id=?');
    $st->execute([(int)$p[0]]);
    $r = $st->fetch();
    if (!$r) fail(404, 'not_found');
    json_out(['registration' => $r]);
}
function h_admin_status(array $p): void {
    $s = admin_auth();
    $b = body_json();
    $to = $b['status'] ?? null;
    if (!is_string($to) || !in_array($to, ['submitted', 'confirmed', 'rejected'], true)) fail(422, 'invalid', ['field' => 'status']);
    $note = null;
    if ($to === 'rejected') $note = clean_text($b['note'] ?? null, 3, 300) ?? fail(422, 'invalid', ['field' => 'note']);
    $uid = (int)$p[0];
    $st = db()->prepare('SELECT u.name,u.email,r.status,r.ref FROM registrations r JOIN users u ON u.id=r.user_id WHERE u.id=? AND u.role=\'graduate\'');
    $st->execute([$uid]);
    $r = $st->fetch();
    if (!$r) fail(404, 'not_found');
    if ($r['status'] === 'draft') fail(409, 'not_submitted');
    db()->prepare('UPDATE registrations SET status=?, admin_note=?, reviewed_at=?, reviewed_by=?, updated_at=? WHERE user_id=?')
        ->execute([$to, $note, time(), $s['uid'], time(), $uid]);
    audit((int)$s['uid'], 'status_' . $to, "user=$uid from={$r['status']}");
    if ($to === 'confirmed') {
        send_mail($r['email'], 'নিবন্ধন নিশ্চিত / Registration confirmed - FCUB',
            "প্রিয় {$r['name']},\nআপনার নিবন্ধন নিশ্চিত হয়েছে। রেফারেন্স: {$r['ref']}\n\nDear {$r['name']},\nYour registration is confirmed. Reference: {$r['ref']}");
    } elseif ($to === 'rejected') {
        send_mail($r['email'], 'নিবন্ধনে সংশোধন প্রয়োজন / Registration needs changes - FCUB',
            "প্রিয় {$r['name']},\nআপনার নিবন্ধনে সংশোধন প্রয়োজন: $note\nঅনুগ্রহ করে সাইন ইন করে ঠিক করে আবার জমা দিন।\n\n" .
            "Dear {$r['name']},\nYour registration needs changes: $note\nPlease sign in, fix it and submit again.");
    }
    json_out(['ok' => true]);
}
function h_admin_photo(array $p): void {
    admin_auth();
    $st = db()->prepare('SELECT photo FROM registrations WHERE user_id=?');
    $st->execute([(int)$p[0]]);
    send_photo($st->fetchColumn() ?: null);
}
function h_admin_export(): void {
    $s = admin_auth();
    [$sql, $args] = admin_filter();
    $st = db()->prepare(ADMIN_SELECT . $sql . ' ORDER BY r.submitted_at');
    $st->execute($args);
    audit((int)$s['uid'], 'export', client_ip());
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="convocation-registrations.csv"');
    $cols = ['ref', 'status', 'name', 'roll', 'mobile', 'email', 'batch', 'department', 'session', 'gown', 'workplace', 'guests', 'guest1', 'guest2',
             'pay_method', 'pay_from', 'txn', 'total', 'submitted_at', 'admin_note'];
    echo "\xEF\xBB\xBF" . implode(',', array_map('csv_cell', $cols)) . "\r\n";
    foreach ($st as $r) {
        $r['submitted_at'] = $r['submitted_at'] ? date('Y-m-d H:i', (int)$r['submitted_at']) : '';
        echo implode(',', array_map(fn($c) => csv_cell($r[$c] ?? ''), $cols)) . "\r\n";
    }
}

/* ================= router ================= */
function routes(): array {
    return [
        ['GET',  '#^/config$#',                       'h_config'],
        ['POST', '#^/signup$#',                       'h_signup'],
        ['POST', '#^/login$#',                        'h_login'],
        ['POST', '#^/logout$#',                       'h_logout'],
        ['GET',  '#^/me$#',                           'h_me'],
        ['POST', '#^/forgot$#',                       'h_forgot'],
        ['POST', '#^/reset$#',                        'h_reset'],
        ['POST', '#^/password$#',                     'h_password'],
        ['PUT',  '#^/registration$#',                 'h_reg_save'],
        ['PUT',  '#^/registration/photo$#',           'h_photo_put'],
        ['POST', '#^/registration/submit$#',          'h_submit'],
        ['GET',  '#^/photo$#',                        'h_photo_get'],
        ['GET',  '#^/admin/summary$#',                'h_admin_summary'],
        ['GET',  '#^/admin/list$#',                   'h_admin_list'],
        ['GET',  '#^/admin/export$#',                 'h_admin_export'],
        ['GET',  '#^/admin/reg/(\d+)$#',              'h_admin_detail'],
        ['POST', '#^/admin/reg/(\d+)/status$#',       'h_admin_status'],
        ['GET',  '#^/admin/photo/(\d+)$#',            'h_admin_photo'],
    ];
}

function run(): void {
    header('Content-Type: application/json; charset=utf-8');
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: no-referrer');
    try {
        if (!cfg('dev') && !is_https()) fail(400, 'https_required');
        check_origin();
        $uri = (string)parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
        $i = strpos($uri, '/api/');
        $path = rtrim($i === false ? '/' : substr($uri, $i + 4), '/');
        $method = $_SERVER['REQUEST_METHOD'];
        $known = false;
        foreach (routes() as [$m, $re, $fn]) {
            if (!preg_match($re, $path, $mm)) continue;
            $known = true;
            if ($m !== $method) continue;
            $fn(array_slice($mm, 1));
            return;
        }
        fail($known ? 405 : 404, $known ? 'method_not_allowed' : 'not_found');
    } catch (HttpError $e) {
        http_response_code($e->status);
        header('Content-Type: application/json; charset=utf-8');
        echo json_encode(['error' => $e->error] + $e->extra, JSON_UNESCAPED_UNICODE);
    } catch (Throwable $e) {
        @file_put_contents(rtrim((string)cfg('storage'), '/') . '/logs/error.log',
            date('c') . ' ' . $e::class . ': ' . $e->getMessage() . ' @ ' . $e->getFile() . ':' . $e->getLine() . "\n", FILE_APPEND | LOCK_EX);
        http_response_code(500);
        header('Content-Type: application/json; charset=utf-8');
        echo '{"error":"server"}';
    }
}
