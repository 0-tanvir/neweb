<?php
declare(strict_types=1);
/*
 * Command-line tools (run on the server):
 *   php bin/admin.php create-admin "Full Name" email@fcub.edu.bd 01XXXXXXXXX
 *   php bin/admin.php set-password email@fcub.edu.bd
 *   php bin/admin.php import-graduates graduates.csv      (columns: roll,name,session,department)
 *   php bin/admin.php stats
 * The password is asked interactively (or taken from the FCUB_PASSWORD environment variable).
 */
if (PHP_SAPI !== 'cli') exit(1);
require __DIR__ . '/../app/lib.php';

function ask_password(): string {
    if (($p = getenv('FCUB_PASSWORD')) !== false) return $p;
    fwrite(STDERR, 'Password (at least 12 characters): ');
    @shell_exec('stty -echo');
    $p = trim((string)fgets(STDIN));
    @shell_exec('stty echo');
    fwrite(STDERR, "\n");
    return $p;
}
function admin_pw_ok(string $p, array $personal): bool { return mb_strlen($p) >= 12 && check_password($p, $personal); }
function out(string $m): void { fwrite(STDOUT, $m . "\n"); }

$cmd = $argv[1] ?? '';
switch ($cmd) {
    case 'create-admin':
        [$name, $email, $mobile] = [clean_text($argv[2] ?? '', 3, 80), norm_email($argv[3] ?? ''), norm_mobile($argv[4] ?? '')];
        if (!$name || !$email || !$mobile) { out('Usage: create-admin "Full Name" email mobile'); exit(1); }
        $pw = ask_password();
        if (!admin_pw_ok($pw, [$email, $mobile])) { out('Password too weak (use 12+ characters, not common).'); exit(1); }
        try {
            db()->prepare("INSERT INTO users(role,name,roll,mobile,email,pass_hash,created_at) VALUES('admin',?,NULL,?,?,?,?)")
                ->execute([$name, $mobile, $email, hash_password($pw), time()]);
        } catch (PDOException $e) { out('That e-mail or mobile is already used.'); exit(1); }
        out("Admin created: $email");
        break;
    case 'set-password':
        $u = find_user($argv[2] ?? '');
        if (!$u) { out('No such user.'); exit(1); }
        $pw = ask_password();
        if ($u['role'] === 'admin' ? !admin_pw_ok($pw, [$u['email']]) : !check_password($pw, [$u['email']])) { out('Password too weak.'); exit(1); }
        db()->prepare('UPDATE users SET pass_hash=? WHERE id=?')->execute([hash_password($pw), $u['id']]);
        db()->prepare('DELETE FROM sessions WHERE user_id=?')->execute([$u['id']]);
        out('Password changed and all sessions ended.');
        break;
    case 'import-graduates':
        $f = $argv[2] ?? '';
        if (!is_file($f) || !($h = fopen($f, 'r'))) { out('Usage: import-graduates file.csv'); exit(1); }
        $db = db(); $n = 0; $first = true;
        $db->beginTransaction();
        $st = $db->prepare('INSERT INTO graduates(roll,name,session,department) VALUES(?,?,?,?)
                            ON CONFLICT(roll) DO UPDATE SET name=excluded.name, session=excluded.session, department=excluded.department');
        while (($row = fgetcsv($h, 0, ',', '"', '')) !== false) {
            if ($first) { $first = false; if (stripos((string)$row[0], 'roll') !== false) continue; }
            $roll = norm_roll($row[0] ?? '');
            if (!$roll) { out('Skipped bad roll: ' . ($row[0] ?? '')); continue; }
            $st->execute([$roll, clean_text($row[1] ?? '', 1, 80), clean_text($row[2] ?? '', 1, 20), clean_text($row[3] ?? '', 1, 80)]);
            $n++;
        }
        $db->commit();
        out("Imported $n graduates. From now on only these roll numbers can create accounts (require_graduate_list = 'auto').");
        break;
    case 'stats':
        foreach (db()->query("SELECT status, COUNT(*) c FROM registrations GROUP BY status") as $r) out("{$r['status']}: {$r['c']}");
        out('accounts: ' . db()->query("SELECT COUNT(*) FROM users WHERE role='graduate'")->fetchColumn());
        break;
    default:
        out(trim(substr(file_get_contents(__FILE__), 20, 560)));
        exit(1);
}
