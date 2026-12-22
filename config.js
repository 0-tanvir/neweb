/* ===== SETTINGS: edit this file ===== */
var CONVOCATION_DATE = null;   /* e.g. "2027-02-20T10:00:00+06:00". The countdown stays hidden while null. */
var FORM_ENDPOINT = "";        /* Google Apps Script web app URL (ends in /exec) */
var PAYMENT_INFO = { bn:"", en:"" };  /* optional extra note shown under the payment methods */

/* Payment methods. Fill in each number and put the QR image in the qr/ folder
   (bkash.png, nagad.png, rocket.png). An empty number shows "Number to be added". */
var PAYMENT_METHODS = [
  { name:"bKash",  number:"", qr:"qr/bkash.png",  color:"#e2136e" },
  { name:"Nagad",  number:"", qr:"qr/nagad.png",  color:"#f26522" },
  { name:"Rocket", number:"", qr:"qr/rocket.png", color:"#8c3494" }
];
/* ====================================== */
