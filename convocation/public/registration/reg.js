(function () {
'use strict';
var S = { cfg: null, me: null, csrf: null, token: null, preview: null };
var VIEWS = ['signin', 'signup', 'forgot', 'reset', 'dash'];

function P(bn, en) { return { bn: bn, en: en }; }
var FIELD = {
  id: P('আপনার তথ্য দিন।', 'Please enter your details.'),
  name: P('সঠিক নাম দিন (কমপক্ষে ৩ অক্ষর)।', 'Enter your full name (at least 3 characters).'),
  roll: P('সঠিক রোল নম্বর দিন।', 'Enter a valid Roll No.'),
  mobile: P('সঠিক মোবাইল নম্বর দিন (01XXXXXXXXX)।', 'Enter a valid mobile number (01XXXXXXXXX).'),
  email: P('সঠিক ইমেইল দিন।', 'Enter a valid e-mail.'),
  password: P('পাসওয়ার্ড কমপক্ষে ৮ অক্ষরের হতে হবে এবং সহজ, প্রচলিত বা আপনার তথ্যের মতো হওয়া চলবে না।', 'Password must be at least 8 characters, not common, and not similar to your details.'),
  current: P('বর্তমান পাসওয়ার্ড ভুল।', 'The current password is incorrect.'),
  batch: P('ব্যাচ নির্বাচন করুন।', 'Select your batch.'),
  department: P('বিভাগ / প্রোগ্রাম লিখুন।', 'Enter your department / programme.'),
  session: P('সেশন নির্বাচন করুন।', 'Select your session.'),
  gown: P('গাউনের মাপ নির্বাচন করুন।', 'Select a gown size.'),
  workplace: P('পেশা / কর্মস্থল খুব বড় বা ভুল।', 'The occupation / workplace text is not valid.'),
  guests: P('অতিথির সংখ্যা ঠিক নয়।', 'The number of guests is not valid.'),
  guest1: P('১ম অতিথির নাম লিখুন।', 'Enter guest 1 name.'),
  guest2: P('২য় অতিথির নাম লিখুন।', 'Enter guest 2 name.'),
  pay_method: P('পেমেন্টের মাধ্যম নির্বাচন করুন।', 'Select how you paid.'),
  pay_from: P('যে নম্বর থেকে টাকা পাঠিয়েছেন সেটি সঠিকভাবে দিন।', 'Enter the number you sent money from.'),
  txn: P('সঠিক ট্রানজেকশন আইডি দিন (অক্ষর ও সংখ্যা, ৬–৩০ অক্ষর)।', 'Enter a valid transaction ID (letters and digits, 6–30 characters).')
};
var EXISTS = {
  roll: P('এই রোল নম্বর দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে।', 'An account already exists for this Roll No.'),
  mobile: P('এই মোবাইল নম্বর দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে।', 'An account already exists for this mobile number.'),
  email: P('এই ইমেইল দিয়ে আগেই অ্যাকাউন্ট খোলা হয়েছে।', 'An account already exists for this e-mail.')
};
var ERR = {
  bad_credentials: P('তথ্য বা পাসওয়ার্ড ভুল।', 'Incorrect details or password.'),
  rate_limited: P('অনেকবার চেষ্টা হয়েছে। কিছুক্ষণ পর আবার চেষ্টা করুন।', 'Too many attempts. Please try again later.'),
  closed: P('নিবন্ধন এখন চালু নেই।', 'Registration is not open right now.'),
  locked: P('নিবন্ধন জমা হয়ে গেছে, এখন পরিবর্তন করা যাবে না।', 'Your registration is submitted and cannot be changed now.'),
  not_graduate: P('এই রোল নম্বর স্নাতকদের তালিকায় পাওয়া যায়নি। অফিসে যোগাযোগ করুন: +880 761-62722', 'This Roll No. is not on the graduates list. Please contact the office: +880 761-62722'),
  duplicate_txn: P('এই ট্রানজেকশন আইডি আগেই ব্যবহৃত হয়েছে।', 'This transaction ID has already been used.'),
  incomplete: P('আগে ধাপ ১ (প্রোফাইল) ও ধাপ ২ (ছবি) সম্পূর্ণ করুন।', 'Please complete step 1 (profile) and step 2 (photo) first.'),
  photo_too_large: P('ছবি ১ MB-এর বেশি হতে পারবে না।', 'The photo must be 1 MB or smaller.'),
  photo_type: P('শুধু JPG, PNG বা WebP ছবি দেওয়া যাবে।', 'Only JPG, PNG or WebP photos are allowed.'),
  photo_invalid: P('ছবিটি পড়া যায়নি। অন্য ছবি দিন।', 'The photo could not be read. Please use another photo.'),
  photo_small: P('ছবি খুব ছোট। অন্তত ১৫০×১৫০ পিক্সেলের ছবি দিন।', 'The photo is too small. Use at least 150×150 pixels.'),
  unauthorized: P('সেশন শেষ হয়েছে। আবার সাইন ইন করুন।', 'Your session has ended. Please sign in again.'),
  csrf: P('সেশন শেষ হয়েছে। আবার সাইন ইন করুন।', 'Your session has ended. Please sign in again.'),
  bad_token: P('রিসেট লিংকটি ভুল বা মেয়াদোত্তীর্ণ। আবার অনুরোধ করুন।', 'This reset link is invalid or expired. Please request a new one.'),
  https_required: P('নিরাপদ (HTTPS) সংযোগ প্রয়োজন।', 'A secure (HTTPS) connection is required.'),
  network: P('ইন্টারনেট সংযোগ পরীক্ষা করুন।', 'Check your internet connection.'),
  server: P('সার্ভারে সমস্যা হয়েছে। আবার চেষ্টা করুন।', 'Something went wrong on the server. Please try again.')
};
var STATUS = {
  draft: P('খসড়া', 'Draft'), submitted: P('যাচাইয়ের অপেক্ষায়', 'Pending verification'),
  confirmed: P('নিশ্চিত', 'Confirmed'), rejected: P('সংশোধন প্রয়োজন', 'Needs changes')
};

/* ---------- small helpers ---------- */
function bnd(s) { return String(s).replace(/\d/g, function (c) { return '০১২৩৪৫৬৭৮৯'[c]; }); }
function money(n) { return '৳' + num(Number(n).toLocaleString('en-IN')); }
function setMsg(id, p, cls) {
  var el = $(id); if (!el) return;
  el._p = p || null;
  el.className = 'amsg' + (cls ? ' ' + cls : '');
  el.textContent = p ? p[lang] : '';
}
function refreshMsgs() {
  document.querySelectorAll('.amsg').forEach(function (el) { if (el._p) el.textContent = el._p[lang]; });
}
function errMsg(e) {
  var d = e.data || {}, c = e.message;
  if (c === 'invalid') return FIELD[d.field] || P('তথ্য সঠিক নয়।', 'Some information is not valid.');
  if (c === 'exists') return EXISTS[d.field] || P('এই তথ্য দিয়ে আগেই অ্যাকাউন্ট আছে।', 'An account already exists with these details.');
  return ERR[c] || ERR.server;
}
function markBad(form, field) {
  var map = { current: 'ac-cur', password: form.id === 'f-pw' ? 'ac-new' : null };
  var el = (map[field] && $(map[field])) || (form.elements && form.elements[field]);
  if (el && el.closest) { var af = el.closest('.af'); if (af) af.classList.add('bad'); }
}
function clearBad(form) { form.querySelectorAll('.af.bad').forEach(function (a) { a.classList.remove('bad'); }); }
function busy(id, b) { var el = $(id); if (el) el.disabled = b; }

function api(method, path, body, opt) {
  opt = opt || {};
  var h = {}, init = { method: method, headers: h, credentials: 'same-origin' };
  if (S.csrf && method !== 'GET') h['X-CSRF-Token'] = S.csrf;
  if (opt.raw) { h['Content-Type'] = opt.type; init.body = opt.raw; }
  else if (body !== undefined) { h['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  return fetch('/api' + path, init).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (j) {
      if (!r.ok) { var e = new Error(j.error || 'server'); e.status = r.status; e.data = j; throw e; }
      return j;
    });
  }, function () { var e = new Error('network'); e.data = {}; throw e; });
}
function sessionLost(e) {
  if (e.status === 401 || e.message === 'csrf') {
    S.me = null; S.csrf = null;
    location.hash = '#signin'; route();
    setMsg('m-signin', ERR.unauthorized);
    return true;
  }
  return false;
}

/* ---------- routing ---------- */
function show(v) {
  VIEWS.forEach(function (x) { $('v-' + x).hidden = x !== v; });
  if (v === 'dash') renderDash();
}
function route() {
  if (!S.cfg) return;
  var h = location.hash.replace('#', '');
  if (h.indexOf('reset=') === 0) { S.token = h.slice(6); history.replaceState(null, '', location.pathname + '#reset'); h = 'reset'; }
  if (S.me) return show('dash');
  if (h === 'reset' && S.token) return show('reset');
  if (h === 'signup' || h === 'forgot') return show(h);
  show('signin');
}
window.addEventListener('hashchange', route);

function onAuth(me) {
  if (me.user.role === 'admin') { location.href = '../admin/'; return; }
  S.me = me; S.csrf = me.csrf;
  ['si-pw', 'su-pw', 'su-pw2'].forEach(function (i) { $(i).value = ''; });
  fillForm(me.registration);
  location.hash = '#dash'; show('dash');
  window.scrollTo(0, 0);
}

/* ---------- static pieces built from the server config ---------- */
function opt(select, value, bn, en) {
  var o = document.createElement('option'); o.value = value;
  o.setAttribute('data-bn', bn); o.setAttribute('data-en', en); select.appendChild(o);
}
function buildStatic() {
  var c = S.cfg, sb = $('p-batch'), ss = $('p-session'), sg = $('p-gown'), sn = $('p-guests');
  [sb, ss, sg].forEach(function (s) { opt(s, '', 'নির্বাচন করুন', 'Select'); });
  for (var i = 1; i <= 20; i++) opt(sb, i, bnd(i), String(i));
  c.sessions.forEach(function (x) { opt(ss, x, bnd(x), x); });
  c.gowns.forEach(function (x) { opt(sg, x, x, x); });
  for (var g = 0; g <= c.max_guests; g++) opt(sn, g, bnd(g), String(g));
  c.payment_methods.forEach(renderPayCard);
  $('su-closed').hidden = c.registration_open;
  $('su-btn').disabled = !c.registration_open;
  applyLang(document);
}
function renderPayCard(m) {
  var lab = document.createElement('label'); lab.className = 'pay'; lab.style.setProperty('--c', m.color);
  var r = document.createElement('input'); r.type = 'radio'; r.name = 'pay_method'; r.value = m.name; lab.appendChild(r);
  var t = document.createElement('span'); t.className = 'tick'; t.textContent = '✓'; lab.appendChild(t);
  var n = document.createElement('b'); n.className = 'pname'; n.textContent = m.name; lab.appendChild(n);
  var num_ = document.createElement('div'); num_.className = 'pnum';
  if (m.number) num_.textContent = m.number;
  else { num_.classList.add('empty'); num_.setAttribute('data-bn', 'নম্বর যোগ করা হবে'); num_.setAttribute('data-en', 'Number to be added'); }
  lab.appendChild(num_);
  var q = document.createElement('div'); q.className = 'pqr';
  var im = document.createElement('img'); im.alt = m.name + ' QR'; im.src = '/' + m.qr;
  im.onerror = function () { q.classList.add('empty'); im.remove(); };
  var ph = document.createElement('span'); ph.className = 'qrph'; ph.setAttribute('data-bn', 'QR কোড'); ph.setAttribute('data-en', 'QR code');
  q.appendChild(im); q.appendChild(ph); lab.appendChild(q);
  if (m.number) {
    var cp = document.createElement('button'); cp.type = 'button'; cp.className = 'copy';
    cp.setAttribute('data-bn', 'নম্বর কপি করুন'); cp.setAttribute('data-en', 'Copy number');
    cp.addEventListener('click', function (e) {
      e.preventDefault(); e.stopPropagation();
      try { navigator.clipboard.writeText(m.number); } catch (x) {}
      cp.textContent = lang === 'bn' ? 'কপি হয়েছে ✓' : 'Copied ✓';
      setTimeout(function () { cp.textContent = cp.getAttribute('data-' + lang); }, 1500);
    });
    lab.appendChild(cp);
  }
  $('paygrid').appendChild(lab);
}

/* ---------- dashboard ---------- */
function editable() {
  var r = S.me.registration;
  return S.cfg.registration_open && (r.status === 'draft' || r.status === 'rejected');
}
function complete1(r) {
  return !!(r.batch && r.department && r.session && r.gown &&
    (r.guests < 1 || r.guest1) && (r.guests < 2 || r.guest2));
}
function fillForm(r) {
  $('p-batch').value = r.batch || ''; $('p-department').value = r.department || '';
  $('p-session').value = r.session || ''; $('p-gown').value = r.gown || '';
  $('p-workplace').value = r.workplace || ''; $('p-guests').value = r.guests;
  $('p-g1').value = r.guest1 || ''; $('p-g2').value = r.guest2 || '';
  if (r.pay_method) { var rd = document.querySelector('input[name=pay_method][value="' + r.pay_method + '"]'); if (rd) rd.checked = true; }
  $('p-from').value = r.pay_from || ''; $('p-txn').value = r.txn || '';
  guestsChanged();
}
function guestsChanged() {
  var n = +$('p-guests').value;
  $('g1w').hidden = n < 1; $('g2w').hidden = n < 2;
  if (S.cfg) $('total').textContent = money(S.cfg.fee_graduate + n * S.cfg.fee_guest);
}
function kv(dl, bn, en, val) {
  if (val === null || val === undefined || val === '') return;
  var dt = document.createElement('dt'); dt.setAttribute('data-bn', bn); dt.setAttribute('data-en', en); dt.textContent = lang === 'bn' ? bn : en;
  var dd = document.createElement('dd'); dd.textContent = val;
  dl.appendChild(dt); dl.appendChild(dd);
}
function renderDash() {
  if (!S.me) return;
  var u = S.me.user, r = S.me.registration, c = S.cfg;
  $('uname').textContent = u.name;
  $('uinfo').textContent = (lang === 'bn' ? 'রোল ' : 'Roll ') + u.roll + ' · ' + u.mobile + ' · ' + u.email;
  var b = $('stbadge'); b.className = 'badge ' + r.status; b.textContent = STATUS[r.status][lang];

  var notice = $('dnotice'); notice.textContent = '';
  function note(text, cls) { var p = document.createElement('p'); p.className = 'anote ' + (cls || ''); p.textContent = text; notice.appendChild(p); }
  if (r.status === 'rejected') note((lang === 'bn' ? 'আপনার নিবন্ধনে সংশোধন প্রয়োজন: ' : 'Your registration needs changes: ') + (r.admin_note || '') + (lang === 'bn' ? ' — ঠিক করে আবার জমা দিন।' : ' — please fix it and submit again.'), 'rej');
  if (!c.registration_open && (r.status === 'draft' || r.status === 'rejected')) note(lang === 'bn' ? 'নিবন্ধন এখন চালু নেই। চালু হলে এখানে সম্পন্ন করতে পারবেন।' : 'Registration is not open right now. You can complete it here once it opens.');

  var done = r.status === 'submitted' || r.status === 'confirmed';
  $('done').hidden = !done; $('done').className = 'donecard ' + r.status;
  $('stepsList').hidden = done;
  if (done) {
    $('dn-title').textContent = r.status === 'confirmed'
      ? (lang === 'bn' ? 'অভিনন্দন! আপনার নিবন্ধন নিশ্চিত হয়েছে।' : 'Congratulations! Your registration is confirmed.')
      : (lang === 'bn' ? 'আপনার নিবন্ধন জমা হয়েছে' : 'Your registration has been submitted');
    $('dn-text').textContent = r.status === 'confirmed'
      ? (lang === 'bn' ? 'রেফারেন্স নম্বরটি সংরক্ষণ করুন। আপনার ইমেইলেও নিশ্চিতকরণ পাঠানো হয়েছে।' : 'Keep your reference number. A confirmation was also sent to your e-mail.')
      : (lang === 'bn' ? 'পেমেন্ট যাচাইয়ের পর অফিস নিশ্চিত করবে। নিশ্চিত হলে ইমেইলে জানানো হবে।' : 'The office will confirm after verifying your payment. We will e-mail you.');
    var dl = $('dn-kv'); dl.textContent = '';
    kv(dl, 'রেফারেন্স', 'Reference', r.ref); kv(dl, 'ব্যাচ', 'Batch', r.batch); kv(dl, 'সেশন', 'Session', r.session);
    kv(dl, 'বিভাগ', 'Department', r.department); kv(dl, 'গাউনের মাপ', 'Gown size', r.gown); kv(dl, 'অতিথি', 'Guests', r.guests);
    kv(dl, 'মোট ফি', 'Total fee', money(r.total)); kv(dl, 'পেমেন্টের মাধ্যম', 'Paid by', r.pay_method);
    kv(dl, 'যে নম্বর থেকে', 'Sent from', r.pay_from); kv(dl, 'ট্রানজেকশন আইডি', 'Transaction ID', r.txn);
  }
  var ok1 = complete1(r);
  $('tk1').hidden = !ok1; $('tk2').hidden = !r.has_photo; $('tk3').hidden = true;
  var can = editable();
  $('stepsList').querySelectorAll('input,select,button').forEach(function (el) { el.disabled = !can; });
  var ready = ok1 && r.has_photo;
  $('btn-submit').disabled = !can || !ready;
  $('submit-hint').textContent = !can ? '' : (ready ? '' : (lang === 'bn' ? 'জমা দেওয়ার আগে ধাপ ১ সংরক্ষণ করুন ও ছবি দিন।' : 'Save step 1 and add your photo before submitting.'));
  var img = $('phimg');
  if (S.preview) img.src = S.preview; else if (r.has_photo) img.src = '/api/photo?v=' + r.photo_v; else img.removeAttribute('src');
  img.hidden = !(S.preview || r.has_photo); $('phempty').hidden = !img.hidden;
  guestsChanged();
}

function profileBody() {
  var b = { workplace: $('p-workplace').value, guests: +$('p-guests').value, guest1: $('p-g1').value, guest2: $('p-g2').value };
  if ($('p-batch').value) b.batch = +$('p-batch').value;
  if ($('p-department').value.trim()) b.department = $('p-department').value;
  if ($('p-session').value) b.session = $('p-session').value;
  if ($('p-gown').value) b.gown = $('p-gown').value;
  return b;
}
function saveProfile() {
  return api('PUT', '/registration', profileBody()).then(function (j) { S.me.registration = j.registration; return j; });
}

/* ---------- events ---------- */
function bind(id, fn) { $(id).addEventListener('submit', function (e) { e.preventDefault(); clearBad(this); fn(this); }); }

bind('f-signin', function () {
  var id = $('si-id').value.trim(), pw = $('si-pw').value;
  if (!id || !pw) return setMsg('m-signin', P('মোবাইল/ইমেইল/রোল নম্বর ও পাসওয়ার্ড দিন।', 'Enter your mobile / e-mail / Roll No and password.'));
  busy('si-btn', true); setMsg('m-signin', null);
  api('POST', '/login', { id: id, password: pw }).then(onAuth)
    .catch(function (e) { setMsg('m-signin', errMsg(e)); })
    .then(function () { busy('si-btn', false); });
});

bind('f-signup', function (f) {
  var v = { name: $('su-name').value, roll: $('su-roll').value, mobile: $('su-mobile').value, email: $('su-email').value, password: $('su-pw').value };
  for (var k in v) if (!v[k].trim()) { markBad(f, k); return setMsg('m-signup', P('সবগুলো ঘর পূরণ করুন।', 'Please fill in every field.')); }
  if (v.password !== $('su-pw2').value) { markBad(f, 'password2'); return setMsg('m-signup', P('দুটি পাসওয়ার্ড মেলেনি।', 'The two passwords do not match.')); }
  busy('su-btn', true); setMsg('m-signup', null);
  api('POST', '/signup', v).then(onAuth)
    .catch(function (e) { markBad(f, (e.data || {}).field); setMsg('m-signup', errMsg(e)); })
    .then(function () { busy('su-btn', false && S.cfg.registration_open); $('su-btn').disabled = !S.cfg.registration_open; });
});

bind('f-forgot', function () {
  var id = $('fg-id').value.trim();
  if (!id) return setMsg('m-forgot', FIELD.id);
  busy('fg-btn', true);
  api('POST', '/forgot', { id: id })
    .then(function () { setMsg('m-forgot', P('যদি অ্যাকাউন্ট থাকে, ইমেইলে একটি লিংক পাঠানো হয়েছে। স্প্যাম ফোল্ডারও দেখুন।', 'If an account exists, a link has been e-mailed. Check your spam folder too.'), 'ok'); })
    .catch(function (e) { setMsg('m-forgot', errMsg(e)); })
    .then(function () { busy('fg-btn', false); });
});

bind('f-reset', function (f) {
  var pw = $('rs-pw').value;
  if (pw !== $('rs-pw2').value) return setMsg('m-reset', P('দুটি পাসওয়ার্ড মেলেনি।', 'The two passwords do not match.'));
  busy('rs-btn', true);
  api('POST', '/reset', { token: S.token, password: pw })
    .then(function () {
      S.token = null; $('rs-pw').value = ''; $('rs-pw2').value = '';
      location.hash = '#signin'; route();
      setMsg('m-signin', P('পাসওয়ার্ড বদলানো হয়েছে। এখন সাইন ইন করুন।', 'Your password was changed. Please sign in.'), 'ok');
    })
    .catch(function (e) { markBad(f, (e.data || {}).field); setMsg('m-reset', errMsg(e)); })
    .then(function () { busy('rs-btn', false); });
});

bind('f-profile', function (f) {
  setMsg('m-profile', null);
  saveProfile().then(function () { renderDash(); setMsg('m-profile', P('সংরক্ষিত হয়েছে ✓', 'Saved ✓'), 'ok'); })
    .catch(function (e) { if (!sessionLost(e)) setMsg('m-profile', errMsg(e)); });
});
$('p-guests').addEventListener('change', guestsChanged);

$('p-photo').addEventListener('change', function () {
  var f = this.files[0]; setMsg('m-photo', null);
  if (!f) return;
  if (['image/jpeg', 'image/png', 'image/webp'].indexOf(f.type) < 0) { this.value = ''; return setMsg('m-photo', ERR.photo_type); }
  if (f.size > S.cfg.photo_max_bytes) { this.value = ''; return setMsg('m-photo', ERR.photo_too_large); }
  if (S.preview) URL.revokeObjectURL(S.preview);
  S.preview = URL.createObjectURL(f); renderDash();
  var inp = this;
  api('PUT', '/registration/photo', undefined, { raw: f, type: f.type })
    .then(function (j) { S.me.registration = j.registration; renderDash(); setMsg('m-photo', P('ছবি আপলোড হয়েছে ✓', 'Photo uploaded ✓'), 'ok'); })
    .catch(function (e) {
      URL.revokeObjectURL(S.preview); S.preview = null; inp.value = ''; renderDash();
      if (!sessionLost(e)) setMsg('m-photo', errMsg(e));
    });
});

bind('f-pay', function () {
  var m = document.querySelector('input[name=pay_method]:checked');
  var body = { pay_method: m ? m.value : '', pay_from: $('p-from').value.trim(), txn: $('p-txn').value.trim() };
  setMsg('m-submit', null);
  if (!body.pay_method) return setMsg('m-submit', FIELD.pay_method);
  if (!body.pay_from) return setMsg('m-submit', FIELD.pay_from);
  if (!body.txn) return setMsg('m-submit', FIELD.txn);
  if (!$('p-agree').checked) return setMsg('m-submit', P('নিশ্চিত করতে টিক দিন।', 'Please tick the confirmation box.'));
  busy('btn-submit', true);
  saveProfile().then(function () { return api('POST', '/registration/submit', body); })
    .then(function (j) { S.me.registration = j.registration; S.preview = null; renderDash(); window.scrollTo(0, 0); })
    .catch(function (e) { if (!sessionLost(e)) { setMsg('m-submit', errMsg(e)); renderDash(); } });
});

bind('f-pw', function (f) {
  var cur = $('ac-cur').value, nw = $('ac-new').value;
  if (!cur || !nw) return setMsg('m-pw', P('দুটি ঘরই পূরণ করুন।', 'Fill in both fields.'));
  api('POST', '/password', { current: cur, password: nw })
    .then(function () { $('ac-cur').value = ''; $('ac-new').value = ''; setMsg('m-pw', P('পাসওয়ার্ড বদলানো হয়েছে ✓', 'Password changed ✓'), 'ok'); })
    .catch(function (e) { markBad(f, (e.data || {}).field); if (!sessionLost(e)) setMsg('m-pw', errMsg(e)); });
});

$('btn-logout').addEventListener('click', function () {
  api('POST', '/logout').catch(function () {}).then(function () {
    S.me = null; S.csrf = null; S.preview = null;
    $('p-photo').value = '';
    location.hash = '#signin'; route();
  });
});

document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('.eye');
  if (!b) return;
  var i = b.parentNode.querySelector('input'); i.type = i.type === 'password' ? 'text' : 'password';
});
document.addEventListener('input', function (e) { var a = e.target.closest && e.target.closest('.af'); if (a) a.classList.remove('bad'); });

window.onLang = function () {
  refreshMsgs();
  if (S.me && !$('v-dash').hidden) renderDash();
  var d = $('dn-kv'); if (d) applyLang(d);
};

/* ---------- start ---------- */
api('GET', '/config').then(function (c) {
  S.cfg = c; buildStatic();
  return api('GET', '/me').then(function (me) { S.me = me; S.csrf = me.csrf; if (me.user.role === 'admin') { S.me = null; S.csrf = null; } else fillForm(me.registration); }).catch(function () {});
}).then(function () { route(); applyLang(document); }, function (e) {
  S.cfg = { registration_open: false, sessions: [], gowns: [], payment_methods: [], max_guests: 2, fee_graduate: 0, fee_guest: 0, photo_max_bytes: 1048576 };
  show('signin'); setMsg('m-signin', errMsg(e));
});
})();
