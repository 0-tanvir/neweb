var lang = 'bn';
function $(id){return document.getElementById(id)}
function num(n){var t=String(n);return lang==='bn'?t.replace(/\d/g,function(c){return '০১২৩৪৫৬৭৮৯'[c]}):t}
function applyLang(root){
  root=root||document;
  root.querySelectorAll('[data-en]').forEach(function(el){el.textContent=el.getAttribute('data-'+lang)});
  root.querySelectorAll('[data-ph-en]').forEach(function(el){el.placeholder=el.getAttribute('data-ph-'+lang)});
  root.querySelectorAll('[data-label-en]').forEach(function(el){el.setAttribute('aria-label',el.getAttribute('data-label-'+lang))});
}
function setLang(l){
  lang=l; document.documentElement.lang=l;
  applyLang(document);
  document.querySelectorAll('[data-set]').forEach(function(b){b.setAttribute('aria-pressed',b.dataset.set===l)});
  var b=document.body;
  document.title=(b.getAttribute('data-title-'+l)||(l==='bn'?'প্রথম সমাবর্তন':'First Convocation'))+' | First Capital University of Bangladesh';
  if(typeof CONVOCATION_DATE!=='undefined' && CONVOCATION_DATE && $('dateval')) $('dateval').textContent=new Date(CONVOCATION_DATE).toLocaleDateString(l==='bn'?'bn-BD':'en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'Asia/Dhaka'});
  showCheck(); tick();
  if(window.onLang) window.onLang(l);
  try{localStorage.setItem('fcub-lang',l)}catch(e){}
}
function tick(){
  if(typeof CONVOCATION_DATE==='undefined' || !CONVOCATION_DATE || !$('d')) return;
  var t=Math.max(0,new Date(CONVOCATION_DATE).getTime()-Date.now());
  [['d',t/864e5],['h',t%864e5/36e5],['m',t%36e5/6e4],['s',t%6e4/1e3]].forEach(function(x){
    $(x[0]).textContent=num(String(Math.floor(x[1])).padStart(2,'0'));
  });
}
if($('yr')) $('yr').textContent=new Date().getFullYear();
if(typeof CONVOCATION_DATE!=='undefined' && CONVOCATION_DATE && $('countdown')){$('countdown').hidden=false; setInterval(tick,1000)}
document.querySelectorAll('[data-set]').forEach(function(b){b.addEventListener('click',function(){setLang(b.dataset.set)})});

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
var bv=document.querySelector('.bgvideo');
if(bv && window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches) bv.pause();
var saved; try{saved=localStorage.getItem('fcub-lang')}catch(e){}
setLang(saved==='en'?'en':'bn');
