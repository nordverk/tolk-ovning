'use strict';
const CFG=window.APP_CFG,$=s=>document.querySelector(s);
let LANG=CFG.kind==='tolk'?((new URLSearchParams(location.search).get('lang'))||localStorage.getItem('tolk:lang')||'zh'):'zh';
if(!['zh','en','ar'].includes(LANG))LANG='zh';
if(CFG.kind==='tolk'){localStorage.setItem('tolk:lang',LANG);
  CFG.catalog=LANG==='en'?'tolk-catalog.en.json':LANG==='ar'?'tolk-catalog.ar.json':'tolk-catalog.json';
  CFG.key=LANG==='en'?'tolk:en:':LANG==='ar'?'tolk:ar:':'tolk:';
  CFG.waitText=LANG==='en'?'Interpret now':LANG==='ar'?'ترجم الآن':'请口译';
  CFG.sub1=LANG==='en'?'Original only':LANG==='ar'?'الأصل فقط':'只原文';
  CFG.sub2=LANG==='en'?'Original + translation':LANG==='ar'?'الأصل + الترجمة':'原文+译文';
  CFG.groupLabel=LANG==='en'?'Department / topic':LANG==='ar'?'القسم / الموضوع':'科室/主题';
  document.documentElement.lang=LANG==='en'?'en':LANG==='ar'?'ar':'zh-CN';
  document.documentElement.dir=LANG==='ar'?'rtl':'ltr';
  const ml=document.querySelector('link[rel="manifest"]');if(ml)ml.href=LANG==='en'?'manifest-en.webmanifest':LANG==='ar'?'manifest-ar.webmanifest':'manifest.webmanifest';
  const at=document.querySelector('meta[name="apple-mobile-web-app-title"]');if(at)at.content=LANG==='en'?'Interpreting':LANG==='ar'?'الترجمة الشفوية':'口译练习'}
// Arabic UI strings keyed by the English string; interpolated strings pass ar explicitly as T's 3rd arg.
const AR={'Speed ':'سرعة التشغيل ',', tap to change':'، انقر للتبديل','Playback speed, tap to change':'سرعة التشغيل، انقر للتبديل',
'Failed to load catalogue. Please refresh.':'فشل تحميل القائمة، يرجى التحديث.','▶ Continue':'▶ متابعة التدريب',
'Cross-category':'عبر الفئات','All':'الكل','Mark done':'وضع علامة إنجاز',
'Dictation · longer wait (~4x)':'إملاء · انتظار أطول (نحو ٤ أضعاف)','Coming soon':'قريبًا',
'episodes · Done':'حلقة · أُنجز','Continue →':'متابعة ←','Done ✓ Again →':'أُنجز ✓ مرة أخرى ←','Start →':'ابدأ ←',
'Choose a category to start. General episodes are also pinned at the top of each category. Or search above.':'اختر فئة للبدء. الحلقات العامة مثبتة أيضًا في أعلى كل فئة. أو ابحث في الأعلى. ملاحظة: الترجمة العربية آلية وبانتظار مراجعة ناطق أصلي.',
'Play/Pause':'تشغيل/إيقاف مؤقت','⤴ Return to episode':'⤴ العودة إلى الحلقة','Close player':'إغلاق المشغّل',
'Load more (showing':'تحميل المزيد (المعروض','No matching episodes. Try another keyword.':'لا توجد حلقات مطابقة، جرّب كلمة أخرى.',
'Loading subtitles…':'جارٍ تحميل الترجمة النصية…','Subtitles failed to load; audio still plays.':'فشل تحميل الترجمة النصية، لكن الصوت يعمل.',
'Audio failed to load. Check your connection and retry.':'فشل تحميل الصوت، تحقق من الاتصال وحاول مجددًا.',
'⏸ Pause':'⏸ إيقاف مؤقت','▶ Play':'▶ تشغيل','Collapse':'طيّ','Done ✓ (tap to undo)':'أُنجز ✓ (انقر للتراجع)',
'Auto-skip wait':'تخطي الانتظار تلقائيًا','Sentence mode':'وضع الجملة','Subtitles: ':'الترجمة النصية: ','Subtitles':'الترجمة النصية',
'Wait ×':'الانتظار ×',' (dictation ~4x)':' (إملاء نحو ٤ أضعاف)','(Subtitles off)':'(الترجمة النصية متوقفة)',
'Sentence mode: tap Next to continue':'وضع الجملة: انقر «التالي» للمتابعة','left':'المتبقي','s':'ث','Reference: ':'الترجمة المرجعية: '};
const T=(zh,en,ar)=>LANG==='ar'?(ar??AR[en]??en):LANG==='en'?en:zh;
/* L3: zh/en/sv for svenska-ovning, zh/en/ar for tolk (shared hiss code) */
const L3=(zh,en,sv,ar)=>T(zh,en,ar);
const epTitle=e=>e.title;
let EPS=[],SYN=[],domain=CFG.defaultDomain||'all',group='all',query='',filter='all',cross=false,deptTag='';
let cur=null,tl=[],audio=new Audio();audio.preload='metadata';
/* Dictation uses ONE shared Audio element (see deploy-sfi): per-render
   Audio() objects overlapped on prev/next (Xi 2026-12-30). */
let diktAudio=null;
function stopDikt(){if(!diktAudio)return;try{diktAudio.pause()}catch(e){}diktAudio.onerror=null;try{diktAudio.removeAttribute('src');diktAudio.load()}catch(e){}}
let playerOpen=false,playerObserver=null,playerInView=true;
let view='home',expandedGroup=null,shownByGroup={};const PAGE=20;
let waitFactor=1,autoSkip=false,sentenceMode=false,subMode=2;
let sentencePausedAt=-1,extendTimer=null,extendUntil=0,rafId=null,lastTickTurn=-1,skipArmedFor=-1;
const store={get(k,d){try{const v=JSON.parse(localStorage.getItem(CFG.key+k));return v??d}catch(e){return d}},set(k,v){try{localStorage.setItem(CFG.key+k,JSON.stringify(v))}catch(e){}}};
let practiced=new Set(store.get('practiced',[]));
/* Progress export/import (2027-01-02): file + copyable code, merge on import.
   Exports done episodes, vocab, settings, last episode and positions for
   the current language scope only; nothing leaves the device except the
   file/code the user saves or pastes themselves. */
function progressPayload(){
  const settings={};['wait','autoskip','sentence','sub','cross','speed','autonextmode','automark','bgmode','last'].forEach(k=>{const v=store.get(k,null);if(v!==null)settings[k]=v});
  const positions={};for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k&&k.startsWith(CFG.key+'pos:')){try{positions[k.slice(CFG.key.length+4)]=JSON.parse(localStorage.getItem(k))}catch(e){}}}
  let vocab=[];try{vocab=JSON.parse(localStorage.getItem('vocab')||'[]')}catch(e){}
  return {app:'tolk-ovning',version:1,exportedAt:new Date().toISOString(),lang:LANG,practiced:[...practiced],vocab,settings,positions};
}
function progressCode(){return 'TOLK1.'+btoa(unescape(encodeURIComponent(JSON.stringify(progressPayload()))))}
function applyProgress(d){
  if(!d||d.app!=='tolk-ovning'||!Array.isArray(d.practiced))throw new Error('bad format');
  const valid=new Set(EPS.map(e=>e.id));let added=0;
  d.practiced.forEach(id=>{if(typeof id==='string'&&(!valid.size||valid.has(id))&&!practiced.has(id)){practiced.add(id);added++}});
  store.set('practiced',[...practiced]);
  let vocabAdded=0;
  if(Array.isArray(d.vocab)){let cur=[];try{cur=JSON.parse(localStorage.getItem('vocab')||'[]')}catch(e){}
    const seen=new Set(cur.map(x=>String(x&&x.w||'').toLowerCase()));
    d.vocab.forEach(x=>{if(x&&x.w&&!seen.has(String(x.w).toLowerCase())){cur.push(x);seen.add(String(x.w).toLowerCase());vocabAdded++}});
    try{localStorage.setItem('vocab',JSON.stringify(cur))}catch(e){}}
  if(d.settings&&typeof d.settings==='object')Object.entries(d.settings).forEach(([k,v])=>{if(['wait','autoskip','sentence','sub','cross','speed','autonextmode','automark','bgmode','last'].includes(k))store.set(k,v)});
  if(d.positions&&typeof d.positions==='object')Object.entries(d.positions).forEach(([id,v])=>{if(typeof v==='number'&&(!valid.size||valid.has(id)))store.set('pos:'+id,v)});
  return {added,vocabAdded,total:practiced.size};
}
function bindProgressIO(){
  const ex=$('#exportprogress'),im=$('#importprogress'),codeBtn=$('#importcode'),file=$('#progressfile'),status=$('#progressstatus');
  if(!ex||ex.dataset.bound)return;ex.dataset.bound='1';
  const label=(id,zh,en,ar)=>{const e=$(id);if(e)e.textContent=T(zh,en,ar)};
  label('#exportprogress','⬇ 导出进度','⬇ Export progress','⬇ تصدير التقدم');
  label('#importprogress','⬆ 导入进度文件','⬆ Import progress file','⬆ استيراد ملف التقدم');
  label('#importcode','粘贴进度代码导入','Import by pasting code','الاستيراد بلصق الرمز');
  const say=m=>{if(status)status.textContent=m};
  ex.onclick=async()=>{
    const payload=progressPayload(),text=JSON.stringify(payload,null,1);
    const blob=new Blob([text],{type:'application/json'}),a=document.createElement('a');
    a.href=URL.createObjectURL(blob);a.download='tolk-progress-'+LANG+'-'+new Date().toISOString().slice(0,10)+'.json';
    document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),4000);
    let copied=false;try{await navigator.clipboard.writeText(progressCode());copied=true}catch(e){}
    say(T(`已导出 ${payload.practiced.length} 集进度${copied?'，进度代码已复制到剪贴板':''}。换设备时用「导入」恢复。`,
      `Exported progress for ${payload.practiced.length} episodes${copied?'; progress code copied to clipboard':''}. Use Import on the other device to restore.`,
      `تم تصدير تقدم ${payload.practiced.length} حلقة${copied?'؛ نُسخ رمز التقدم إلى الحافظة':''}. استخدم الاستيراد في الجهاز الآخر للاستعادة.`));
  };
  const doImport=text=>{
    try{let d;const t=String(text||'').trim();
      if(t.startsWith('TOLK1.'))d=JSON.parse(decodeURIComponent(escape(atob(t.slice(6)))));
      else d=JSON.parse(t);
      const r=applyProgress(d);
      say(T(`导入完成：新增已练 ${r.added} 集、生词 ${r.vocabAdded} 个，现共已练 ${r.total} 集。正在刷新…`,
        `Import done: added ${r.added} done episodes and ${r.vocabAdded} words; ${r.total} done in total. Refreshing…`,
        `اكتمل الاستيراد: أُضيفت ${r.added} حلقة منجزة و${r.vocabAdded} كلمة؛ المجموع ${r.total}. جارٍ التحديث…`));
      setTimeout(()=>location.reload(),900);
    }catch(e){say(T('导入失败：文件或代码格式不对，请确认是本应用导出的进度。','Import failed: wrong file or code format. Please use progress exported from this app.','فشل الاستيراد: تنسيق الملف أو الرمز غير صحيح. استخدم تقدماً مُصدّراً من هذا التطبيق.'))}
  };
  im.onclick=()=>file&&file.click();
  if(file)file.onchange=()=>{const f=file.files&&file.files[0];if(!f)return;f.text().then(doImport);file.value=''};
  codeBtn.onclick=()=>{const t=prompt(T('粘贴进度代码（TOLK1. 开头）或进度 JSON：','Paste the progress code (starting with TOLK1.) or progress JSON:','الصق رمز التقدم (يبدأ بـ TOLK1.) أو JSON التقدم:'));if(t)doImport(t)};
}

waitFactor=store.get('wait',1);autoSkip=store.get('autoskip',false);sentenceMode=store.get('sentence',false);subMode=store.get('sub',2);cross=store.get('cross',false);let sfiLevel=store.get('level','sfi-d');
let autoNextMode=store.get('autonextmode',null);if(!['off','next','todo'].includes(autoNextMode))autoNextMode=store.get('autonext',false)===true?'next':'off';let autoMark=store.get('automark',false)===true,bgMode=store.get('bgmode','background');if(bgMode!=='autostop')bgMode='background';let bgAutoPaused=false;
let autoNextTimer=null,autoNextGen=0,chimeAudio=null;
let RW=null,rwView=null,rwItem=null;const levelLetter=()=>sfiLevel==='sfi-c'?'C':'D';
const fmt=s=>{s=Math.max(0,Math.round(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/å|ä/g,'a').replace(/ö/g,'o').trim();
const SPEEDS=[1,1.1,1.25,1.5,0.75];let speedIdx=Math.max(0,SPEEDS.indexOf(store.get('speed',1)));const speed=()=>SPEEDS[speedIdx];
const syncSpeed=()=>{const wide=window.innerWidth>=560;['#speed','#minispeed'].forEach(sel=>{const b=$(sel);if(b){b.textContent=(sel==='#speed'&&wide?T('播放速度 ','Playback speed ','سرعة التشغيل '):T('速度 ','Speed ','السرعة '))+speed()+'×';b.setAttribute('aria-label',T('播放速度 ','Playback speed ','سرعة التشغيل ')+speed()+'×'+T('，点击切换',', tap to change','، انقر للتبديل'));b.title=T('播放速度，点击切换','Playback speed, tap to change','سرعة التشغيل، انقر للتبديل')}})};window.addEventListener('resize',()=>syncSpeed());
const TAG_LABELS=window.TAG_LABELS||{};
const tagLabel=t=>{if(LANG==='ar')return /[\u0600-\u06ff]/.test(t)&&!/[\u4e00-\u9fff]/.test(t)?t:null;if(LANG==='en')return /[\u4e00-\u9fff]/.test(t)||!/^[A-ZÅÄÖ0-9]/.test(t)?null:t;const l=TAG_LABELS[t];if(l)return l.split(' (')[0];return /[\u4e00-\u9fff]/.test(t)?t:null};
const displayTags=e=>{const seen=new Set(),out=[];for(const t of e.tags||[]){const l=tagLabel(t);if(l&&!seen.has(l)){seen.add(l);out.push([t,l])}}return out};

function termIn(hay,term){if(!term)return false;if(term.length<=3&&/^[a-z0-9]+$/.test(term))return new RegExp('(^|[^a-z0-9])'+term+'([^a-z0-9]|$)').test(hay);return hay.includes(term)}
function stemIn(hay,term){const st=term.replace(/(en|et|na|n)$/,'');return st.length>=6&&st!==term&&hay.includes(st)}
function applyStatic(){
  if(CFG.kind!=='tolk')return;
  const seg=$('#langseg');if(seg){seg.querySelectorAll('button').forEach(b=>{b.classList.toggle('on',b.dataset.lang===LANG);b.onclick=()=>{localStorage.setItem('tolk:langchosen','1');if(b.dataset.lang!==LANG){localStorage.setItem('tolk:lang',b.dataset.lang);location.search='?lang='+b.dataset.lang}else{seg.style.display='none';const t=$('#langtoggle');if(t)t.setAttribute('aria-expanded','false');const c=$('#langchange');if(c)c.textContent=T('更改学习语言 ▼','Change study language ▼','تغيير لغة الدراسة ▼')}}})}
  /* Folded language selector (Xi 2026-12-30): one user practises in
     one language, so collapse like svenska-ovning level bar.
     First visit (never chosen, no ?lang) starts expanded. */
  const lt=$('#langtoggle');
  if(lt&&seg){const cur={zh:'中文 ↔ Svenska',en:'English ↔ Svenska',ar:'العربية ↔ Svenska'}[LANG];
    $('#langcurrent').innerHTML=T('当前语言：','Current language: ','اللغة الحالية: ')+'<b>'+cur+'</b>';
    const chosen=localStorage.getItem('tolk:langchosen')==='1'||new URLSearchParams(location.search).has('lang');
    let open=!chosen;
    const sync=()=>{seg.style.display=open?'flex':'none';lt.setAttribute('aria-expanded',String(open));$('#langchange').textContent=T('更改学习语言 ','Change study language ','تغيير لغة الدراسة ')+(open?'▲':'▼')};
    lt.onclick=()=>{open=!open;sync()};sync()}
  bindProgressIO();
  const cp=document.getElementById('copyright');if(cp)cp.textContent=T('© 2026 nordverk. 保留所有权利。','© 2026 nordverk. All rights reserved.','© 2026 nordverk. جميع الحقوق محفوظة.');
  if(LANG==='zh')return;
  const S=LANG==='ar'?{title:'تدريب الترجمة الشفوية السويدية · Kontakttolk',
    sub:'عام / اجتماعي / طبي / هجرة / قانوني — استمع، ترجم، ثم استمع إلى الترجمة المرجعية',
    clear:'✕ مسح',back:'← الفئات',cont:'▶ متابعة التدريب',play:'▶ تشغيل',b10:'−10 ث',f10:'+10 ث',
    prev:'◀ السابق',next:'التالي ▶',skip:'تخطي الانتظار',wm:'الانتظار −',wp:'الانتظار +',
    nextep:'الحلقة التالية',
    filter:'<option value="all">الكل</option><option value="todo">لم يُنجز</option><option value="done">أُنجز</option>',
    foot:'حوارات محاكاة للتدريب فقط؛ المحتوى الطبي/القانوني ليس نصيحة مهنية. الترجمة العربية آلية وبانتظار مراجعة ناطق أصلي.'}
  :{title:'Swedish Interpreting Practice · Kontakttolk',
    sub:'General / Social / Medical / Migration / Legal — listen, interpret, then hear the reference',
    clear:'✕ Clear',back:'← Categories',cont:'▶ Continue',play:'▶ Play',b10:'−10s',f10:'+10s',
    prev:'◀ Previous',next:'Next ▶',skip:'Skip wait',wm:'Wait −',wp:'Wait +',
    nextep:'Next episode',
    filter:'<option value="all">All</option><option value="todo">Not done</option><option value="done">Done</option>',
    foot:'Simulated dialogues for practice only; medical/legal content is not professional advice.'};
  document.title=S.title;
  const h=document.querySelector('header h1');if(h)h.textContent=S.title;
  const hp=document.querySelector('header p');if(hp)hp.textContent=S.sub;
  const set=(id,t)=>{const e=$(id);if(e)e.textContent=t};
  set('#clear',S.clear);set('#backbtn',S.back);set('#continue',S.cont);
  set('#play',S.play);set('#back',S.b10);set('#fwd',S.f10);set('#prev',S.prev);set('#next',S.next);
  set('#skip',S.skip);set('#wminus',S.wm);set('#wplus',S.wp);set('#nextep',S.nextep);
  const f=$('#filter');if(f)f.innerHTML=S.filter;
  const foot=document.querySelector('.foot');if(foot)foot.textContent=S.foot;
}
async function init(){applyStatic();bindPlayer();syncToggles();
  try{const d=await(await fetch(CFG.catalog,{cache:'no-cache'})).json();EPS=d.episodes||[];SYN=d.synonyms||[];}
  catch(e){$('#list').textContent=T('目录加载失败，请刷新。','Failed to load catalogue. Please refresh.');return}
  practiced=new Set([...practiced].filter(id=>EPS.some(e=>e.id===id)));store.set('practiced',[...practiced]);
  const MODE_ALIAS={dialogue:'情景问答 情景 对话 问答 dialogue',shadowing:'跟读 shadowing',retelling:'复述 retelling',dictation:'听写 dictation'};
  const synEntries=(SYN||[]).map(x=>({all:[x.tag,x.zh,...(x.zh||'').split(/[/、]/),...(x.aliases||[])].map(norm).filter(Boolean),zhParts:(x.zh||'').split(/[/、]/).map(norm).filter(Boolean),ids:x.ids||null,canon:[x.tag,x.zh,...(x.zh||'').split(/[/、]/)].map(norm).filter(Boolean)}));
  EPS.forEach((e,i)=>{e._idx=i;
    const base=norm([e.id,e.title,e.title_sv,e.group,e.domain,e.domain_zh,e.mode,MODE_ALIAS[e.mode]||'',(e.tags||[]).join(' ')+' '+(e.search_tags||[]).join(' ')+' '+(e.tags||[]).map(t=>TAG_LABELS[t]||'').join(' ')].join(' '));
    const zhTokens=[e.group,e.domain_zh,...(e.tags||[])].filter(t=>t&&/[\u4e00-\u9fff]/.test(t)&&t.length>=2);
    const extra=[];
    for(const en of synEntries){
      const hit=en.ids?en.ids.includes(e.id):(en.all.some(a=>termIn(base,a)||stemIn(base,a))||en.zhParts.some(z=>zhTokens.some(t=>z===t)));
      if(hit)extra.push(...(en.ids?en.all:en.canon));
    }
    e._search=base+' '+extra.join(' ');
  });
  if(CFG.kind==='sfi'&&CFG.rw){try{RW=await(await fetch(CFG.rw,{cache:'no-cache'})).json()}catch(e){RW=null}}
  buildToolbar();renderAll();
  const last=store.get('last',null);
  if(last&&EPS.some(e=>e.id===last)){const le=EPS.find(e=>e.id===last);$('#continue').style.display='block';$('#continue').innerHTML=T('▶ 继续练习','▶ Continue')+'<span>'+esc(le.title)+'</span>';$('#continue').onclick=()=>{view='list';domain=le.domain;group='all';expandedGroup=null;buildToolbar();openEp(le,true)}}
  $('#search').addEventListener('focus',()=>{const b=document.getElementById('vocabbtn');if(b)b.style.display='none'});$('#search').addEventListener('blur',()=>{const b=document.getElementById('vocabbtn');if(b)b.style.display=''});/*searchFocus*/$('#search').addEventListener('input',e=>{query=norm(e.target.value);$('#clear').style.display=query?'':'none';if(query){view='list';rwView=null;rwItem=null;expandedGroup=null;shownByGroup={}}render()});
  $('#clear').onclick=()=>{$('#search').value='';query='';deptTag='';$('#clear').style.display='none';view='home';render();$('#search').focus()};
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&query&&!document.getElementById('vocabpop'))$('#clear').click()});
  $('#filter').onchange=e=>{filter=e.target.value;if(filter!=='all')view='list';render()};
  const bb=$('#backbtn');if(bb)bb.onclick=()=>{if(rwItem){rwItem=null;render();window.scrollTo({top:0});return}rwView=null;view='home';query='';deptTag='';$('#search').value='';$('#clear').style.display='none';render();window.scrollTo({top:0})};
  $('#cross').onclick=()=>{cross=!cross;store.set('cross',cross);syncCross();render()};
  $('#deptbtn').onclick=()=>{const p=$('#deptpanel');p.style.display=p.style.display==='none'?'block':'none'};
  $('#topbtn').onclick=()=>window.scrollTo({top:0,behavior:'smooth'});
  // sticky hide on scroll down / show on up
  let lastY=0,acc=0;
  window.addEventListener('scroll',()=>{
    const y=window.scrollY,d=y-lastY;lastY=y;acc=(Math.sign(d)===Math.sign(acc))?acc+d:d;
    const bar=$('#toolbar');
    if(y>160&&acc>60){bar.classList.add('hidden');acc=0}
    else if(acc<-40||y<80){bar.classList.remove('hidden');acc=0}
    $('#topbtn').style.display=y>600?'block':'none';
  },{passive:true});
  syncCross();syncToggles();
}
function syncCross(){$('#cross').textContent=T('跨类别','Cross-category');$('#cross').classList.toggle('on',cross);$('#cross').setAttribute('aria-pressed',cross)}
const SEARCH_PLACEHOLDERS={
  all:'搜索标题、部门、标签，如 糖尿病、asyl、polis',
  universal:'搜索通用，如 保密、第一人称、问候',
  social:'搜索社会服务，如 Arbetsförmedlingen、försörjningsstöd、经济援助',
  medical:'搜索医疗，如 mödravård、糖尿病、急诊',
  migration:'搜索移民，如 asyl、uppehållstillstånd、庇护',
  legal:'搜索法律，如 polis、domstol、警察'
};
function syncSearchPlaceholder(){
  if(CFG.kind!=='tolk')return;
  if(LANG==='en'){$('#search').placeholder=domain==='medical'?'Search medical, e.g. mödravård, diabetes, emergency':'Search title, department, tag, e.g. diabetes, asyl, polis';return}
  if(LANG==='ar'){$('#search').placeholder=domain==='medical'?'ابحث في الطبي، مثل mödravård، السكري، الطوارئ':'ابحث عن عنوان أو قسم أو وسم، مثل asyl، polis، اللجوء';return}
  const key=(view==='home'||!SEARCH_PLACEHOLDERS[domain])?'all':domain;
  $('#search').placeholder=SEARCH_PLACEHOLDERS[key];
}
/* Logical list order (2026-12-27): pinned universal first, then domain
   (social before medical/migration/legal), then group in GROUP_ORDER
   (综合对话练习1 7 eps + 综合对话练习2 8 eps head social, after pinned universal), then episode by priority and catalogue
   order. Catalogue order inside a group is the authored numeric/title
   sequence (1-1..1-7, 2-1..2-8, 01, 02, …) in zh/en/ar alike; title localeCompare
   scrambled Chinese numerals (一七三二五六四) and differed per language,
   so it is never a sort key. GROUP_ORDER rows are
   [domain, zh group, en group, ar group]; the same group name in
   different domains (住房/Housing, 儿童家庭…) ranks per domain.
   Unknown future groups fall to the end of their domain. */
const GROUP_ORDER=[["universal","通用练习","General practice","تدريب عام"],
["social","综合对话练习1","Integrated dialogue practice 1","تدريب الحوار المتكامل 1"],["social","综合对话练习2","Integrated dialogue practice 2","تدريب الحوار المتكامل 2"],["social","住房","Housing","السكن"],["social","经济家庭","Finances & family","الاقتصاد والأسرة"],
["social","成瘾","Addiction","الإدمان"],["social","治疗康复","Treatment & rehabilitation","العلاج والتأهيل"],
["social","强制措施","Compulsory measures","الإجراءات القسرية"],["social","安全退出团伙","Safe exit from gangs","الخروج الآمن من العصابات"],
["social","儿童家庭","Children & family","الأطفال والأسرة"],
["social","养老","Elderly care","رعاية المسنين"],["social","残疾支持LSS","Disability support (LSS)","دعم ذوي الإعاقة LSS"],
["social","就业与社会保险","Employment & social insurance","العمل والتأمين الاجتماعي"],["social","心理健康","Mental health","الصحة النفسية"],
["social","家庭暴力","Domestic violence","العنف الأسري"],["social","家庭与日常","Family & everyday life","الأسرة والحياة اليومية"],
["medical","就诊通用","Medical basics","أساسيات طبية"],["medical","社区门诊","Health centre","المركز الصحي"],["medical","急诊","Emergency","الطوارئ"],
["medical","心脏科","Cardiology","أمراض القلب"],["medical","呼吸科","Respiratory","أمراض الجهاز التنفسي"],
["medical","消化科","Gastroenterology","أمراض الجهاز الهضمي"],["medical","内分泌","Endocrinology","الغدد الصماء"],
["medical","肾内科","Nephrology","أمراض الكلى"],["medical","神经科","Neurology","الأعصاب"],["medical","骨科","Orthopaedics","العظام"],
["medical","风湿科","Rheumatology","الروماتيزم"],["medical","血液科","Haematology","أمراض الدم"],
["medical","感染科","Infectious diseases","الأمراض المعدية"],["medical","皮肤科","Dermatology","الأمراض الجلدية"],
["medical","眼科","Ophthalmology","طب العيون"],["medical","耳鼻喉","ENT","الأنف والأذن والحنجرة"],["medical","泌尿科","Urology","المسالك البولية"],
["medical","妇科","Gynaecology","أمراض النساء"],["medical","产科","Obstetrics","التوليد"],["medical","儿科","Paediatrics","طب الأطفال"],
["medical","青少年门诊","Youth clinic","عيادة الشباب"],["medical","精神科","Psychiatry","الطب النفسي"],["medical","肿瘤科","Oncology","الأورام"],
["medical","老年科","Geriatrics","طب المسنين"],["medical","康复科","Rehabilitation","التأهيل"],["medical","牙科","Dental","طب الأسنان"],
["medical","麻醉","Anaesthesia","التخدير"],["medical","影像","Imaging","التصوير الطبي"],["medical","检验","Laboratory","المختبر"],
["medical","跨科室","Cross-department","بين الأقسام"],
["migration","庇护","Asylum","اللجوء"],["migration","居留许可","Residence permits","تصريح الإقامة"],
["migration","接待与融入","Reception & integration","الاستقبال والاندماج"],
["legal","警察","Police","الشرطة"],["legal","检察官与刑事执行","Prosecutors & corrections","الادعاء العام وتنفيذ العقوبات"],
["legal","法庭","Courts","المحكمة"],["legal","日常法律","Everyday law","القانون اليومي"],
["sfi-c","情景问答","情景问答","情景问答"],["sfi-c","跟读","跟读","跟读"],["sfi-c","复述","复述","复述"],["sfi-c","听写","听写","听写"],
["sfi-d","情景问答","情景问答","情景问答"],["sfi-d","跟读","跟读","跟读"],["sfi-d","复述","复述","复述"],["sfi-d","听写","听写","听写"]];
const GROUP_RANK=new Map(),GROUP_NAME_RANK=new Map();
GROUP_ORDER.forEach((r,i)=>{for(let k=1;k<4;k++){GROUP_RANK.set(r[0]+'|'+r[k],i);if(!GROUP_NAME_RANK.has(r[k]))GROUP_NAME_RANK.set(r[k],i)}});
const DOMAIN_ORDER=['universal','social','medical','migration','legal','sfi-c','sfi-d'];
const domainRank=d=>{const i=DOMAIN_ORDER.indexOf(d);return i<0?DOMAIN_ORDER.length:i};
const groupRank=e=>GROUP_RANK.get(e.domain+'|'+e.group)??9999;
const epOrder=(a,b)=>(a.priority??999)-(b.priority??999)||(a._idx??0)-(b._idx??0);
const DOMAIN_LABELS={universal:['通用','General','عام'],social:['社会服务','Social services','الخدمات الاجتماعية'],medical:['医疗','Medical','طبي'],migration:['移民','Migration','الهجرة'],legal:['法律','Legal','قانوني']};
function domains(){const seen=new Map();for(const e of EPS)if(!seen.has(e.domain))seen.set(e.domain,e.domain_zh);return [...seen.entries()].map(([d,z])=>[d,DOMAIN_LABELS[d]?T(...DOMAIN_LABELS[d]):z]).sort((a,b)=>domainRank(a[0])-domainRank(b[0]))}
function inDomain(e){
  if(domain==='all')return true;
  if(e.domain===domain)return true;
  // universal episodes pinned at top of every tolk category
  if(CFG.universalTop&&e.domain==='universal')return true;
  return false;
}
function buildToolbar(){
  const tabs=[['all',T('全部','All')],...domains()];
  $('#tabs').innerHTML=tabs.map(([d,z])=>{
    const n=d==='all'?EPS:EPS.filter(e=>e.domain===d);
    return `<button data-d="${d}" class="${domain===d?'on':''}">${esc(z)} ${n.filter(e=>practiced.has(e.id)).length}/${n.length}</button>`}).join('');
  document.querySelectorAll('#tabs button').forEach(b=>b.onclick=()=>{domain=b.dataset.d;group='all';deptTag='';view='list';expandedGroup=null;shownByGroup={};buildToolbar();render()});
  // department / group grid panel (no horizontal scroll)
  const gs=[...new Map(EPS.filter(inDomain).map(e=>[e.group,EPS.filter(x=>inDomain(x)&&x.group===e.group).length])).entries()].sort((a,b)=>(GROUP_NAME_RANK.get(a[0])??9999)-(GROUP_NAME_RANK.get(b[0])??9999));
  $('#deptbtn').textContent=(CFG.groupLabel||'类别')+' '+gs.length+' ▾';
  $('#deptpanel').innerHTML=`<button class="chip ${group==='all'?'on':''}" data-g="all">${T('全部','All')}</button>`+
    gs.map(([g,n])=>`<button class="chip ${group===g?'on':''}" data-g="${esc(g)}">${esc(tagLabel(g)||g)} ${n}</button>`).join('');
  document.querySelectorAll('#deptpanel .chip').forEach(b=>b.onclick=()=>{group=b.dataset.g;view='list';expandedGroup=null;shownByGroup={};$('#deptpanel').style.display='none';buildToolbar();render();window.scrollTo({top:0})});
}
function queryTerms(){
  if(!query)return null;
  const terms=new Set([query]);
  for(const s of SYN){
    const all=[s.tag,s.zh,...s.aliases].map(norm);
    if(all.some(a=>a===query||(query.length>=5&&a.startsWith(query)&&a.length-query.length<=3))){
      all.forEach(a=>terms.add(a));
    }
  }
  return [...terms].filter(t=>t.length>=2||/[\u4e00-\u9fff]/.test(t));
}
const STOD_GROUPS=['综合对话练习1','综合对话练习2','住房','经济家庭','成瘾','治疗康复','强制措施','安全退出团伙','Integrated dialogue practice 1','Integrated dialogue practice 2','Housing','Finances & family','Addiction','Treatment & rehabilitation','Compulsory measures','Safe exit from gangs','تدريب الحوار المتكامل 1','تدريب الحوار المتكامل 2','السكن','الاقتصاد والأسرة','الإدمان','العلاج والتأهيل','الإجراءات القسرية','الخروج الآمن من العصابات'];
const isStodQuery=()=>['stod och utredning','stod och utredningsenhet','stod- och utredningsenhet'].includes(query);
function matches(e,terms){
  if(!terms)return true;
  if(terms.some(t=>termIn(e._search,t)))return true;
  // synonym canonical tag may appear in episode tags/title via zh label
  return false;
}
let searchFallback=false;
function visible(ignorePracticedFilter){
  const terms=queryTerms();
  const searching=!!query||!!deptTag;
  const scoped=EPS.filter(e=>{
    if(searching&&(cross||isStodQuery())){/* all domains */}
    else if(!inDomain(e))return false;
    if(group!=='all'&&e.group!==group)return false;
    if(!ignorePracticedFilter&&filter!=='all'&&(filter==='done')!==practiced.has(e.id))return false;
    if(deptTag&&!norm((e.tags||[]).join(' ')+' '+(e.search_tags||[]).join(' ')+' '+(e.tags||[]).map(t=>TAG_LABELS[t]||'').join(' ')+' '+e.group).includes(norm(deptTag)))return false;
    if(isStodQuery())return e.domain==='social'&&STOD_GROUPS.includes(e.group);
    return matches(e,terms);
  });
  /* Search must not dead-end (Xi 2026-12-30: benbrott showed no result
     while in another category/group): if the current category, group
     or done-filter hides every hit, show hits from all categories. */
  searchFallback=!!query&&!scoped.length;
  const list=searchFallback?EPS.filter(e=>matches(e,terms)):scoped;
  return list.sort((a,b)=>{
    if(isStodQuery()){const ga=STOD_GROUPS.indexOf(a.group),gb=STOD_GROUPS.indexOf(b.group);if(ga!==gb)return ga-gb;return epOrder(a,b)}
    return domainRank(a.domain)-domainRank(b.domain)||groupRank(a)-groupRank(b)||epOrder(a,b);
  });
}
/* The order episodes are actually seen in: render() regroups the flat
   visible() list into accordion sections (first-appearance group
   order), so next/prev/auto-next must walk this grouped order, not
   flat visible(), or they jump between sections out of sequence. */
function groupedOrder(list){
  const groups=[],byKey=new Map();
  for(const e of list){
    const label=groupLabelFor(e);
    if(!byKey.has(label)){const g={key:label,eps:[]};byKey.set(label,g);groups.push(g)}
    byKey.get(label).eps.push(e);
  }
  return groups;
}
function renderAll(){buildToolbar();render()}
const doneIn=eps=>eps.filter(e=>practiced.has(e.id)).length;
const pct=(a,b)=>b?Math.round(a/b*100):0;
function syncEpPlay(){
  document.querySelectorAll('.epplay[data-play]').forEach(b=>{
    const open=playerOpen&&cur&&cur.id===b.dataset.play;
    const ep=EPS.find(e=>e.id===b.dataset.play);
    const label=open?T('收起','Collapse','طيّ'):T('播放','Play','تشغيل');
    b.textContent=open?'✕':'▶';b.title=label;
    b.setAttribute('aria-label',label+(ep?' '+ep.title:''));
  });
}
function epHTML(e){return `<div class="ep ${cur&&cur.id===e.id&&playerOpen?'playing':''}" data-ep="${e.id}">
    <input type="checkbox" data-id="${e.id}" ${practiced.has(e.id)?'checked':''} title="${T('标记完成','Mark done')}" aria-label="${T('标记完成','Mark done')}">
    <div class="t" data-open="${e.id}" role="button" tabindex="0">
    <div class="title">${esc(e.title)} ${e.mode==='dictation'?'<span class="badge">'+T('听写 · 等待更长（约4倍，写完点下一句）','Dictation · longer wait (~4x)')+'</span>':''}</div>
    <div class="meta">${esc(e.domain_zh)} · ${esc(tagLabel(e.group)||e.group)} · ${fmt(e.duration)}${e.title_sv?' · '+esc(e.title_sv):''}</div>
    <div>${displayTags(e).slice(0,6).map(([t,l])=>`<span class="tag" data-tag="${esc(t)}">${esc(l)}</span>`).join('')}</div></div>
    <button class="epplay" data-play="${e.id}" aria-label="${cur&&cur.id===e.id&&playerOpen?T('收起','Collapse','طيّ'):T('播放','Play','تشغيل')} ${esc(e.title)}" title="${cur&&cur.id===e.id&&playerOpen?T('收起','Collapse','طيّ'):T('播放','Play','تشغيل')}">${cur&&cur.id===e.id&&playerOpen?'✕':'▶'}</button>
    ${cur&&cur.id===e.id&&playerOpen?'<div class="inlineplayer" id="inlineplayer"></div>':''}</div>`}
function cardHTML(title,desc,eps,attrs){
  const d=doneIn(eps);
  if(!eps.length)return `<button class="catcard" disabled aria-disabled="true"><span class="catname">${esc(title)}</span>
  <span class="catdesc">${esc(desc)}</span>
  <span class="catmeta">${T('即将推出','Coming soon')}</span></button>`;
  return `<button class="catcard" ${attrs}><span class="catname">${esc(title)}</span>
  <span class="catdesc">${esc(desc)}</span>
  <span class="catmeta">${eps.length} ${T('集 · 已练','episodes · Done')} ${d}/${eps.length}</span>
  <span class="barwrap"><span class="barfill" style="width:${pct(d,eps.length)}%"></span></span>
  <span class="catgo">${d&&d<eps.length?T('继续练 →','Continue →'):d===eps.length&&eps.length?T('已练完 ✓ 再练 →','Done ✓ Again →'):T('开始练 →','Start →')}</span></button>`;
}
function renderHome(){
  const home=$('#home');if(!home)return false;
  let h='';
  if(CFG.kind==='sfi'){
    h+=`<div class="levelseg" role="group" aria-label="级别">${[['sfi-c','SFI C'],['sfi-d','SFI D']].map(([d,z])=>{
      const eps=EPS.filter(e=>e.domain===d);
      return `<button data-level="${d}" class="${sfiLevel===d?'on':''}">${z}<small>${doneIn(eps)}/${eps.length} 集</small></button>`}).join('')}</div>`;
    const L=levelLetter(),rc=RW?RW.reading.filter(x=>x.sfi_level===L).length:0,wc=RW?RW.writing.filter(x=>x.sfi_level===L).length:0,dc=RW?RW.dictation_samples.filter(x=>x.sfi_level===L).length:0;
    /* Skill navigation sits above the listening/speaking list (Xi
       2026-12-25): reading/writing/dictation-input must not appear as
       entries at the bottom of the 听力口语 list. They live only under
       their own skill tabs. */
    h+='<div class="skillnav" role="tablist" aria-label="技能">'
      +`<button role="tab" aria-selected="true" class="on">听力口语</button>`
      +`<button role="tab" data-rw="reading">阅读 ${rc} 篇</button>`
      +`<button role="tab" data-rw="writing">写作 ${wc} 题</button>`
      +`<button role="tab" data-rw="dict">听写输入 ${dc} 句</button></div>`;
    const modes=[['情景问答','听问题，自己回答，再听参考说法'],['跟读','听一句，跟读一句，练发音语调'],['复述','听一段，用自己的话复述'],['听写','听句子写下来，等待更长']];
    h+='<h2 class="skillhead">听力口语</h2><div class="catgrid">'+modes.map(([m,desc])=>cardHTML(m,desc,EPS.filter(e=>e.domain===sfiLevel&&e.group===m),`data-mode="${m}"`)).join('')+'</div>';
    h+=`<p class="homehint">先选级别（SFI C / D），再选听说读写。当前级别：SFI ${L}，下面所有练习都只显示这一级。也可以直接在上方搜索主题。</p>`;
  }else{
    const cards=LANG==='ar'?[['universal','عام','التحية والسرية وضمير المتكلم — بدايات ونهايات لكل مهمة'],
      ['social','الخدمات الاجتماعية','المساعدة المالية والأطفال والأسرة ورعاية المسنين وLSS والعمل والتأمين'],
      ['medical','طبي','المركز الصحي والطوارئ والتخصصات وبين الأقسام'],
      ['migration','الهجرة','اللجوء وتصاريح الإقامة والاستقبال والاندماج'],
      ['legal','قانوني','الشرطة والمحكمة والادعاء والقانون اليومي']]
    :LANG==='en'?[['universal','General','Greetings, confidentiality, first person — openings and closings for every assignment'],
      ['social','Social services','Financial assistance, children and family, elderly care, LSS, work and insurance'],
      ['medical','Medical','Health centre, emergency, specialties, cross-department'],
      ['migration','Migration','Asylum, residence permits, reception and integration'],
      ['legal','Legal','Police, court, prosecutor, everyday law']]
    :[['universal','通用','问候、保密、第一人称等每场都用的开场结尾'],
      ['social','社会服务','经济援助、儿童家庭、养老、LSS、就业社保'],
      ['medical','医疗','社区门诊、急诊、各专科、跨科室'],
      ['migration','移民','庇护、居留许可、接收融入'],
      ['legal','法律','警察、法庭、检察官、日常法律']];
    h+='<div class="catgrid">'+cards.map(([d,z,desc])=>cardHTML(z,desc,EPS.filter(e=>e.domain===d),`data-domain="${d}"`)).join('')+'</div>';
    h+=`<p class="homehint">${T('选一个类别开始。通用集也会置顶出现在每个类别里。也可以直接在上方搜索部门或标签。','Choose a category to start. General episodes are also pinned at the top of each category. Or search above.')}</p>`;
  }
  home.innerHTML=h;home.style.display='block';
  home.querySelectorAll('[data-level]').forEach(b=>b.onclick=()=>{sfiLevel=b.dataset.level;store.set('level',sfiLevel);render()});
  home.querySelectorAll('[data-domain]').forEach(b=>b.onclick=()=>{domain=b.dataset.domain;group='all';deptTag='';view='list';expandedGroup=null;shownByGroup={};buildToolbar();render();window.scrollTo({top:0})});
  home.querySelectorAll('[data-rw]').forEach(b=>b.onclick=()=>{rwView=b.dataset.rw;rwItem=null;view='rw';render();window.scrollTo({top:0})});
  home.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{domain=sfiLevel;group=b.dataset.mode;deptTag='';view='list';expandedGroup=null;shownByGroup={};buildToolbar();render();window.scrollTo({top:0})});
  return true;
}

// Inline player (space-version UX): expands under the episode title like a
// dropdown; a floating mini player appears at the bottom only when the
// inline player is scrolled out of view, with a button back to the episode.
function ensurePlayerChrome(){
  if($('#miniplayer'))return;
  const holder=document.createElement('div');holder.id='playerholder';holder.style.display='none';document.body.appendChild(holder);
  const mini=document.createElement('div');mini.id='miniplayer';mini.style.display='none';
  mini.innerHTML=`<div class="minirow1"><div id="minititle"></div><button id="minispeed" aria-label="${T('播放速度，点击切换','Playback speed, tap to change','سرعة التشغيل، انقر للتبديل')}">${T('速度 1×','Speed 1×','السرعة 1×')}</button></div><div class="minirow2"><button id="miniprevep">${T('上一集','Prev ep.','الحلقة السابقة')}</button><button id="miniprev">${T('上一句','Prev','السابق')}</button><button id="mini2play" aria-label="${T('播放/暂停','Play/Pause','تشغيل/إيقاف مؤقت')}">▶</button><button id="mininext">${T('下一句','Next','التالي')}</button><button id="minineptep">${T('下一集','Next ep.','الحلقة التالية')}</button><button id="minireturn">${T('回原位','Back','العودة')}</button></div>`;
  document.body.appendChild(mini);
  $('#mini2play').onclick=()=>{if(!cur)return;cancelAutoNext();audio.paused?audio.play().catch(()=>{}):audio.pause()};
  $('#miniprev').onclick=()=>prevSentence();
  $('#mininext').onclick=()=>nextSentence();
  $('#minireturn').onclick=returnToEpisode;
  $('#miniprevep').onclick=()=>{const p=prevEpisode();if(p)openEp(p)};
  $('#minineptep').onclick=()=>{const p=nextEpisode();if(p)openEp(p)};
  syncSpeed();
}
function updateMini(){
  const mini=$('#miniplayer');if(!mini)return;
  const show=playerOpen&&!!cur&&!playerInView;
  mini.style.display=show?'flex':'none';
  document.documentElement.style.setProperty('--minih',(show?mini.offsetHeight:0)+'px');document.body.classList.toggle('mini-on',show);
  if(cur){syncEpisodeBounds();syncSentenceBounds()}
  if(show){$('#minititle').textContent=cur.title;syncSpeed()}
}
function detachPlayer(){
  ensurePlayerChrome();
  const pl=$('#player');
  if(pl&&pl.parentNode!==$('#playerholder'))$('#playerholder').appendChild(pl);
  if(playerObserver){playerObserver.disconnect();playerObserver=null}
}
function attachPlayer(){
  ensurePlayerChrome();
  const pl=$('#player'),slot=$('#inlineplayer');
  if(slot&&playerOpen){
    slot.appendChild(pl);pl.style.display='block';pl.classList.remove('mini');
    playerInView=true;
    if('IntersectionObserver' in window){
      playerObserver=new IntersectionObserver(es=>{
        playerInView=es.some(e=>e.isIntersecting);updateMini();
      },{threshold:0});
      playerObserver.observe(slot);
    }
  }else{
    detachPlayer();pl.style.display='none';playerInView=false;
  }
  updateMini();
}
function groupLabelFor(e){
  return (domain==='all'||cross||query)?`${e.domain_zh} · ${tagLabel(e.group)||e.group}`:(tagLabel(e.group)||e.group);
}
function ensureExpanded(ep){
  const list=visible();
  if(!list.some(e=>e.id===ep.id))return false;
  const label=groupLabelFor(ep);
  expandedGroup=label;
  const inGroup=list.filter(e=>groupLabelFor(e)===label);
  const idx=inGroup.findIndex(e=>e.id===ep.id);
  shownByGroup[label]=Math.max(shownByGroup[label]||PAGE,idx+1);
  return true;
}
function returnToEpisode(){
  if(!cur)return;
  // restore a view in which the current episode (and its inline player) exists
  query='';deptTag='';filter='all';group='all';view='list';
  const si=$('#search');if(si)si.value='';
  const cl=$('#clear');if(cl)cl.style.display='none';
  const fi=$('#filter');if(fi)fi.value='all';
  domain=cur.domain;buildToolbar();ensureExpanded(cur);render();
  requestAnimationFrame(()=>{
    const el=document.querySelector(`[data-ep="${cur.id}"]`);
    if(el)el.scrollIntoView({behavior:'smooth',block:'start'});
  });
}
function closePlayer(){
  cancelAutoNext();audio.pause();playerOpen=false;cur=null;tl=[];clearExtend();syncMediaSession();
  detachPlayer();$('#player').style.display='none';playerInView=true;updateMini();
}
function dataUrl(ep){
  const u=ep.data||'';
  // R2 public URLs have no CORS headers, so an absolute data URL fails to
  // fetch in the browser (subtitles/timeline never load and the sentence
  // buttons look dead). The same JSON is shipped same-origin; use that.
  const m=u.match(/\/(data-en|data-ar|data)\/([^/]+\.json)$/);
  if(CFG.kind==='tolk'&&/^https?:\/\//.test(u)&&m)
    return (m[1]==='data'?'data-zh/':m[1]+'/')+m[2];
  return u;
}
function render(){
  stopDikt();
  document.querySelectorAll('#list audio').forEach(a=>{try{a.pause()}catch(e){}});
  detachPlayer();
  if(rwView){renderRW();return}
  syncSearchPlaceholder();
  const home=$('#home'),back=$('#backbtn');
  if(view==='home'&&!query&&!deptTag&&renderHome()){
    if(back)back.style.display='none';
    $('#list').innerHTML='';
    $('#count').textContent=T(`总进度：已练 ${doneIn(EPS)}/${EPS.length} 集（${pct(doneIn(EPS),EPS.length)}%）`,`Progress: ${doneIn(EPS)}/${EPS.length} episodes done (${pct(doneIn(EPS),EPS.length)}%)`,`التقدم: أُنجز ${doneIn(EPS)}/${EPS.length} حلقة (${pct(doneIn(EPS),EPS.length)}%)`);
    attachPlayer();
    return;
  }
  if(home)home.style.display='none';
  if(back)back.style.display='';
  const list=visible();
  if(query&&!list.length){const _q=query;clearTimeout(window._nvMissT);window._nvMissT=setTimeout(()=>{if(query===_q&&typeof nvStats!=='undefined')nvStats.searchMiss(_q)},900)}
  let hint='';
  if(query&&searchFallback){
    hint=T('（当前范围没有，已自动显示全部类别的结果）','(None in the current view — showing results from all categories)','(لا نتائج في العرض الحالي — تُعرض نتائج كل الفئات)');
  }else if((query||deptTag)&&!cross&&domain!=='all'){
    const terms=queryTerms();
    const other=EPS.filter(e=>!inDomain(e)&&matches(e,terms)).length;
    if(other)hint=T(`（其他类别还有 ${other} 集，打开「跨类别」一起看）`,`(${other} more in other categories — turn on Cross-category)`,`(${other} حلقة أخرى في فئات أخرى — فعّل «عبر الفئات»)`);
  }
  const scope=visible(true);
  const domainEps=domain==='all'?EPS:EPS.filter(e=>e.domain===domain);
  const domainZh=domain==='all'?T('全部','All'):(domains().find(d=>d[0]===domain)||[])[1]||domain;
  const uniEps=EPS.filter(e=>e.domain==='universal');
  const narrowed=!!query||!!deptTag||group!=='all'||filter!=='all';
  let countText;
  if(narrowed){
    countText=T(`筛选结果 ${list.length} 集 · 本范围已练 ${doneIn(scope)}/${scope.length}`,`${list.length} results · Done in this view ${doneIn(scope)}/${scope.length}`,`${list.length} نتيجة · أُنجز هنا ${doneIn(scope)}/${scope.length}`);
  }else if(domain==='all'){
    countText=T(`共 ${EPS.length} 集 · 已练 ${doneIn(EPS)}/${EPS.length}`,`${EPS.length} episodes · Done ${doneIn(EPS)}/${EPS.length}`,`${EPS.length} حلقة · أُنجز ${doneIn(EPS)}/${EPS.length}`);
  }else if(CFG.universalTop&&domain!=='universal'&&uniEps.length){
    countText=T(`${domainZh} ${domainEps.length} 集 + 通用 ${uniEps.length} 集（置顶）· 本页已练 ${doneIn(scope)}/${scope.length}`,`${domainZh} ${domainEps.length} episodes + General ${uniEps.length} (pinned) · Done here ${doneIn(scope)}/${scope.length}`,`${domainZh} ${domainEps.length} حلقة + عام ${uniEps.length} (مثبت) · أُنجز هنا ${doneIn(scope)}/${scope.length}`);
  }else{
    countText=T(`${domainZh} ${domainEps.length} 集 · 已练 ${doneIn(domainEps)}/${domainEps.length}`,`${domainZh} ${domainEps.length} episodes · Done ${doneIn(domainEps)}/${domainEps.length}`,`${domainZh} ${domainEps.length} حلقة · أُنجز ${doneIn(domainEps)}/${domainEps.length}`);
  }
  if(!(domain==='all'&&!narrowed))countText+=T(` · 总已练 ${doneIn(EPS)}/${EPS.length}`,` · Total done ${doneIn(EPS)}/${EPS.length}`,` · المجموع المنجز ${doneIn(EPS)}/${EPS.length}`);
  $('#count').textContent=countText+(hint?' '+hint:'');
  // group into accordion sections, only one expanded, paginated inside
  const groups=groupedOrder(list);
  if(expandedGroup!==null&&!groups.some(g=>g.key===expandedGroup))expandedGroup=null;
  let lastSection='';
  $('#list').innerHTML=groups.map(g=>{
    const open=g.key===expandedGroup,d=doneIn(g.eps);
    let sectionBar='';
    if(domain==='social'&&!narrowed){
      const sec=g.eps[0].domain==='universal'?T('通用','General','عام')
        :['综合对话练习1','综合对话练习2','Integrated dialogue practice 1','Integrated dialogue practice 2','تدريب الحوار المتكامل 1','تدريب الحوار المتكامل 2'].includes(g.eps[0].group)?T('综合对话','Integrated dialogue','حوار شامل')
        :T('主题练习','Topic practice','تدريب حسب الموضوع');
      if(sec!==lastSection){lastSection=sec;sectionBar=`<div class="sectionbar">${esc(sec)}</div>`}
    }
    const shown=Math.min(shownByGroup[g.key]||PAGE,g.eps.length);
    return sectionBar+`<section class="acc ${open?'open':''}">
    <button class="acchead" data-groupkey="${esc(g.key)}" aria-expanded="${open}">
      <span class="accname">${esc(g.key)}</span>
      <span class="accmeta">${g.eps.length} ${T('集 · 已练','episodes · Done')} ${d}/${g.eps.length}</span>
      <span class="barwrap small"><span class="barfill" style="width:${pct(d,g.eps.length)}%"></span></span>
      <span class="chev" aria-hidden="true">▼</span></button>
    ${open?`<div class="accbody">${g.eps.slice(0,shown).map(epHTML).join('')}
      ${shown<g.eps.length?`<button class="loadmore" data-more="${esc(g.key)}">${T('加载更多（已显示','Load more (showing')} ${shown}/${g.eps.length}${T('）',')')}</button>`:''}
    </div>`:''}</section>`;
  }).join('')||`<p>${T('没有符合的集，换个关键词试试。','No matching episodes. Try another keyword.')}</p>`;
  document.querySelectorAll('[data-groupkey]').forEach(b=>b.onclick=()=>{
    const opening=expandedGroup!==b.dataset.groupkey;
    expandedGroup=opening?b.dataset.groupkey:null;render();
    if(opening)requestAnimationFrame(()=>{const el=document.querySelector(`[data-groupkey="${CSS.escape(b.dataset.groupkey)}"]`);if(el)el.scrollIntoView({behavior:'smooth',block:'start'})});
  });
  document.querySelectorAll('[data-more]').forEach(b=>b.onclick=()=>{
    shownByGroup[b.dataset.more]=(shownByGroup[b.dataset.more]||PAGE)+PAGE;render();
  });
  document.querySelectorAll('[data-open]').forEach(el=>{
    el.onclick=ev=>{if(ev.target.dataset.tag)return;openEp(EPS.find(e=>e.id===el.dataset.open))};
    el.onkeydown=ev=>{if(ev.key==='Enter')openEp(EPS.find(e=>e.id===el.dataset.open))};
  });
  document.querySelectorAll('[data-play]').forEach(el=>{
    el.onclick=ev=>{ev.stopPropagation();const ep=EPS.find(e=>e.id===el.dataset.play);if(!ep)return;
      // Big button (Xi 2026-12-29): ▶ opens/plays; on the open
      // episode it shows ✕ and collapses/stops. Pause lives in
      // the player bar, so no pause icon here.
      if(playerOpen&&cur&&cur.id===ep.id){closePlayer();render()}
      else openEp(ep)};
  });
  document.querySelectorAll('.tag[data-tag]').forEach(el=>el.onclick=ev=>{ev.stopPropagation();$('#search').value=el.dataset.tag;query=norm(el.dataset.tag);view='list';expandedGroup=null;shownByGroup={};$('#clear').style.display='';render()});
  document.querySelectorAll('input[type=checkbox][data-id]').forEach(c=>c.onchange=()=>{
    c.checked?practiced.add(c.dataset.id):practiced.delete(c.dataset.id);if(c.checked&&typeof nvStats!=='undefined')nvStats.complete('episode-marked');
    store.set('practiced',[...practiced]);buildToolbar();render();
    if(cur&&cur.id===c.dataset.id)syncDone();
  });
  attachPlayer();
}
function origEnd(t){
  const ratio=cur&&cur.mode?({shadowing:1.1,dictation:1.4,dialogue:1.7,retelling:2.4}[cur.mode]||0.95):0.95;
  return t.start+Math.max(0.5,(t.answer_start-t.start-0.6)/(1+ratio));
}
async function openEp(ep,resume){
  if(!ep)return;
  // dropdown behaviour: clicking the open episode again collapses it
  if(playerOpen&&cur&&cur.id===ep.id&&!resume){closePlayer();render();return}
  cancelAutoNext();cur=ep;playerOpen=true;store.set('last',ep.id);if(typeof nvStats!=='undefined')nvStats.startTask('episode:'+(ep.domain||'all'));sentencePausedAt=-1;lastTickTurn=-1;skipArmedFor=-1;clearExtend();tl=[];syncSentenceBounds();
  if(view!=='list'||!ensureExpanded(ep)){
    query='';deptTag='';filter='all';group='all';view='list';domain=ep.domain;
    const si=$('#search');if(si)si.value='';
    const fi=$('#filter');if(fi)fi.value='all';
    buildToolbar();ensureExpanded(ep);
  }
  const _pt=$('#ptitle');if(_pt){_pt.textContent=shortTitle(ep.title);_pt.title=ep.title}syncMediaSession();$('#sub').innerHTML=T('加载字幕…','Loading subtitles…');
  if(ep.mode==='dictation'){sentenceMode=true;autoSkip=false;if(waitFactor<4)waitFactor=4;store.set('sentence',true);store.set('autoskip',false)}
  syncToggles();syncDone();render();
  requestAnimationFrame(()=>{const el=document.querySelector(`[data-ep="${ep.id}"]`);if(el&&(resume||el.getBoundingClientRect().bottom>innerHeight))el.scrollIntoView({behavior:'smooth',block:'start'})});
  try{const du=new URL(dataUrl(ep),new URL(CFG.catalog,location.href));const r=await fetch(du);if(!r.ok)throw new Error(r.status);const d=await r.json();tl=(d.timeline||d.turns||[]).filter(x=>isFinite(x.start)&&isFinite(x.answer_start)&&isFinite(x.end))}catch(e){tl=[];$('#sub').textContent=T('字幕加载失败，音频仍可播放。','Subtitles failed to load; audio still plays.')}
  fitSubHeight();syncSentenceBounds();
  audio.onerror=()=>{$('#sub').textContent=T('音频加载失败，请检查网络后重试。','Audio failed to load. Check your connection and retry.')};
  audio.src=ep.audio;audio.playbackRate=speed();
  const pos=resume?store.get('pos:'+ep.id,0):0;
  audio.onloadedmetadata=()=>{if(pos>3&&pos<audio.duration-5)audio.currentTime=pos;tick()};
  audio.play().catch(()=>{});
  startRaf();
}
/* Subtitle box: fixed height for the whole episode = tallest turn at the
   current width (Xi's idea), so buttons below never move and the font
   never shrinks. Recomputed on load, subtitle-mode change and resize. */
function fitSubHeight(){const sub=$('#sub');if(!sub)return;
  if(!tl.length){sub.style.height='';return}
  /* Always measure the fullest mode (原文+译文) so switching subtitle
     mode — including off — never changes the box height or moves the
     buttons below (same as the SFI fork / space version). */
  const savedMode=subMode;subMode=2;
  const cs=getComputedStyle(sub),probe=document.createElement('div');
  probe.style.cssText='position:absolute;visibility:hidden;left:-9999px;top:0;box-sizing:border-box;overflow:visible;width:'+sub.clientWidth+'px;font:'+cs.font+';line-height:'+cs.lineHeight+';padding:'+cs.padding;
  document.body.appendChild(probe);
  let max=0;for(const x of tl){probe.innerHTML=subtitle(x,'answer');if(probe.scrollHeight>max)max=probe.scrollHeight}
  probe.remove();subMode=savedMode;
  const cap=Math.max(140,Math.round(innerHeight*0.45));
  sub.style.height=Math.min(Math.max(max,64),cap)+'px'}
addEventListener('resize',()=>{if(playerOpen&&tl.length)fitSubHeight()});
function turnAt(t){return tl.findIndex(x=>t>=x.start&&t<x.end)}
function clearExtend(){if(extendTimer){clearInterval(extendTimer);extendTimer=null}extendUntil=0;syncSkipBtn(null)}
/* Player settings (2026-12-27 redesign): auto-next with chime, background
   mode (auto-stop vs background + Media Session), replay translation. */
function cancelAutoNext(){autoNextGen++;if(autoNextTimer){clearTimeout(autoNextTimer);autoNextTimer=null}if(chimeAudio){try{chimeAudio.pause()}catch(e){}}}
/* Next/prev (button, mini player, auto-next) follow the visible
   search/filter/group list order exactly. No catalogue-order fallback
   at the ends (stop instead of jumping outside the list) and no
   list[0] jump when cur is filtered out: scan the grouped order
   ignoring only the done/todo filter, so auto-mark under 未练 still
   advances to the next visible episode after cur. If cur is outside
   the current search/domain/group entirely there is no adjacent
   episode in this list (null; mini button disabled). */
function adjacentEpisode(dir){
  if(!cur)return null;
  const order=groupedOrder(visible(true)).flatMap(g=>g.eps);
  const inList=new Set(visible().map(e=>e.id));
  const i=order.indexOf(cur);if(i<0)return null;
  for(let j=i+dir;j>=0&&j<order.length;j+=dir)if(inList.has(order[j].id))return order[j];
  return null;
}
function nextEpisode(){return adjacentEpisode(1)}
function prevEpisode(){return adjacentEpisode(-1)}
/* Auto-jump to next unfinished (Xi 2026-12-28): scan the visible grouped
   order after cur, ignoring only the done/todo filter, for the first
   episode not marked done. No wrap-around. */
function nextUnfinishedEpisode(){
  if(!cur)return null;
  const order=groupedOrder(visible(true)).flatMap(g=>g.eps);
  const i=order.indexOf(cur);if(i<0)return null;
  for(let j=i+1;j<order.length;j++)if(!practiced.has(order[j].id))return order[j];
  return null;
}
function chimeFallback(){ // only if assets/chime.mp3 cannot load
  try{const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;const ctx=chimeFallback.ctx||(chimeFallback.ctx=new AC());if(ctx.resume)ctx.resume();
  [[1318.51,0],[1760,0.32]].forEach(([f,off])=>{const o=ctx.createOscillator(),g=ctx.createGain(),t=ctx.currentTime+off;o.frequency.value=f;o.type='sine';g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.22,t+0.02);g.gain.exponentialRampToValueAtTime(0.0001,t+0.7);o.connect(g);g.connect(ctx.destination);o.start(t);o.stop(t+0.75)})}catch(e){}
}
function playChime(done){
  let finished=false;const finish=()=>{if(!finished){finished=true;if(done)done()}};
  const fail=()=>{chimeFallback();setTimeout(finish,1050)};
  try{
    if(!chimeAudio){chimeAudio=new Audio('assets/chime.mp3');chimeAudio.preload='auto'}
    chimeAudio.onended=finish;chimeAudio.onerror=fail;
    try{chimeAudio.currentTime=0}catch(e){}
    const p=chimeAudio.play();if(p&&p.catch)p.catch(fail);
    setTimeout(finish,1600); // never block auto-next on a stuck chime
  }catch(e){fail()}
}
function onEpisodeEnded(){
  syncEpPlay();if(!cur)return;if(typeof nvStats!=='undefined')nvStats.complete('episode:'+(cur.domain||'all'));syncSkipBtn(null);syncSentenceBounds();
  if(autoMark){practiced.add(cur.id);store.set('practiced',[...practiced]);syncDone();buildToolbar();render()}
  if(autoNextMode==='off'||!playerOpen)return;
  const nxt=autoNextMode==='todo'?nextUnfinishedEpisode():nextEpisode(),endedId=cur.id,gen=autoNextGen; // nxt null: chime, then stop (no wrap)
  playChime(()=>{
    if(gen!==autoNextGen||autoNextMode==='off'||!playerOpen||!cur||cur.id!==endedId||!nxt)return;
    autoNextTimer=setTimeout(()=>{autoNextTimer=null;if(gen===autoNextGen&&autoNextMode!=='off'&&playerOpen&&cur&&cur.id===endedId)openEp(nxt)},2000);
  });
}
function replayAnswer(){ // seek to current turn's answer_start and play the translation
  if(!cur||!tl.length)return;
  cancelAutoNext();clearExtend();
  let i=sentencePausedAt>=0?sentencePausedAt:turnAt(audio.currentTime);
  if(i<0){i=0;for(let j=0;j<tl.length;j++)if(tl[j].answer_start<=audio.currentTime)i=j}
  sentencePausedAt=-1;skipArmedFor=-1;
  audio.currentTime=tl[i].answer_start;audio.playbackRate=speed();audio.play().catch(()=>{});tick(true);
}
function replayOriginal(){ // seek to current turn's start and play the original
  if(!cur||!tl.length)return;
  cancelAutoNext();clearExtend();
  let i=sentencePausedAt>=0?sentencePausedAt:turnAt(audio.currentTime);
  if(i<0){i=0;for(let j=0;j<tl.length;j++)if(tl[j].start<=audio.currentTime)i=j}
  sentencePausedAt=-1;skipArmedFor=-1;
  audio.currentTime=tl[i].start;audio.playbackRate=speed();audio.play().catch(()=>{});tick(true);
}
function syncMediaSession(){
  if(!('mediaSession' in navigator))return;
  try{
    if(bgMode!=='background'||!cur){
      navigator.mediaSession.metadata=null;navigator.mediaSession.playbackState='none';
      ['play','pause','previoustrack','nexttrack','seekbackward','seekforward','stop'].forEach(a=>{try{navigator.mediaSession.setActionHandler(a,null)}catch(e){}});
      return;
    }
    navigator.mediaSession.metadata=new MediaMetadata({title:cur.title,artist:CFG.kind==='sfi'?'SFI 瑞典语练习':'瑞典语口译练习 · Kontakttolk',album:[cur.domain_zh,cur.group].filter(Boolean).join(' · ')});
    const set=(a,fn)=>{try{navigator.mediaSession.setActionHandler(a,fn)}catch(e){}};
    set('play',()=>{cancelAutoNext();audio.play().catch(()=>{})});
    set('pause',()=>audio.pause());
    set('previoustrack',()=>prevSentence());
    set('nexttrack',()=>nextSentence());
    set('seekbackward',d=>seekTo(audio.currentTime-((d&&d.seekOffset)||10)));
    set('seekforward',d=>seekTo(audio.currentTime+((d&&d.seekOffset)||10)));
    set('stop',()=>{closePlayer();render()});
    navigator.mediaSession.playbackState=audio.paused?'paused':'playing';
  }catch(e){}
}
/* Replay button label (Xi 2026-12-28): before the current turn's answer
   has been shown it plays the answer (播参考); once shown it replays it
   (重播参考). Sentence-mode pause sits after the answer: replay. */
function syncReplayLabel(){
  const b=$('#replay');if(!b)return;
  let shown=false;
  if(cur&&tl.length){
    if(sentencePausedAt>=0)shown=true;
    else{const i=curTurnIdx();shown=i>=0&&audio.currentTime>=tl[i].answer_start}
  }
  const t=shown?T('重播参考','Replay reference','إعادة الترجمة'):T('播参考','Play reference','تشغيل الترجمة');
  if(b.textContent!==t)b.textContent=t;
}
function syncSettings(){
  const an=document.querySelectorAll('input[name="autonext"]'),am=$('#automark');
  an.forEach(r=>r.checked=r.value===autoNextMode);if(am)am.checked=autoMark;document.querySelectorAll('input[name="bgmode"]').forEach(r=>r.checked=r.value===bgMode);
  const set=(id,t)=>{const e=$(id);if(e)e.textContent=t};
  const _ps=$('#playersettings'),_open=!!(_ps&&_ps.open);
  set('#settingssummary',_open?T('⚙ 收起设置 ▲','⚙ Collapse settings ▲','⚙ طيّ الإعدادات ▲'):T('⚙ 设置 ▼','⚙ Settings ▼','⚙ الإعدادات ▼'));
  set('#automarklabel',T('播完自动标记完成','Mark episode done when it finishes','وضع علامة إنجاز عند انتهاء الحلقة'));
  set('#autonextlabel',T('每集播完后','When each episode ends','عند انتهاء كل حلقة'));
  set('#autonextofflabel',T('不自动跳转','Don’t advance automatically','لا تنتقل تلقائيًا'));
  set('#autonextnextlabel',T('自动跳转下一集','Automatically go to the next episode','الانتقال تلقائيًا إلى الحلقة التالية'));
  set('#autonexttodolabel',T('自动跳转下一集未完成','Automatically go to the next unfinished episode','الانتقال تلقائيًا إلى الحلقة التالية غير المنجزة'));
  set('#bgmodelabel',T('切到后台时','When app goes to background','عند الانتقال إلى الخلفية'));
  set('#bgmodebackgroundlabel',T('后台和锁屏时继续播放','Keep playing in background and on lock screen','الاستمرار في التشغيل في الخلفية وعلى شاشة القفل'));
  set('#bgmodeautostoplabel',T('切到后台时自动暂停（回来自动继续）','Pause automatically in background (resume on return)','إيقاف مؤقت تلقائيًا في الخلفية (استئناف عند العودة)'));
  set('#replayorig',T('重播原文','Replay original','إعادة الأصل'));syncReplayLabel();
  syncSkipBtn(null);
}
function bindPlayer(){
  ensurePlayerChrome();
  const play=$('#play');
  play.onclick=()=>{if(!cur)return;cancelAutoNext();if(audio.paused){clearExtend();audio.play().catch(()=>{})}else audio.pause()};
  audio.onplay=()=>{wlOn();syncEpPlay();play.textContent=T('⏸ 暂停','⏸ Pause');const m=$('#mini2play');if(m)m.textContent='⏸';syncMediaSession();startRaf()};
  audio.onpause=()=>{syncEpPlay();if(!extendTimer)wlOff();play.textContent=T('▶ 播放','▶ Play');const m=$('#mini2play');if(m)m.textContent='▶';syncMediaSession()};
  $('#back').onclick=()=>seekTo(audio.currentTime-10);
  $('#fwd').onclick=()=>seekTo(audio.currentTime+10);
  if(!document.documentElement.dataset.speedBound){document.documentElement.dataset.speedBound='1';document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('#speed,#minispeed')){speedIdx=(speedIdx+1)%SPEEDS.length;store.set('speed',speed());syncSpeed();audio.playbackRate=speed()}})}syncSpeed();
  const seek=$('#seek');
  seek.addEventListener('input',()=>{const d=audio.duration||(cur&&cur.duration);if(d)seekTo(seek.value/1000*d)});
  $('#prev').onclick=prevSentence;
  $('#next').onclick=nextSentence;
  $('#skip').onclick=skipWait;
  $('#nextep').onclick=()=>{const nxt=nextEpisode();if(nxt)openEp(nxt)};
  const replayBtn=$('#replay');if(replayBtn)replayBtn.onclick=replayAnswer;
  const replayOrigBtn=$('#replayorig');if(replayOrigBtn)replayOrigBtn.onclick=replayOriginal;
  try{bindHiss()}catch(e){console.error(e)}
  document.querySelectorAll('input[name="autonext"]').forEach(r=>r.onchange=e=>{if(!e.target.checked)return;autoNextMode=['next','todo'].includes(e.target.value)?e.target.value:'off';store.set('autonextmode',autoNextMode);store.set('autonext',autoNextMode!=='off');if(autoNextMode==='off')cancelAutoNext()});
  const amEl=$('#automark');if(amEl)amEl.onchange=e=>{autoMark=e.target.checked;store.set('automark',autoMark)};
  document.querySelectorAll('input[name="bgmode"]').forEach(r=>r.onchange=e=>{if(!e.target.checked)return;bgMode=e.target.value==='autostop'?'autostop':'background';bgAutoPaused=false;store.set('bgmode',bgMode);syncMediaSession()});
  const _psEl=$('#playersettings');
  if(_psEl&&!_psEl.dataset.toggleBound){_psEl.dataset.toggleBound='1';_psEl.addEventListener('toggle',syncSettings);document.addEventListener('click',e=>{if(_psEl.open&&!_psEl.contains(e.target)){_psEl.open=false;syncSettings()}})}
  syncSettings();
  const upd=$('#updated');if(upd&&CFG.updated)upd.textContent=T('最后更新：','Last updated: ','آخر تحديث: ')+CFG.updated;
  $('#done').onclick=()=>{if(!cur)return;const _was=practiced.has(cur.id);_was?practiced.delete(cur.id):practiced.add(cur.id);if(!_was&&typeof nvStats!=='undefined')nvStats.complete('episode-marked');store.set('practiced',[...practiced]);syncDone();buildToolbar();render()};
  document.querySelectorAll('[data-sub]').forEach(b=>b.onclick=()=>{subMode=+b.dataset.sub;store.set('sub',subMode);syncToggles();fitSubHeight();tick(true)});const _sb=$('#subbtn');if(_sb)_sb.onclick=()=>{subMode=(subMode+1)%3;store.set('sub',subMode);syncToggles();fitSubHeight();tick(true)};
  $('#autoskip').onclick=()=>{autoSkip=!autoSkip;store.set('autoskip',autoSkip);store.set('sentence',sentenceMode);syncToggles()};
  $('#sentence').onclick=()=>{sentenceMode=!sentenceMode;store.set('sentence',sentenceMode);store.set('autoskip',autoSkip);syncToggles()};
  $('#wminus').onclick=()=>setWait(waitFactor/1.2);
  $('#wplus').onclick=()=>setWait(waitFactor*1.2);
  audio.addEventListener('timeupdate',()=>tick());
  audio.addEventListener('seeked',()=>tick(true));
  audio.onended=onEpisodeEnded;
}
function shortTitle(t){const m=String(t).match(/\d/);if(m)return String(t).slice(m.index).trim();const i=String(t).indexOf('：');return i>=0?String(t).slice(i+1).trim():t}

/* Anonymous sound report (Xi 2026-12-30): tap 上报音频问题 -> confirm
   dialog (episode/language/level/timepoint + optional note) -> POST
   anonymously to the shared report Worker (same backend as Tolkprov).
   Shared protocol (same as Tolkprov): REPORT_ENDPOINT is the full
   reports URL, i.e. 'https://nordverk-reports.<sub>.workers.dev/reports'
   (Xi sends back the base workers.dev URL; Muse appends /reports).
   POST {app,website:'',reports:[{type:'audio-hiss',...}]} returns
   {id,withdrawToken} generated by the server; withdraw is
   POST REPORT_ENDPOINT+'/'+id+'/withdraw' with {withdrawToken}.
   The server stores only a hash of the token. Until the endpoint is
   filled, reports stay local as 待发送 and are never claimed sent.
   Payload carries report data only -- no personal identifiers. */
const REPORT_ENDPOINT='https://nordverk-reports.nordverk-app.workers.dev/reports';
const hissKey=()=>CFG.kind==='sfi'?'sfi:hissreports':'tolk:hissreports';
const hissOldKey=()=>CFG.kind==='sfi'?'sfi:hissqueue':'tolk:hissqueue';
function hissAll(){
  try{const q=JSON.parse(localStorage.getItem(hissKey())||'null');if(q&&typeof q==='object')return q}catch(e){}
  /* Migrate the old local hiss queue to pending report states. */
  const out={};
  try{const old=JSON.parse(localStorage.getItem(hissOldKey())||'[]');
    if(Array.isArray(old))old.forEach(x=>{if(x&&x.id)out[x.id+'|'+(x.lang||'')]={
      itemId:x.id,title:x.title||'',language:x.lang||'',level:x.level||'',category:x.category||'',
      timepoint:(typeof x.time==='number'?x.time:null),note:'',timestamp:x.at||new Date().toISOString(),status:'pending'}});
    if(Object.keys(out).length)localStorage.setItem(hissKey(),JSON.stringify(out));
  }catch(e){}
  return out;
}
const hissSaveAll=q=>{try{localStorage.setItem(hissKey(),JSON.stringify(q))}catch(e){}syncHiss()};
const hissCurKey=()=>cur?cur.id+'|'+LANG:null;
const hissCur=()=>{const k=hissCurKey();return k?hissAll()[k]||null:null};
let hissBusy=false;
function hissStatus(msg){const s=$('#hissstatus');if(s)s.textContent=msg||''}
function syncHiss(){
  const mark=$('#hissmark');if(!mark)return;
  const e=hissCur();
  mark.disabled=hissBusy;mark.style.opacity=hissBusy?'.55':'';
  if(hissBusy){mark.textContent=L3('处理中…','Working…','Arbetar…','جارٍ المعالجة…');return}
  if(!e){mark.textContent=L3('⚠ 上报音频问题','⚠ Report audio problem','⚠ Rapportera ljudproblem','⚠ الإبلاغ عن مشكلة في الصوت');
    mark.title=L3('听到音频问题时点一下，确认后匿名发送报告','Tap when you hear an audio problem, then confirm to send an anonymous report','Tryck när du hör ett ljudproblem och bekräfta för att skicka en anonym rapport','انقر عند سماع مشكلة في الصوت ثم أكّد لإرسال تقرير مجهول');return}
  if(e.status==='sent'){mark.textContent=L3('已发送 ✓ 点击撤回','Sent ✓ tap to withdraw','Skickad ✓ tryck för att återkalla','تم الإرسال ✓ انقر للسحب');
    mark.title=L3('报告已匿名发送；点击撤回','Report sent anonymously; tap to withdraw','Rapporten är skickad anonymt; tryck för att återkalla','تم إرسال التقرير مجهولًا؛ انقر للسحب');return}
  mark.textContent=e.status==='failed'
    ?L3('发送失败，点击重试','Send failed, tap to retry','Inskickningen misslyckades, tryck för att försöka igen','فشل الإرسال، انقر للمحاولة مجددًا')
    :L3('待发送，点击重试','Pending, tap to retry','Väntar, tryck för att försöka igen','قيد الانتظار، انقر للمحاولة مجددًا');
  mark.title=L3('报告保存在本机，尚未发送成功','Report is saved on this device, not yet sent','Rapporten sparas på den här enheten och är inte skickad ännu','التقرير محفوظ على هذا الجهاز ولم يُرسل بعد');
}
function hissPayload(e){
  return {app:CFG.kind==='sfi'?'svenska-ovning':'tolk-ovning',website:'',
    reports:[{type:'audio-hiss',itemId:e.itemId,title:e.title,
      language:e.language,level:e.level||'',category:e.category||'',
      timepoint:(e.timepoint==null?'':String(e.timepoint)),note:e.note||'',
      timestamp:e.timestamp}]};
}
async function hissPost(url,body){
  const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(!r.ok)throw new Error('HTTP '+r.status);
  return r.json().catch(()=>({}));
}
async function hissTrySend(key){
  const all=hissAll(),e=all[key];if(!e||hissBusy)return;
  if(!REPORT_ENDPOINT){
    e.status='pending';hissSaveAll(all);
    hissStatus(L3('匿名发送尚未启用：报告已保存在本机（待发送），尚未发送。',
      'Anonymous sending is not enabled yet: the report is saved on this device (pending) and has NOT been sent.',
      'Anonym inskickning är inte aktiverad ännu: rapporten sparas på den här enheten (väntar) och har INTE skickats.',
      'الإرسال المجهول غير مفعّل بعد: التقرير محفوظ على هذا الجهاز (قيد الانتظار) ولم يُرسل.'));
    return;
  }
  hissBusy=true;syncHiss();
  try{const data=await hissPost(REPORT_ENDPOINT,hissPayload(e));
    if(!data.id||!data.withdrawToken)throw new Error('bad response');
    const a2=hissAll();if(a2[key]){a2[key].status='sent';a2[key].reportId=data.id;
      a2[key].withdrawToken=data.withdrawToken;delete a2[key].clientToken;hissSaveAll(a2)}
    hissStatus(L3('已匿名发送 ✓ 谢谢反馈！','Sent anonymously ✓ Thank you!','Skickat anonymt ✓ Tack!','تم الإرسال المجهول ✓ شكرًا!'));
  }catch(err){
    const a2=hissAll();if(a2[key]){a2[key].status='failed';hissSaveAll(a2)}
    hissStatus(L3('发送失败，报告保存在本机，可点击重试。',
      'Sending failed. The report is saved on this device; tap to retry.',
      'Inskickningen misslyckades. Rapporten sparas på den här enheten; tryck för att försöka igen.',
      'فشل الإرسال. التقرير محفوظ على هذا الجهاز؛ انقر للمحاولة مجددًا.'));
  }finally{hissBusy=false;syncHiss()}
}
async function hissWithdraw(key){
  const all=hissAll(),e=all[key];if(!e||hissBusy)return;
  if(!REPORT_ENDPOINT||!e.reportId||!e.withdrawToken){hissStatus(L3('撤回通道尚未启用，报告仍为已发送状态。','Withdrawal is not enabled yet; the report remains sent.','Återkallelse är inte aktiverad ännu; rapporten är fortfarande skickad.','السحب غير مفعّل بعد؛ التقرير ما زال مُرسلًا.'));return}
  hissBusy=true;syncHiss();
  try{await hissPost(REPORT_ENDPOINT.replace(/\/$/,'')+'/'+encodeURIComponent(e.reportId)+'/withdraw',
      {withdrawToken:e.withdrawToken});
    const a2=hissAll();delete a2[key];hissSaveAll(a2);
    hissStatus(L3('已撤回报告。','Report withdrawn.','Rapporten har återkallats.','تم سحب التقرير.'));
  }catch(err){
    hissStatus(L3('撤回失败，报告仍为已发送状态，可稍后重试。',
      'Withdrawal failed; the report remains sent. Please retry later.',
      'Återkallelsen misslyckades; rapporten är fortfarande skickad. Försök igen senare.',
      'فشل السحب؛ التقرير ما زال مُرسلًا. حاول لاحقًا.'));
  }finally{hissBusy=false;syncHiss()}
}
function hissDialog(){
  let m=$('#hissmodal');
  if(m)return m;
  m=document.createElement('div');m.id='hissmodal';m.className='hissmodal';m.hidden=true;
  m.innerHTML='<div class="hissbox" role="dialog" aria-modal="true" aria-labelledby="hisstitle">'
    +'<h3 id="hisstitle"></h3><p id="hisssummary"></p>'
    +'<input id="hissnote" type="text" maxlength="200">'
    +'<div class="hissbtns"><button id="hisscancel" type="button"></button>'
    +'<button id="hissconfirm" type="button"></button></div></div>';
  document.body.appendChild(m);
  m.addEventListener('click',ev=>{if(ev.target===m)m.hidden=true});
  return m;
}
function openHissDialog(){
  if(!cur)return;
  const m=hissDialog(),t=Math.round(Math.max(0,audio.currentTime||0)*10)/10;
  const level=CFG.kind==='sfi'?(cur.domain||sfiLevel||''):'';
  const category=cur.group||cur.domain||'';
  $('#hisstitle').textContent=L3('发送声音问题报告？','Send a sound problem report?','Skicka en rapport om ljudproblem?','إرسال تقرير عن مشكلة في الصوت؟');
  const parts=[epTitle(cur),LANG,level||category,fmt(t)].filter(Boolean);
  $('#hisssummary').textContent=parts.join(' · ');
  const note=$('#hissnote');note.value='';
  note.placeholder=L3('可选备注（如：音频问题很明显）','Optional note (e.g. clear audio problem)','Valfri anteckning (t.ex. tydligt ljudproblem)','ملاحظة اختيارية (مثلًا: مشكلة صوت واضحة)');
  note.setAttribute('aria-label',note.placeholder);
  const cancel=$('#hisscancel'),confirmBtn=$('#hissconfirm');
  cancel.textContent=L3('取消','Cancel','Avbryt','إلغاء');
  confirmBtn.textContent=L3('发送报告','Send report','Skicka rapport','إرسال التقرير');
  cancel.onclick=()=>{m.hidden=true};
  confirmBtn.onclick=()=>{
    const key=hissCurKey(),all=hissAll();
    all[key]={itemId:cur.id,title:epTitle(cur),
      language:LANG,level:level,category:category,timepoint:t,
      note:note.value.trim().slice(0,200),timestamp:new Date().toISOString(),status:'pending'};
    m.hidden=true;hissSaveAll(all);hissTrySend(key);
  };
  m.hidden=false;
  try{confirmBtn.focus()}catch(e){}
}
function bindHiss(){
  const mark=$('#hissmark');if(!mark)return;if(mark.dataset.bound){syncHiss();return}mark.dataset.bound='1';
  mark.onclick=()=>{
    if(hissBusy||!cur)return;
    const e=hissCur(),key=hissCurKey();
    if(!e){openHissDialog();return}
    if(e.status==='sent'){hissWithdraw(key);return}
    hissTrySend(key);
  };
  syncHiss();
}
function syncDone(){$('#done').textContent=cur&&practiced.has(cur.id)?T('已完成 ✓','Done ✓ (tap to undo)','تم الإنجاز ✓'):T('标记完成','Mark done','وضع علامة إنجاز')}
let _wl=null;async function wlOn(){try{if('wakeLock' in navigator&&!_wl){_wl=await navigator.wakeLock.request('screen');_wl.addEventListener('release',()=>{_wl=null})}}catch(e){}}
function wlOff(){try{if(_wl)_wl.release()}catch(e){}_wl=null}
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='hidden'){if(bgMode==='autostop'&&cur){cancelAutoNext();clearExtend();bgAutoPaused=!audio.paused&&!audio.ended;if(bgAutoPaused)audio.pause()}}
  else{const resume=bgAutoPaused;bgAutoPaused=false;if(resume&&bgMode==='autostop'&&cur&&audio.paused&&!audio.ended)audio.play().catch(()=>{});if(typeof audio!=='undefined'&&audio&&!audio.paused)wlOn()}
});
function seekTo(t){cancelAutoNext();clearExtend();sentencePausedAt=-1;skipArmedFor=-1;audio.currentTime=Math.max(0,Math.min(t,(audio.duration||1e9)-0.1));tick(true)}
function setWait(f){waitFactor=Math.min(4,Math.max(0.4,Math.round(f*100)/100));store.set('wait',waitFactor);syncToggles();tick(true)}
function syncToggles(){
  $('#autoskip').classList.toggle('on',autoSkip);$('#autoskip').textContent=T('自动跳过等待','Auto-skip wait','تخطي الانتظار تلقائياً');$('#autoskip').setAttribute('aria-pressed',autoSkip);
  $('#sentence').classList.toggle('on',sentenceMode);$('#sentence').textContent=T('逐句模式','Sentence mode');$('#sentence').setAttribute('aria-pressed',sentenceMode);
  document.querySelectorAll('[data-sub]').forEach(b=>{const m=+b.dataset.sub;b.classList.toggle('on',m===subMode);b.setAttribute('aria-pressed',m===subMode);b.textContent=m===2?T('双语','Both','كلاهما'):m===1?T('原文','Original','الأصل'):T('关','Off','إيقاف')});const _sl=document.querySelector('.subseglabel');if(_sl)_sl.textContent=T('字幕','Subtitles','الترجمة');const _sg=document.querySelector('.subseg');if(_sg)_sg.setAttribute('aria-label',T('字幕模式','Subtitle mode','وضع الترجمة'));const _sb2=$('#subbtn');if(_sb2){_sb2.classList.toggle('on',subMode>0);_sb2.textContent=subMode?[CFG.sub1,CFG.sub2][subMode-1]:T('字幕关','Subs off','الترجمة متوقفة');_sb2.title=T('字幕模式，点击切换','Subtitle mode, tap to change','وضع الترجمة، انقر للتبديل');_sb2.setAttribute('aria-pressed',subMode>0)}
  $('#waitlabel').textContent=T('等待 ×','Wait ×','الانتظار ×')+waitFactor.toFixed(1)+(cur&&cur.mode==='dictation'?T('（听写）',' (dict.)',' (إملاء)'):'' );
  ['#wminus','#wplus'].forEach(sel=>{const b=$(sel);if(b){b.disabled=autoSkip;b.style.opacity=autoSkip?'.35':'';b.style.pointerEvents=autoSkip?'none':''}});const wl=$('#waitlabel');if(wl)wl.style.opacity=autoSkip?'.35':'';
}
function inWait(){const i=turnAt(audio.currentTime);return i>=0&&audio.currentTime>=origEnd(tl[i])&&audio.currentTime<tl[i].answer_start}
/* Skip-wait (Xi 2026-12-27): always visible; grey/disabled outside a
   wait, active during a wait with label 跳过等待Ns using the same
   ceil(left) as the subtitle countdown — including the waitFactor>1
   extended pause, where the extend interval drives both. */
function syncSkipBtn(left){
  const b=$('#skip');if(!b)return;
  const active=left!=null&&isFinite(left);
  const label=T('跳过等待','Skip wait ','تخطي الانتظار ')+(active?Math.max(0,Math.ceil(left))+'s':'');
  if(b.textContent!==label)b.textContent=label;
  b.disabled=!active;b.style.visibility='visible';
  b.classList.toggle('skip-on',active);
}
function skipWait(){
  const i=turnAt(audio.currentTime),wasExtend=!!extendTimer;
  cancelAutoNext();clearExtend();
  if(i>=0&&(audio.currentTime<tl[i].answer_start||wasExtend)){audio.currentTime=tl[i].answer_start;audio.playbackRate=speed();audio.play();tick(true)}
}
/* Sentence/episode bounds (Xi 2026-12-27): prev-sentence grey/disabled
   at the first sentence, next at the last, in the inline player and
   the floating mini player alike; mini prev/next-episode (and inline
   next-episode) grey at the ends of the visible list. A button is
   disabled exactly when pressing it would do nothing: the target
   helpers below drive both the disabled state and the handlers
   (incl. media-session prev/next). No timeline (subtitle load failed)
   keeps prev/next enabled as +-15s seek. */
function curTurnIdx(){
  if(sentencePausedAt>=0)return sentencePausedAt;
  const t=audio.currentTime,i=turnAt(t);
  if(i>=0)return i;
  let k=-1;for(let j=0;j<tl.length;j++)if(tl[j].start<=t)k=j;
  return k; // gap/ended: last started turn; -1 before the first
}
function prevTargetIdx(){
  if(!tl.length)return -1;
  if(audio.currentTime>=tl[tl.length-1].end)return tl.length-1; // ended: replay last, not jump to first
  return curTurnIdx()-1; // direct previous sentence, one tap (Xi 2026-12-27)
}
function nextTargetIdx(){
  if(!tl.length)return -1;
  const j=curTurnIdx()+1;return j<tl.length?j:-1;
}
function syncSentenceBounds(){
  const has=!!cur&&tl.length>0;
  const set=(sel,off)=>{const b=$(sel);if(b&&b.disabled!==off)b.disabled=off};
  set('#prev',has&&prevTargetIdx()<0);set('#miniprev',has&&prevTargetIdx()<0);
  set('#next',has&&nextTargetIdx()<0);set('#mininext',has&&nextTargetIdx()<0);
}
function syncEpisodeBounds(){
  if(!cur)return;
  const set=(sel,off)=>{const b=$(sel);if(b&&b.disabled!==off)b.disabled=off};
  const nxt=nextEpisode();
  set('#miniprevep',!prevEpisode());set('#minineptep',!nxt);set('#nextep',!nxt);
}
function prevSentence(){
  if(!tl.length){seekTo(audio.currentTime-15);return}
  const j=prevTargetIdx();if(j<0)return;
  cancelAutoNext();clearExtend();sentencePausedAt=-1;
  audio.currentTime=tl[j].start;audio.playbackRate=speed();audio.play();tick(true);
}
function nextSentence(){
  if(!tl.length){seekTo(audio.currentTime+15);return}
  const j=nextTargetIdx();if(j<0)return;
  cancelAutoNext();clearExtend();sentencePausedAt=-1;
  audio.currentTime=tl[j].start;audio.playbackRate=speed();audio.play();tick(true);
}
function startRaf(){if(rafId)return;const loop=()=>{tick();rafId=(!audio.paused||extendTimer)?requestAnimationFrame(loop):null};rafId=requestAnimationFrame(loop)}
function tick(force){
  if(!cur)return;
  syncSentenceBounds();syncReplayLabel();
  const t=audio.currentTime,d=audio.duration||cur.duration||1;
  if(document.activeElement!==$('#seek'))$('#seek').value=Math.round(t/d*1000);
  $('#time').textContent=fmt(t)+' / '+fmt(d);
  if(Math.floor(t)%5===0&&t>0)store.set('pos:'+cur.id,t);
  const i=turnAt(t),sub=$('#sub');
  if(i<0){syncSkipBtn(null);if(force||lastTickTurn!==-2){sub.innerHTML=subMode?'':T('（字幕关）','(Subtitles off)');lastTickTurn=-2}return}
  const x=tl[i],oe=origEnd(x),waitDur=Math.max(0.1,x.answer_start-oe);
  // auto-skip once per turn
  if(t>=oe&&t<x.answer_start&&autoSkip&&skipArmedFor!==i){skipArmedFor=i;skipWait();return}
  // wait factor <1: speed through silence so audio follows countdown
  if(t>=oe&&t<x.answer_start&&waitFactor<1&&!audio.paused)audio.playbackRate=speed()/waitFactor;
  else if(!audio.paused&&audio.playbackRate!==speed())audio.playbackRate=speed();
  // wait factor >1: pause just before answer, countdown, then resume
  if(t>=oe&&waitFactor>1&&!extendTimer&&t>=x.answer_start-0.35&&t<x.answer_start&&!audio.paused){
    const extra=(waitFactor-1)*waitDur;
    audio.pause();extendUntil=Date.now()+extra*1000;
    wlOn();extendTimer=setInterval(()=>{
      const left=(extendUntil-Date.now())/1000;
      if(left<=0){clearExtend();audio.currentTime=x.answer_start;audio.playbackRate=speed();audio.play()}
      else{syncSkipBtn(left);sub.innerHTML=subtitle(x,'wait',left)}
    },150);
    syncSkipBtn(extra);sub.innerHTML=subtitle(x,'wait',extra);return;
  }
  if(extendTimer)return;
  // sentence mode: pause at end of answer
  if(sentenceMode&&tl[i+1]&&t>=x.end-0.2&&sentencePausedAt!==i&&!audio.paused){
    syncSkipBtn(null);sentencePausedAt=i;audio.pause();
    sub.innerHTML=subtitle(x,'answer')+'<div class="wait">'+T('逐句模式：点「下一句」继续','Sentence mode: tap Next to continue')+'</div>';return;
  }
  if(sentencePausedAt===i&&audio.paused){syncSkipBtn(null);return}
  if(t<oe){syncSkipBtn(null);sub.innerHTML=subtitle(x,'orig')}
  else if(t<x.answer_start){
    const left=waitFactor<1?(x.answer_start-t)*waitFactor:(x.answer_start-t)+(waitFactor-1)*waitDur;
    syncSkipBtn(Math.max(0,left));sub.innerHTML=subtitle(x,'wait',Math.max(0,left));
  }else{syncSkipBtn(null);sub.innerHTML=subtitle(x,'answer')}
}
function subtitle(x,phase,left){
  if(!subMode)return T('（字幕关）','(Subtitles off)');
  const hideOrig=cur.mode==='retelling'||cur.mode==='dictation';
  const orig=(hideOrig&&phase!=='answer')?T('🎧 先听，不要看原文','🎧 Listen first, do not read','🎧 استمع أولًا ولا تقرأ الأصل'):wrapW(esc(x.orig_text));
  const who=x.speaker?`<span class="who">${esc(x.speaker)}</span> `:'';
  const dirOf=t=>/[\u0600-\u06ff]/.test(t||'')?'rtl':'ltr';
  let h=`<div dir="${dirOf(x.orig_text)}">${who}${orig}</div>`;
  if(phase==='wait')h+=`<div class="wait">${CFG.waitText} · ${T('还剩','left')} ${Math.ceil(left)} ${T('秒','s')}</div>`;
  if(phase==='answer'){
    if(subMode===2&&x.zh&&cur.mode)h+=`<div class="ans" dir="${dirOf(x.answer_text)}">${wrapW(esc(x.answer_text))}<br>${esc(x.zh)}</div>`;
    else if(subMode===2)h+=`<div class="ans" dir="${dirOf(x.answer_text)}">${T('参考译文：','Reference: ')}${wrapW(esc(x.answer_text))}</div>`;
    else if(CFG.kind==='sfi')h+=`<div class="ans" dir="${dirOf(x.answer_text)}">${wrapW(esc(x.answer_text))}</div>`;
    /* subMode 1: tolk 只原文 shows the original line only — the answer
       line IS the translation and must not appear (audit 2026-12-25:
       web still showed it, space did not). SFI 只瑞典语 keeps the
       Swedish model line and drops only the Chinese. */
  }
  return h;
}


/* SFI reading/writing/dictation-input, filtered by selected level (C/D) */
function rwLevelSeg(){return `<div class="levelseg" role="group" aria-label="级别">${[['sfi-c','SFI C'],['sfi-d','SFI D']].map(([d,z])=>`<button data-rwlevel="${d}" class="${sfiLevel===d?'on':''}">${z}</button>`).join('')}</div>`}
function bindRWLevel(root){root.querySelectorAll('[data-rwlevel]').forEach(b=>b.onclick=()=>{sfiLevel=b.dataset.rwlevel;store.set('level',sfiLevel);rwItem=null;render()})}
/* Opening a reading/writing/dictation item must land at the top of that
   item's content, not wherever the list was scrolled to (Xi 2026-12-25).
   Double rAF: wait for the new item to lay out (and for any focus/scroll
   anchoring from the clicked list row) before positioning. Offset clears
   the sticky toolbar. */
function scrollRWTop(){requestAnimationFrame(()=>requestAnimationFrame(()=>{
  const el=document.querySelector('#list .rwbox');
  if(el)window.scrollTo(0,Math.max(0,el.getBoundingClientRect().top+window.scrollY-84));
  else window.scrollTo(0,0)}))}
function rwItems(){if(!RW)return[];const L=levelLetter();
  return rwView==='reading'?RW.reading.filter(x=>x.sfi_level===L)
    :rwView==='writing'?RW.writing.filter(x=>x.sfi_level===L)
    :RW.dictation_samples.filter(x=>x.sfi_level===L)}
function renderRW(){
  const home=$('#home');if(home)home.style.display='none';
  $('#backbtn').style.display='';$('#backbtn').textContent=rwItem?'← 返回列表':'← 返回分类';
  const names={reading:'阅读',writing:'写作',dict:'听写输入'};
  const items=rwItems(),L=levelLetter();
  $('#count').textContent=`SFI ${L} · ${names[rwView]} · 共 ${items.length} ${rwView==='reading'?'篇':rwView==='writing'?'题':'句'}`;
  const list=$('#list');
  if(!RW){list.innerHTML='<p>阅读/写作数据加载失败，请刷新。</p>';return}
  if(!rwItem){
    list.innerHTML=rwLevelSeg()+`<h2 class="skillhead">SFI ${L} ${names[rwView]}</h2>`+items.map(x=>{
      const title=rwView==='dict'?('听写句 '+(items.indexOf(x)+1)):esc(x.title_zh)+' · '+esc(x.title_sv);
      const meta=rwView==='reading'?`${esc(x.genre_sv)} · 约 ${x.estimated_minutes} 分钟 · ${x.questions.length} 题`
        :rwView==='writing'?`${x.kind==='formal'?'正式信':'非正式信'} · ${x.word_target.min}–${x.word_target.max} 词 · 约 ${x.time_minutes} 分钟`
        :'听音频，把句子打出来';
      const best=store.get('rwbest:'+x.id,null);
      return `<div class="ep"><div class="t" data-rwopen="${x.id}" role="button" tabindex="0"><div class="title">${title}</div><div class="meta">SFI ${L} · ${meta}${best!=null?' · 最佳 '+best+' 分':''}</div></div></div>`}).join('');
    bindRWLevel(list);
    list.querySelectorAll('[data-rwopen]').forEach(el=>el.onclick=()=>{rwItem=items.find(x=>x.id===el.dataset.rwopen);render();scrollRWTop()});
    return;
  }
  if(rwView==='reading')renderReading(list,rwItem);
  else if(rwView==='writing')renderWriting(list,rwItem);
  else renderDictInput(list,rwItem);
}
function renderReading(list,x){
  list.innerHTML=rwLevelSeg()+`<article class="rwbox"><h2>${esc(x.title_sv)}</h2><p class="meta">${esc(x.title_zh)} · SFI ${levelLetter()} · 约 ${x.estimated_minutes} 分钟</p>
  <p>${esc(x.instruction_zh)}</p><div class="rwtext">${esc(x.text_sv).replace(/\n/g,'<br>')}</div>
  <p>${x.glossary.filter(g=>!TRIVIAL_GLOSS.has(g.sv.toLowerCase())).map((g,i)=>`<button class="tag" data-gloss="${i}" data-sv="${esc(g.sv)}" data-zh="${esc(g.zh)}" title="点加入/取消生词本" style="cursor:pointer;border:1px solid #c7d2fe;min-height:32px">${esc(g.sv)} = ${esc(g.zh)} ＋</button>`).join(' ')}</p>
  ${x.questions.map((q,i)=>`<fieldset class="rwq"><legend>${i+1}. ${esc(q.question_sv)}<br><small>${esc(q.question_zh)}</small></legend>
    ${q.options_sv?q.options_sv.map((o,j)=>`<label class="rwopt"><input type="radio" name="q${i}" value="${j}"> ${esc(o)}</label>`).join('')
      :`<input class="rwinput" id="q${i}" placeholder="用瑞典语短语回答">`}
    <div class="rwfb" id="fb${i}"></div></fieldset>`).join('')}
  <button class="loadmore" id="rwgrade">交卷判分</button><p id="rwscore" class="skillhead"></p></article>`;
  bindRWLevel(list);
  list.querySelectorAll('[data-gloss]').forEach(b=>b.onclick=()=>{
    const g={sv:b.dataset.sv,zh:b.dataset.zh};
    let v=JSON.parse(localStorage.getItem('vocab')||'[]');const ix=v.findIndex(y=>y.w.toLowerCase()===g.sv.toLowerCase());
    if(ix>=0){v.splice(ix,1);b.textContent=g.sv+' = '+g.zh+' ＋'}else{v.push({w:g.sv,m:g.zh,t:Date.now(),stage:0,due:Date.now()});b.textContent=g.sv+' = '+g.zh+' ✓ 已加入（点取消）'}
    localStorage.setItem('vocab',JSON.stringify(v));if(typeof updVocabBtn==='function')updVocabBtn();
  });
  list.querySelector('#rwgrade').onclick=()=>{
    const results=x.questions.map((q,i)=>{
      if(q.options_sv){const sel=list.querySelector(`input[name=q${i}]:checked`);return !!sel&&+sel.value===q.answer_index}
      const v=norm(list.querySelector('#q'+i).value).replace(/[.!?]+$/,'');
      return (q.accepted_answers_sv||[]).some(a=>norm(a).replace(/[.!?]+$/,'')===v);
    });
    const show=()=>{
      const score=results.filter(Boolean).length;
      list.querySelector('#rwscore').textContent=`得分 ${score}/${x.questions.length}`;
      const prev=store.get('rwbest:'+x.id,0);if(score>prev)store.set('rwbest:'+x.id,score);
    };
    x.questions.forEach((q,i)=>{
      const fb=list.querySelector('#fb'+i),ok=results[i];
      fb.innerHTML=(ok?'✓ 对':'✗ 不对')+' · '+esc(q.explanation_zh)+'<br>原文依据：<i>'+esc(q.evidence_quote_sv)+'</i>'
        +(!q.options_sv?'<br>可接受答案：'+esc((q.accepted_answers_sv||[]).join(' / ')):'')
        +(!q.options_sv&&!ok?' <button data-override="'+i+'" style="min-height:36px;border:1px solid #14532d;background:#f0fdf4;color:#14532d;border-radius:8px;cursor:pointer;font-weight:600">我答对了（自评改判）</button>':'');
      fb.className='rwfb '+(ok?'ok':'bad');
      const ob=fb.querySelector('[data-override]');
      if(ob)ob.onclick=()=>{results[i]=true;fb.className='rwfb ok';fb.innerHTML='✓ 对（自评） · '+esc(q.explanation_zh)+'<br>原文依据：<i>'+esc(q.evidence_quote_sv)+'</i>';show()};
    });
    show();
  };
}
function renderWriting(list,x){
  const draft=store.get('rwdraft:'+x.id,'');
  list.innerHTML=rwLevelSeg()+`<article class="rwbox"><h2>${esc(x.title_sv)}</h2><p class="meta">${esc(x.title_zh)} · SFI ${levelLetter()} · ${x.kind==='formal'?'正式信':'非正式信'} · ${x.word_target.min}–${x.word_target.max} 词</p>
  <p>${esc(x.instruction_zh)}</p><div class="rwtext">${esc(x.prompt_sv)}</div>
  <ol>${x.bullet_points_sv.map((b,i)=>`<li>${esc(b)}<br><small>${esc(x.bullet_points_zh[i]||'')}</small></li>`).join('')}</ol>
  <p>${x.useful_phrases_sv.map((p,i)=>`<button class="tag" data-phrase="${i}" title="点插入到作文" style="cursor:pointer;border:1px solid #c7d2fe;min-height:32px">${esc(p)} ⤵</button>`).join(' ')}</p>
  <textarea id="rwdraft" class="rwtextarea" rows="12" placeholder="在这里写…（自动保存）">${esc(draft)}</textarea>
  <p class="meta" id="rwwords"></p>
  <button class="loadmore" id="rwmodelbtn">看范文对照</button>
  <div id="rwmodel" style="display:none"><div class="rwtext">${esc(x.model_answer_sv).replace(/\n/g,'<br>')}</div><p>${esc(x.model_answer_notes_zh)}</p></div>
  <h3>自查清单</h3>${x.self_check_zh.map((c,i)=>`<label class="rwopt"><input type="checkbox" data-check="${i}"> ${esc(c)}</label>`).join('')}
  ${RW.writing_rubric_zh?`<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700;min-height:40px">评分标准（自评 1–3 分/项）</summary>${Object.entries(RW.writing_rubric_zh).map(([k,v])=>`<p><b>${esc(k)}</b>：${esc(v)}</p>`).join('')}</details>`:''}
  </article>`;
  bindRWLevel(list);
  const ta=list.querySelector('#rwdraft'),wc=list.querySelector('#rwwords');
  const upd=()=>{const n=(ta.value.trim().match(/\S+/g)||[]).length;wc.textContent=`${n} 词（目标 ${x.word_target.min}–${x.word_target.max}）`;store.set('rwdraft:'+x.id,ta.value)};
  ta.oninput=upd;upd();
  list.querySelectorAll('[data-phrase]').forEach(b=>b.onclick=()=>{
    const ph=x.useful_phrases_sv[+b.dataset.phrase];
    const at=ta.selectionStart??ta.value.length;
    ta.value=ta.value.slice(0,at)+(at&&!/\s/.test(ta.value[at-1])?' ':'')+ph+' '+ta.value.slice(at);
    ta.focus();upd();
  });
  const checks=store.get('rwcheck:'+x.id,[]);
  list.querySelectorAll('[data-check]').forEach(c=>{
    c.checked=!!checks[+c.dataset.check];
    c.onchange=()=>{const arr=store.get('rwcheck:'+x.id,[]);arr[+c.dataset.check]=c.checked;store.set('rwcheck:'+x.id,arr)};
  });
  list.querySelector('#rwmodelbtn').onclick=e=>{const m=list.querySelector('#rwmodel');const open=m.style.display==='none';m.style.display=open?'block':'none';e.target.textContent=open?'收起范文':'看范文对照'};
}
function renderDictInput(list,x){
  list.innerHTML=rwLevelSeg()+`<article class="rwbox"><h2>SFI ${levelLetter()} 听写输入</h2>
  <p>点播放听句子，把听到的瑞典语打出来，再检查。</p>
  <p style="display:flex;gap:8px;flex-wrap:wrap"><button class="loadmore" id="diktplay" style="width:auto;min-width:120px;padding:11px 22px">▶ 播放</button>
  <button class="loadmore" id="diktslow" style="width:auto;min-width:120px;padding:11px 22px">慢速重播</button></p>
  <input class="rwinput" id="diktin" placeholder="在这里输入听到的句子" autocomplete="off" autocapitalize="off" spellcheck="false">
  <p style="display:flex;gap:8px;flex-wrap:wrap"><button class="loadmore" id="diktcheck" style="width:auto;min-width:120px">检查</button>
  <button class="loadmore" id="diktshow" style="width:auto;min-width:120px">看答案</button>
  <button class="loadmore" id="diktnext" style="width:auto;min-width:120px">下一句 ▶</button></p>
  <div id="diktfb"></div><p class="meta">提示：${esc(x.hint_zh||'')}</p></article>`;
  bindRWLevel(list);
  if(!diktAudio){diktAudio=new Audio();diktAudio.preload='auto'}
  const au=diktAudio;
  const playDikt=rate=>{try{au.pause();audio.pause()}catch(e){}
    /* R2 pre-generated mp3 primary (speechSynthesis is silent on many
       devices), same-origin dictation/ fallback. */
    const local=(CFG.dikt||'dictation/')+x.id+'.mp3';
    au.onerror=()=>{if(au.src.includes('r2.dev')){au.src=local;au.playbackRate=rate;au.play().catch(()=>{list.querySelector('#diktfb').textContent='音频播放失败，请检查网络。'})}};
    au.src='https://pub-467c0daeed65426a8adfed85daf656e9.r2.dev/audio/dictation/'+x.id+'.mp3';
    au.playbackRate=rate;au.currentTime=0;
    au.play().catch(()=>{list.querySelector('#diktfb').textContent='音频播放失败，请再点一次。'});
  };
  list.querySelector('#diktplay').onclick=()=>playDikt(1);
  list.querySelector('#diktslow').onclick=()=>playDikt(0.75);
  list.querySelector('#diktshow').onclick=()=>{list.querySelector('#diktfb').innerHTML='<p><b>'+esc(x.text_sv)+'</b></p>'};
  list.querySelector('#diktnext').onclick=()=>{const items=rwItems();const i=items.findIndex(y=>y.id===x.id);rwItem=items[(i+1)%items.length];render();scrollRWTop()};
  list.querySelector('#diktcheck').onclick=()=>{
    const clean=t=>t.toLowerCase().replace(/[.,!?;:"]/g,'').trim().split(/\s+/).filter(Boolean);
    const target=clean(x.text_sv),got=clean(list.querySelector('#diktin').value);
    let ok=0;const html=target.map((w,i)=>{const good=got[i]===w;if(good)ok++;return `<span class="${good?'dok':'dbad'}">${esc(w)}</span>`}).join(' ');
    const extra=got.length>target.length?`（多写了 ${got.length-target.length} 个词）`:'';
    const pctv=Math.round(ok/target.length*100);
    list.querySelector('#diktfb').innerHTML=`<p>${html}</p><p>正确 ${ok}/${target.length} 词 · ${pctv}% ${extra}</p>`;
    const prev=store.get('rwbest:'+x.id,0);if(pctv>prev)store.set('rwbest:'+x.id,pctv);
  };
}

/* Vocab dialog: ✕ button, click-outside and Esc all close it. */
function closeVocab(){const p=document.getElementById('vocabpop');if(p)p.remove()}
function vocabCloseBtn(){return `<button class="vocabx" aria-label="${T('关闭','Close','إغلاق')}" onclick="document.getElementById('vocabpop').remove()">✕</button>`}
document.addEventListener('click',e=>{
  const p=document.getElementById('vocabpop');if(!p)return;
  if(!document.contains(e.target))return; // internal action re-rendered the dialog
  if(p.contains(e.target))return;
  if(e.target.closest&&e.target.closest('#sub .w,.rwbox .w,#vocabbtn'))return;
  p.remove();
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeVocab()});
/* vocab: click Swedish word -> auto meaning (local dict -> MyMemory free API, cached) -> confirm -> save */
/* wrapW input is esc()'d HTML: leave tags (<br>) and entities (&quot; &amp; &lt; &gt;) untouched — wrapping the word inside an entity breaks it, so it renders literally in subtitles. */
function wrapW(h){return h.split(/(<[^>]+>|&(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);)/g).map(part=>/^(?:<[^>]+>|&(?:#\d+|#x[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]+);)$/.test(part)?part:part.replace(/[A-Za-zÅÄÖåäöÉé]{3,}/g,m=>`<span class="w" data-w="${m}">${m}</span>`)).join('')}
/* Dictionary: assets/dict.js generated by tools/build_dict.py
   {sv:[zh,en,ar,lemma,src]} from terminology + SFI glossaries + tag labels
   + subtitle alignment mining (src='mine' = approximate, marked in UI).
   Lookup: exact -> reverse-morphology lemma candidates -> compound head.
   Fallback: Google Translate gtx (dt=t+dt=bd) -> dict-chrome-ex -> MyMemory,
   each with timeout and r.ok check (429 returns HTML, which used to break
   r.json() silently); plus an open-in-Google-Translate link as escape hatch. */
let dictLoading=null;
function loadDict(){if(window.TOLK_DICT)return Promise.resolve(true);if(dictLoading)return dictLoading;
 dictLoading=(async()=>{for(const src of ['assets/dict.js?v=20261227-dict3','../assets/dict.js?v=20261227-dict3']){
   const ok=await new Promise(r=>{const sc=document.createElement('script');sc.src=src;
     sc.onload=()=>r(!!window.TOLK_DICT);sc.onerror=()=>r(false);document.head.appendChild(sc)});
   if(ok)return true}
  dictLoading=null;return false})();
 return dictLoading}
const VOCAB_IRR={är:'vara',var:'vara',varit:'vara',har:'ha',hade:'ha',haft:'ha',går:'gå',gick:'gå',gått:'gå',
 gör:'göra',gjorde:'göra',gjort:'göra',ser:'se',såg:'se',sett:'se',får:'få',fick:'få',fått:'få',
 kan:'kunna',kunde:'kunna',kunnat:'kunna',vill:'vilja',ville:'vilja',velat:'vilja',kommer:'komma',kom:'komma',
 kommit:'komma',blir:'bli',blev:'bli',blivit:'bli',tar:'ta',tog:'ta',tagit:'ta',ger:'ge',gav:'ge',gett:'ge',
 säger:'säga',sade:'säga',sagt:'säga',vet:'veta',visste:'veta',män:'man',männen:'man',böcker:'bok',boken:'bok',
 fötter:'fot',städer:'stad',länder:'land',händer:'hand',tänder:'tand',nätter:'natt',döttrar:'dotter',
 söner:'son',bröder:'bror',fäder:'far',mödrar:'mor',bättre:'bra',bäst:'bra',bästa:'bra',mer:'mycket',
 mest:'mycket',större:'stor',störst:'stor',stora:'stor',mindre:'liten',minst:'liten',lilla:'liten',
 små:'liten',unga:'ung',gamla:'gammal',nya:'ny',andra:'annan',första:'först',röda:'röd',gula:'gul',
 vita:'vit',svarta:'svart'};
function lemmaCandidates(w){const out=[],seen=new Set();const add=c=>{if(c&&c!==w&&c.length>=2&&!seen.has(c)){seen.add(c);out.push(c)}};
 if(VOCAB_IRR[w])add(VOCAB_IRR[w]);
 const rules=[['arna',b=>[b+'e',b+'a',b]],['erna',b=>[b+'e',b,b+'a']],['orna',b=>[b+'a',b+'o']],
  ['ande',b=>[b+'a',w]],['ende',b=>[b,b+'a']],['aren',b=>[b+'e',b]],['heten',b=>[b+'het']],
  ['heter',b=>[b+'het']],['ade',b=>[b+'a']],['dde',b=>[b]],['de',b=>[b+'a']],['te',b=>[b+'a']],
  ['it',b=>[b+'a']],['at',b=>[b+'a']],['ar',b=>[b+'a',b]],['er',b=>[b+'a',b,b+'e']],
  ['or',b=>[b+'a']],['en',b=>[b,b+'e',b+'a']],['et',b=>[b,b+'e',b.slice(0,-1)+'e'+b.slice(-1)]],
  ['na',b=>[b,b+'a']],['ast',b=>[b]],['n',b=>[b]],['t',b=>[b,b+'a']],['s',b=>[b+'as',b,b+'a']]];
 for(const[suf,fn]of rules)if(w.endsWith(suf)&&w.length-suf.length>=2)fn(w.slice(0,-suf.length)).forEach(add);
 if(w.endsWith('a')&&/(sk|ig|lig|bar|sam|et)$/.test(w.slice(0,-1)))add(w.slice(0,-1));
 return out}
function dictLookup(w){const d=window.TOLK_DICT||{};w=w.toLowerCase();
 if(d[w])return{key:w,entry:d[w],lemma:d[w][3]||w,via:'exact'};
 for(const c of lemmaCandidates(w))if(d[c])return{key:c,entry:d[c],lemma:d[c][3]||c,via:'lemma'};
 if(w.length>=7)for(let i=3;i<w.length-3;i++){const head=w.slice(i);
   if(d[head]&&!head.includes(' '))return{key:head,entry:d[head],lemma:d[head][3]||head,via:'compound',prefix:w.slice(0,i)};
   for(const c of lemmaCandidates(head))if(d[c])return{key:c,entry:d[c],lemma:d[c][3]||c,via:'compound',prefix:w.slice(0,i)}}
 return null}
let formsIndex=null;
function attestedForms(lemma){const d=window.TOLK_DICT||{};
 if(!formsIndex){formsIndex={};for(const k in d){const l=d[k][3];if(l)(formsIndex[l]=formsIndex[l]||[]).push(k)}}
 return formsIndex[lemma]||[]}
const FORMS_IRR={vara:['är','var','varit'],ha:['har','hade','haft'],gå:['går','gick','gått'],
 göra:['gör','gjorde','gjort'],se:['ser','såg','sett'],få:['får','fick','fått'],kunna:['kan','kunde','kunnat'],
 vilja:['vill','ville','velat'],komma:['kommer','kom','kommit'],bli:['blir','blev','blivit'],ta:['tar','tog','tagit'],
 ge:['ger','gav','gett'],säga:['säger','sade','sagt'],veta:['vet','visste'],man:['mannen','män','männen'],
 bok:['boken','böcker','böckerna'],barn:['barnet','barn','barnen'],hand:['handen','händer','händerna'],
 stad:['staden','städer','städerna'],land:['landet','länder','länderna'],bra:['bättre','bäst'],
 liten:['lilla','små','mindre','minst'],stor:['stort','stora','större','störst'],ny:['nytt','nya'],
 gammal:['gammalt','gamla','äldre','äldst'],mycket:['mer','mest'],ung:['ungt','unga','yngre','yngst']};
function vocabForms(lemma,entry){if(!lemma||lemma.includes(' '))return'';
 const att=attestedForms(lemma);const out=[lemma];
 const push=f=>{if(f&&!out.includes(f))out.push(f)};
 (FORMS_IRR[lemma]||[]).forEach(push);att.forEach(push);
 const en=(entry&&entry[1])||'';const pos=(entry&&entry[5])||'';
 const stem=lemma.endsWith('a')?lemma.slice(0,-1):lemma;
 const hasPres=att.some(f=>f===stem+'ar'||f===stem+'er'||f===lemma+'r');
 const hasPast=att.some(f=>/(ade|dde|de|te)$/.test(f));
 const hasSup=att.some(f=>/(at|it|tt)$/.test(f)||f===stem+'t');
 if(!FORMS_IRR[lemma]&&(pos==='v'||en.startsWith('to '))){
   const group1=/(era|iera)$/.test(lemma)||att.includes(stem+'ar')||
     (!hasPres&&/(ta|da|ra|la|na|ma|ga)$/.test(lemma)&&!/(söka|försöka|röka|tycka|tänka|stänga|känna|använda|bestämma|glömma|börja)$/.test(lemma));
   if(group1){if(!hasPres)push(stem+'ar');if(!hasPast)push(stem+'ade');if(!hasSup)push(stem+'at')}
   else if(lemma.endsWith('a')){if(!hasPres)push(stem+'er');
     if(!hasPast)push(stem+(/[kpstx]$/.test(stem)?'te':'de'));if(!hasSup)push(stem+'t')}
   else{if(!hasPres)push(lemma+'r');if(!hasPast)push(lemma+'dde');if(!hasSup)push(lemma+'tt')}}
 else if(!FORMS_IRR[lemma]&&/(ing|else)$/.test(lemma)){push(lemma+'en');push(lemma+'ar');push(lemma+'arna')}
 else if(!FORMS_IRR[lemma]&&/(het|tion|sion|tet)$/.test(lemma)){push(lemma+'en');push(lemma+'er');push(lemma+'erna')}
 else if(!FORMS_IRR[lemma]&&pos==='n'&&lemma.endsWith('a')){
   push(lemma+'n');push(stem+'or');push(stem+'orna')}
 else if(!FORMS_IRR[lemma]&&/(ig|lig|isk|bar|sam|sk)$/.test(lemma)){push(lemma+'t');push(lemma+'a')}
 return out.slice(0,7).join(' · ')}
window.__vocabForms=(lemma,entry)=>vocabForms(lemma,entry);
async function fetchJSON(url,ms){const ctl=new AbortController();const t=setTimeout(()=>ctl.abort(),ms||6000);
 try{const r=await fetch(url,{signal:ctl.signal});if(!r.ok)throw new Error(r.status);return await r.json()}
 finally{clearTimeout(t)}}
async function googleMeaning(w,tl){
 for(const client of['gtx','dict-chrome-ex']){
  try{const j=await fetchJSON('https://translate.googleapis.com/translate_a/single?client='+client+
      '&sl=sv&tl='+tl+'&dt=t&dt=bd&q='+encodeURIComponent(w));
   const t=((j[0]||[]).map(x=>x[0]).join('')||'').trim();
   if(t&&t.toLowerCase()!==w.toLowerCase())return t;
   const alt=j[1]&&j[1][0]&&j[1][0][1]&&j[1][0][1][0]; /* dictionary alternatives */
   if(alt&&alt.toLowerCase()!==w.toLowerCase())return alt;
  }catch(e){/* 429/offline: try next client, then MyMemory */}}
 try{const j=await fetchJSON('https://api.mymemory.translated.net/get?q='+encodeURIComponent(w)+
    '&langpair=sv|'+tl);
  const t=((j.responseData&&j.responseData.translatedText)||'').trim();
  if(t&&t.toLowerCase()!==w.toLowerCase()&&!/INVALID|QUERY LENGTH|NO QUERY/i.test(t))return t;
 }catch(e){}
 return ''}
async function autoMeaning(w){
 const en=document.documentElement.lang==='en';const ar=document.documentElement.lang==='ar';
 const li=ar?2:en?1:0;const tl=ar?'ar':en?'en':'zh-CN';
 const local=dictLookup(w);
 const lemma=local?local.lemma:w.toLowerCase();
 const forms=vocabForms(lemma,(window.TOLK_DICT||{})[lemma]||(local&&local.entry));
 if(local&&local.entry[li])return{mean:local.entry[li],lemma,forms,src:local.via==='compound'?'compound':(local.entry[4]||'term'),prefix:local.prefix||''};
 const cache=JSON.parse(localStorage.getItem('vocabCache')||'{}');
 const key=w.toLowerCase()+(ar?'|ar':en?'|en':'|zh');
 if(cache[key])return{mean:cache[key],lemma,forms,src:'google',prefix:''};
 const t=await googleMeaning(w,tl);
 if(t){cache[key]=t;try{localStorage.setItem('vocabCache',JSON.stringify(cache))}catch(e){}
  return{mean:t,lemma,forms,src:'google',prefix:''}}
 if(local&&(local.entry[0]||local.entry[1]||local.entry[2]))
  return{mean:local.entry[0]||local.entry[1]||local.entry[2],lemma,forms,src:local.entry[4]||'term',prefix:''};
 return{mean:'',lemma,forms,src:'',prefix:''}}
document.addEventListener('click',async e=>{
 const el=e.target.closest&&e.target.closest('#sub .w,.rwbox .w');if(!el)return;
 const w=el.dataset.w;await loadDict();
 let pop=document.getElementById('vocabpop');if(pop)pop.remove();
 pop=document.createElement('div');pop.id='vocabpop';
 const en=document.documentElement.lang==='en';const ar=document.documentElement.lang==='ar';
 const tl=ar?'ar':en?'en':'zh-CN';
 const glink='https://translate.google.com/?sl=sv&tl='+tl+'&text='+encodeURIComponent(w)+'&op=translate';
 pop.innerHTML=vocabCloseBtn()+`<b style="font-size:19px">${esc(w)}</b><span id="vlemma" style="color:#14532d;margin-left:8px"></span><div id="vforms" style="color:#555;font-size:13px;margin-top:2px"></div><div id="vmean" style="color:#666;margin-top:4px">${T('查询中…','Looking up…','جارٍ البحث…')}</div><input id="vinput" placeholder="${T('意思（自动填写，可修改）','Meaning (auto-filled, editable)','المعنى (يُملأ تلقائيًا، قابل للتعديل)')}"><button class="add" id="vadd">${T('加入生词本','Add to word list','أضف إلى قائمة الكلمات')}</button><button id="vclose">${T('关闭','Close','إغلاق')}</button> <a href="${glink}" target="_blank" rel="noopener" style="font-size:13px">Google 翻译 ↗</a>`;
 document.body.appendChild(pop);
 pop.querySelector('#vclose').onclick=()=>pop.remove();
 const res=await autoMeaning(w);
 if(!document.body.contains(pop))return;
 const inp=pop.querySelector('#vinput');
 const srcNote={term:T('术语表释义，确认后加入：','Terminology gloss, confirm to add:','من المصطلحات، أكّد للإضافة:'),
  gloss:T('教材词汇表释义，确认后加入：','Textbook glossary, confirm to add:','من الكتاب، أكّد للإضافة:'),
  tag:T('主题词表释义，确认后加入：','Topic glossary, confirm to add:','من قائمة المواضيع، أكّد للإضافة:'),
  mine:T('字幕对齐推测释义（可能不准），请确认后加入：','Guessed from subtitle alignment (may be off), please confirm:','مخمّن من الترجمة النصية، يرجى التأكد:'),
  compound:T(`复合词 ${res.prefix}+${res.lemma}，释义为后半部分，请确认：`,`Compound ${res.prefix}+${res.lemma}; gloss is for the head, please confirm:`,`كلمة مركبة ${res.prefix}+${res.lemma}`),
  google:T('Google 翻译，确认后加入：','Google Translate, confirm to add:','ترجمة Google، أكّد للإضافة:')}[res.src];
 if(res.lemma&&res.lemma!==w.toLowerCase())
   pop.querySelector('#vlemma').textContent=T('原型 ','Lemma ','الأصل ')+res.lemma;
 if(res.forms)pop.querySelector('#vforms').textContent=T('变形：','Forms: ','الصيغ: ')+res.forms;
 if(inp){inp.value=res.mean;
  pop.querySelector('#vmean').textContent=res.mean?(srcNote||T('自动释义，确认后加入：','Auto meaning, confirm to add:','معنى تلقائي، أكّد للإضافة:'))
   :T('未查到，请手动填写，或点 Google 翻译 ↗','Not found — type it in, or open Google Translate ↗','غير موجود، اكتبه يدويًا أو افتح Google ↗')}
 pop.querySelector('#vadd').onclick=()=>{const v=JSON.parse(localStorage.getItem('vocab')||'[]');
  const saveW=res.lemma||w;
  if(!v.find(x=>x.w.toLowerCase()===saveW.toLowerCase()))
   v.push({w:saveW,f:saveW!==w?w:'',forms:res.forms||'',m:inp.value.trim(),t:Date.now(),stage:0,due:Date.now()});
  localStorage.setItem('vocab',JSON.stringify(v));
  pop.innerHTML=vocabCloseBtn()+`<b>${esc(saveW)}</b> ${T('已加入生词本 ✓','Saved ✓','تم الحفظ ✓')} <button onclick="document.getElementById('vocabpop').remove()">${T('关闭','Close','إغلاق')}</button>`;updVocabBtn()};
});
function vocabEntryForms(x){return x.forms||(window.TOLK_DICT?vocabForms(x.w,(window.TOLK_DICT||{})[String(x.w).toLowerCase()]):'')}
let vocabDictTried=false;
function ensureVocabDict(rerender){if(window.TOLK_DICT||vocabDictTried)return;vocabDictTried=true;
 loadDict().then(ok=>{if(ok)rerender()})}
/* Vocab flashcards with spaced repetition, same scheme as SFI web/space:
   intervals 1/3/7/14/30/60 days, forgot -> retry in 10 minutes.
   Storage stays localStorage 'vocab' [{w,m,t,stage,due}]; older entries
   without stage/due count as due now. No pronunciation button (Xi
   removed it 2026-12-25). */
const SRS_DAYS=[1,3,7,14,30,60];
const vocabAll=()=>{try{return JSON.parse(localStorage.getItem('vocab')||'[]')}catch(e){return[]}};
const vocabSave=v=>{try{localStorage.setItem('vocab',JSON.stringify(v))}catch(e){}updVocabBtn()};
const vocabDue=v=>v.filter(x=>(x.due||0)<=Date.now());
function openVocabPanel(){
 ensureVocabDict(()=>{if(document.getElementById('vocabpop'))openVocabPanel()});
 let pop=document.getElementById('vocabpop');if(pop)pop.remove();
 pop=document.createElement('div');pop.id='vocabpop';pop.className='vocabpanel';
 const v=vocabAll(),due=vocabDue(v),card=due[0];
 pop.innerHTML=vocabCloseBtn()+`<b>${T('生词本 · 闪卡复习','Word list · Flashcards','الكلمات · بطاقات المراجعة')} (${v.length})</b>
  <div class="meta">${T(`待复习 ${due.length} 个（间隔 1/3/7/14/30/60 天）`,`${due.length} due (intervals 1/3/7/14/30/60 days)`,`${due.length} للمراجعة`)}</div>
  ${card?`<div class="flashcard" id="flashcard" role="button" tabindex="0" title="${T('点翻面','Tap to flip','انقر للقلب')}">
      <div class="fcword">${esc(card.w)}${card.f?` <span class="meta">(${esc(card.f)})</span>`:''}</div><div class="fcmean" id="fcmean" style="display:none">${esc(card.m||T('（无释义）','(no meaning)','(بدون معنى)'))}${vocabEntryForms(card)?`<div class="meta">${T('变形：','Forms: ','الصيغ: ')}${esc(vocabEntryForms(card))}</div>`:''}</div>
      <div class="meta" id="fchint">${T('点卡片看释义','Tap card to see meaning','انقر لعرض المعنى')} · ${Math.min((card.stage||0)+1,6)}/6</div></div>
    <p class="btnrow"><button id="fcforgot">${T('忘记了','Forgot','نسيت')}</button>
    <button class="add" id="fcknew">${T('记住了 ✓','Knew it ✓','تذكّرت ✓')}</button></p>`
    :`<p>${v.length?T('今天没有待复习的词 🎉','Nothing due today 🎉','لا شيء للمراجعة اليوم 🎉'):T('还没有生词。点字幕里的瑞典语词添加，或在下面手动添加。','No words yet. Tap a Swedish word in the subtitles, or add one below.','لا كلمات بعد.')}</p>`}
  <h3>${T('手动添加','Add manually','إضافة يدوية')}</h3>
  <p class="btnrow"><input id="vneww" placeholder="${T('瑞典语词','Swedish word','كلمة سويدية')}" style="flex:1">
  <input id="vnewm" placeholder="${T('意思','Meaning','المعنى')}" style="flex:1">
  <button class="add" id="vaddnew">${T('添加','Add','أضف')}</button></p>
  <h3>${T('全部生词','All words','كل الكلمات')} (${v.length})</h3>
  <div class="vocablist">${v.map((x,i)=>`<div class="vocabrow"><b>${esc(x.w)}</b>${x.f?`<span class="meta">(${esc(x.f)})</span>`:''}${vocabEntryForms(x)?`<span class="meta">${esc(vocabEntryForms(x))}</span>`:''}
    <input data-vedit="${i}" value="${esc(x.m||'')}" aria-label="${T('释义','Meaning','المعنى')}">
    <span class="meta">${(x.due||0)<=Date.now()?T('待复习','Due','للمراجعة'):T('下次 ','Next ','التالي ')+new Date(x.due).toLocaleDateString()}</span>
    <button data-vsave="${i}">${T('保存','Save','حفظ')}</button><button data-vdel="${i}">${T('删除','Delete','حذف')}</button></div>`).join('')||`<p class="meta">${T('暂无','None','لا شيء')}</p>`}</div>
  <button id="vpanelclose">${T('关闭','Close','إغلاق')}</button>`;
 document.body.appendChild(pop);
 pop.querySelector('#vpanelclose').onclick=()=>pop.remove();
 const grade=knew=>{
   const all=vocabAll(),x=all.find(y=>y.w===card.w);if(!x)return;
   if(knew){const st=Math.min(x.stage||0,SRS_DAYS.length-1);x.due=Date.now()+SRS_DAYS[st]*864e5;x.stage=Math.min(st+1,SRS_DAYS.length-1)}
   else{x.stage=0;x.due=Date.now()+10*60e3}
   vocabSave(all);openVocabPanel()};
 const fc=pop.querySelector('#flashcard');
 if(fc){const flip=()=>{pop.querySelector('#fcmean').style.display='block';pop.querySelector('#fchint').textContent=T('记住了就点「记住了」，下次间隔更长','If you knew it, tap Knew it for a longer interval','')};
   fc.onclick=flip;fc.onkeydown=e=>{if(e.key==='Enter'||e.key===' ')flip()};
   pop.querySelector('#fcknew').onclick=()=>grade(true);
   pop.querySelector('#fcforgot').onclick=()=>grade(false)}
 pop.querySelector('#vaddnew').onclick=()=>{
   const w=pop.querySelector('#vneww').value.trim(),m=pop.querySelector('#vnewm').value.trim();
   if(!w)return;const all=vocabAll();
   const lk=window.TOLK_DICT?dictLookup(w):null;const saveW=lk?lk.lemma:w;
   if(!all.find(y=>y.w.toLowerCase()===saveW.toLowerCase()))all.push({w:saveW,f:saveW!==w?w:'',forms:lk?vocabForms(lk.lemma,lk.entry):'',m:m||(lk?lk.entry[0]||lk.entry[1]||'':''),t:Date.now(),stage:0,due:Date.now()});
   vocabSave(all);openVocabPanel()};
 pop.querySelectorAll('[data-vsave]').forEach(b=>b.onclick=()=>{
   const all=vocabAll(),i=+b.dataset.vsave;
   all[i].m=pop.querySelector(`[data-vedit="${i}"]`).value.trim();vocabSave(all);openVocabPanel()});
 pop.querySelectorAll('[data-vdel]').forEach(b=>b.onclick=()=>{
   const all=vocabAll();all.splice(+b.dataset.vdel,1);vocabSave(all);openVocabPanel()});
}
function updVocabBtn(){let b=document.getElementById('vocabbtn');const v=vocabAll(),due=vocabDue(v).length;
 if(!b){b=document.createElement('button');b.id='vocabbtn';document.body.appendChild(b);b.onclick=openVocabPanel}
 b.innerHTML=T('生词本 ','Words ','الكلمات ')+`<span class="vocabdue${due?'':' vocabdue0'}">${due}</span>/${v.length}`;
 b.setAttribute('aria-label',T(`生词本：${due} 待复习，共 ${v.length} 个`,`Words: ${due} due, ${v.length} total`,`الكلمات: ${due} للمراجعة، المجموع ${v.length}`));b.title=b.getAttribute('aria-label')}
updVocabBtn();

init();

// Android shell download modal
(function(){const b=$('#apkbtn'),m=$('#apkmodal');if(!b||!m)return;if(!/android/i.test(navigator.userAgent)){b.style.display='none';return}
 b.innerHTML='<svg class="androidicon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6.2 3.8 8.7 6.6M17.8 3.8 15.3 6.6" stroke="#1f9d55" stroke-width="1.8" stroke-linecap="round" fill="none"/><path d="M4.5 18.5v-5.2A7.5 7.5 0 0 1 12 5.8a7.5 7.5 0 0 1 7.5 7.5v5.2Z" fill="#2fbf71"/><circle cx="8.8" cy="12.2" r="1.15" fill="#fff"/><circle cx="15.2" cy="12.2" r="1.15" fill="#fff"/></svg>'+T('安卓APP下载','Android app','تطبيق أندرويد');
 $('#apktitle').textContent=T('安卓APP下载','Download the Android app','تنزيل تطبيق أندرويد');
 $('#apkbody').textContent=T('只适用于安卓手机。由于未上架谷歌商店，安装时可能提示风险，这是系统对商店外应用的统一提醒。可以安全安装：它只是打开本网站的外壳，不读通讯录、照片、位置，不发短信不打电话。网站更新后APP自动是新版，不用重装。','For Android phones only. Because it is not on Google Play, your phone may show a risk warning when you install it — that is the standard warning for apps from outside the store. It is safe to install: it is only a shell that opens this website. It does not read your contacts, photos or location, and it does not send texts or make calls. When the website updates, the app is automatically up to date — no need to reinstall.','للهواتف التي تعمل بنظام أندرويد فقط. لأنه غير منشور على متجر Google Play، قد يظهر تحذير عند التثبيت — وهذا تحذير عام للتطبيقات من خارج المتجر. التثبيت آمن: إنه مجرد غلاف يفتح هذا الموقع. لا يقرأ جهات الاتصال أو الصور أو الموقع، ولا يرسل رسائل ولا يجري مكالمات. عند تحديث الموقع يصبح التطبيق محدثًا تلقائيًا دون إعادة تثبيت.');
 $('#apkdl').textContent=T('下载安装包（16.5 KB）','Download APK (16.5 KB)','تنزيل ملف التثبيت (16.5 KB)');
 const close=()=>m.classList.remove('open');
 b.onclick=()=>m.classList.add('open');
 $('#apkclose').onclick=close;
 m.onclick=e=>{if(e.target===m)close()};
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
})();

// PWA install (add to home screen)
(function(){
 if('serviceWorker' in navigator){navigator.serviceWorker.register('sw.js').catch(()=>{})}
 const b=$('#pwabtn'),m=$('#pwamodal');if(!b||!m)return;
 if(matchMedia('(display-mode: standalone)').matches||navigator.standalone){b.style.display='none';return}
 b.textContent=T('＋ 添加到主屏','＋ Add to home screen','＋ إضافة إلى الشاشة الرئيسية');
 $('#pwatitle').textContent=T('添加到主屏','Add to home screen','إضافة إلى الشاشة الرئيسية');
 const ios=/iphone|ipad|ipod/i.test(navigator.userAgent);
 $('#pwabody').textContent=ios
  ?T('在 Safari 里点底部的分享按钮（方框加向上箭头），再选「添加到主屏幕」，桌面上就会出现图标，点开像APP一样用，还能在锁屏和下拉菜单里控制播放。','In Safari, tap the Share button at the bottom (square with an up arrow), then choose “Add to Home Screen”. An icon will appear on your home screen; it opens like an app, with lock-screen playback controls.','في Safari اضغط زر المشاركة في الأسفل (مربع مع سهم لأعلى)، ثم اختر «إضافة إلى الشاشة الرئيسية». ستظهر أيقونة على الشاشة الرئيسية، وتعمل مثل تطبيق مع عناصر تحكم في التشغيل على شاشة القفل.')
  :T('点浏览器右上角菜单（⋮），选「安装应用」或「添加到主屏幕」，桌面上就会出现图标，点开像APP一样用，还能在锁屏和下拉菜单里控制播放。没有风险提示，不用重装，网站更新后自动是新版。','Tap the browser menu (⋮) at the top right and choose “Install app” or “Add to Home screen”. An icon will appear on your home screen; it opens like an app, with lock-screen playback controls. No risk warning, no reinstalling — it stays up to date automatically.','اضغط قائمة المتصفح (⋮) في الأعلى واختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية». ستظهر أيقونة على الشاشة الرئيسية، وتعمل مثل تطبيق مع عناصر تحكم في التشغيل على شاشة القفل. بدون تحذير وبدون إعادة تثبيت — ويبقى محدثًا تلقائيًا.');
 let deferred=null;
 addEventListener('beforeinstallprompt',e=>{e.preventDefault();deferred=e});
 addEventListener('appinstalled',()=>{b.style.display='none';deferred=null});
 const close=()=>m.classList.remove('open');
 b.onclick=async()=>{if(deferred){deferred.prompt();const r=await deferred.userChoice;if(r.outcome==='accepted')b.style.display='none';deferred=null}else m.classList.add('open')};
 $('#pwaclose').onclick=close;
 m.onclick=e=>{if(e.target===m)close()};
 document.addEventListener('keydown',e=>{if(e.key==='Escape')close()});
})();

// Share button (icon only, left of add-to-home): system share sheet with
// localized text + URL carrying current language (and level on svenska).
(function(){const b=document.getElementById('sharebtn');if(!b)return;
 const label=L3('分享给朋友','Share with a friend','Dela med en vän','مشاركة مع صديق');
 b.setAttribute('aria-label',label);b.title=label;
 const icon=b.innerHTML;
 b.onclick=async()=>{
  const u=new URL(location.origin+location.pathname);
  u.searchParams.set('lang',LANG);
  let title,text;
  if(CFG.kind==='sfi'){
   u.searchParams.set('level',sfiLevel==='sfi-c'?'c':sfiLevel==='sva-g2'?'sva':'d');
   const lv=sfiLevel==='sva-g2'?'SVA grund 2':(sfiLevel==='sfi-c'?'SFI C':'SFI D');
   title=L3('Svenska övning · 瑞典语练习','Swedish Practice · Svenska övning','Svenska övning');
   text=L3('我正在使用这个瑞典语练习的网站，可以练习不同级别的听说读写，非常有用，推荐给你：',
           "I'm using this Swedish practice website to practise listening, speaking, reading and writing at different levels. It's very useful, so I recommend it to you:",
           'Jag använder den här webbplatsen för svenskaövning, där man kan öva hörförståelse, tal, läsning och skrivning på olika nivåer. Den är mycket användbar, så jag rekommenderar den till dig:');
  }else{
   title=L3('瑞典语口译练习 · Kontakttolk','Swedish Interpreting Practice · Kontakttolk','Swedish Interpreting Practice','تدريب الترجمة الشفوية السويدية');
   text=L3('我正在使用这个练习中文-瑞典语口译的网站，可以练习不同类别和主题的口译对话，非常好用，推荐给你：',
           "I'm using this website to practise English–Swedish interpreting, with interpreting dialogues in different categories and on different topics. It's very useful, so I recommend it to you:",
           "I'm using this website to practise Swedish interpreting, with interpreting dialogues in different categories and on different topics. It's very useful, so I recommend it to you:",
           'أستخدم هذا الموقع للتدرب على الترجمة الشفوية بين العربية والسويدية، حيث يمكن التدرب على حوارات ترجمة شفوية في فئات وموضوعات مختلفة. إنه مفيد جدًا، لذا أوصيك به:');
  }
  const url=u.toString();
  if(navigator.share){try{await navigator.share({title,text,url});return}catch(e){if(e&&e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(text+' '+url);
   b.innerHTML='<span aria-hidden="true" style="font-size:15px;font-weight:800;line-height:1">✓</span>';
   b.title=L3('链接已复制','Link copied','Länken kopierad','تم نسخ الرابط');
   setTimeout(()=>{b.innerHTML=icon;b.title=label},1800);
  }catch(e){prompt(label,text+' '+url)}
 };
})();
