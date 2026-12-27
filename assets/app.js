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
  document.documentElement.dir=LANG==='ar'?'rtl':'ltr'}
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
let EPS=[],SYN=[],domain=CFG.defaultDomain||'all',group='all',query='',filter='all',cross=false,deptTag='';
let cur=null,tl=[],audio=new Audio();audio.preload='metadata';
let playerOpen=false,playerObserver=null,playerInView=true;
let view='home',expandedGroup=null,shownByGroup={};const PAGE=20;
let waitFactor=1,autoSkip=false,sentenceMode=false,subMode=2;
let sentencePausedAt=-1,extendTimer=null,extendUntil=0,rafId=null,lastTickTurn=-1,skipArmedFor=-1;
const store={get(k,d){try{const v=JSON.parse(localStorage.getItem(CFG.key+k));return v??d}catch(e){return d}},set(k,v){try{localStorage.setItem(CFG.key+k,JSON.stringify(v))}catch(e){}}};
let practiced=new Set(store.get('practiced',[]));
waitFactor=store.get('wait',1);autoSkip=store.get('autoskip',false);sentenceMode=store.get('sentence',false);subMode=store.get('sub',2);cross=store.get('cross',false);let sfiLevel=store.get('level','sfi-d');
let autoNext=store.get('autonext',false),bgMode=store.get('bgmode','background');if(bgMode!=='autostop')bgMode='background';
let autoNextTimer=null,autoNextGen=0,chimeAudio=null;
let RW=null,rwView=null,rwItem=null;const levelLetter=()=>sfiLevel==='sfi-c'?'C':'D';
const fmt=s=>{s=Math.max(0,Math.round(s||0));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const norm=s=>String(s||'').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/å|ä/g,'a').replace(/ö/g,'o').trim();
const SPEEDS=[1,1.1,1.25,1.5,0.75];let speedIdx=Math.max(0,SPEEDS.indexOf(store.get('speed',1)));const speed=()=>SPEEDS[speedIdx];
const syncSpeed=()=>{['#speed','#minispeed'].forEach(sel=>{const b=$(sel);if(b){b.textContent=speed()+'×';b.setAttribute('aria-label',T('播放速度 ','Speed ')+speed()+'×'+T('，点击切换',', tap to change'));b.title=T('播放速度，点击切换','Playback speed, tap to change')}})};
const TAG_LABELS=window.TAG_LABELS||{};
const tagLabel=t=>{if(LANG==='ar')return /[\u0600-\u06ff]/.test(t)&&!/[\u4e00-\u9fff]/.test(t)?t:null;if(LANG==='en')return /[\u4e00-\u9fff]/.test(t)?null:t;const l=TAG_LABELS[t];if(l)return l.split(' (')[0];return /[\u4e00-\u9fff]/.test(t)?t:null};
const displayTags=e=>{const seen=new Set(),out=[];for(const t of e.tags||[]){const l=tagLabel(t);if(l&&!seen.has(l)){seen.add(l);out.push([t,l])}}return out};

function termIn(hay,term){if(!term)return false;if(term.length<=3&&/^[a-z0-9]+$/.test(term))return new RegExp('(^|[^a-z0-9])'+term+'([^a-z0-9]|$)').test(hay);return hay.includes(term)}
function stemIn(hay,term){const st=term.replace(/(en|et|na|n)$/,'');return st.length>=6&&st!==term&&hay.includes(st)}
function applyStatic(){
  if(CFG.kind!=='tolk')return;
  const seg=$('#langseg');if(seg){seg.querySelectorAll('button').forEach(b=>{b.classList.toggle('on',b.dataset.lang===LANG);b.onclick=()=>{if(b.dataset.lang!==LANG){localStorage.setItem('tolk:lang',b.dataset.lang);location.search='?lang='+b.dataset.lang}}})}
  if(LANG==='zh')return;
  const S=LANG==='ar'?{title:'تدريب الترجمة الشفوية السويدية · Kontakttolk',
    sub:'عام / اجتماعي / طبي / هجرة / قانوني — استمع، ترجم، ثم استمع إلى الترجمة المرجعية',
    clear:'✕ مسح',back:'← الفئات',cont:'▶ متابعة التدريب',play:'▶ تشغيل',b10:'−10 ث',f10:'+10 ث',
    prev:'◀ السابق',next:'التالي ▶',skip:'تخطي انتظار هذه الجملة',wm:'الانتظار −',wp:'الانتظار +',
    nextep:'الحلقة التالية',
    filter:'<option value="all">الكل</option><option value="todo">لم يُنجز</option><option value="done">أُنجز</option>',
    foot:'حوارات محاكاة للتدريب فقط؛ المحتوى الطبي/القانوني ليس نصيحة مهنية. الترجمة العربية آلية وبانتظار مراجعة ناطق أصلي.'}
  :{title:'Swedish Interpreting Practice · Kontakttolk',
    sub:'General / Social / Medical / Migration / Legal — listen, interpret, then hear the reference',
    clear:'✕ Clear',back:'← Categories',cont:'▶ Continue',play:'▶ Play',b10:'−10s',f10:'+10s',
    prev:'◀ Previous',next:'Next ▶',skip:'Skip this wait',wm:'Wait −',wp:'Wait +',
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
  const synEntries=(SYN||[]).map(x=>({all:[x.tag,x.zh,...(x.zh||'').split(/[/、]/),...(x.aliases||[])].map(norm).filter(Boolean),zhParts:(x.zh||'').split(/[/、]/).map(norm).filter(Boolean)}));
  EPS.forEach(e=>{
    const base=norm([e.id,e.title,e.title_sv,e.group,e.domain,e.domain_zh,e.mode,MODE_ALIAS[e.mode]||'',(e.tags||[]).join(' ')+' '+(e.tags||[]).map(t=>TAG_LABELS[t]||'').join(' ')].join(' '));
    const zhTokens=[e.group,e.domain_zh,...(e.tags||[])].filter(t=>t&&/[\u4e00-\u9fff]/.test(t)&&t.length>=2);
    const extra=[];
    for(const en of synEntries){
      const hit=en.all.some(a=>termIn(base,a)||stemIn(base,a))||en.zhParts.some(z=>zhTokens.some(t=>z.includes(t)||t.includes(z)));
      if(hit)extra.push(...en.all);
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
function domains(){return [...new Map(EPS.map(e=>[e.domain,e.domain_zh])).entries()]}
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
  const gs=[...new Map(EPS.filter(inDomain).map(e=>[e.group,EPS.filter(x=>inDomain(x)&&x.group===e.group).length])).entries()];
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
    if(all.some(a=>a===query||(/[一-鿿]/.test(query)&&a.includes(query))||(query.length>=4&&a.startsWith(query))||(a.length>=6&&query.includes(a)))){
      all.forEach(a=>terms.add(a));
    }
  }
  return [...terms].filter(t=>t.length>=2||/[\u4e00-\u9fff]/.test(t));
}
const STOD_GROUPS=['基础练习','住房','经济家庭','成瘾','治疗康复','tvang','安全退出团伙'];
const isStodQuery=()=>['stod och utredning','stod och utredningsenhet','stod- och utredningsenhet'].includes(query);
function matches(e,terms){
  if(!terms)return true;
  if(terms.some(t=>termIn(e._search,t)))return true;
  // synonym canonical tag may appear in episode tags/title via zh label
  return false;
}
function visible(ignorePracticedFilter){
  const terms=queryTerms();
  const searching=!!query||!!deptTag;
  return EPS.filter(e=>{
    if(searching&&(cross||isStodQuery())){/* all domains */}
    else if(!inDomain(e))return false;
    if(group!=='all'&&e.group!==group)return false;
    if(!ignorePracticedFilter&&filter!=='all'&&(filter==='done')!==practiced.has(e.id))return false;
    if(deptTag&&!norm((e.tags||[]).join(' ')+' '+(e.tags||[]).map(t=>TAG_LABELS[t]||'').join(' ')+' '+e.group).includes(norm(deptTag)))return false;
    if(isStodQuery())return e.domain==='social'&&STOD_GROUPS.includes(e.group);
    return matches(e,terms);
  }).sort((a,b)=>{if(isStodQuery()){const ga=STOD_GROUPS.indexOf(a.group),gb=STOD_GROUPS.indexOf(b.group);if(ga!==gb)return ga-gb;return (a.priority??999)-(b.priority??999)||a.title.localeCompare(b.title)}
    const ua=a.domain==='universal'?0:1,ub=b.domain==='universal'?0:1;
    if(domain!=='universal'&&ua!==ub)return ua-ub;
    const da=domains().findIndex(d=>d[0]===a.domain),db=domains().findIndex(d=>d[0]===b.domain);
    if(domain==='all'&&da!==db)return da-db;
    return (a.priority??999)-(b.priority??999)||a.title.localeCompare(b.title);
  });
}
function renderAll(){buildToolbar();render()}
const doneIn=eps=>eps.filter(e=>practiced.has(e.id)).length;
const pct=(a,b)=>b?Math.round(a/b*100):0;
function epHTML(e){return `<div class="ep ${cur&&cur.id===e.id&&playerOpen?'playing':''}" data-ep="${e.id}">
    <input type="checkbox" data-id="${e.id}" ${practiced.has(e.id)?'checked':''} title="${T('标记完成','Mark done')}" aria-label="${T('标记完成','Mark done')}">
    <div class="t" data-open="${e.id}" role="button" tabindex="0">
    <div class="title">${esc(e.title)} ${e.mode==='dictation'?'<span class="badge">'+T('听写 · 等待更长（约4倍，写完点下一句）','Dictation · longer wait (~4x)')+'</span>':''}</div>
    <div class="meta">${esc(e.domain_zh)} · ${esc(tagLabel(e.group)||e.group)} · ${fmt(e.duration)}${e.title_sv?' · '+esc(e.title_sv):''}</div>
    <div>${displayTags(e).slice(0,6).map(([t,l])=>`<span class="tag" data-tag="${esc(t)}">${esc(l)}</span>`).join('')}</div></div>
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
  mini.innerHTML=`<div class="minirow1"><div id="minititle"></div><button id="minispeed" aria-label="${T('播放速度，点击切换','Playback speed, tap to change','سرعة التشغيل، انقر للتبديل')}">1×</button></div><div class="minirow2"><button id="miniprevep">${T('上一集','Prev ep.','الحلقة السابقة')}</button><button id="miniprev">${T('上一句','Prev','السابق')}</button><button id="mini2play" aria-label="${T('播放/暂停','Play/Pause','تشغيل/إيقاف مؤقت')}">▶</button><button id="mininext">${T('下一句','Next','التالي')}</button><button id="minineptep">${T('下一集','Next ep.','الحلقة التالية')}</button><button id="minireturn">${T('回到位置','Back','العودة')}</button></div>`;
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
  if(show){$('#minititle').textContent=cur.title;syncSpeed();
    const pe=$('#miniprevep'),ne=$('#minineptep');
    if(pe)pe.disabled=!prevEpisode();if(ne)ne.disabled=!nextEpisode();}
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
    return (m[1]==='data'?'data/tolk/':m[1]+'/')+m[2];
  return u;
}
function render(){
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
  let hint='';
  if((query||deptTag)&&!cross&&domain!=='all'){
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
  const groups=[];const byKey=new Map();
  for(const e of list){
    const label=groupLabelFor(e);
    if(!byKey.has(label)){const g={key:label,eps:[]};byKey.set(label,g);groups.push(g)}
    byKey.get(label).eps.push(e);
  }
  if(expandedGroup!==null&&!groups.some(g=>g.key===expandedGroup))expandedGroup=null;
  $('#list').innerHTML=groups.map(g=>{
    const open=g.key===expandedGroup,d=doneIn(g.eps);
    const shown=Math.min(shownByGroup[g.key]||PAGE,g.eps.length);
    return `<section class="acc ${open?'open':''}">
    <button class="acchead" data-groupkey="${esc(g.key)}" aria-expanded="${open}">
      <span class="accname">${esc(g.key)}</span>
      <span class="accmeta">${g.eps.length} ${T('集 · 已练','episodes · Done')} ${d}/${g.eps.length}</span>
      <span class="barwrap small"><span class="barfill" style="width:${pct(d,g.eps.length)}%"></span></span>
      <span class="chev" aria-hidden="true">⌄</span></button>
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
  document.querySelectorAll('.tag[data-tag]').forEach(el=>el.onclick=ev=>{ev.stopPropagation();$('#search').value=el.dataset.tag;query=norm(el.dataset.tag);view='list';expandedGroup=null;shownByGroup={};$('#clear').style.display='';render()});
  document.querySelectorAll('input[type=checkbox][data-id]').forEach(c=>c.onchange=()=>{
    c.checked?practiced.add(c.dataset.id):practiced.delete(c.dataset.id);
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
  cancelAutoNext();cur=ep;playerOpen=true;store.set('last',ep.id);sentencePausedAt=-1;lastTickTurn=-1;skipArmedFor=-1;clearExtend();
  if(view!=='list'||!ensureExpanded(ep)){
    query='';deptTag='';filter='all';group='all';view='list';domain=ep.domain;
    const si=$('#search');if(si)si.value='';
    const fi=$('#filter');if(fi)fi.value='all';
    buildToolbar();ensureExpanded(ep);
  }
  $('#ptitle').textContent=shortTitle(ep.title);$('#ptitle').title=ep.title;syncMediaSession();$('#sub').innerHTML=T('加载字幕…','Loading subtitles…');
  if(ep.mode==='dictation'){sentenceMode=true;autoSkip=false;if(waitFactor<4)waitFactor=4;store.set('sentence',true);store.set('autoskip',false)}
  syncToggles();syncDone();render();
  requestAnimationFrame(()=>{const el=document.querySelector(`[data-ep="${ep.id}"]`);if(el&&(resume||el.getBoundingClientRect().bottom>innerHeight))el.scrollIntoView({behavior:'smooth',block:'start'})});
  try{const du=new URL(dataUrl(ep),new URL(CFG.catalog,location.href));const r=await fetch(du);if(!r.ok)throw new Error(r.status);const d=await r.json();tl=(d.timeline||d.turns||[]).filter(x=>isFinite(x.start)&&isFinite(x.answer_start)&&isFinite(x.end))}catch(e){tl=[];$('#sub').textContent=T('字幕加载失败，音频仍可播放。','Subtitles failed to load; audio still plays.')}
  fitSubHeight();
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
function clearExtend(){if(extendTimer){clearInterval(extendTimer);extendTimer=null}extendUntil=0}
/* Player settings (2026-12-27 redesign): auto-next with chime, background
   mode (auto-stop vs background + Media Session), replay translation. */
function cancelAutoNext(){autoNextGen++;if(autoNextTimer){clearTimeout(autoNextTimer);autoNextTimer=null}if(chimeAudio){try{chimeAudio.pause()}catch(e){}}}
function nextEpisode(){if(!cur)return null;const list=visible();const i=list.indexOf(cur);return list[i+1]||EPS[EPS.indexOf(cur)+1]||null}
function prevEpisode(){if(!cur)return null;const list=visible();const i=list.indexOf(cur);return (i>0?list[i-1]:null)||EPS[EPS.indexOf(cur)-1]||null}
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
  if(!cur)return;
  practiced.add(cur.id);store.set('practiced',[...practiced]);syncDone();buildToolbar();render();
  if(!autoNext||!playerOpen)return;
  const nxt=nextEpisode(),endedId=cur.id,gen=autoNextGen; // nxt null at last episode: chime, then stop (no wrap)
  playChime(()=>{
    if(gen!==autoNextGen||!autoNext||!playerOpen||!cur||cur.id!==endedId||!nxt)return;
    autoNextTimer=setTimeout(()=>{autoNextTimer=null;if(gen===autoNextGen&&autoNext&&playerOpen&&cur&&cur.id===endedId)openEp(nxt)},2000);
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
function syncSettings(){
  const an=$('#autonext'),bg=$('#bgmode');if(!an||!bg)return;
  an.checked=autoNext;bg.value=bgMode;
  const set=(id,t)=>{const e=$(id);if(e)e.textContent=t};
  set('#settingssummary',T('⚙ 设置','⚙ Settings','⚙ الإعدادات'));
  set('#autonextlabel',T('播完自动下一集（提示音后间隔2秒）','Auto-play next episode (chime, then 2s gap)','تشغيل الحلقة التالية تلقائيًا (تنبيه ثم ثانيتان)'));
  set('#bgmodelabel',T('切到后台时','When app goes to background','عند الانتقال إلى الخلفية'));
  const o1=$('#bgmode option[value="background"]'),o2=$('#bgmode option[value="autostop"]');
  if(o1)o1.textContent=T('继续播放（锁屏/通知栏控制）','Keep playing (lock-screen controls)','الاستمرار في التشغيل (أدوات شاشة القفل)');
  if(o2)o2.textContent=T('自动暂停','Pause automatically','إيقاف مؤقت تلقائيًا');
  set('#replay',T('重播译文','Replay translation','إعادة الترجمة'));
  set('#skip',T('跳过本句等待','Skip this wait','تخطي انتظار هذه الجملة'));
}
function bindPlayer(){
  ensurePlayerChrome();
  const play=$('#play');
  play.onclick=()=>{if(!cur)return;cancelAutoNext();if(audio.paused){clearExtend();audio.play().catch(()=>{})}else audio.pause()};
  audio.onplay=()=>{wlOn();play.textContent=T('⏸ 暂停','⏸ Pause');const m=$('#mini2play');if(m)m.textContent='⏸';syncMediaSession();startRaf()};
  audio.onpause=()=>{if(!extendTimer)wlOff();play.textContent=T('▶ 播放','▶ Play');const m=$('#mini2play');if(m)m.textContent='▶';syncMediaSession()};
  $('#back').onclick=()=>seekTo(audio.currentTime-10);
  $('#fwd').onclick=()=>seekTo(audio.currentTime+10);
  if(!document.documentElement.dataset.speedBound){document.documentElement.dataset.speedBound='1';document.addEventListener('click',e=>{if(e.target.closest&&e.target.closest('#speed,#minispeed')){speedIdx=(speedIdx+1)%SPEEDS.length;store.set('speed',speed());syncSpeed();audio.playbackRate=speed()}})}syncSpeed();
  const seek=$('#seek');
  seek.addEventListener('input',()=>{const d=audio.duration||(cur&&cur.duration);if(d)seekTo(seek.value/1000*d)});
  $('#prev').onclick=prevSentence;
  $('#next').onclick=nextSentence;
  $('#skip').onclick=skipWait;
  $('#nextep').onclick=()=>{const nxt=nextEpisode();if(nxt)openEp(nxt)};
  $('#replay').onclick=replayAnswer;
  $('#autonext').onchange=e=>{autoNext=e.target.checked;store.set('autonext',autoNext);if(!autoNext)cancelAutoNext()};
  $('#bgmode').onchange=e=>{bgMode=e.target.value==='autostop'?'autostop':'background';store.set('bgmode',bgMode);syncMediaSession()};
  syncSettings();
  $('#done').onclick=()=>{if(!cur)return;practiced.has(cur.id)?practiced.delete(cur.id):practiced.add(cur.id);store.set('practiced',[...practiced]);syncDone();buildToolbar();render()};
  $('#subbtn').onclick=()=>{subMode=(subMode+1)%3;store.set('sub',subMode);syncToggles();fitSubHeight();tick(true)};
  $('#autoskip').onclick=()=>{autoSkip=!autoSkip;store.set('autoskip',autoSkip);store.set('sentence',sentenceMode);syncToggles()};
  $('#sentence').onclick=()=>{sentenceMode=!sentenceMode;store.set('sentence',sentenceMode);store.set('autoskip',autoSkip);syncToggles()};
  $('#wminus').onclick=()=>setWait(waitFactor/1.2);
  $('#wplus').onclick=()=>setWait(waitFactor*1.2);
  $('#closeplayer').onclick=()=>{closePlayer();render()};
  audio.addEventListener('timeupdate',()=>tick());
  audio.addEventListener('seeked',()=>tick(true));
  audio.onended=onEpisodeEnded;
}
function shortTitle(t){const m=String(t).match(/\d/);if(m)return String(t).slice(m.index).trim();const i=String(t).indexOf('：');return i>=0?String(t).slice(i+1).trim():t}
function syncDone(){$('#done').textContent=cur&&practiced.has(cur.id)?T('已完成 ✓','Done ✓ (tap to undo)','تم الإنجاز ✓'):T('标记完成','Mark done','وضع علامة إنجاز')}
let _wl=null;async function wlOn(){try{if('wakeLock' in navigator&&!_wl){_wl=await navigator.wakeLock.request('screen');_wl.addEventListener('release',()=>{_wl=null})}}catch(e){}}
function wlOff(){try{if(_wl)_wl.release()}catch(e){}_wl=null}
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='hidden'){if(bgMode==='autostop'&&cur){cancelAutoNext();clearExtend();if(!audio.paused)audio.pause()}}
  else if(typeof audio!=='undefined'&&audio&&!audio.paused)wlOn();
});
function seekTo(t){cancelAutoNext();clearExtend();sentencePausedAt=-1;skipArmedFor=-1;audio.currentTime=Math.max(0,Math.min(t,(audio.duration||1e9)-0.1));tick(true)}
function setWait(f){waitFactor=Math.min(4,Math.max(0.4,Math.round(f*100)/100));store.set('wait',waitFactor);syncToggles();tick(true)}
function syncToggles(){
  $('#autoskip').classList.toggle('on',autoSkip);$('#autoskip').textContent=T('自动跳过等待','Auto-skip wait','تخطي الانتظار تلقائياً');$('#autoskip').setAttribute('aria-pressed',autoSkip);
  $('#sentence').classList.toggle('on',sentenceMode);$('#sentence').textContent=T('逐句模式','Sentence mode');$('#sentence').setAttribute('aria-pressed',sentenceMode);
  $('#subbtn').classList.toggle('on',subMode>0);$('#subbtn').textContent=subMode?[CFG.sub1,CFG.sub2][subMode-1]:T('字幕关','Subs off','الترجمة متوقفة');$('#subbtn').title=T('字幕模式，点击切换','Subtitle mode, tap to change','وضع الترجمة، انقر للتبديل');$('#subbtn').setAttribute('aria-pressed',subMode>0);
  $('#waitlabel').textContent=T('倍率 ×','Wait ×','الانتظار ×')+waitFactor.toFixed(1)+(cur&&cur.mode==='dictation'?T('（听写）',' (dict.)',' (إملاء)'):'' );
  ['#wminus','#wplus'].forEach(sel=>{const b=$(sel);if(b){b.disabled=autoSkip;b.style.opacity=autoSkip?'.35':'';b.style.pointerEvents=autoSkip?'none':''}});const wl=$('#waitlabel');if(wl)wl.style.opacity=autoSkip?'.35':'';
}
function inWait(){const i=turnAt(audio.currentTime);return i>=0&&audio.currentTime>=origEnd(tl[i])&&audio.currentTime<tl[i].answer_start}
function skipWait(){
  const i=turnAt(audio.currentTime);
  cancelAutoNext();clearExtend();
  if(i>=0&&audio.currentTime<tl[i].answer_start){audio.currentTime=tl[i].answer_start;audio.playbackRate=speed();audio.play();tick(true)}
}
function prevSentence(){
  if(!tl.length){seekTo(audio.currentTime-15);return}
  cancelAutoNext();clearExtend();sentencePausedAt=-1;
  const t=audio.currentTime;let i=turnAt(t);
  if(i<0)i=tl.findIndex(x=>x.start>t)-1;
  const j=i-1; // direct previous sentence, one tap (Xi 2026-12-27)
  if(tl[Math.max(0,j)]){audio.currentTime=tl[Math.max(0,j)].start;audio.playbackRate=speed();audio.play();tick(true)}
}
function nextSentence(){
  if(!tl.length){seekTo(audio.currentTime+15);return}
  cancelAutoNext();clearExtend();
  if(sentencePausedAt>=0){const j=sentencePausedAt+1;sentencePausedAt=-1;if(tl[j]){audio.currentTime=tl[j].start;audio.play();tick(true)}return}
  const i=turnAt(audio.currentTime);
  const j=i>=0?i+1:tl.findIndex(x=>x.start>audio.currentTime);
  if(tl[j]){audio.currentTime=tl[j].start;audio.playbackRate=speed();audio.play();tick(true)}
}
function startRaf(){if(rafId)return;const loop=()=>{tick();rafId=(!audio.paused||extendTimer)?requestAnimationFrame(loop):null};rafId=requestAnimationFrame(loop)}
function tick(force){
  if(!cur)return;
  const t=audio.currentTime,d=audio.duration||cur.duration||1;
  if(document.activeElement!==$('#seek'))$('#seek').value=Math.round(t/d*1000);
  $('#time').textContent=fmt(t)+' / '+fmt(d);
  if(Math.floor(t)%5===0&&t>0)store.set('pos:'+cur.id,t);
  const i=turnAt(t),sub=$('#sub');
  $('#skip').style.visibility=(i>=0&&t>=origEnd(tl[i])&&t<tl[i].answer_start&&!extendTimer)?'visible':'hidden';
  if(i<0){if(force||lastTickTurn!==-2){sub.innerHTML=subMode?'':T('（字幕关）','(Subtitles off)');lastTickTurn=-2}return}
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
      else sub.innerHTML=subtitle(x,'wait',left);
    },150);
    sub.innerHTML=subtitle(x,'wait',extra);return;
  }
  if(extendTimer)return;
  // sentence mode: pause at end of answer
  if(sentenceMode&&tl[i+1]&&t>=x.end-0.2&&sentencePausedAt!==i&&!audio.paused){
    sentencePausedAt=i;audio.pause();
    sub.innerHTML=subtitle(x,'answer')+'<div class="wait">'+T('逐句模式：点「下一句」继续','Sentence mode: tap Next to continue')+'</div>';return;
  }
  if(sentencePausedAt===i&&audio.paused)return;
  if(t<oe)sub.innerHTML=subtitle(x,'orig');
  else if(t<x.answer_start){
    const left=waitFactor<1?(x.answer_start-t)*waitFactor:(x.answer_start-t)+(waitFactor-1)*waitDur;
    sub.innerHTML=subtitle(x,'wait',Math.max(0,left));
  }else sub.innerHTML=subtitle(x,'answer');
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
  const au=new Audio();au.preload='auto';
  const playDikt=rate=>{
    /* R2 pre-generated mp3 primary (speechSynthesis is silent on many
       devices), same-origin dictation/ fallback. */
    const local=(CFG.dikt||'dictation/')+x.id+'.mp3';
    au.onerror=()=>{if(au.src.includes('r2.dev')){au.src=local;au.playbackRate=rate;au.play().catch(()=>{list.querySelector('#diktfb').textContent='音频播放失败，请检查网络。'})}};
    au.src='https://pub-0a9f2d33334743d6bc37ddaaabc6cefd.r2.dev/sfi/dictation/'+x.id+'.mp3';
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
function wrapW(h){return h.replace(/[A-Za-zÅÄÖåäöÉé]{3,}/g,m=>`<span class="w" data-w="${m}">${m}</span>`)}
let dictLoaded=false;
function loadDict(){if(dictLoaded||window.TOLK_DICT)return Promise.resolve();dictLoaded=true;
 return new Promise(r=>{const sc=document.createElement('script');sc.src='assets/dict.js';sc.onload=r;sc.onerror=r;document.head.appendChild(sc)})}
function dictLookup(w){const d=window.TOLK_DICT||{};w=w.toLowerCase();
 if(d[w])return d[w];
 for(const suf of ['arna','erna','orna','ande','arne','aren','heten','heten','ar','er','or','en','et','na','n','t','a','e','s']){const b=w.slice(0,-suf.length);if(b.length>2&&d[b])return d[b];if(b.length>2&&d[b+'a'])return d[b+'a'];if(b.length>2&&d[b+'e'])return d[b+'e']}
 return null}
async function autoMeaning(w){
 const local=dictLookup(w);const en=document.documentElement.lang==='en';const ar=document.documentElement.lang==='ar';
 if(local&&!ar&&(en?local[1]:local[0]))return en?local[1]:local[0];
 const cache=JSON.parse(localStorage.getItem('vocabCache')||'{}');const key=w.toLowerCase()+(ar?'|ar':en?'|en':'|zh');
 if(cache[key])return cache[key];
 try{const r=await fetch('https://translate.googleapis.com/translate_a/single?client=gtx&sl=sv&tl='+(ar?'ar':en?'en':'zh-CN')+'&dt=t&q='+encodeURIComponent(w));
  const j=await r.json();const t=((j[0]||[]).map(x=>x[0]).join('')||'').trim();
  if(t&&t.toLowerCase()!==w.toLowerCase()){cache[key]=t;localStorage.setItem('vocabCache',JSON.stringify(cache));return t}}catch(e){}
 return local?(local[0]||local[1]||''):'';
}
document.addEventListener('click',async e=>{
 const el=e.target.closest&&e.target.closest('#sub .w');if(!el)return;
 const w=el.dataset.w;await loadDict();
 let pop=document.getElementById('vocabpop');if(pop)pop.remove();
 pop=document.createElement('div');pop.id='vocabpop';
 pop.innerHTML=vocabCloseBtn()+`<b style="font-size:19px">${esc(w)}</b><div id="vmean" style="color:#666;margin-top:4px">${T('查询中…','Looking up…','جارٍ البحث…')}</div><input id="vinput" placeholder="${T('意思（自动填写，可修改）','Meaning (auto-filled, editable)','المعنى (يُملأ تلقائيًا، قابل للتعديل)')}"><button class="add" id="vadd">${T('加入生词本','Add to word list','أضف إلى قائمة الكلمات')}</button><button id="vclose">${T('关闭','Close','إغلاق')}</button>`;
 document.body.appendChild(pop);
 pop.querySelector('#vclose').onclick=()=>pop.remove();
 const mean=await autoMeaning(w);
 const inp=pop.querySelector('#vinput');if(inp){inp.value=mean;pop.querySelector('#vmean').textContent=mean?T('自动释义，确认后加入：','Auto meaning, confirm to add:','معنى تلقائي، أكّد للإضافة:'):T('未查到，请手动填写：','Not found, type it in:','غير موجود، اكتبه يدويًا:')}
 pop.querySelector('#vadd').onclick=()=>{const v=JSON.parse(localStorage.getItem('vocab')||'[]');
  if(!v.find(x=>x.w.toLowerCase()===w.toLowerCase()))v.push({w,m:inp.value.trim(),t:Date.now(),stage:0,due:Date.now()});
  localStorage.setItem('vocab',JSON.stringify(v));pop.innerHTML=vocabCloseBtn()+`<b>${esc(w)}</b> 已加入生词本 ✓ <button onclick="document.getElementById('vocabpop').remove()">关闭</button>`;updVocabBtn()};
});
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
 let pop=document.getElementById('vocabpop');if(pop)pop.remove();
 pop=document.createElement('div');pop.id='vocabpop';pop.className='vocabpanel';
 const v=vocabAll(),due=vocabDue(v),card=due[0];
 pop.innerHTML=vocabCloseBtn()+`<b>${T('生词本 · 闪卡复习','Word list · Flashcards','الكلمات · بطاقات المراجعة')} (${v.length})</b>
  <div class="meta">${T(`待复习 ${due.length} 个（间隔 1/3/7/14/30/60 天）`,`${due.length} due (intervals 1/3/7/14/30/60 days)`,`${due.length} للمراجعة`)}</div>
  ${card?`<div class="flashcard" id="flashcard" role="button" tabindex="0" title="${T('点翻面','Tap to flip','انقر للقلب')}">
      <div class="fcword">${esc(card.w)}</div><div class="fcmean" id="fcmean" style="display:none">${esc(card.m||T('（无释义）','(no meaning)','(بدون معنى)'))}</div>
      <div class="meta" id="fchint">${T('点卡片看释义','Tap card to see meaning','انقر لعرض المعنى')} · ${Math.min((card.stage||0)+1,6)}/6</div></div>
    <p class="btnrow"><button id="fcforgot">${T('忘记了','Forgot','نسيت')}</button>
    <button class="add" id="fcknew">${T('记住了 ✓','Knew it ✓','تذكّرت ✓')}</button></p>`
    :`<p>${v.length?T('今天没有待复习的词 🎉','Nothing due today 🎉','لا شيء للمراجعة اليوم 🎉'):T('还没有生词。点字幕里的瑞典语词添加，或在下面手动添加。','No words yet. Tap a Swedish word in the subtitles, or add one below.','لا كلمات بعد.')}</p>`}
  <h3>${T('手动添加','Add manually','إضافة يدوية')}</h3>
  <p class="btnrow"><input id="vneww" placeholder="${T('瑞典语词','Swedish word','كلمة سويدية')}" style="flex:1">
  <input id="vnewm" placeholder="${T('意思','Meaning','المعنى')}" style="flex:1">
  <button class="add" id="vaddnew">${T('添加','Add','أضف')}</button></p>
  <h3>${T('全部生词','All words','كل الكلمات')} (${v.length})</h3>
  <div class="vocablist">${v.map((x,i)=>`<div class="vocabrow"><b>${esc(x.w)}</b>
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
   if(!all.find(y=>y.w.toLowerCase()===w.toLowerCase()))all.push({w,m,t:Date.now(),stage:0,due:Date.now()});
   vocabSave(all);openVocabPanel()};
 pop.querySelectorAll('[data-vsave]').forEach(b=>b.onclick=()=>{
   const all=vocabAll(),i=+b.dataset.vsave;
   all[i].m=pop.querySelector(`[data-vedit="${i}"]`).value.trim();vocabSave(all);openVocabPanel()});
 pop.querySelectorAll('[data-vdel]').forEach(b=>b.onclick=()=>{
   const all=vocabAll();all.splice(+b.dataset.vdel,1);vocabSave(all);openVocabPanel()});
}
function updVocabBtn(){let b=document.getElementById('vocabbtn');const v=vocabAll(),due=vocabDue(v).length;
 if(!b){b=document.createElement('button');b.id='vocabbtn';document.body.appendChild(b);b.onclick=openVocabPanel}
 b.textContent=T('生词本 ','Words ','الكلمات ')+v.length+(due?T(` · ${due} 待复习`,` · ${due} due`,` · ${due}`):'')}
updVocabBtn();

init();
