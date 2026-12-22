/** Paste into Extensions > Apps Script of a NEW Google Sheet, then Deploy > New deployment >
 *  Web app (Execute as: Me, Who has access: Anyone). Authorize Drive access when asked.
 *  Put the /exec URL in FORM_ENDPOINT (config.js).
 *  Photos are saved in your Google Drive (folder below) and stay private; the sheet holds the link. */
var PHOTO_FOLDER_NAME = 'FCUB convocation photos';
var MAX_PHOTO = 1048576; // 1 MB
var FIELDS = ['name_en','name_bn','student_id','batch','department','session','gown','workplace','mobile','email','guests','guest1','guest2','pay_method','pay_from','txn'];
var REQUIRED = ['name_en','student_id','batch','department','session','gown','mobile','email','pay_method','pay_from','txn'];
var METHODS = ['bKash','Nagad','Rocket'];
var HEADER = ['time','reference'].concat(FIELDS, ['photo','total','verified']);
var PHONE = /^(\+?88)?01[3-9][0-9]{8}$/;

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var p = e.parameter;
    var s = function (k) { return String(p[k] || '').trim(); };
    var guests = Number(p.guests), batch = Number(p.batch);
    var bad = REQUIRED.some(function (k) { return !s(k); }) ||
      [0, 1, 2].indexOf(guests) < 0 ||
      !(batch >= 1 && batch <= 20 && batch % 1 === 0) ||
      ['XL', 'XXL'].indexOf(s('gown')) < 0 ||
      METHODS.indexOf(s('pay_method')) < 0 ||
      !PHONE.test(s('mobile')) || !PHONE.test(s('pay_from')) ||
      s('email').indexOf('@') < 1;
    if (bad) return reply({ ok: false, error: 'invalid' });

    // photo: decode and check size + real file type
    var bytes, mime = String(p.photo_type || '');
    try { bytes = Utilities.base64Decode(String(p.photo_data || '')); } catch (x) { return reply({ ok: false, error: 'photo' }); }
    var b = bytes.map(function (v) { return v & 255; });
    var kind = (b[0] === 255 && b[1] === 216 && b[2] === 255) ? 'jpg'
      : (b[0] === 137 && b[1] === 80 && b[2] === 78 && b[3] === 71) ? 'png'
      : (b[0] === 82 && b[1] === 73 && b[2] === 70 && b[3] === 70 && b[8] === 87 && b[9] === 69 && b[10] === 66 && b[11] === 80) ? 'webp' : '';
    if (!kind || bytes.length > MAX_PHOTO || bytes.length < 100) return reply({ ok: false, error: 'photo' });
    mime = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' }[kind];

    var sheet = SpreadsheetApp.getActiveSpreadsheet().getSheets()[0];
    if (sheet.getLastRow() === 0) sheet.appendRow(HEADER);
    if (sheet.getRange(1, 1, 1, HEADER.length).getValues()[0].join('|') !== HEADER.join('|'))
      return reply({ ok: false, error: 'sheet_setup' }); // old sheet layout: use a new, empty sheet

    var n = sheet.getLastRow() - 1;
    function taken(field, value) {
      if (n < 1) return false;
      var col = 3 + FIELDS.indexOf(field);
      return sheet.getRange(2, col, n, 1).getDisplayValues().some(function (r) { return r[0].trim().toLowerCase() === value.toLowerCase(); });
    }
    if (taken('student_id', s('student_id'))) return reply({ ok: false, error: 'duplicate' });
    if (taken('txn', s('txn'))) return reply({ ok: false, error: 'duplicate_txn' });

    var ref = 'FCUB-' + Utilities.getUuid().slice(0, 8).toUpperCase();
    var file = getFolder().createFile(Utilities.newBlob(bytes, mime, s('student_id').replace(/[^A-Za-z0-9_-]/g, '_') + '_' + ref + '.' + kind));

    var values = FIELDS.map(function (k) {
      var v = s(k).slice(0, 120);
      return v ? "'" + v : ''; // keep as text: stops formulas, keeps leading zeros
    });
    sheet.appendRow([new Date(), ref].concat(values, [file.getUrl(), 6000 + 1500 * guests, '']));
    return reply({ ok: true, ref: ref });
  } finally {
    lock.releaseLock();
  }
}

function getFolder() {
  var it = DriveApp.getFoldersByName(PHOTO_FOLDER_NAME);
  return it.hasNext() ? it.next() : DriveApp.createFolder(PHOTO_FOLDER_NAME);
}

function reply(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
