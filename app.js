(() => {
 'use strict';
 const docs=JSON.parse(document.getElementById('guide-data').textContent).documents;
 const byId=new Map(docs.map(d=>[d.id,d]));
 const $=id=>document.getElementById(id);
 let current='',toastTimer,headingObserver;
 const storage={get:key=>{try{return localStorage.getItem(key)}catch{return null}},set:(key,value)=>{try{localStorage.setItem(key,value)}catch{}}};
 const toast=message=>{$('toast').textContent=message;$('toast').classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2200)};
 const copy=async text=>{try{await navigator.clipboard.writeText(text);toast('복사했어요.')}catch{toast('복사하지 못했습니다. 내용을 직접 선택해 주세요.')}};
 function toggleMenu(open){$('sidebar').classList.toggle('open',open);$('menu-toggle').setAttribute('aria-expanded',String(open));$('nav-backdrop').hidden=!open;document.body.style.overflow=open?'hidden':'';if(open)$('menu-close').focus();}
 $('menu-toggle').onclick=()=>toggleMenu(!$('sidebar').classList.contains('open'));
 $('menu-close').onclick=()=>{toggleMenu(false);$('menu-toggle').focus()};
 $('nav-backdrop').onclick=()=>toggleMenu(false);
 matchMedia('(min-width:801px)').addEventListener('change',e=>{if(e.matches)toggleMenu(false)});
 const theme=()=>document.documentElement.dataset.theme||'light';
 function updateThemeLabel(){const text=theme()==='dark'?'밝은 화면으로 전환':'어두운 화면으로 전환';$('theme-toggle').setAttribute('aria-label',text);$('theme-toggle').title=text;}
 $('theme-toggle').onclick=()=>{const next=theme()==='dark'?'light':'dark';document.documentElement.dataset.theme=next;storage.set('al-guide-theme',next);updateThemeLabel()};updateThemeLabel();
 $('font-size').value=storage.get('al-guide-size')||'17';
 $('font-size').onchange=e=>{document.documentElement.style.setProperty('--reading-size',e.target.value+'px');storage.set('al-guide-size',e.target.value)};
 $('copy-link').onclick=()=>copy(location.href);
 $('scroll-top').onclick=e=>{e.preventDefault();window.scrollTo({top:0,behavior:'smooth'})};
 function selectDocument(id,focus=false,anchor=''){
  if(!byId.has(id))id='start';
  const changed=id!==current;current=id;
  const doc=byId.get(id),article=document.querySelector(`[data-doc="${id}"]`);
  if(changed){
   document.querySelectorAll('[data-doc]').forEach(el=>{el.hidden=el!==article});
   document.querySelectorAll('[data-doc-link]').forEach(el=>{if(el.dataset.docLink===id)el.setAttribute('aria-current','page');else el.removeAttribute('aria-current')});
   $('breadcrumb').textContent=doc.group;
   document.title=id==='start'?'아카이브 로어 사용 설명서':doc.short+' · 아카이브 로어 설명서';
   $('page-toc').replaceChildren();
   for(const item of doc.toc){const a=document.createElement('a');a.href='#'+item.id;a.textContent=item.title;$('page-toc').append(a)}
   if(!doc.toc.length){const a=document.createElement('a');a.href='#'+id;a.textContent=doc.short;$('page-toc').append(a)}
   const pos=docs.findIndex(d=>d.id===id);
   for(const [control,adjacent] of [['previous',docs[pos-1]],['next',docs[pos+1]]]){
    $(control).hidden=!adjacent;
    if(adjacent){$(control).href='#'+adjacent.id;$(control).querySelector('strong').textContent=adjacent.short}
   }
   headingObserver?.disconnect();
   headingObserver=new IntersectionObserver(entries=>{const visible=entries.filter(e=>e.isIntersecting);if(!visible.length)return;const nearest=visible[0].target.id;document.querySelectorAll('#page-toc a').forEach(a=>a.classList.toggle('active',a.hash==='#'+nearest))},{rootMargin:'-90px 0px -65% 0px'});
   article.querySelectorAll('h2').forEach(h=>headingObserver.observe(h));
  }
  toggleMenu(false);
  if(anchor){requestAnimationFrame(()=>$(anchor)?.scrollIntoView({block:'start'}));}
  else if(changed||focus){window.scrollTo({top:0,behavior:'instant'});if(focus)article.querySelector('h1').focus({preventScroll:true});}
 }
 function navigate(focus=false){let hash;try{hash=decodeURIComponent(location.hash.slice(1))}catch{hash='start'}if(hash==='content'){$('content').focus();return;}const owner=hash.match(/^(chapter-\d+|start|appendix)(?:-section-\d+|-setup|-common|-memorybooks)?$/);const id=owner?.[1]||'start';selectDocument(id,focus,hash&&hash!==id&&$(hash)?hash:'')}
 window.addEventListener('hashchange',()=>navigate(true));navigate();
 document.addEventListener('click',e=>{const a=e.target.closest('a[href^="#"]');if(!a)return;if(a.hash==='#content')return;if(a.hash===location.hash){toggleMenu(false);navigate(true)}if($('search-dialog').open&&a.closest('#search-results'))$('search-dialog').close();});
 document.querySelectorAll('.prose pre').forEach(pre=>{const text=pre.querySelector('code')?.textContent||pre.textContent;const button=document.createElement('button');button.type='button';button.className='copy-code';button.textContent='복사';button.setAttribute('aria-label','코드 또는 명령어 복사');button.onclick=()=>copy(text.trimEnd());pre.prepend(button)});
 const searchDialog=$('search-dialog'),queryInput=$('search-input');
 const escape=text=>text.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function highlighted(text,terms){const pattern=terms.map(t=>t.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).filter(Boolean).sort((a,b)=>b.length-a.length);if(!pattern.length)return escape(text);const rx=new RegExp('('+pattern.join('|')+')','gi');return text.split(rx).map((part,i)=>i%2?'<mark>'+escape(part)+'</mark>':escape(part)).join('')}
 function search(){
  const query=queryInput.value.trim().toLowerCase(),terms=query.split(/\s+/).filter(Boolean);
  const results=$('search-results');results.replaceChildren();
  if(!query){$('search-status').textContent='기능 이름이나 궁금한 내용을 입력하세요.';for(const id of ['chapter-08','chapter-14','chapter-21','chapter-22','chapter-40'])addResult(byId.get(id),[],true);return;}
  const matches=docs.filter(d=>d.id!=='start').map(d=>{const title=(d.title+' '+d.short).toLowerCase(),text=d.text.toLowerCase();const yes=terms.every(t=>title.includes(t)||text.includes(t));return {d,score:yes?terms.reduce((s,t)=>s+(title.includes(t)?15:1),0):0}}).filter(x=>x.score).sort((a,b)=>b.score-a.score);
  $('search-status').textContent=matches.length?`${matches.length}개 문서에서 찾았습니다.`:'일치하는 내용이 없습니다. 다른 단어나 짧은 기능 이름으로 찾아보세요.';
  for(const {d} of matches)addResult(d,terms);
 }
 function addResult(doc,terms,suggested=false){
  const a=document.createElement('a');a.className='search-result';a.href='#'+doc.id;
  let text=doc.text;
  if(!suggested&&terms.length){const first=Math.min(...terms.map(t=>text.toLowerCase().indexOf(t)).filter(p=>p>=0));const start=Number.isFinite(first)?Math.max(0,first-35):0;text=(start?'… ':'')+text.slice(start,start+125)+(start+125<text.length?' …':'')}
  else text=text.slice(0,100)+(text.length>100?' …':'');
  a.innerHTML=`<small>${escape(doc.group)}</small><strong>${highlighted(doc.short,terms)}</strong><p>${highlighted(text,terms)}</p>`;$('search-results').append(a);
 }
 function openSearch(){toggleMenu(false);searchDialog.showModal();search();queryInput.focus();queryInput.select()}
 $('open-search').onclick=openSearch;
 $('search-close').onclick=()=>searchDialog.close();queryInput.addEventListener('input',search);
 searchDialog.addEventListener('click',e=>{if(e.target===searchDialog){const b=searchDialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)searchDialog.close()}});
 document.addEventListener('keydown',e=>{
  if(e.key==='Escape'&&$('sidebar').classList.contains('open')){toggleMenu(false);$('menu-toggle').focus()}
  if((e.key==='/'&&!/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName))||((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k')){e.preventDefault();if(!searchDialog.open)openSearch()}
  if(searchDialog.open&&e.key==='ArrowDown'&&document.activeElement===queryInput){e.preventDefault();$('search-results').querySelector('a')?.focus()}
 });
})();
