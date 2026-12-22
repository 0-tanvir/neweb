var ROOT = document.currentScript.src.replace(/[^\/]*$/,'');
var lang = 'bn', statusKey = null, ref = '';
function $(id){return document.getElementById(id)}
function num(n){var t=String(n);return lang==='bn'?t.replace(/\d/g,function(c){return '০১২৩৪৫৬৭৮৯'[c]}):t}
var MSG = {
  sending:{bn:'জমা হচ্ছে…',en:'Submitting…'},
  ok:{bn:'নিবন্ধনের তথ্য জমা হয়েছে। পেমেন্ট যাচাইয়ের পর নিশ্চিত করা হবে। রেফারেন্স: ',en:'Your registration was received. It will be confirmed after payment is verified. Reference: '},
  dup:{bn:'এই স্টুডেন্ট আইডি দিয়ে আগেই নিবন্ধন করা হয়েছে।',en:'This student ID is already registered.'},
  duptxn:{bn:'এই ট্রানজেকশন আইডি আগেই ব্যবহৃত হয়েছে।',en:'This transaction ID has already been used.'},
  photofail:{bn:'ছবিটি গ্রহণ করা যায়নি। অন্য ছবি দিয়ে চেষ্টা করুন।',en:'The photo was not accepted. Please try another photo.'},
  fail:{bn:'জমা দেওয়া যায়নি। আবার চেষ্টা করুন অথবা অফিসে যোগাযোগ করুন।',en:'Submission failed. Please try again or contact the office.'}
};
function showStatus(){
  var el=$('status'); if(!el) return;
  el.textContent = statusKey ? MSG[statusKey][lang] + (statusKey==='ok'?ref:'') : '';
  el.className = 'status' + (statusKey==='ok'||statusKey==='sending'?'':' err');
}
function updateForm(){
  if(!$('regform')) return;
  var n=+$('guests').value;
  document.querySelectorAll('.g').forEach(function(el,i){
    el.hidden = i>=n; var f=el.querySelector('input'); f.required=i<n; if(i>=n) f.value='';
  });
  $('total').textContent = '৳' + num((6000+1500*n).toLocaleString('en-IN'));
}
function setLang(l){
  lang=l; document.documentElement.lang=l;
  document.querySelectorAll('[data-en]').forEach(function(el){el.textContent=el.getAttribute('data-'+l)});
  document.querySelectorAll('[data-set]').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.set===l)});
  document.title = ($('regform') ? (l==='bn'?'সমাবর্তন নিবন্ধন':'Convocation Registration') : (l==='bn'?'প্রথম সমাবর্তন':'First Convocation'))+' | First Capital University of Bangladesh';
  if($('payinfo')) $('payinfo').textContent = PAYMENT_INFO[l] || '';
  document.querySelectorAll('[data-ph-en]').forEach(function(el){el.placeholder=el.getAttribute('data-ph-'+l)});
  showPhotoErr();
  if(CONVOCATION_DATE && $('dateval')) $('dateval').textContent = new Date(CONVOCATION_DATE).toLocaleDateString(l==='bn'?'bn-BD':'en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Dhaka'});
  updateForm(); showStatus(); showCheck(); tick();
  try{localStorage.setItem('fcub-lang',l)}catch(e){}
}
function tick(){
  if(!CONVOCATION_DATE || !$('d')) return;
  var t=Math.max(0,new Date(CONVOCATION_DATE).getTime()-Date.now());
  [['d',t/864e5],['h',t%864e5/36e5],['m',t%36e5/6e4],['s',t%6e4/1e3]].forEach(function(x){
    $(x[0]).textContent=num(String(Math.floor(x[1])).padStart(2,'0'));
  });
}

/* ----- payment cards ----- */
function renderPay(){
  var g=$('paygrid'); if(!g) return;
  PAYMENT_METHODS.forEach(function(m){
    var lab=document.createElement('label'); lab.className='pay'; lab.style.setProperty('--c',m.color);
    var r=document.createElement('input'); r.type='radio'; r.name='pay_method'; r.value=m.name; r.required=true; lab.appendChild(r);
    var t=document.createElement('span'); t.className='tick'; t.textContent='✓'; lab.appendChild(t);
    var n=document.createElement('b'); n.className='pname'; n.textContent=m.name; lab.appendChild(n);
    var num=document.createElement('div'); num.className='pnum';
    if(m.number){
      num.textContent=m.number;
    } else {
      num.classList.add('empty'); num.setAttribute('data-bn','নম্বর যোগ করা হবে'); num.setAttribute('data-en','Number to be added');
    }
    lab.appendChild(num);
    var q=document.createElement('div'); q.className='pqr';
    var im=document.createElement('img'); im.alt=m.name+' QR'; im.src=ROOT+m.qr;
    im.onerror=function(){q.classList.add('empty'); im.remove()};
    var ph=document.createElement('span'); ph.className='qrph'; ph.setAttribute('data-bn','QR কোড'); ph.setAttribute('data-en','QR code');
    q.appendChild(im); q.appendChild(ph); lab.appendChild(q);
    if(m.number){
      var c=document.createElement('button'); c.type='button'; c.className='copy'; c.setAttribute('data-bn','নম্বর কপি করুন'); c.setAttribute('data-en','Copy number');
      c.addEventListener('click',function(e){
        e.preventDefault(); e.stopPropagation();
        try{navigator.clipboard.writeText(m.number)}catch(x){}
        c.textContent = lang==='bn'?'কপি হয়েছে ✓':'Copied ✓';
        setTimeout(function(){c.textContent=c.getAttribute('data-'+lang)},1500);
      });
      lab.appendChild(c);
    }
    g.appendChild(lab);
  });
}

/* ----- photo (max 1 MB) ----- */
var photoErr=null, PHOTO_MAX=1048576, PHOTO_TYPES=['image/jpeg','image/png','image/webp'];
var PHOTO_MSG={type:{bn:'শুধু JPG, PNG বা WebP ছবি দেওয়া যাবে।',en:'Only JPG, PNG or WebP photos are allowed.'},
               size:{bn:'ছবির আকার ১ MB-এর বেশি হতে পারবে না।',en:'The photo must be 1 MB or smaller.'}};
function showPhotoErr(){var e=$('photoerr'); if(e) e.textContent = photoErr ? PHOTO_MSG[photoErr][lang] : ''}
function photoCheck(){
  var inp=$('photo'), img=$('phimg'), f=inp.files[0];
  if(img.src && img.src.indexOf('blob:')===0) URL.revokeObjectURL(img.src);
  photoErr=null;
  if(f && PHOTO_TYPES.indexOf(f.type)<0) photoErr='type';
  else if(f && f.size>PHOTO_MAX) photoErr='size';
  if(photoErr) inp.value='';
  var ok=inp.files.length>0;
  if(ok) img.src=URL.createObjectURL(inp.files[0]); else img.removeAttribute('src');
  img.hidden=!ok; $('phempty').hidden=ok;
  showPhotoErr();
}
function toBase64(file){
  return new Promise(function(res,rej){
    var r=new FileReader(); r.onload=function(){res(String(r.result).split(',')[1])}; r.onerror=rej; r.readAsDataURL(file);
  });
}

var form=$('regform'), btn=form && form.querySelector('button[type=submit]');
$('yr').textContent=new Date().getFullYear();
if(CONVOCATION_DATE && $('countdown')){$('countdown').hidden=false; setInterval(tick,1000)}
document.querySelectorAll('[data-set]').forEach(function(b){b.addEventListener('click',function(){setLang(b.dataset.set)})});
if(form){
if(!FORM_ENDPOINT){$('closed').hidden=false; btn.disabled=true}
$('guests').addEventListener('change',updateForm);
$('photo').addEventListener('change',photoCheck);
form.addEventListener('submit',function(e){
  e.preventDefault();
  if(!FORM_ENDPOINT) return;
  var file=$('photo').files[0];
  if(!file || file.size>PHOTO_MAX || PHOTO_TYPES.indexOf(file.type)<0){photoCheck(); return}
  btn.disabled=true; statusKey='sending'; showStatus();
  toBase64(file).then(function(b64){
    var p=new URLSearchParams();
    new FormData(form).forEach(function(v,k){ if(typeof v==='string') p.append(k,v) });
    p.append('photo_data',b64); p.append('photo_type',file.type);
    return fetch(FORM_ENDPOINT,{method:'POST',body:p});
  })
    .then(function(r){return r.json()})
    .then(function(r){
      if(r.ok){statusKey='ok'; ref=r.ref; form.reset(); photoCheck(); updateForm()}
      else statusKey = ({duplicate:'dup',duplicate_txn:'duptxn',photo:'photofail'})[r.error] || 'fail';
    })
    .catch(function(){statusKey='fail'})
    .then(function(){btn.disabled=false; showStatus()});
});
}
/* eligibility check (rules only; it does not look up student records) */
function showCheck(){
  var el=$('cresult'); if(!el) return;
  var s=$('csession').value, d=$('cdegree').value;
  if(!s||!d){el.textContent='';return}
  var ok=s==='yes'&&d==='yes';
  el.className='status'+(ok?'':' err');
  el.textContent= ok
    ? (lang==='bn'?'আপনি প্রাথমিকভাবে যোগ্য। চূড়ান্ত নিশ্চিতকরণ বিশ্ববিদ্যালয় অফিস করবে।':'You appear to be eligible. The university office gives final confirmation.')
    : (lang==='bn'?'আপনি যোগ্য নাও হতে পারেন। অনুগ্রহ করে অফিসে যোগাযোগ করুন: +880 761-62722':'You may not be eligible. Please contact the office: +880 761-62722');
}
if($('checkform')){
  $('checkform').addEventListener('submit',function(e){e.preventDefault();showCheck()});
  $('checkform').addEventListener('change',function(){$('cresult').textContent=''});
}
renderPay();
if(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches){var bv=document.querySelector('.bgvideo'); if(bv) bv.pause()}
var saved; try{saved=localStorage.getItem('fcub-lang')}catch(e){}
setLang(saved==='en'?'en':'bn');
/* opening the files directly from a computer: folders need index.html */
if(location.protocol==='file:') document.querySelectorAll('a[href]').forEach(function(x){
  var h=x.getAttribute('href');
  if(h.indexOf('http')!==0 && /\/(#.*)?$/.test(h)) x.setAttribute('href',h.replace(/\/(#.*)?$/,'/index.html$1'));
});
