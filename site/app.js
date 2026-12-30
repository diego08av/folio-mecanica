import {downloadPaper,readPaper} from './papers.js';
import {enter,leave,user,read,write,enableSync,connected,status,sync,unlink} from './accounts.js';
import {installReader,paginateBlocks} from './reader4.js';
import {registerCatalog,isAndroid,nativeCall,hasOpenRights,canTranslate,attribution,translationInput,restoreTranslation,enforcePolicy,translateText,downloadText} from './capabilities.js';
const $=s=>document.querySelector(s);
const icons={fullscreen:'<path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/>',book:'<path d="M3 4h7a3 3 0 0 1 3 3v14a4 4 0 0 0-4-2H3z"/><path d="M21 4h-5a3 3 0 0 0-3 3v14a4 4 0 0 1 4-2h4z"/>',feed:'<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 8h8M8 12h8M8 16h4"/>',save:'<path d="M6 3h12v18l-6-4-6 4z"/>',check:'<path d="m5 12 4 4L19 6"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/>',refresh:'<path d="M20 7v5h-5M4 17v-5h5"/><path d="M6 7a7 7 0 0 1 12-2l2 3M4 16l2 3a7 7 0 0 0 12-2"/>',arrow:'<path d="M4 12h16m-6-6 6 6-6 6"/>',back:'<path d="M20 12H4m6-6-6 6 6 6"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 5 5"/>',settings:'<path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3"/><circle cx="15" cy="17" r="3"/>',external:'<path d="M14 3h7v7m0-7L10 14M10 3H3v18h18v-7"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>',spark:'<path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/>'};
const icon=n=>`<svg viewBox="0 0 24 24" aria-hidden="true">${icons[n]||icons.book}</svg>`;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function load(k,f){try{return read(k,f)??f}catch{return f}}
function persist(k,v){try{if(k==='feed') v={...v,articles:v.articles.filter(a=>!hasOpenRights(a))};
 if(k==='library'||k==='history')v=Object.fromEntries(Object.entries(v).map(([id,a])=>[id,hasOpenRights(a)?{ref:id}:a]));
 write(k,v,toast);return true}catch{toast('Armazenamento cheio: exporte seus dados para preservar a biblioteca.');return false}}
let prefs=load('prefs',{theme:'light',paper:'sepia',size:21,font:'serif'}),library=load('library',{}),progress=load('progress',{}),last=load('last',null);
let history=load('history',{});
let translations=load('translations',{}), translated=false, translationBusy=false, translationError='',pageIndex=0,translationGeneration=0;
prefs={autoTranslate:true,readingMode:'book',dailyGoal:20,...prefs};
let immersive=false,libraryTab='all',collectionFilter='all',lastPageCount=1,resizeTimer,stableFraction=0;
let readingTime=load('reading-time',{totalSeconds:0,daily:{}}),lastReadingTick=Date.now();
let catalog={articles:[],sources:[]};
const hydrate=map=>Object.fromEntries(Object.entries(map).map(([id,a])=>[id,catalog.articles.find(c=>c.id===id)||(!a.ref&&enforcePolicy(a))]).filter(([,a])=>a));
library=Object.fromEntries(Object.entries(library).map(([k,a])=>[k,enforcePolicy(a)]));
history=Object.fromEntries(Object.entries(history).map(([k,a])=>[k,enforcePolicy(a)]));
let data=load('feed',{articles:[],sources:[],updatedAt:null}),view='feed',category='mechanical',query='',limit=15,sort='selected',active=null,busy=false,error='',settings=false,scrollBefore=0;
data.articles=(data.articles||[]).map(enforcePolicy);
const date=s=>s?.length===4?s:s?new Date(s.length===10?s+'T12:00:00':s).toLocaleDateString('pt-BR',{day:'numeric',month:'short',year:'numeric'}):'Sem data';
const safeLink=s=>{try{const u=new URL(s);return /^https?:$/.test(u.protocol)?esc(u.href):'#'}catch{return '#'}};
function toast(t){$('#toast').textContent=t;$('#toast').style.display='block';clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>$('#toast').style.display='none',3500)}
function setTheme(theme){
 prefs.theme=theme
 prefs.paper=theme==='dark'?'dark':prefs.dayPaper||'sepia'
}
function applyPrefs(){
 if(prefs.theme==='dark'||prefs.paper==='dark')setTheme('dark')
 else prefs.dayPaper=prefs.paper
 document.body.dataset.stock=prefs.paper
 document.body.dataset.theme=prefs.theme;document.documentElement.style.setProperty('--reader-size',prefs.size+'px');document.documentElement.style.setProperty('--reader-font',prefs.font==='sans'?'system-ui, sans-serif':"Georgia, 'Times New Roman', serif")}
applyPrefs();
installReader({get byline(){return active?.paper?active.university:/Global Voices/i.test(active?.source||'')?(active.author||active.source)+' ↗':''},get machine(){return !!active&&translated&&readingArticle().translationProvider==='google'},get prefs(){return prefs}, persist, currentFraction, mapBookFraction, renderReader, restoreScroll, jump:index=>{stableFraction=index/lastPageCount;pageIndex=index;settings=false;renderReader();window.scrollTo(0,0)}});

const navButton=(v,n,t)=>`<button data-nav="${v}" class="${view===v?'active':''}">${icon(n)}<span>${t}</span>${v==='saved'?`<span class="count">${Object.keys(library).length}</span>`:''}</button>`;
function nav(includeSources=true){return navButton('feed','feed','Início')+navButton('library','book','Biblioteca')+(includeSources?navButton('categories','spark','Categorias'):'')+navButton('saved','save','Salvos')+(includeSources?navButton('sources','settings','Fontes e ajustes'):'')}
const dateRank=a=>Date.parse(a.publishedAt)||0
function score(a){if(hasOpenRights(a)){const p=progress[a.id];const age=(Date.now()-Date.parse(a.publishedAt))/86400000;const boost=a.intro?24:a.paper?14+(dateRank(a)/1e13):a.editorial?10/(1+Math.max(0,age)/32):0;return 90+boost+(a.localized?5:0)+(a.category==='ai'?2:0)+(affinity[a.category]||0)-(p?.read?30:0)+(a.language==='PT'?2:0)}const age=Math.max(0,(Date.now()-Date.parse(a.publishedAt||0))/86400000);const text=(a.title+' '+a.summary).toLowerCase();return 30/(1+age/20)+(a.content?.length>3000?8:0)+(/architecture|engineering|evaluation|agent|inference|database|system|learning|model|distributed|security/.test(text)?6:0)-(/announcing|introducing|launch|pricing|sponsor/.test(text)?9:0)}
function allArticles(){return Object.values({...Object.fromEntries((data.articles||[]).map(a=>[a.id,a])),...library,...history})}
let affinity={}
function articles(){
 affinity={}
 for(const a of allArticles()){
   const p=progress[a.id]
   if(p)affinity[a.category]=Math.max(-6,Math.min(6,(affinity[a.category]||0)+(p.like?2:0)+(p.rating?p.rating-3:0)))
 }
 let as=view==='saved'?Object.values(library):view==='read'?allArticles().filter(a=>progress[a.id]?.read):view==='library'?allArticles().filter(a=>libraryTab==='saved'?library[a.id]:libraryTab==='read'?progress[a.id]?.read:libraryTab==='rated'?progress[a.id]?.rating:libraryTab==='liked'?progress[a.id]?.like:libraryTab==='reading'?progress[a.id]?.started&&!progress[a.id]?.read:library[a.id]||progress[a.id]?.like||progress[a.id]?.rating||progress[a.id]?.started||progress[a.id]?.read):data.articles||[];
 if(collectionFilter==='intro')as=as.filter(a=>a.intro)
 if(collectionFilter==='papers')as=as.filter(a=>a.paper)
 if(category==='mechanical'&&area)as=as.filter(a=>a.topic===area)
 if(category==='mechanical'&&region!=='all')as=as.filter(a=>!a.intro&&(a.country==='Brasil')===(region==='br'))
 as=as.filter(a=>(category==='all'||a.category===category)&&(!query||(a.title+' '+(a.intro?'introdução '+a.content:'')+' '+(a.doi||'')+' '+(a.university||'')+' '+(a.topic||'')+' '+(a.country||'')+' '+(a.localizedSummary||'')+' '+titleOf(a)+' '+(topics[a.category]||'')+' '+(a.author||'')+' '+a.source+' '+a.summary).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(query.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()))&&(collectionFilter!=='open'||hasOpenRights(a))&&(collectionFilter!=='short'||a.minutes<=5&&hasOpenRights(a))&&(collectionFilter!=='news'||!hasOpenRights(a)));
 const unique=new Map();for(const a of as){const key=a.title.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');if(!unique.has(key))unique.set(key,a)}as=[...unique.values()];
 if(view==='feed'&&sort==='selected'&&category==='mechanical'){
   const guides=as.filter(a=>a.intro).sort((a,b)=>Number(!!progress[a.id]?.read)-Number(!!progress[b.id]?.read))
   const rest=as.filter(a=>!a.intro)
   rest.sort((a,b)=>Number(!!b.paper)-Number(!!a.paper)||Date.parse(b.publishedAt)-Date.parse(a.publishedAt))
   const mixed=[]
   for(const guide of guides){
     if(!progress[guide.id]?.read||collectionFilter==='intro')mixed.push(guide,...rest.splice(0,4))
   }
   return mixed.concat(rest,collectionFilter==='intro'?[]:guides.filter(a=>progress[a.id]?.read))
 }
 if(sort==='rating')return as.sort((a,b)=>(progress[b.id]?.rating||0)-(progress[a.id]?.rating||0));if(sort==='recent'||['mechanical','cinema'].includes(category))return as.sort((a,b)=>(Date.parse(b.publishedAt)||0)-(Date.parse(a.publishedAt)||0));as.sort((a,b)=>score(b)-score(a));const out=[];while(as.length){const pool=a=>hasOpenRights(a)===hasOpenRights(as[0]);let i=as.findIndex(a=>pool(a)&&out.slice(-2).every(x=>x.source!==a.source)&&out.slice(-1).every(x=>x.category!==a.category));if(i<0)i=as.findIndex(a=>pool(a)&&out.slice(-1).every(x=>x.category!==a.category));out.push(as.splice(i<0?0:i,1)[0])}return out;
}
function meta(a){return `<div class="meta"><span class="source">${esc(a.source)}</span><span>·</span><span>${date(a.publishedAt)}</span><span>·</span><span>${esc(a.language||'EN')}</span></div>`}
function saveButton(a){return `<button class="icon-btn save ${library[a.id]?'saved':''}" data-save="${esc(a.id)}" aria-label="${library[a.id]?'Remover dos salvos':'Salvar artigo'}" aria-pressed="${Boolean(library[a.id])}">${icon('save')}</button>`}

let area='',region='all', paperReading=null
const topics={mechanical:'Engenharia mecânica',cinema:'Cinema',engineering:'Engenharia',ai:'Inteligência artificial',science:'Ciência',environment:'Meio ambiente',culture:'Cultura',society:'Sociedade'}
const subjects=()=>Object.entries(topics).filter(([id])=>data.articles.some(a=>a.category===id))
Object.assign(icons,{
 like:'<path d="M12 21 3.5 12.5C-2 6.5 6 0 12 6.5 18 0 26 6.5 20.5 12.5Z"/>',
 share:'<circle cx="6" cy="12" r="3"/><circle cx="18" cy="5" r="3"/><circle cx="18" cy="19" r="3"/><path d="m9 11 6-4m-6 6 6 4"/>',
 person:'<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
 star:'<path d="m12 2 3 6.5 7 1-5 5 1 7-6-3.5-6 3.5 1-7-5-5 7-1z"/>',
 spark:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'
})
const titleOf=a=>prefs.autoTranslate&&(a.localizedTitle||a.localized?.title||translations[a.id]?.title)||a.title
function excerpt(a){
 const editorial={'02fce8fbd802d885c720':'Como um modelo aprende a prever a próxima palavra? Entenda o papel dos tokens, do contexto e dos transformers na geração de texto.','e332e06212e4c1cca8dd':'O que uma rede neural consegue lembrar? Chris Olah e Shan Carter exploram como a atenção ajuda a recuperar informação em sequências longas.','258ce435cc73b8a9c95c':'Como manter uma aplicação útil quando a conexão cai? Veja como guardar respostas, sincronizar dados e lidar com tarefas em segundo plano.','747b48bc95ffff435a24':'Por que uma nova versão do seu site demora a aparecer? Acompanhe a instalação, a ativação e a atualização de um service worker.'}
 let s=(prefs.autoTranslate&&(editorial[a.id]||a.localizedSummary||a.localized?.content||translations[a.id]?.content)||a.summary||a.content||'').replace(/\s+/g,' ').trim()
 if(s.length<=206)return s
 let part=s.slice(0,205),end=part.lastIndexOf('. ')
 return end>85?part.slice(0,end+1):part.replace(/\s+\S*$/,'')+'…'
}
function interactions(a){
 const id=esc(a.id),p=progress[a.id]||{}
 return `<div class="reactions"><button data-like="${id}" aria-pressed="${!!p.like}" title="Curtir" aria-label="${p.like?'Descurtir':'Curtir'}">${icon('like')}</button>${saveButton(a)}<button data-share="${id}" title="Compartilhar" aria-label="Compartilhar">${icon('share')}</button><button data-rate="${id}" class="rate" aria-label="Avaliar artigo${p.rating?', sua nota '+p.rating+' de 5':''}">${icon('star')}${p.rating?'Minha nota '+p.rating+'/5':'Avaliar'}</button></div>`
}
function card(a,featured=false){
 const p=progress[a.id]||{},open=hasOpenRights(a),author=a.author&&a.author!==a.source?a.author+' · ':''
 return `<article class="${view==='library'?'library-card':featured?'featured':'article-row'}">
 <div class="story">${featured&&open?'<div class="print-art art-'+esc(a.category)+'" aria-hidden="true"></div>':''}
 <div class="kicker">${a.intro?'Introdução':a.paper?esc(a.topic||topics[a.category]):esc(topics[a.category]||a.category)} <span>· ${open?(a.minutes||1)+' min':'Prévia'}${a.paper&&a.publishedAt?' · '+date(a.publishedAt):''}${p.read?' · Lido':p.percent?' · '+Math.round(p.percent)+'%':''}</span></div>
 <button class="article-open" data-open="${esc(a.id)}"><h2>${esc(titleOf(a))}</h2></button>
 ${a.paper||a.intro?'':`<div class="article-byline">${esc(a.paper?a.university+' · '+a.source:a.editorial?'Análise Fólio · '+a.country+' · '+a.source:(a.country?a.country+' · ':'')+author+a.source)}${a.publishedAt?' · '+date(a.publishedAt):''}</div>`}
 <p class="summary">${esc(excerpt(a))}</p>${a.paper?paperDetails(a):''}</div>
 <div class="story-actions">${interactions(a)}<button class="primary start-reading" data-open="${esc(a.id)}">${!open?'Ver prévia':p.read?'Reler':p.started?'Continuar':'Ler artigo'} ${icon('arrow')}</button></div></article>`
}
function categoriesView(){
 return '<div class="categories-grid">'+[...subjects(),['open','Artigos completos'],['short','Até 5 minutos']].map(([k,label])=>{
 const n=data.articles.filter(a=>k==='mechanical'?a.category===k:k==='open'?hasOpenRights(a):k==='short'?a.minutes<=5&&hasOpenRights(a):a.category===k).length
 return `<button class="category-card" data-discover="${k}"><div class="print-art art-${k}" aria-hidden="true"></div><h2>${label}</h2><span>${n} ${n===1?'artigo':'artigos'}${k==='mechanical'?' científicos':''}</span></button>`
 }).join('')+'</div>'
}
function duration(minutes){
 return minutes<60?minutes+' min':Math.floor(minutes/60)+'h'+(minutes%60?String(minutes%60).padStart(2,'0'):'')
}
function notebook(){
 return Object.entries(progress).flatMap(([id,p])=>(p.notes||[]).map(note=>({...note,id}))).sort((a,b)=>b.time-a.time)
}
function profileCard(compact=false){
 const now=new Date(),daily=readingTime.daily,stats=realStats(),notes=notebook()
 const day=offset=>{const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()-offset,12);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
 let days=0,week=0
 for(let i=daily[day(0)]>=60?0:1;daily[day(i)]>=60;i++)days++
 for(let i=0;i<=(now.getDay()+6)%7;i++)week+=daily[day(i)]||0
 const minutes=Math.floor(week/60),goal=7*(prefs.dailyGoal||20),percent=Math.round(minutes*100/goal)
 const counts={},started=allArticles().filter(a=>progress[a.id]?.started)
 for(const a of started)counts[a.category]=(counts[a.category]||0)+1
 const top=Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,3)
 const name=user()||'Visitante',badge=stats.read>=30?'Leitor assíduo':stats.read>=5?'Leitor atento':'Explorador'
 return '<section class="reader-profile">'+(compact?'':'<h3>Seu perfil de leitura</h3>')+
 '<button class="profile-id" data-account><img src="./avatar.svg" alt=""><span><b>'+esc(name)+'</b><small>'+(days?days+(days===1?' dia de leitura':' dias seguidos'):user()?'Meu perfil':'Iniciar sessão')+'</small></span><em>'+badge+'</em></button>'+
 '<div class="profile-totals"><span><b>'+stats.read+'</b>Lidos</span><span><b>'+duration(stats.totalMinutes)+'</b>De leitura</span><button data-notebook><b>'+notes.length+'</b>Grifos</button></div>'+
 '<button class="weekly" data-nav="sources" title="Ajustar a meta diária"><span>Meta semanal <b>'+percent+'%</b></span><small>'+duration(minutes)+' de '+duration(goal)+'</small></button><progress aria-label="Meta semanal" max="100" value="'+Math.min(percent,100)+'"></progress>'+
 '<div class="profile-group"><h4>Categorias mais lidas</h4>'+
 (top.length?top.map(([key,count],i)=>{
 const value=Math.round(count*100/started.length)
 return '<button data-discover="'+esc(key)+'" class="topic-share"><span>'+(i+1)+'. '+esc(topics[key]||key)+' ('+value+'%)</span><i style="--slice:'+value+'%"></i><progress max="100" value="'+value+'" aria-label="'+esc(topics[key])+'"></progress></button>'
 }).join(''):'<p>Comece a ler para ver seus temas favoritos.</p>')+
 '</div><div class="profile-group"><h4>Suas últimas notas</h4>'+
 (notes.length?notes.slice(0,3).map(noteButton).join('')+'<button class="small-link" data-notebook>Ver todos os grifos '+icon('arrow')+'</button>':'<p>Selecione uma passagem no livro para grifar ou comentar.</p>')+'</div></section>'
}
function noteButton(n){
 return '<button class="note-link" data-note="'+n.time+'">'+icon('feed')+'<span>'+esc(n.note||n.quote)+'<small>'+esc(n.title)+'</small></span></button>'
}
function showNote(record){
 const {id,quote,note,time,title,pt,anchor}=record
 const d=modal(time?'Seu grifo':'Grifar e anotar','<p class="quote">'+esc(quote)+'</p><label>Nota pessoal<textarea maxlength="1500" rows="3" placeholder="O que você quer lembrar?">'+esc(note)+'</textarea></label><button class="primary" data-record>Salvar grifo</button>'+(time?'<button class="more" data-jump>Voltar ao trecho</button><button class="danger" data-remove>Apagar grifo</button>':''))
 const commit=remove=>{
   const list=(progress[id]?.notes||[]).filter(n=>n.time!==time)
   if(!remove)list.push({quote,title,pt,anchor,time:Date.now(),note:d.querySelector('textarea').value.trim()})
   const updated={...progress,[id]:{...progress[id],notes:list}}
   if(!persist('progress',updated))return
   progress=updated;d.close()
   if(active)paintHighlights()
   else render()
   toast(remove?'Grifo apagado.':'Grifo salvo.')
 }
 d.querySelector('[data-record]').onclick=()=>commit(false)
 if(time){
   d.querySelector('[data-remove]').onclick=()=>commit(true)
   d.querySelector('[data-jump]').onclick=async()=>{
    d.close()
    if(!find(id))return toast('Este artigo saiu da edição atual.')
    await openArticle(id,true,pt)
    if(active?.id!==id)return
    if(prefs.readingMode==='book'){
      const a=readingArticle(),pages=paginateBlocks([{type:'heading',text:a.title},...articleBlocks(a)],prefs.size,innerWidth<900,immersive)
      const i=pages.findIndex(p=>p.some(b=>b.text.includes(quote.slice(0,55))))
      mapBookFraction(i>=0?(i+.01)/pages.length:anchor)
      renderReader()
    }else requestAnimationFrame(()=>requestAnimationFrame(()=>{
      const node=[...document.querySelectorAll('.reader-body>*')].find(p=>p.textContent.includes(quote))
      if(node)node.scrollIntoView({block:'center'})
      else restoreScroll(anchor)
    }))
   }
 }
}
function paintHighlights(){
 if(!globalThis.CSS?.highlights||!window.Highlight)return
 const marks=new Highlight()
 for(const n of progress[active?.id]?.notes||[]){
   for(const el of document.querySelectorAll('.reader:not(.r4-probe) .reader-body>*')){
     const node=el.firstChild
     if(node?.nodeType!==3)continue
     const i=node.data.indexOf(n.quote)
     if(i<0)continue
     const range=new Range()
     range.setStart(node,i);range.setEnd(node,i+n.quote.length)
     marks.add(range)
   }
 }
 CSS.highlights.set('folio',marks)
}
document.addEventListener('selectionchange',()=>{
 const selection=getSelection(),text=selection?.toString().trim()
 document.querySelector('.save-mark')?.remove()
 if(!active||!text||selection.isCollapsed||$('dialog[open]'))return
 const range=selection.getRangeAt(0)
 const node=range.startContainer.parentElement?.closest('.reader-body')
 if(!node||!node.contains(range.endContainer))return
 const rect=range.getBoundingClientRect()
 const button=document.createElement('button')
 button.className='save-mark'
 button.textContent='Grifar e anotar'
 button.style.left=Math.max(8,Math.min(innerWidth-158,rect.left))+'px'
 button.style.top=Math.max(8,Math.min(innerHeight-55,rect.top>80?rect.top-54:rect.bottom+6))+'px'
 const record={id:active.id,title:titleOf(active),quote:text.slice(0,1500),note:'',pt:translated,anchor:currentFraction()}
 button.onpointerdown=e=>e.preventDefault()
 button.onclick=()=>{selection.removeAllRanges();button.remove();showNote(record)}
 document.body.append(button)
})
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(!b)return
 if(b.hasAttribute('data-profile')){
   const d=modal('Seu perfil de leitura',profileCard(true)+'<button class="more" data-account>'+esc(user()?'Conta e sincronização':'Entrar ou criar conta')+'</button>')
   d.classList.add('profile-popup')
   d.addEventListener('click',ev=>{if(ev.target.closest('.reader-profile button, [data-account]'))d.close()})
 }
 if(b.hasAttribute('data-notebook')){
   const list=notebook()
   const d=modal('Grifos e notas',list.map(noteButton).join('')||'<p>Selecione um trecho no livro e toque em Grifar e anotar.</p>')
   d.onclick=ev=>{if(ev.target.closest('[data-note]'))d.close()}
 }
 if(b.dataset.note){
   const n=notebook().find(x=>x.time===+b.dataset.note)
   if(n)showNote(n)
 }
})

function rail(){
 const st=realStats(),goal=prefs.dailyGoal||20
 const recent=allArticles().filter(a=>progress[a.id]?.started&&!progress[a.id]?.read).sort((a,b)=>String(progress[b.id].updatedAt).localeCompare(progress[a.id].updatedAt))
 return `<aside class="rail"><div class="rail-box">${profileCard()}</div>
 ${recent.length?'<div class="rail-box"><h3>Continue lendo</h3>'+recent.slice(0,3).map(a=>`<button class="continue" data-open="${esc(a.id)}">${esc(titleOf(a))}<small>${Math.round(progress[a.id].percent)}% lido</small></button>`).join('')+'</div>':''}
 <div class="rail-box"><h3>Na biblioteca</h3>${[['saved','Salvos',st.saved],['liked','Curtidos',Object.values(progress).filter(p=>p.like).length],['rated','Avaliados',Object.values(progress).filter(p=>p.rating).length],['read','Concluídos',st.read]].map(([k,t,n])=>`<button class="shelf" data-shelf="${k}">${t}<strong>${n}</strong></button>`).join('')}</div></aside>`
}
function render(){
 if(active||paperReading)return
 const restoreSearch=document.activeElement?.id==='search'?document.activeElement.selectionStart:null;const list=articles(), titles={library:'Biblioteca',saved:'Salvos',categories:'Explorar temas',sources:'Ajustes e fontes'}
 const filters=`<div class="toolbar"><div class="tabs" role="group" aria-label="Filtrar assunto">${[['all','Para você'],...subjects()].map(([k,label])=>`<button class="${category===k?'active':''}" data-category="${k}" aria-pressed="${category===k}">${label}</button>`).join('')}</div></div>`
 const fields=[...new Set(data.articles.filter(a=>a.category==='mechanical'&&a.topic).map(a=>a.topic))].sort((a,b)=>a.localeCompare(b,'pt-BR'))
 const selector=fields.length&&category==='mechanical'?'<select class="area-select" aria-label="Área de engenharia"><option value="">Todas as áreas</option>'+fields.map(t=>'<option '+(area===t?'selected':'')+'>'+esc(t)+'</option>').join('')+'</select>':''
 const regions=category==='mechanical'?'<div class="regions" role="group" aria-label="Região">'+[['all','Todos'],['br','Brasil'],['world','Mundo']].map(([k,v])=>'<button data-region="'+k+'" aria-pressed="'+(region===k)+'">'+v+'</button>').join('')+'</div>':''
 const resume=last&&find(last)
 const resumeStrip=resume&&progress[last]?.started&&!progress[last].read&&view==='feed'&&!query&&(category==='all'||category===resume.category)?'<button class="resume-strip" data-open="'+esc(last)+'">'+icon('book')+'<span>Continuar lendo<b>'+esc(titleOf(resume))+'</b></span>'+icon('arrow')+'</button>':''
 const feed=resumeStrip+(['mechanical','cinema'].includes(category)?'<div class="daily-line"><b>'+(collectionFilter==='intro'?list.length+' '+(list.length===1?'introdução':'introduções'):list.filter(a=>a.paper).length+' artigos científicos')+'</b><span>'+(data.updatedAt?'Acervo de '+date(data.updatedAt):'Atualizando acervo…')+'</span><button data-install>Instalar no celular</button></div>':'')+'<div class="paper-filters">'+regions+selector+'</div>'+`<div class="list-heading"><select id="collection" aria-label="Tipo de leitura">${[['all','Todos os artigos'],...(['all','mechanical'].includes(category)&&(category==='all'||region==='all')?[['intro','Introduções']]:[]),...(['all','mechanical','cinema'].includes(category)?[['papers','Artigos científicos']]:[]),['open','Textos completos'],['short','Até 5 minutos']].map(([k,label])=>`<option value="${k}" ${collectionFilter===k?'selected':''}>${label}</option>`).join('')}</select>
 <select id="sort" aria-label="Ordenar leituras">${[...(category==='cinema'?[[sort==='recent'?'recent':'selected','Mais recentes']]:[['selected','Seleção Fólio'],['recent','Mais recentes']]),['rating','Minhas notas']].map(([k,label])=>`<option value="${k}" ${sort===k?'selected':''}>${label}</option>`).join('')}</select></div>`+
 (list.length?list.slice(0,limit).map((a,i)=>card(a,false)).join('')+(list.length>limit?'<button class="more" data-action="more">Mais artigos</button>':''):busy?'<div class="loading" role="status">Buscando leituras…</div>':'<div class="empty"><h2>Nenhum artigo encontrado</h2><button class="primary" data-action="clear">Limpar filtros</button></div>')
 $('#app').innerHTML=`<div class="layout"><aside class="sidebar"><div class="brand"><img width="38" height="42" src="./icon.svg" alt="">Fólio</div>
 <nav class="nav" aria-label="Navegação principal">${nav()}</nav>
 <div class="sidebar-bottom"><button data-account class="account">${icon('person')}${esc(user()||'Entrar ou criar conta')}</button></div></aside>
 <main class="main"><header class="topline">${view==='sources'||view==='categories'?'':`<label class="search">${icon('search')}<input type="search" id="search" aria-label="Buscar artigos" placeholder="Buscar artigos, autores ou temas" value="${esc(query)}"></label>`}
 <div class="top-actions"><button class="theme-label" data-action="theme" aria-label="Alternar tema">${icon('sun')}${prefs.theme==='dark'?'Tema claro':'Tema escuro'}</button><button class="icon-btn" data-action="refresh" aria-label="Atualizar feed" ${busy?'disabled':''}>${icon('refresh')}</button><button class="icon-btn mobile-account" data-profile aria-label="Seu perfil de leitura">${icon('person')}</button></div></header>
 ${view==='feed'?'<h1 class="sr">Artigos</h1>':'<section class="intro"><h1>'+titles[view]+'</h1></section>'}
 ${view==='sources'?sourcesView():view==='categories'?categoriesView():view==='library'?libraryView():(view==='feed'?filters:'')+'<div class="feed-grid"><section class="feed">'+feed+'</section>'+rail()+'</div>'}
 ${error?'<div class="notice" role="status">'+esc(error)+'</div>':''}</main></div>
 <nav class="mobile-nav" aria-label="Navegação móvel">${nav(false)}${navButton('categories','spark','Temas')}${navButton('sources','settings','Ajustes')}</nav>`
 if(restoreSearch!=null&&$('#search')){$('#search').focus({preventScroll:true});$('#search').setSelectionRange(restoreSearch,restoreSearch)}const tab=$('.toolbar .active');if(tab)tab.parentElement.scrollLeft=Math.max(0,tab.offsetLeft-tab.parentElement.offsetLeft-70)
}

function todayKey(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function realStats(){const states=Object.values(progress);return {saved:Object.keys(library).length,read:states.filter(p=>p.read).length,reading:states.filter(p=>p.percent>0&&!p.read).length,minutes:Math.floor((readingTime.daily[todayKey()]||0)/60),totalMinutes:Math.floor(readingTime.totalSeconds/60)}}
function statsHTML(){const st=realStats();return '<div class="reading-stats"><div class="stat"><strong>'+st.read+'</strong><span>Lidos</span></div><div class="stat"><strong>'+st.saved+'</strong><span>Salvos</span></div><div class="stat"><strong>'+st.totalMinutes+' min</strong><span>De leitura</span></div></div>'}
function libraryView(){const list=articles();return statsHTML()+'<div class="library-tabs" role="group" aria-label="Filtrar biblioteca">'+[['all','Todas'],['reading','Lendo agora'],['saved','Salvos'],['liked','Curtidos'],['rated','Avaliados'],['read','Lidos']].map(([key,label])=>'<button data-library-tab="'+key+'" class="'+(libraryTab===key?'active':'')+'" aria-pressed="'+(libraryTab===key)+'">'+label+'</button>').join('')+'</div>'+(list.length?'<div class="library-grid">'+list.map(a=>card(a)).join('')+'</div>':'<div class="empty"><h2>Nenhum artigo nesta seleção</h2><p>Suas leituras, notas e curtidas ficam na biblioteca.</p><button class="primary" data-nav="feed">Explorar artigos</button></div>')}
function sourcesView(){return accountSettings()+`<div class="notice">Artigos completos têm prioridade. Suas notas e curtidas ajustam os temas recomendados. Prévias levam à publicação original.</div>${data.sources.map(s=>`<div class="source-status"><strong>${esc(s.name)} · ${s.status==='ok'?'Conectado':s.status==='catalog'?'Acervo aberto':s.status==='cached'?'Usando cache':'Indisponível'}</strong><span>${s.count||0} artigos · ${esc(topics[s.category]||'Vários temas')}</span><br><a href="${safeLink(s.url)}" target="_blank" rel="noopener noreferrer">Visitar fonte ↗</a></div>`).join('')}<p>Fontes institucionais podem incluir anúncios e perspectivas comerciais. Textos externos são tratados como dados.</p><div class="notice"><strong>Tradução e privacidade</strong><p>No Android, traduções automáticas usam Google Translate via ML Kit no dispositivo, após baixar o modelo. O SDK pode enviar dados técnicos de diagnóstico e uso ao Google; o texto é traduzido localmente. Traduções podem conter erros: consulte o original.</p><a href="https://developers.google.com/ml-kit/android-data-disclosure" target="_blank" rel="noopener noreferrer">Dados do SDK</a> · <a href="https://cloud.google.com/translate" target="_blank" rel="noopener noreferrer">Google Translate / Cloud Translation</a></div><label class="goal-setting" for="daily-goal">Meta diária de leitura (minutos)<input id="daily-goal" type="number" min="1" max="180" value="${prefs.dailyGoal||20}"></label><button class="primary" data-action="export">Exportar biblioteca</button>`}
function find(id){return library[id]||history[id]||data.articles.find(a=>a.id===id)}
function paperDetails(a){
 const suffix=a.translatedPages?'Tradução automática e original em páginas alternadas':a.localized?'Tradução por IA · original em inglês':'Original em português'
 return '<div class="paper-brief"><details><summary>Detalhes</summary><div><b>'+esc(a.source)+'</b> · '+a.pages+' páginas<p>'+esc(a.author)+'</p><p>'+esc(a.university)+'</p><a target="_blank" rel="noopener noreferrer" href="'+safeLink(a.url)+'">DOI '+esc(a.doi)+' ↗</a><p>'+suffix+' · <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a></p></div></details><button data-pdf="'+esc(a.id)+'" aria-label="Baixar PDF em português"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/></svg> PDF</button></div>'
}
function paperViewer(a,fromText=false){
 const id=a.id, start=scrollY
 if(!fromText){
  history[id]=a;persist('history',history);paperReading=a
 }
 readPaper(a,{
  pt:fromText?translated:prefs.autoTranslate,page:progress[id]?.paperPage||1,
  onPage(n){
   const p=progress[id]||{}
   progress[id]={...p,paperPage:n}
   persist('progress',progress)
  },
  onDone(){paperReading=null;if(!fromText){render();window.scrollTo(0,start)}},
  onText(pt){if(!fromText)openArticle(id,true,pt);else if(translated!==!!(pt&&a.localized)){const fraction=currentFraction();translated=pt&&!!a.localized;mapBookFraction(fraction);renderReader();if(prefs.readingMode==='scroll')restoreScroll(fraction)}}
 })
}
let opening=0
async function openArticle(id,textMode=false,pt=prefs.autoTranslate){$('#toast').style.display='none';
 const a=find(id);if(!a)return;
 const request=++opening
 if(a.daily&&!a.loaded){
   const timer=setTimeout(()=>toast('Preparando a leitura…'),350)
   try{await loadText(a)}
   catch{
     if(request!==opening)return
     if(!textMode)return paperViewer(a)
     toast('Conecte-se para abrir o texto pela primeira vez.');return
   }finally{clearTimeout(timer);if(request===opening&&!textMode)$('#toast').style.display='none'}
   if(request!==opening)return
 }
 history[id]=a;persist('history',history);progress[id]={...progress[id],started:true,updatedAt:new Date().toISOString()};persist('progress',progress);scrollBefore=window.scrollY;active=a;translationGeneration++;last=id;persist('last',last);settings=false;translationError='';translationBusy=false;
 translated=canTranslate(a)&&pt&&Boolean(a.localized||translations[a.id]);
 stableFraction=progress[id]?.anchorFraction??(progress[id]?.percent||0)/100;resumePoint(id,stableFraction);renderReader();
 if(prefs.readingMode==='scroll'&&stableFraction>0)restoreScroll(stableFraction);else window.scrollTo(0,0);
 if(pt&&canTranslate(a)&&!translated)ensureTranslation(false);
}
function readingArticle(){
 const t=canTranslate(active)&&translated&&(active.localized||translations[active.id]);return t?{...active,title:t.title||active.title,content:t.content,blocks:t.blocks,language:'PT',translationProvenance:t.provenance||'Tradução automática no dispositivo',translationProvider:t.provider}:active;
}
function blockHTML(block){const text=esc(block.text);return block.type==='code'?'<pre><code>'+text+'</code></pre>':block.type==='heading'?'<h2>'+text+'</h2>':block.type==='list'?'<p class="reader-list">• '+text+'</p>':'<p>'+text+'</p>'}
function articleBlocks(a){return a.blocks?.length?a.blocks:(a.content||'Abra o artigo original para continuar a leitura.').split(/\n\s*\n/).map(text=>({type:'paragraph',text}))}
// A word offset survives repagination on a narrower screen or with another font.
function wordsOn(page){
 return page.reduce((n,b)=>n+(b.text.match(/\S+/g)||[]).length,0)
}
function resumePoint(id,fraction){
 mapBookFraction(fraction)
 const saved=progress[id]
 if(!saved?.cursor||prefs.readingMode!=='book'||saved.cursor.pt!==translated)return
 const a=readingArticle(),pages=paginateBlocks([{type:'heading',text:a.title},...articleBlocks(a)],prefs.size,innerWidth<900,immersive)
 let start=0
 for(let i=0;i<pages.length;i++){
   start+=wordsOn(pages[i])
   if(start>saved.cursor.word){pageIndex=i;break}
 }
}
function renderReader(){
 const a=readingArticle(),open=hasOpenRights(active),book=prefs.readingMode==='book';
 const blocks=articleBlocks(a),pages=paginateBlocks([{type:'heading',text:a.title},...blocks],prefs.size,innerWidth<900,immersive),spread=innerWidth>=900?2:1;
 lastPageCount=pages.length;pageIndex=Math.max(0,Math.min(pageIndex,pages.length-1));if(spread===2)pageIndex-=pageIndex%2;
 const content=book?'<main class="book-stage"><div class="book-pages">'+pages.slice(pageIndex,pageIndex+spread).map((page,i)=>'<article class="book-sheet"><div class="book-running-head">'+esc(active.source)+' · '+(translated?'PORTUGUÊS':'ORIGINAL')+'</div><div class="reader-body">'+page.map(blockHTML).join('')+'</div><div class="book-page-number">'+(pageIndex+i+1)+'</div></article>').join('')+'</div><nav class="book-nav" aria-label="Paginação"><button data-action="previous-page" '+(pageIndex===0?'disabled':'')+'>'+icon('back')+' Anterior</button><span>Páginas '+(pageIndex+1)+(spread===2&&pageIndex+1<pages.length?'–'+Math.min(pageIndex+spread,pages.length):'')+' de '+pages.length+'</span><button data-action="next-page" '+(pageIndex+spread>=pages.length?'disabled':'')+'>Próxima '+icon('arrow')+'</button></nav></main>':'<main class="reader-content"><span class="eyebrow">'+esc(a.source)+'</span><h1>'+esc(a.title)+'</h1>'+meta(a)+'<article class="reader-body">'+blocks.map(blockHTML).join('')+'</article></main>';
 $('#app').innerHTML='<div class="reader '+(book?'book-mode':'')+(immersive?' is-immersive':'')+'" data-paper="'+prefs.paper+'"><div class="progress-line" id="progress-line"></div><header class="reader-bar"><div><button class="back" data-action="back" aria-label="Voltar">'+icon('back')+'<span>Voltar</span></button></div><span class="reader-source">'+esc(active.source)+' · Fólio</span><div>'+saveButton(active)+'<button class="icon-btn fullscreen-toggle" data-action="fullscreen" aria-label="Ler em tela cheia" aria-pressed="'+immersive+'">'+icon('fullscreen')+'</button><button class="reader-translate" data-action="translate" '+(!canTranslate(active)||translationBusy?'disabled':'')+' aria-label="'+(translated?'Mostrar original':'Traduzir para português')+'">'+(translationBusy?'Traduzindo…':translated?'Original':'PT-BR')+'</button><button class="aa" data-action="settings" aria-label="Ajustes de leitura" aria-expanded="'+settings+'">Aa</button><button class="icon-btn" data-action="export-article" aria-label="Exportar artigo" '+(!open?'disabled':'')+'>'+icon('external')+'</button></div></header><div class="reader-mode-switch" role="group" aria-label="Modo de leitura"><button data-reader-mode="book" aria-pressed="'+book+'">Livro</button><button data-reader-mode="scroll" aria-pressed="'+!book+'">Rolagem</button></div><div class="reader-context"><span>'+'<a target="_blank" rel="noopener noreferrer" href="'+safeLink(active.url)+'">'+esc(active.author||active.source)+' ↗</a>'+'</span><span>'+(translated?esc(a.translationProvenance||'Versão em português'):open?esc(active.source):'Prévia')+'</span></div>'+(translationError?'<div class="notice translation-notice" role="status">'+esc(translationError)+'</div>':'')+(translated&&a.translationProvider==='google'?'<div class="translation-branding"><a href="https://translate.google.com" target="_blank" rel="noopener noreferrer"><img src="./google-translate.png" alt="Powered by Google Translate"></a><span>Tradução automática no aparelho. Pode conter imprecisões.</span></div>':'')+content+'<section class="reader-attribution">'+interactions(active)+'<p>'+esc(open?attribution(active,translated):active.contentNotice)+'</p><a href="'+safeLink(active.url)+'" target="_blank" rel="noopener noreferrer">Consultar fonte ↗</a>'+(open&&active.licenseUrl?' <a href="'+safeLink(active.licenseUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(active.license)+'</a>':'')+'<button data-action="read">'+(progress[active.id]?.read?'✓ Marcado como lido':'Marcar como lido')+'</button></section><div class="reader-progress"><span>'+esc(a.source)+'</span><span id="percent"></span></div></div>';
 if(active.paper&&!immersive){const button=document.createElement('button');button.textContent='PDF';button.dataset.paperView='1';button.title='Abrir páginas completas com figuras, equações e tabelas';$('.reader-mode-switch').append(button)}
 if(!canTranslate(active)||/^pt/i.test(active.language))$('.reader-translate')?.remove();if(!open)$('[data-action="export-article"]')?.remove();if(immersive){const controls=document.createElement('div');controls.className='immersive-controls';controls.innerHTML='<button class="fullscreen-toggle" data-action="fullscreen" aria-label="Sair da tela cheia">'+icon('fullscreen')+'</button><button class="aa" data-action="settings" aria-label="Ajustes de leitura" aria-expanded="'+settings+'">Aa</button><button data-reader-mode="'+(book?'scroll':'book')+'" aria-label="'+(book?'Usar rolagem contínua':'Usar páginas')+'">'+icon(book?'feed':'book')+'</button></div>';$('.reader').append(controls)}
 queueMicrotask(paintHighlights);if(settings)showSettings();if(book){
 const old=progress[active.id]
 const cursor=old?.cursor&&old.cursor.pt===translated&&old.anchorFraction===stableFraction?old.cursor:{pt:translated,word:pages.slice(0,pageIndex).reduce((sum,page)=>sum+wordsOn(page),0)}
 const percent=(pageIndex+Math.min(spread,pages.length-pageIndex))/pages.length*100;setProgress(percent);progress[active.id]={...progress[active.id],percent,pageIndex,cursor,anchorFraction:stableFraction,started:true,updatedAt:new Date().toISOString()};persist('progress',progress); }else updateProgress(false);
}
function setProgress(percent){$('#percent')&&($('#percent').textContent=Math.round(percent)+'%');$('#progress-line')&&($('#progress-line').style.width=percent+'%')}
async function ensureTranslation(userGesture=true){
 if(!active||!canTranslate(active)||translationBusy||String(active.language).toLowerCase().startsWith('pt'))return;
 if(translated&&userGesture){translated=false;stableFraction=0;pageIndex=0;renderReader();return}
 if(active.localized||translations[active.id]){translated=true;stableFraction=0;pageIndex=0;renderReader();return}
 if(!isAndroid()&&!('Translator'in window)){if(userGesture){translationError='Este navegador não oferece tradução local. Use o APK Android ou uma leitura com versão em português da fonte.';renderReader()}return}
 const article=active,generation=translationGeneration;translationBusy=true;translationError='';renderReader();
 try{const text=await translateText(translationInput(article),article.language?.toLowerCase().slice(0,2)||'en','pt');const t={...restoreTranslation(text,article),provenance:isAndroid()?'Tradução automática por Google Translate (ML Kit, no dispositivo)':'Tradução automática no dispositivo · confira o original',provider:isAndroid()?'google':'browser'};if(generation!==translationGeneration)return;translations[article.id]=t;persist('translations',translations);if(active?.id===article.id&&generation===translationGeneration&&(prefs.autoTranslate||userGesture)){translated=true;mapBookFraction(stableFraction)}}
 catch(e){if(generation===translationGeneration&&active?.id===article.id)translationError=e.message||'Não foi possível traduzir agora. O original continua disponível.'}
 finally{if(generation===translationGeneration){translationBusy=false;if(active?.id===article.id){const f=currentFraction();renderReader();if(f&&prefs.readingMode==='scroll')restoreScroll(f)}}}
}
// Render first, then turn the old sheet over the new one. Navigation never waits on a timer.
function animateLeaf(previous,direction){
 if(prefs.pageMotion===false||matchMedia('(prefers-reduced-motion: reduce)').matches||!Element.prototype.animate)return
 queueMicrotask(()=>{
  const spread=document.querySelector('#app .reader .book-pages')
  if(!spread)return
  const current=[...spread.children]
  const double=current.length===2, forward=direction>0
  const from=double&&forward?1:0, to=double?1-from:0
  if(!previous[from]||!current[to])return
  const duration=double?170:255
  function oldAt(i){
    const before=previous[i],target=current[i]
    before.inert=true
    before.setAttribute('aria-hidden','true')
    before.classList.add('turn-copy')
    Object.assign(before.style,{position:'absolute',top:target.offsetTop+'px',left:target.offsetLeft+'px',width:target.offsetWidth+'px',height:target.offsetHeight+'px',pointerEvents:'none',zIndex:3})
    spread.append(before)
    return before
  }
  const leaf=oldAt(from),under=double?oldAt(to):null
  const clean=()=>{leaf.remove();under?.remove()}
  function fold(el,angle,origin,enter){
   const flat={transformOrigin:origin+' center',transform:'perspective(1800px) rotateY(0deg)',filter:'brightness(1)'}
   const edge={transformOrigin:origin+' center',transform:'perspective(1800px) rotateY('+angle+'deg)',filter:'brightness(.85)',boxShadow:'0 5px 20px #170c0544'}
   return el.animate(enter?[edge,flat]:[flat,edge],{
    duration,delay:enter&&double?duration:0,fill:enter?'none':'forwards',
    easing:enter?'cubic-bezier(.18,.52,.43,1)':double?'cubic-bezier(.42,0,.78,.52)':'cubic-bezier(.25,.1,.25,1)'
   })
  }
  if(double||forward)fold(leaf,forward?-89:89,forward?'left':'right',false).finished.then(clean,clean)
  if(double||!forward){
    const incoming=current[to]
    if(!double)incoming.classList.add('turn-return')
    const arrival=fold(incoming,double&&forward?89:-89,double&&forward?'right':'left',true)
    if(!double)arrival.finished.then(()=>{clean();incoming.classList.remove('turn-return')},clean)
  }
 })
}

function turnPage(direction){if((direction<0&&pageIndex===0)||(direction>0&&pageIndex+(innerWidth>=900?2:1)>=lastPageCount))return;if(!active||prefs.readingMode!=='book')return;const a=readingArticle(),pages=paginateBlocks([{type:'heading',text:a.title},...articleBlocks(a)],prefs.size,innerWidth<900,immersive),spread=innerWidth>=900?2:1;const previous=[...document.querySelectorAll('#app .book-pages>.book-sheet:not(.turn-copy)')];pageIndex=Math.max(0,Math.min(pages.length-1,pageIndex+direction*spread));stableFraction=pageIndex/pages.length;progress[active.id]={...progress[active.id],pageIndex,cursor:null,anchorFraction:stableFraction,percent:Math.min(100,(pageIndex+spread)/pages.length*100),updatedAt:new Date().toISOString()};persist('progress',progress);renderReader();animateLeaf(previous,direction);window.scrollTo(0,0)}
function openExport(){if(!active||!hasOpenRights(active))return toast('Exportação disponível para leituras com licença verificada.');let panel=$('.export-panel');if(panel){panel.remove();return}panel=document.createElement('aside');panel.className='settings export-panel';panel.setAttribute('aria-label','Exportar leitura');panel.innerHTML='<button class="icon-btn close" data-action="close-export" aria-label="Fechar exportação">'+icon('close')+'</button><h2>Exportar artigo</h2><p>O arquivo inclui autoria, fonte e créditos aplicáveis.</p><button class="primary" data-action="pdf">Salvar em PDF</button><button class="more" data-action="markdown">Exportar Markdown</button>';$('#app').append(panel)}
function readingBlocks(text,pt){
 const parts=text.split(/\n\s*\n/).map(x=>x.trim()).filter(Boolean)
 const start=parts.slice(0,32).findIndex(x=>/^(abstract|resumo)\s*[:.—-]?$/i.test(x))
 return parts.slice(Math.max(start,0)).map(x=>{
   if(/^(abstract|resumo)\s*[:.—-]?$/i.test(x))return {type:'heading',text:pt||/^resumo/i.test(x)?'Resumo':'Abstract'}
   const heading=x.length<100&&/^(?:\d+(?:\.\d+)*[.)]\s+[A-ZÀ-Ú]|references$|referências(?: bibliográficas)?$|conclusões$|introdução$)/i.test(x)
   return {type:heading?'heading':'paragraph',text:x}
 })
}
async function loadText(a){
 const r=await fetch('./papers/'+a.paper+'.json')
 if(!r.ok)throw Error()
 const body=await r.json()
 a.content=body.content
 a.blocks=readingBlocks(body.content,false)
 if(a.localized){a.localized.content=body.translated;a.localized.blocks=readingBlocks(body.translated,true)}
 a.loaded=true
}
async function exportArticle(format,original=active,a=readingArticle(),translatedNow=translated){
 if(original.daily&&!original.loaded){
  try{await loadText(original);a=translatedNow&&original.localized?{...original,...original.localized}:original}catch{toast('Texto indisponível offline.');return}
 }
 if(!original||!hasOpenRights(original))return;
 if(format==='pdf'&&original.paper){try{await downloadPaper(original,translatedNow);if(isAndroid())toast('PDF salvo.')}catch(e){toast(e.message)}$('.export-panel')?.remove();return}
 const credit=attribution(original,translatedNow)+(translatedNow?' '+(a.translationProvenance||''):'');let html='<h1>'+esc(a.title)+'</h1><p>'+esc(credit)+'</p>'+articleBlocks(a).map(blockHTML).join('');
 let markdown='# '+a.title+'\n\n'+credit+'\n\n'+articleBlocks(a).map(b=>b.type==='heading'?'## '+b.text:b.type==='code'?'```\n'+b.text+'\n```':b.type==='list'?'- '+b.text:b.text).join('\n\n');
 try{if(original.source.startsWith('Google')||original.source==='web.dev'){const code=(original.blocks||[]).some(b=>b.type==='code');if(code){const response=await fetch('./apache-2.0.txt');if(!response.ok)throw Error('Licença dos exemplos indisponível; tente novamente.');const license=await response.text();html+='<h2>Licença dos exemplos de código</h2><pre>'+esc(license)+'</pre>';markdown+='\n\n## Licença dos exemplos de código\n\n'+license;}}if(format==='share'){await shareText(a,markdown)}else if(isAndroid()){await nativeCall('exportArticle',[a.title,format==='pdf'?html:markdown,format]);toast('Arquivo salvo.');}
 else if(format==='md'){downloadText('folio-leitura.md',markdown,'text/markdown;charset=utf-8');toast('Leitura exportada em Markdown.');}
 else {const old=$('#print-document');old?.remove();const doc=document.createElement('section');doc.id='print-document';doc.innerHTML=html;document.body.append(doc);window.print();}}
 catch(e){toast(e.message||'Não foi possível exportar.')}$('.export-panel')?.remove();
}
function showSettings(){document.querySelectorAll('.aa').forEach(b=>b.setAttribute('aria-expanded',String(settings)));const old=$('.settings');if(old)old.remove();if(!settings)return;const panel=document.createElement('aside');panel.className='settings';panel.setAttribute('aria-label','Ajustes de leitura');panel.innerHTML=`<button class="icon-btn close" data-action="settings" aria-label="Fechar ajustes">${icon('close')}</button><h2>Ajustes de leitura</h2><label for="font-size">Tamanho da fonte · <span id="font-size-value">${prefs.size}</span> px</label><input id="font-size" type="range" min="16" max="28" value="${prefs.size}"><label for="font-family">Tipografia</label><select id="font-family"><option value="serif" ${prefs.font==='serif'?'selected':''}>Serifada · Livro</option><option value="sans" ${prefs.font==='sans'?'selected':''}>Sem serifa · Essencial</option></select><label for="reading-mode">Modo de leitura</label><select id="reading-mode"><option value="book" ${prefs.readingMode==='book'?'selected':''}>Livro · páginas</option><option value="scroll" ${prefs.readingMode==='scroll'?'selected':''}>Rolagem contínua</option></select><label class="turn-option"><input id="page-motion" type="checkbox" ${prefs.pageMotion!==false?'checked':''}> Animar virada de página</label><label><input id="auto-translate" type="checkbox" ${prefs.autoTranslate?'checked':''}> Traduzir automaticamente para português</label><label>Cor do papel</label><div class="tabs">${[['light','Claro'],['sepia','Papel'],['dark','Escuro']].map(([k,n])=>`<button data-paper="${k}" class="${prefs.paper===k?'active':''}" aria-pressed="${prefs.paper===k}">${n}</button>`).join('')}</div><p>Em artigos científicos, use PDF para consultar figuras, tabelas e equações na íntegra. A tradução local pode exigir um download no primeiro uso.</p>`;$('#app').append(panel)}
function save(id){const a=find(id);if(!a)return;if(library[id]){const next={...library};delete next[id];if(persist('library',next)){library=next;toast('Artigo removido dos salvos.')}}else{const next={...library,[id]:a};if(persist('library',next)){library=next;toast('Artigo salvo.')}}if(active){document.querySelectorAll('[data-save]').forEach(b=>{b.classList.toggle('saved',Boolean(library[id]));b.setAttribute('aria-pressed',Boolean(library[id]));b.setAttribute('aria-label',library[id]?'Remover dos salvos':'Salvar artigo')})}else render()}
let bundled=[],installPrompt
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e})
document.addEventListener('click',async e=>{
 if(!e.target.closest('[data-install]'))return
 if(installPrompt){await installPrompt.prompt();installPrompt=null}
 else toast(/iPad|iPhone/.test(navigator.userAgent)?'No Safari, toque em Compartilhar e em Adicionar à Tela de Início.':'No menu do Chrome ou Edge, escolha Instalar aplicativo ou Adicionar à tela inicial.')
})
async function refresh(force=false){
 if(busy||active||paperReading)return
 busy=true;error=''
 try{
  const response=await fetch('./daily.json',{cache:'no-cache'})
  if(!response.ok)throw Error()
  const next=await response.json()
  if(!Array.isArray(next.articles))throw Error()
  const fresh=next.articles.map(a=>({...a,content:a.summary}))
  catalog.articles=[...fresh,...bundled]
  data={articles:catalog.articles.map(enforcePolicy),sources:catalog.sources,updatedAt:next.updatedAt}
  library=hydrate(library);history=hydrate(history)
  if(force)toast(navigator.onLine?'Acervo atualizado.':'Sem conexão. Usando a última edição salva.')
 }catch{error='Não foi possível verificar novas edições. A última coleção continua disponível.'}
 finally{busy=false;render()}
}
let progressTimer;
function updateProgress(write=true){if(!active||$('.paper-view')||prefs.readingMode==='book')return;const percent=currentFraction()*100;stableFraction=percent/100;$('#percent')&&( $('#percent').textContent=Math.round(percent)+'%');$('#progress-line')&&($('#progress-line').style.width=percent+'%');if(write){progress[active.id]={...progress[active.id],percent,cursor:null,anchorFraction:stableFraction,started:true,updatedAt:new Date().toISOString()};clearTimeout(progressTimer);progressTimer=setTimeout(()=>persist('progress',progress),220)}}
function back(){clearTimeout(progressTimer);document.querySelector('.save-mark')?.remove();persist('progress',progress);persist('reading-time',readingTime);if(connected())sync();if(immersive)exitFullscreenPlatform();immersive=false;translationGeneration++;active=null;settings=false;render();requestAnimationFrame(()=>window.scrollTo(0,scrollBefore))}
function exportData(){const references=items=>Object.fromEntries(Object.entries(items).map(([id,a])=>[id,{title:a.title,url:a.url,author:a.author,source:a.source}]));const json=JSON.stringify({version:4,library:references(library),history:references(history),progress,prefs,readingTime},null,2);if(isAndroid()){nativeCall('exportArticle',['Folio biblioteca',json,'json']).then(()=>toast('Biblioteca exportada.')).catch(e=>toast(e.message));return}const blob=new Blob([json],{type:'application/json'});const u=URL.createObjectURL(blob);const a=document.createElement('a');a.href=u;a.download='folio-biblioteca.json';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000);toast('Biblioteca exportada como JSON.')}
document.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.paperView&&active?.paper)return paperViewer(active,true);if(b.dataset.pdf){const article=find(b.dataset.pdf);if(article?.paper)downloadPaper(article,true).then(()=>{if(isAndroid())toast('PDF salvo.')}).catch(e=>toast(e.message));return}if(b.dataset.region){region=b.dataset.region;if(collectionFilter==='intro')collectionFilter='all';area='';limit=15;render();return}if(b.dataset.nav||b.dataset.category||b.dataset.discover||b.dataset.action==='clear'){region='all';area=''}if(b.dataset.save)return save(b.dataset.save);if(b.dataset.open)return openArticle(b.dataset.open);if(b.dataset.libraryTab||b.dataset.shelf){view='library';query='';category='all';collectionFilter='all';libraryTab=b.dataset.libraryTab||b.dataset.shelf;render();return}if(b.dataset.collection){collectionFilter=collectionFilter===b.dataset.collection?'all':b.dataset.collection;render();return}if(b.dataset.discover){region='all';limit=15;view='feed';category=Object.keys(topics).includes(b.dataset.discover)?b.dataset.discover:'all';area='';region='all';collectionFilter=category==='cinema'?'papers':['open','short'].includes(b.dataset.discover)?b.dataset.discover:'all';query='';render();window.scrollTo(0,0);return}if(b.dataset.uiTheme){setTheme(b.dataset.uiTheme);persist('prefs',prefs);applyPrefs();render();return}if(b.dataset.readerMode)return setReadingMode(b.dataset.readerMode);if(b.dataset.nav){$('#toast').style.display='none';collectionFilter='all';libraryTab='all';view=b.dataset.nav;query='';category='all';limit=15;render();window.scrollTo(0,0);return}if(b.dataset.category){category=b.dataset.category;query='';area='';region='all';collectionFilter=category==='cinema'?'papers':'all';limit=15;render();return}if(b.dataset.paper){prefs.paper=b.dataset.paper;prefs.theme=prefs.paper==='dark'?'dark':'light';applyPrefs();persist('prefs',prefs);$('.reader').dataset.paper=prefs.paper;showSettings();return}switch(b.dataset.action){case'fullscreen':setImmersive(!immersive);break;case'translate':ensureTranslation(true);break;case'previous-page':turnPage(-1);break;case'next-page':turnPage(1);break;case'export-article':openExport();break;case'close-export':$('.export-panel')?.remove();break;case'pdf':exportArticle('pdf');break;case'markdown':exportArticle('md');break;case'refresh':refresh(true);break;case'theme':setTheme(prefs.theme==='dark'?'light':'dark');persist('prefs',prefs);applyPrefs();render();break;case'more':limit+=15;{const y=scrollY;render();window.scrollTo(0,y)}break;case'back':back();break;case'settings':settings=!settings;showSettings();break;case'read':history[active.id]=active;persist('history',history);progress[active.id]={...progress[active.id],read:!progress[active.id]?.read};persist('progress',progress);b.textContent=progress[active.id].read?'✓ Marcado como lido':'Marcar como lido';break;case'clear':query='';category='all';collectionFilter='all';render();break;case'feed':view='feed';render();break;case'export':exportData();break}});
document.addEventListener('input',e=>{if(e.target.id==='search'){const start=e.target.selectionStart;query=e.target.value;render();$('#search').focus();$('#search').setSelectionRange(start,start)}if(e.target.id==='font-size'){prefs.size=Number(e.target.value);applyPrefs();$('#font-size-value').textContent=prefs.size;persist('prefs',prefs)}});
document.addEventListener('change',e=>{if(e.target.matches('.area-select')){area=e.target.value;limit=15;render();return}if(e.target.id==='daily-goal'){prefs.dailyGoal=Math.max(1,Math.min(180,Number(e.target.value)||20));persist('prefs',prefs);render()}if(e.target.id==='font-size'&&active&&prefs.readingMode==='book'){mapBookFraction(stableFraction);renderReader();$('#font-size')?.focus()}if(e.target.id==='collection'){collectionFilter=e.target.value;limit=15;render()}if(e.target.id==='sort'){sort=e.target.value;render()}if(e.target.id==='font-family'){prefs.font=e.target.value;persist('prefs',prefs);applyPrefs()}if(e.target.id==='reading-mode'){setReadingMode(e.target.value)}if(e.target.id==='page-motion'){prefs.pageMotion=e.target.checked;persist('prefs',prefs)}if(e.target.id==='auto-translate'){prefs.autoTranslate=e.target.checked;persist('prefs',prefs);if(prefs.autoTranslate){settings=false;ensureTranslation(false)}else{translated=false;renderReader()}}});
document.addEventListener('keydown',e=>{if(e.defaultPrevented||$('dialog[open]'))return;if(active&&!settings&&e.key==='ArrowRight'&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();turnPage(1)}if(active&&!settings&&e.key==='ArrowLeft'&&!/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)){e.preventDefault();turnPage(-1)}if(e.key==='Escape'){if($('.export-panel')){$('.export-panel').remove();return}if(immersive){setImmersive(false);return}if(settings){settings=false;showSettings();($('.immersive-controls .aa')||$('.aa'))?.focus()}else if(active)back()}});
window.addEventListener('scroll',()=>updateProgress(),{passive:true});window.addEventListener('pagehide',()=>persist('progress',progress));window.addEventListener('online',()=>refresh());
function preparePreviews(items){
 const known=new Set(catalog.articles.map(a=>a.url))
 return items.filter(a=>!known.has(a.url)&&!catalog.articles.some(c=>c.id===a.id)).filter(a=>a.category!=='mechanical'||!/(?:vagas? em|contrata|precisa-se|admite |qualificar|Academy of Inventors|Scholars|Professor Emeritus|awards|faculty|following the question|therapies for|computing revolution|conference|Powering up for a pivotal moment)/i.test(a.title)).map(a=>{
 if(a.category!=='mechanical')return enforcePolicy(a)
 const br=a.source==='Usinagem Brasil',summary=(a.summary||a.content||'').split(/\s+The post /i)[0].trim()
 return enforcePolicy({...a,country:br?'Brasil':'EUA',language:br?'PT':'EN',summary,content:summary})
 })
}
async function boot(){try{const r=await fetch('./catalog.json');if(r.ok){catalog=await r.json();bundled=catalog.articles;registerCatalog(catalog.articles);data.articles=[...catalog.articles.map(enforcePolicy),...preparePreviews(data.articles)];data.sources=[...catalog.sources,...data.sources.filter(s=>!catalog.sources.some(c=>c.name===s.name))]}}catch{}render();refresh()}
boot();document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!active&&!paperReading)refresh()});setInterval(()=>{if(!document.hidden)refresh()},30*60*1000);
window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(active&&prefs.readingMode==='book'){const fraction=stableFraction;const a=readingArticle();const pages=paginateBlocks([{type:'heading',text:a.title},...articleBlocks(a)],prefs.size,innerWidth<900,immersive);pageIndex=Math.floor(fraction*pages.length);renderReader()}},100)});
window.addEventListener('afterprint',()=>$('#print-document')?.remove());
window.addEventListener('folio-back',()=>{if($('dialog[open]')){$('dialog[open]').close();return}if(immersive){setImmersive(false);return}if(settings){settings=false;showSettings();return}if($('.export-panel')){$('.export-panel').remove();return}if(active)back();else if(view!=='feed'){view='feed';render()}});
if(!isAndroid()&&'serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>toast('Cache offline indisponível neste navegador.'));

function currentFraction(){if(!active)return 0;if(prefs.readingMode==='book')return stableFraction;const content=$('.reader-content');if(!content)return 0;const top=content.getBoundingClientRect().top+scrollY;return Math.max(0,Math.min(1,(scrollY-top)/Math.max(1,content.offsetHeight-innerHeight)))}
function restoreScroll(fraction){requestAnimationFrame(()=>{const content=$('.reader-content');if(content)window.scrollTo(0,content.offsetTop+Math.max(0,content.offsetHeight-innerHeight)*fraction)})}
function setReadingMode(mode){if(!active||!['book','scroll'].includes(mode)||prefs.readingMode===mode)return;const fraction=currentFraction();prefs.readingMode=mode;persist('prefs',prefs);if(mode==='book')mapBookFraction(fraction);renderReader();if(mode==='scroll')restoreScroll(fraction);else window.scrollTo(0,0)}
async function exitFullscreenPlatform(){try{if(isAndroid())await nativeCall('setFullscreen',[false],5000);else if(document.fullscreenElement)await document.exitFullscreen()}catch{}}
async function setImmersive(enabled){if(!active)return;const fraction=currentFraction();immersive=enabled;settings=false;renderReader();if(prefs.readingMode==='scroll')restoreScroll(fraction);try{if(isAndroid())await nativeCall('setFullscreen',[enabled],5000);else if(enabled&&document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else if(!enabled&&document.fullscreenElement)await document.exitFullscreen()}catch{if(enabled&&!isAndroid())toast('Modo foco ativado. Este navegador pode manter as próprias barras.')}if(active&&prefs.readingMode==='book'){const a=readingArticle();pageIndex=Math.floor(fraction*paginateBlocks([{type:'heading',text:a.title},...articleBlocks(a)],prefs.size,innerWidth<900,immersive).length);renderReader()}}
document.addEventListener('fullscreenchange',()=>{if(!isAndroid()&&immersive&&!document.fullscreenElement){const fraction=currentFraction();immersive=false;if(active){mapBookFraction(fraction);renderReader()}}});
document.addEventListener('folio-fullscreen',event=>{if(typeof event.detail?.enabled==='boolean'){const fraction=currentFraction();immersive=event.detail.enabled;if(active){mapBookFraction(fraction);renderReader();if(prefs.readingMode==='scroll')restoreScroll(fraction)}}});
let touchStart=null;
document.addEventListener('touchstart',event=>{if(!active||prefs.readingMode!=='book'||event.touches.length!==1||!event.target.closest('.book-pages')||event.target.closest('button,a,input,select,pre')){touchStart=null;return}const t=event.touches[0];touchStart={x:t.clientX,y:t.clientY,time:Date.now(),id:active.id}}, {passive:true});
document.addEventListener('touchend',event=>{if(!touchStart||!active||active.id!==touchStart.id)return;const start=touchStart;touchStart=null;const t=event.changedTouches[0];if(!t||Date.now()-start.time>1100||window.getSelection()?.isCollapsed===false)return;const dx=t.clientX-start.x,dy=t.clientY-start.y;if(Math.abs(dx)>=55&&Math.abs(dx)>Math.abs(dy)*1.5)turnPage(dx<0?1:-1)}, {passive:true});
document.addEventListener('touchcancel',()=>touchStart=null,{passive:true});
setInterval(()=>{const now=Date.now(),delta=Math.min(5,(now-lastReadingTick)/1000);lastReadingTick=now;if((active||paperReading)&&!document.hidden){readingTime.totalSeconds+=delta;const day=todayKey();readingTime.daily[day]=(readingTime.daily[day]||0)+delta;if(Math.floor(readingTime.totalSeconds)%15<3)persist('reading-time',readingTime)}},2000);
window.addEventListener('pagehide',()=>persist('reading-time',readingTime));

function mapBookFraction(fraction){stableFraction=Math.max(0,Math.min(.999999,fraction||0));if(!active||prefs.readingMode!=='book')return;const a=readingArticle();const pages=paginateBlocks([{type:'heading',text:a.title},...articleBlocks(a)],prefs.size,innerWidth<900,immersive);pageIndex=Math.floor(stableFraction*pages.length)}





function accountSettings(){
 return `<section class="prefs-box"><button class="account" data-account>${icon('person')}${esc(user()||'Entrar ou criar conta')}</button>
 <label><input type="checkbox" id="feed-pt" ${prefs.autoTranslate?'checked':''}> Preferir títulos e textos em português</label>
 <p>Usamos versões em português da fonte e títulos traduzidos no catálogo. Nos textos compatíveis, o aparelho pode traduzir o artigo. Prévias externas mantêm o idioma de origem.</p>
 <details><summary>Privacidade e dados locais</summary>
 <p>Você pode ler como visitante. Se ativar a sincronização, a posição de leitura, os salvos, grifos, notas, avaliações, curtidas, histórico e estatísticas são criptografados neste navegador e enviados para a Cloudflare. O nome e a senha não são enviados. A aparência permanece em cada aparelho. Contas locais usam uma senha para proteger a biblioteca. O nome da conta permanece visível no armazenamento. O visitante usa um espaço separado, sem senha.</p>
 <p>Ao atualizar o feed, o dispositivo consulta os sites das fontes, que podem registrar o IP e dados da conexão. O cache público de artigos é comum a todas as contas. Não enviamos sua biblioteca ou suas notas às fontes. No Android, veja abaixo os dados técnicos do serviço de tradução.</p>
 <p>Limpar o navegador não remove os dados sincronizados. Para apagá-los, abra sua conta e escolha Excluir cópia da nuvem antes de excluir os dados locais. Arquivos exportados ou compartilhados permanecem nos destinos escolhidos, sem senha.</p>
 <button class="more" data-account>${user()?'Gerenciar conta':'Gerenciar dados do visitante'}</button></details></section>`
}
function modal(title,body){
 const d=document.createElement('dialog')
 d.className='folio-modal'
 d.setAttribute('aria-labelledby','popup-heading')
 d.innerHTML=`<button data-dismiss class="icon-btn" aria-label="Fechar">${icon('close')}</button><h2 id="popup-heading">${esc(title)}</h2>${body}<p role="alert"></p>`
 d.querySelector('[data-dismiss]').onclick=()=>d.close()
 d.addEventListener('close',()=>d.remove())
 document.body.append(d);d.showModal();return d
}
function resetSession(){region='all';area='';
 prefs={autoTranslate:true,readingMode:'book',dailyGoal:20,theme:'light',paper:'sepia',size:21,font:'serif',...load('prefs',{})}
 progress=load('progress',{});library=hydrate(load('library',{}));history=hydrate(load('history',{}))
 readingTime=load('reading-time',{totalSeconds:0,daily:{}})
 translations=load('translations',{});last=load('last',null);translationGeneration++
 view='feed';sort='selected';libraryTab=category=collectionFilter='all';query='';limit=15
 applyPrefs();render();window.scrollTo(0,0)
}
function syncButtons(){
 return '<div class="sync-panel"><b>Sincronizar leitura</b><p data-sync-state>'+esc(status())+'</p>'+
 (connected()?'<button class="primary" data-now>Sincronizar agora</button><button class="more" data-stop>Usar só neste aparelho</button><button class="more" data-purge>Excluir cópia da nuvem</button>':'<p>Junte esta biblioteca à dos outros aparelhos com o mesmo nome e senha. O conteúdo será criptografado antes de sair do navegador.</p><button class="primary" data-enable>Ativar sincronização</button>')+
 '<p>Entre com o mesmo nome e senha no outro aparelho. Guarde a senha. Não há recuperação.</p></div>'
}
document.addEventListener('folio-status',()=>{
 for(const el of document.querySelectorAll('[data-sync-state]'))el.textContent=status()
})
document.addEventListener('folio-merged',()=>{
 const prev=active&&progress[active.id]?.anchorFraction
 progress=load('progress',{});library=hydrate(load('library',{}));history=hydrate(load('history',{}))
 last=load('last',null);readingTime=load('reading-time',{totalSeconds:0,daily:{}})
 prefs.dailyGoal=load('prefs',{}).dailyGoal||prefs.dailyGoal
 if(!active&&!paperReading)render()
 else if(active){
   const fraction=progress[active.id]?.anchorFraction
   if(fraction!=null&&fraction!==prev&&!settings&&!$('dialog[open]')){
     resumePoint(active.id,fraction);renderReader()
     if(prefs.readingMode==='scroll')restoreScroll(fraction)
   }
   paintHighlights()
 }
})
function account(){
 const d=modal(user()||'Sua biblioteca',user()?syncButtons()+'<button class="more" data-logout>Sair da conta</button>':
 '<p>Use o mesmo nome de leitor e a mesma senha no PC e no celular.</p>'+
 '<form><label>Nome de leitor<input name="name" required minlength="2" maxlength="32" autocomplete="username"></label>'+
 '<label>Senha de pelo menos 8 caracteres<input name="password" type="password" required minlength="8" maxlength="128" autocomplete="current-password"></label>'+
 '<label class="sync-choice"><input type="checkbox" name="cloud" checked> Sincronizar entre aparelhos</label>'+
 '<label class="sync-choice"><input type="checkbox" name="include"> Ao criar, copiar minha leitura de visitante</label>'+
 '<button class="primary" value="login">Entrar</button><button class="more" value="create">Criar conta</button><p>Escolha uma senha longa e exclusiva. Sem recuperação de senha. A sincronização usa armazenamento criptografado na Cloudflare.</p></form>')
 const action=(selector,fn)=>{
   const b=d.querySelector(selector)
   if(b)b.onclick=async()=>{
     b.disabled=true
     try{await fn()}catch(e){d.querySelector('[role=alert]').textContent=e.message==='Failed to fetch'?'Sem conexão com a nuvem. Tente novamente.':e.message}
     finally{b.disabled=false}
   }
 }
 action('[data-enable]',async()=>{await enableSync();d.close();account()})
 action('[data-now]',async()=>{await sync()})
 action('[data-stop]',async()=>{await unlink();d.close();account()})
 action('[data-purge]',()=>{
   const confirm=modal('Excluir a cópia na nuvem?','<p>A leitura neste aparelho será mantida. Os outros aparelhos deixarão de sincronizar. Esta ação não pode ser desfeita.</p><button class="danger" data-confirm>Excluir da nuvem</button>')
   confirm.querySelector('[data-confirm]').onclick=async()=>{
     try{await unlink(true);confirm.close();d.close();account()}
     catch(e){confirm.querySelector('[role=alert]').textContent=e.message}
   }
 })
 d.querySelector('form')?.addEventListener('submit',async e=>{
   e.preventDefault()
   const form=e.currentTarget, creating=e.submitter?.value==='create'
   const formData=new FormData(form)
   d.querySelectorAll('button').forEach(b=>b.disabled=true)
   d.oncancel=e=>e.preventDefault()
   clearTimeout(progressTimer)
   try{await enter(formData.get('name'),formData.get('password'),creating,formData.has('cloud'),formData.has('include'));resetSession();d.close();if(!creating&&formData.has('cloud')&&!connected())account();else toast(connected()?status():creating?'Conta local criada.':'Você entrou na conta.')}
   catch(err){d.querySelector('[role=alert]').textContent=err.message==='Failed to fetch'?'Sem acesso à nuvem. Verifique a conexão.':err.message}
   finally{d.oncancel=null;d.querySelectorAll('button').forEach(b=>b.disabled=false)}
 })
 async function exit(remove){
   clearTimeout(progressTimer)
   try{
     if(user())await leave(remove)
     else if(remove)for(const k of ['prefs','progress','library','history','reading-time','last','translations'])localStorage.removeItem('folio-'+k)
     resetSession();d.close();toast(remove?'Dados excluídos.':'Conta desconectada.')
   }catch{d.querySelector('[role=alert]').textContent='Não foi possível concluir. Exporte os dados antes de sair.'}
 }
 const logout=d.querySelector('[data-logout]')
 if(logout)logout.onclick=()=>exit(false)
 const danger=document.createElement('button');danger.className='danger';danger.textContent=user()?'Excluir conta deste aparelho':'Apagar dados do visitante'
 danger.onclick=()=>{const confirm=modal('Excluir definitivamente?',`<p>Isso apaga a biblioteca, as avaliações e as preferências de ${esc(user()||'visitante')} neste dispositivo.</p><button class="more">Cancelar</button><button class="danger">Confirmar exclusão</button>`)
 confirm.querySelector('.more').onclick=()=>confirm.close()
 confirm.querySelector('.danger').onclick=()=>{confirm.close();exit(true)}}
 d.append(danger)
}
function reaction(id,patch){
 const a=find(id);if(!a)return
 const next={...progress,[id]:{...progress[id],...patch}}
 if(!persist('progress',next))return
 progress=next;history[id]=a;persist('history',history)
 if(active){$('.reader-attribution .reactions').outerHTML=interactions(a);return}
 const el=document.querySelector('[data-like="'+CSS.escape(id)+'"]'),start=el?.getBoundingClientRect().top;render();const after=document.querySelector('[data-like="'+CSS.escape(id)+'"]');if(after&&start!=null)window.scrollBy(0,after.getBoundingClientRect().top-start)
}
function rating(id){
 const p=progress[id]?.rating||0
 const d=modal('Sua avaliação',`<p>${esc(titleOf(find(id)))}</p><div class="stars">${[1,2,3,4,5].map(n=>`<button data-stars="${n}" aria-label="${n} de 5" aria-pressed="${p===n}" class="${n<=p?'filled':''}">${icon('star')}</button>`).join('')}</div><p>Esta nota fica na sua biblioteca e ajuda a ordenar o feed.</p>${p?'<button class="more" data-stars="0">Remover nota</button>':''}`)
 d.querySelectorAll('[data-stars]').forEach(b=>b.onclick=()=>{reaction(id,{rating:+b.dataset.stars});d.close()})
}
async function shareText(a,text){
 const name='folio-'+a.title.normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/ig,'-').slice(0,60)+'.md'
 if(isAndroid())return nativeCall('shareFile',[name,text])
 const files=[new File([text],name,{type:'text/markdown'})]
 if(navigator.canShare?.({files})){try{return await navigator.share({files,title:a.title})}catch(e){if(e.name==='AbortError')return}}
 downloadText(name,text,'text/markdown;charset=utf-8');toast('Arquivo baixado para compartilhar.')
}
function share(a){
 const open=hasOpenRights(a),d=modal('Compartilhar',`<p>${esc(titleOf(a))}</p><button class="primary" data-link>${isAndroid()||navigator.share?'Compartilhar':'Copiar'} link original</button>${open?'<button class="more" data-file>Compartilhar arquivo Markdown</button><button class="more" data-download>Salvar arquivo Markdown</button><p>Inclui texto, autoria e referência.</p>':'<p>Para esta prévia, compartilhe o link da publicação.</p>'}`)
 d.querySelector('[data-link]').onclick=async()=>{
   try{
     if(isAndroid())await nativeCall('shareLink',[titleOf(a),a.url])
     else if(navigator.share)await navigator.share({title:titleOf(a),url:a.url})
     else {await navigator.clipboard.writeText(a.url);toast('Link copiado.')}
     d.close()
   }catch(e){if(e.name!=='AbortError')d.querySelector('[role=alert]').textContent=a.url}
 }
 if(open)d.querySelectorAll('[data-file],[data-download]').forEach(button=>button.onclick=()=>{
   const t=active?null:prefs.autoTranslate&&(a.localized||translations[a.id])
   d.close();exportArticle(button.hasAttribute('data-download')?'md':'share',a,active?readingArticle():t?{...a,...t,translationProvenance:t.provenance}:a,active?translated:!!t)
 })
}
document.addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return
 if(b.hasAttribute('data-account'))return account()
 const {like,rate,share:id}=b.dataset
 if(like)reaction(like,{like:!progress[like]?.like})
 if(rate)rating(rate)
 if(id)share(find(id))
})
document.addEventListener('change',e=>{if(e.target.id==='feed-pt'){prefs.autoTranslate=e.target.checked;persist('prefs',prefs)}})
