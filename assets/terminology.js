/* Per-episode terminology (术语表 / Terminology) for the tolk app.
   Standalone on purpose: it observes the existing player instead of
   modifying app.js, so parallel language work in app.js cannot clash.
   Data: terminology.json {episode_id: [[sv, zh, en, example_sv], ...]}
   (407 episodes, 4871 term instances, 871 unique Swedish terms).
   Clicking a term (or its + button) adds it to the existing vocab book
   (localStorage 'vocab', same {w,m,t} shape as subtitle word clicks).
   Meaning language follows the UI language: zh -> Chinese, en -> English,
   ar -> English primary + Chinese secondary (no Arabic glosses yet). */
(function(){
'use strict';
var CFG=window.APP_CFG||{};
if(CFG.kind!=='tolk')return;
var lang=(new URLSearchParams(location.search).get('lang'))||localStorage.getItem('tolk:lang')||'zh';
if(['zh','en','ar'].indexOf(lang)<0)lang='zh';
var L={
 zh:{title:'术语表',loading:'术语加载中…',fail:'术语加载失败，请检查网络后重新打开本集。',add:'＋生词',added:'已加入 ✓',addAll:'全部加入生词本',hint:'点术语加入/取消生词本',terms:'个术语',close:'收起术语表'},
 en:{title:'Terminology',loading:'Loading terminology…',fail:'Terminology failed to load. Check your connection and reopen this episode.',add:'+ Vocab',added:'Saved ✓',addAll:'Add all to vocab',hint:'Tap a term to save/remove',terms:'terms',close:'Collapse terminology'},
 ar:{title:'المصطلحات',loading:'جارٍ تحميل المصطلحات…',fail:'تعذّر تحميل المصطلحات. تحقق من الاتصال وأعد فتح الحلقة.',add:'+ مفردات',added:'تم الحفظ ✓',addAll:'إضافة الكل إلى المفردات',hint:'انقر على المصطلح لحفظه',terms:'مصطلحًا',close:'طيّ المصطلحات'}
}[lang];
var esc=function(s){return String(s==null?'':s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]})};
var meaning=function(t){return lang==='en'?t[2]:(lang==='ar'?t[2]:t[1])};

var style=document.createElement('style');
style.textContent=
'#termbox{margin-top:10px;border:1px solid #14532d;border-radius:12px;background:#fff;color:#1a1a1a;overflow:hidden}'+
'#termbox summary{cursor:pointer;padding:11px 14px;font-weight:700;font-size:15px;list-style:none;display:flex;align-items:center;gap:8px;min-height:44px}'+
'#termbox summary::-webkit-details-marker{display:none}'+
'#termbox summary .tcount{font-weight:400;font-size:13px;color:#666}'+
'#termbox summary .tchev{margin-left:auto;color:#14532d;font-size:20px;line-height:1;flex:none;transition:transform .2s}'+
'#termbox[open] summary .tchev{transform:rotate(180deg)}'+
'#termbox .tclose{display:none;font-weight:600;font-size:13px;color:#14532d;white-space:nowrap}'+'#termbox[open] .tclose{display:inline}'+'#termbox[open] .thint{display:none}'+'@media(max-width:560px){#termbox[open] .tclose{display:none}}'+
'#termbody{padding:0 12px 12px}'+
'.termrow{display:flex;gap:10px;align-items:flex-start;padding:9px 2px;border-top:1px solid #e5e7eb}'+
'.termrow .tsv{font-weight:700;cursor:pointer;border-bottom:1px dotted #14532d}'+
'.termrow .tmean{color:#374151}'+
'.termrow .tex{display:block;color:#6b7280;font-size:13px;margin-top:2px;line-height:1.45}'+
'.termrow .tadd{margin-left:auto;flex:none;min-width:76px;min-height:38px;border:1px solid #14532d;background:#f0fdf4;color:#14532d;border-radius:8px;cursor:pointer;font-size:13px;font-weight:600;white-space:nowrap}'+
'.termrow .tadd.done{background:#14532d;color:#fff}'+
'#termall{width:100%;min-height:42px;margin-top:10px;border:1px solid #14532d;background:#f0fdf4;color:#14532d;border-radius:9px;cursor:pointer;font-weight:700}'+
'@media(prefers-color-scheme:dark){#termbox{background:#1f2937;color:#e5e7eb}.termrow{border-color:#374151}.termrow .tmean{color:#d1d5db}.termrow .tex{color:#9ca3af}#termbox summary .tcount{color:#9ca3af}.termrow .tadd,#termall{background:#14532d;color:#fff}}';
document.head.appendChild(style);

var box=null,body=null,summaryCount=null;
var data=null,dataPromise=null,titleToId=null,currentId=null,wasOpen=false;

function ensureBox(){
  if(box&&document.body.contains(box))return box;
  var inner=document.querySelector('#player .inner');
  if(!inner)return null;
  box=document.createElement('details');box.id='termbox';
  box.innerHTML='<summary><span>'+esc(L.title)+'</span><span class="tcount"></span>'+
    '<span class="tcount thint">'+esc(L.hint)+'</span><span class="tclose">'+esc(L.close)+'</span><span class="tchev" aria-hidden="true">▼</span></summary>'+
    '<div id="termbody"></div>';
  inner.appendChild(box);
  body=box.querySelector('#termbody');
  summaryCount=box.querySelector('.tcount');
  box.addEventListener('toggle',function(){wasOpen=box.open;if(box.open&&currentId)renderTerms()});
  if(wasOpen)box.open=true;
  return box;
}
function loadData(){
  if(data)return Promise.resolve(data);
  if(!dataPromise){
    dataPromise=fetch('terminology.json?v=20261227-vocab3').then(function(r){
      if(!r.ok)throw new Error(r.status);return r.json();
    }).then(function(d){data=d;return d}).catch(function(e){dataPromise=null;throw e});
  }
  return dataPromise;
}
function loadTitles(){
  if(titleToId)return Promise.resolve(titleToId);
  var cat=CFG.catalog||'tolk-catalog.json';
  return fetch(cat).then(function(r){return r.json()}).then(function(d){
    titleToId={};
    (d.episodes||[]).forEach(function(e){titleToId[e.title]=e.id});
    return titleToId;
  }).catch(function(){titleToId={};return titleToId});
}
function vocabList(){try{return JSON.parse(localStorage.getItem('vocab')||'[]')}catch(e){return[]}}
function inVocab(sv){return vocabList().some(function(x){return x.w&&x.w.toLowerCase()===sv.toLowerCase()})}
var TRIVIAL=new Set(["hand", "tala", "ord", "höra", "ljud", "öra", "namn", "bild", "möte", "mat", "höja", "mål", "plan", "barn", "lön", "vård", "stöd", "oro", "elev", "hyra", "resa", "ben", "ont", "näsa", "fot", "hud", "led", "arm", "öga", "blod", "puls", "hals", "vikt", "make", "arv", "do", "förstå", "ursäkt", "tolk", "risk", "sömn", "rygg", "mage", "våld", "hot", "dom"]);
function addVocab(t){toggleVocab(t,true)}
function toggleVocab(t,onlyAdd){
  var v=vocabList();var ix=v.findIndex(function(x){return x.w&&x.w.toLowerCase()===t[0].toLowerCase()});
  if(ix>=0){if(!onlyAdd)v.splice(ix,1)}else v.push({w:t[0],m:meaning(t),forms:(window.__vocabForms?window.__vocabForms(t[0],[t[1],t[2]]):''),t:Date.now(),stage:0,due:Date.now()});
  try{localStorage.setItem('vocab',JSON.stringify(v))}catch(e){}
  if(typeof window.updVocabBtn==='function')window.updVocabBtn();
  return ix<0;
}
function renderTerms(){
  if(!ensureBox()||!currentId)return;
  var id=currentId;
  body.innerHTML='<p style="color:#666;margin:6px 2px">'+esc(L.loading)+'</p>';
  loadData().then(function(d){
    if(id!==currentId)return;
    var terms=(d[id]||[]).filter(function(t){return !TRIVIAL.has(String(t[0]).toLowerCase())});
    summaryCount.textContent='· '+terms.length+' '+L.terms;
    if(!terms.length){body.innerHTML='';return}
    body.innerHTML=terms.map(function(t,i){
      var done=inVocab(t[0]);
      var secondary=(lang==='ar'&&t[1]&&t[1]!==t[2])?' <span class="tex" style="display:inline">'+esc(t[1])+'</span>':'';
      return '<div class="termrow"><div><span class="tsv" data-term="'+i+'" role="button" tabindex="0" title="'+esc(L.add)+'">'+esc(t[0])+'</span>'+
        ' <span class="tmean">'+esc(meaning(t))+'</span>'+secondary+
        (t[3]?'<span class="tex">'+esc(t[3])+'</span>':'')+'</div>'+
        '<button class="tadd'+(done?' done':'')+'" data-add="'+i+'">'+esc(done?L.added:L.add)+'</button></div>';
    }).join('')+'<button id="termall">'+esc(L.addAll)+' ('+terms.length+')</button>';
    var mark=function(i){
      var b=body.querySelector('[data-add="'+i+'"]');
      if(b){var done=inVocab(terms[i][0]);b.textContent=done?L.added:L.add;b.classList.toggle('done',done)}
    };
    body.querySelectorAll('[data-add]').forEach(function(b){
      b.onclick=function(){var i=+b.dataset.add;toggleVocab(terms[i]);mark(i)};
    });
    body.querySelectorAll('[data-term]').forEach(function(el){
      var go=function(){var i=+el.dataset.term;toggleVocab(terms[i]);mark(i)};
      el.onclick=go;
      el.onkeydown=function(ev){if(ev.key==='Enter'||ev.key===' '){ev.preventDefault();go()}};
    });
    var all=body.querySelector('#termall');
    if(all)all.onclick=function(){terms.forEach(function(t,i){addVocab(t);mark(i)})};
  }).catch(function(){
    if(id===currentId)body.innerHTML='<p style="color:#b91c1c;margin:6px 2px">'+esc(L.fail)+'</p>';
  });
}
function setEpisode(id){
  if(!id||id===currentId){if(id)ensureBox();return}
  currentId=id;
  if(ensureBox()){
    if(summaryCount)summaryCount.textContent='';
    if(box.open)renderTerms();
    else loadData().then(function(d){ /* prefetch count only; body renders on open */
      if(currentId===id&&summaryCount)summaryCount.textContent='· '+((d[id]||[]).length)+' '+L.terms;
    }).catch(function(){});
  }
}
/* Episode open via list click: exact id. */
document.addEventListener('click',function(e){
  var el=e.target.closest&&e.target.closest('[data-open]');
  if(el)setEpisode(el.dataset.open);
},true);
/* Next-episode / continue / resume: player title changes. */
function watchTitle(){
  var pt=document.getElementById('ptitle');
  if(!pt){setTimeout(watchTitle,300);return}
  var check=function(){
    var title=pt.textContent.trim();
    if(!title)return;
    loadTitles().then(function(map){if(map[title])setEpisode(map[title])});
  };
  new MutationObserver(check).observe(pt,{childList:true,characterData:true,subtree:true});
  check();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watchTitle);
else watchTitle();
})();
