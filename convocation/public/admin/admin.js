(function () {
'use strict';
var S = { csrf: null, uid: null, page: 1, total: 0, per: 50 };
function $(id) { return document.getElementById(id); }
function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
var ERR = { bad_credentials: 'Incorrect details or password.', rate_limited: 'Too many attempts. Try again later.', unauthorized: 'Session ended. Sign in again.',
  csrf: 'Session ended. Sign in again.', forbidden: 'This account is not allowed here.', network: 'Network problem.', server: 'Server error.',
  not_submitted: 'This graduate has not submitted yet.', invalid: 'Check the reason (at least 3 characters).' };
var LABEL = { draft: 'Not submitted', submitted: 'Pending', confirmed: 'Confirmed', rejected: 'Needs changes' };

function api(method, path, body) {
  var h = {}, init = { method: method, headers: h, credentials: 'same-origin' };
  if (S.csrf && method !== 'GET') h['X-CSRF-Token'] = S.csrf;
  if (body !== undefined) { h['Content-Type'] = 'application/json'; init.body = JSON.stringify(body); }
  return fetch('/api' + path, init).then(function (r) {
    return r.json().catch(function () { return {}; }).then(function (j) {
      if (!r.ok) { var e = new Error(j.error || 'server'); e.status = r.status; throw e; }
      return j;
    });
  }, function () { throw new Error('network'); });
}
function msg(id, t, ok) { var m = $(id); m.textContent = t || ''; m.className = 'amsg' + (ok ? ' ok' : ''); }
function lost(e) { if (e.status === 401 || e.message === 'csrf') { S.csrf = null; $('a-dlg').open && $('a-dlg').close(); showLogin(); msg('m-admin', ERR.unauthorized); return true; } return false; }
function showLogin() { $('a-login').hidden = false; $('a-panel').hidden = true; }
function showPanel(me) {
  S.csrf = me.csrf; $('a-login').hidden = true; $('a-panel').hidden = false;
  $('a-who').textContent = me.user.name + ' · ' + me.user.email;
  load(); summary();
}
function money(n) { return '৳' + Number(n || 0).toLocaleString('en-IN'); }
function fmt(ts) { return ts ? new Date(ts * 1000).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : ''; }

function qs() {
  var p = new URLSearchParams(); if ($('a-status').value) p.set('status', $('a-status').value);
  if ($('a-q').value.trim()) p.set('q', $('a-q').value.trim()); return p;
}
function summary() {
  api('GET', '/admin/summary').then(function (j) {
    var t = $('a-tiles'); t.textContent = '';
    [['Pending', j.counts.submitted], ['Confirmed', j.counts.confirmed], ['Needs changes', j.counts.rejected], ['Not submitted', j.counts.draft], ['Confirmed amount', money(j.confirmed_amount)]]
      .forEach(function (x) { var d = el('div', 'tile'); d.appendChild(el('b', '', x[1])); d.appendChild(el('span', '', x[0])); t.appendChild(d); });
  }).catch(lost);
}
function load() {
  var p = qs(); p.set('page', S.page);
  $('a-export').href = '/api/admin/export?' + qs().toString();
  api('GET', '/admin/list?' + p.toString()).then(function (j) {
    S.total = j.total; S.per = j.per;
    var tb = $('a-rows'); tb.textContent = '';
    j.rows.forEach(function (r) {
      var tr = el('tr'); tr.tabIndex = 0;
      [r.ref || '—', r.name, r.roll, r.batch || '', r.pay_method || '', r.txn || '', r.total ? money(r.total) : ''].forEach(function (v) { tr.appendChild(el('td', '', v)); });
      var td = el('td'); td.appendChild(el('span', 'badge ' + r.status, LABEL[r.status])); tr.appendChild(td);
      tr.addEventListener('click', function () { openDetail(r.uid); });
      tr.addEventListener('keydown', function (e) { if (e.key === 'Enter') openDetail(r.uid); });
      tb.appendChild(tr);
    });
    $('a-count').textContent = j.total + ' result' + (j.total === 1 ? '' : 's') + ' · page ' + j.page + ' of ' + Math.max(1, Math.ceil(j.total / j.per));
    $('a-prev').disabled = S.page <= 1; $('a-next').disabled = S.page * j.per >= j.total;
  }).catch(function (e) { if (!lost(e)) $('a-count').textContent = ERR[e.message] || ERR.server; });
}
function kv(dl, k, v) { if (v === null || v === undefined || v === '') return; dl.appendChild(el('dt', '', k)); dl.appendChild(el('dd', '', v)); }
function openDetail(uid) {
  S.uid = uid; msg('m-act', ''); $('a-note').value = '';
  api('GET', '/admin/reg/' + uid).then(function (j) {
    var r = j.registration;
    $('a-name').textContent = r.name;
    $('a-badge').className = 'badge ' + r.status; $('a-badge').textContent = LABEL[r.status];
    $('a-photo').src = r.has_photo ? '/api/admin/photo/' + uid + '?t=' + Date.now() : '';
    var dl = $('a-kv'); dl.textContent = '';
    kv(dl, 'Reference', r.ref); kv(dl, 'Roll', r.roll); kv(dl, 'Mobile', r.mobile); kv(dl, 'E-mail', r.email);
    kv(dl, 'Batch', r.batch); kv(dl, 'Session', r.session); kv(dl, 'Department', r.department); kv(dl, 'Gown', r.gown);
    kv(dl, 'Occupation / workplace', r.workplace); kv(dl, 'Guests', r.guests ? r.guests + ': ' + [r.guest1, r.guest2].filter(Boolean).join(', ') : '0');
    kv(dl, 'Amount due', r.total ? money(r.total) : ''); kv(dl, 'Paid by', r.pay_method); kv(dl, 'Sent from', r.pay_from);
    kv(dl, 'TrxID', r.txn); kv(dl, 'Submitted', fmt(r.submitted_at)); kv(dl, 'Last note', r.admin_note);
    var sub = r.status !== 'draft';
    ['a-confirm', 'a-reject', 'a-pending'].forEach(function (i) { $(i).disabled = !sub; });
    $('a-dlg').showModal();
  }).catch(function (e) { lost(e); });
}
function setStatus(status) {
  var body = { status: status }; if (status === 'rejected') body.note = $('a-note').value;
  msg('m-act', '');
  api('POST', '/admin/reg/' + S.uid + '/status', body).then(function () {
    $('a-dlg').close(); load(); summary();
  }).catch(function (e) { if (!lost(e)) msg('m-act', ERR[e.message] || ERR.server); });
}

$('f-admin').addEventListener('submit', function (e) {
  e.preventDefault();
  var id = $('ad-id').value.trim(), pw = $('ad-pw').value;
  if (!id || !pw) return msg('m-admin', 'Enter your e-mail/mobile and password.');
  $('ad-btn').disabled = true; msg('m-admin', '');
  api('POST', '/login', { id: id, password: pw }).then(function (me) {
    if (me.user.role !== 'admin') {
      S.csrf = me.csrf; return api('POST', '/logout').catch(function () {}).then(function () { S.csrf = null; msg('m-admin', ERR.forbidden); });
    }
    $('ad-pw').value = ''; showPanel(me);
  }).catch(function (er) { msg('m-admin', ERR[er.message] || ERR.server); }).then(function () { $('ad-btn').disabled = false; });
});
$('a-logout').addEventListener('click', function () { api('POST', '/logout').catch(function () {}).then(function () { S.csrf = null; showLogin(); }); });
$('a-status').addEventListener('change', function () { S.page = 1; load(); });
var t; $('a-q').addEventListener('input', function () { clearTimeout(t); t = setTimeout(function () { S.page = 1; load(); }, 300); });
$('a-prev').addEventListener('click', function () { S.page--; load(); });
$('a-next').addEventListener('click', function () { S.page++; load(); });
$('a-close').addEventListener('click', function () { $('a-dlg').close(); });
$('a-confirm').addEventListener('click', function () { setStatus('confirmed'); });
$('a-reject').addEventListener('click', function () { setStatus('rejected'); });
$('a-pending').addEventListener('click', function () { setStatus('submitted'); });

api('GET', '/me').then(function (me) { if (me.user.role === 'admin') showPanel(me); else showLogin(); }).catch(showLogin);
})();
