/* Typesetting and navigation share the same list of page fragments.
 * No article or reading history leaves the browser. */
import {paginateBlocks as estimate} from './capabilities.js';
let host, previousKey = '', pages = [], lastPages = [], refocus = '';
const $ = selector => document.querySelector(selector);
const el = (tag, cls, text) => {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text != null) node.textContent = text;
  return node;
};

function prepareStyles() {
  const {spacing, closeUp} = host.prefs;
  const root = document.documentElement;
  root.style.setProperty('--r4-leading', String([1.5,1.62,1.85,2].includes(spacing) ? spacing : 1.62));
  root.style.setProperty('--r4-gap', spacing >= 1.85 ? '1.5em' : '.82em');
  root.dataset.zoom = closeUp ? 'near' : 'desk';
}

// Compute exact line breaks once per article/viewport. Measure in one DOM pass,
// then split with read-only Ranges. Retain complete words and code samples.
export function paginateBlocks(blocks, size = 21, mobile = false, immersive = false) {
  if (!host || !blocks.length) return estimate(blocks, size, mobile, immersive);
  const {font,spacing,closeUp} = host.prefs;
  const key = JSON.stringify([blocks.map(b=>[b.type,b.text]),size,innerWidth,innerHeight,immersive,font,spacing,closeUp,host.machine,host.byline]);
  if (key === previousKey) return pages;
  prepareStyles();
  const probe = el('div','reader book-mode r4-probe'+(immersive?' is-immersive':''));
  if(host.machine)probe.classList.add('r4-machine');
  probe.setAttribute('aria-hidden','true');
  probe.innerHTML = '<div class="book-stage"><div class="book-pages"><article class="book-sheet"><div class="book-running-head">Fólio</div><div class="reader-body"></div></article></div></div>';
  const body = probe.querySelector('.reader-body');
  const credit = host.byline ? el('a','r4-byline',host.byline) : null;
  const nodes = blocks.map((block,index)=>{
    const text = block.type === 'code' ? block.text : block.text.trim();
    const item = el(block.type === 'heading'?'h2':block.type === 'code'?'pre':'p',index===0?'r4-title':block.type==='list'?'reader-list':'',block.type==='list'?'• '+text:text);
    body.append(item);
    if(index===0 && credit)body.append(credit);
    return item;
  });
  document.body.append(probe);
  try {
    const sheet = probe.querySelector('.book-sheet');
    const max = sheet.getBoundingClientRect().bottom - parseFloat(getComputedStyle(sheet).paddingBottom) - body.getBoundingClientRect().top - 2;
    if (!(max > 40)) return estimate(blocks,size,mobile,immersive);
    const out = [];
    let used = 0, current = [];
    const flush = () => { if(current.length) out.push(current); current = []; used = 0; };
    const range = document.createRange();
    nodes.forEach((item,i)=>{
      const b = blocks[i], type = b.type;
      const style = getComputedStyle(item);
      const line = parseFloat(style.lineHeight);
      const gap = parseFloat(style.marginBottom);
      const height = item.getBoundingClientRect().height + (i===0 && credit ? credit.offsetHeight : 0);
      const text = item.textContent;
      if (!text) return;
      if (type === 'heading' || type === 'code') {
        const reserve = type==='heading' && i+1<nodes.length ? gap + Math.min(nodes[i+1].offsetHeight, size * 4) : 0;
        if (used + height + reserve > max) flush();
        current.push(b);
        used += height + gap;
        return;
      }
      if (used + height <= max) {
        current.push(b); used += height + gap; return;
      }
      const ends = [];
      const matcher = /\S+/gu;
      let match;
      while ((match = matcher.exec(text))) ends.push(matcher.lastIndex);
      const y = index => {
        range.setStart(item.firstChild,index-1);
        range.setEnd(item.firstChild,index);
        return range.getBoundingClientRect().top;
      };
      let start = 0;
      while (start < ends.length) {
        if (max-used < line*2 && current.length) flush();
        const rows = Math.max(1,Math.floor((max-used)/line));
        const origin = y(ends[start]);
        let low = start, high = ends.length-1;
        while (low<high) {
          const mid = Math.ceil((low+high)/2);
          if (y(ends[mid])-origin < (rows-.5)*line) low = mid;
          else high = mid-1;
        }
        const part = text.slice(start ? ends[start-1] : type==='list'?2:0,ends[low]).trim();
        if (part) current.push({...b,type:start?'paragraph':type,text:part});
        used += line*(1+Math.round((y(ends[low])-origin)/line))+gap;
        start = low+1;
        if(start<ends.length) flush();
      }
    });
    flush();
    pages = out.length ? out : estimate(blocks,size,mobile,immersive);
    previousKey = key;
    return pages;
  } finally { probe.remove(); }
}

const symbols = {
  about:'<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v.5" stroke-width="2"/>',
  top:'<path d="m6 10 6-6 6 6m-6-6v16"/>',
  zoom:'<circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6M7 10h6M10 7v6"/>',
  away:'<circle cx="10" cy="10" r="6.8"/><path d="m15 15 6 6M7 10h6"/>',
  index:'<path d="M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1" stroke-width="2"/>',
  book:'<path d="M2 5q5-2 10 1 5-3 10-1v14q-5-2-10 1-5-3-10-1zM12 6v14"/>',
  scroll:'<path d="M4 4h16M4 9h16M4 14h16M4 19h10"/>'
};
const svg = name => '<svg viewBox="0 0 24 24" aria-hidden="true">'+symbols[name]+'</svg>';
function action(key,icon,title) {
  const b = el('button','r4-tool');
  b.type='button';
  b.dataset.r4 = key;
  b.title = title; b.setAttribute('aria-label',title);
  b.innerHTML = svg(icon);
  b.append(el('span','',title));
  return b;
}
function enhancePanel(panel) {
  if ($('#r4-spacing')) return;
  const spacing = el('select');
  spacing.id='r4-spacing';
  const label = el('label','','Espaçamento entre linhas');
  label.htmlFor=spacing.id;
  [[1.5,'Compacto'],[1.62,'Normal'],[1.85,'Amplo'],[2,'Duplo']].forEach(([n,t])=>{
    spacing.add(new Option(t+' · '+String(n).replace('.',','),n,false,n===(host.prefs.spacing || 1.62)));
  });
  const anchor=panel.querySelector('#font-family');
  if(anchor) anchor.after(label,spacing);
}

function decorate(reader) {
  const mode = reader.querySelector('.reader-mode-switch');
  if (!mode || mode.dataset.enhanced) return;
  mode.dataset.enhanced = 'true';
  const book = reader.classList.contains('book-mode');
  const close = host.prefs.closeUp;
  const immersive = reader.classList.contains('is-immersive');
  const zoom = action('zoom',close?'away':'zoom',close?'Afastar':'Aproximar');
  zoom.setAttribute('aria-pressed',String(!!close));
  const index = action('index','index','Sumário');
  mode.querySelectorAll('[data-reader-mode]').forEach(btn=>{
    btn.insertAdjacentHTML('afterbegin',svg(btn.dataset.readerMode));
    btn.title = btn.dataset.readerMode==='book'?'Livro · deslize ou use as setas':'Rolagem contínua';
  });
  mode.append(index,zoom);
  if (immersive && book) {
    const nav = reader.querySelector('.book-nav');
    nav.prepend(index); nav.append(zoom);
  }
  const context = reader.querySelector('.reader-context');
  const source = reader.querySelector('.reader-source');
  if(source && innerWidth>=900) source.replaceWith(mode);
  const label = context?.querySelector('span:last-child')?.textContent || '';
  const credit = host.byline && context?.querySelector('a')?.cloneNode(true);
  if(credit) {
    credit.className='r4-byline';
    if(!book){
      reader.querySelector('.reader-content h1')?.after(credit);
      context.querySelector('a')?.remove();
    }
  }
  if(book){
    const about=action('about','about','Sobre o artigo');
    const top=action('top','top','Voltar à leitura');
    reader.querySelector('.back')?.after(about);
    reader.querySelector('.reader-attribution')?.append(top);
    if (context) reader.querySelector('.reader-attribution')?.prepend(context);
    if (reader.querySelector('.translation-branding')) reader.classList.add('r4-machine');
    reader.querySelectorAll('.book-sheet').forEach(sheet=>{
      const number = Number(sheet.querySelector('.book-page-number').textContent);
      const content = sheet.querySelector('.reader-body');
      const head = sheet.querySelector('.book-running-head');
      sheet.setAttribute('aria-label','Página '+number);
      if (number===1) {
        content.querySelector('h2')?.classList.add('r4-title');
        if(credit) content.querySelector('.r4-title')?.after(credit);
        if (/pr[eé]via/i.test(label)) head.textContent='Prévia · consulte o original';
      } else if (number%2===0 && pages[0]?.[0]) head.textContent=pages[0][0].text;
      sheet.tabIndex=0;
    });
    const nav = reader.querySelector('.book-nav>span');
    if (nav) {
      nav.setAttribute('aria-live','polite');
      nav.setAttribute('aria-atomic','true');
      if(innerWidth<560) nav.textContent=nav.textContent.replace(/^Páginas?\s*/i,'');
      else if(!nav.textContent.includes('–')) nav.textContent=nav.textContent.replace(/^Páginas/,'Página');
    }
    const bookPages = reader.querySelector('.book-pages');
    if (innerWidth>=900 && bookPages.children.length===1) {
      const end=el('div','book-sheet r4-colophon');
      end.setAttribute('aria-hidden','true');
      end.innerHTML=svg('book');
      bookPages.append(end);
    }
  }
  lastPages=pages;
  if(refocus){
    const target = reader.querySelector(refocus);
    if (target && !target.disabled) target.focus({preventScroll:true});
    refocus='';
  }
}

function showIndex(trigger) {
  const reader = $('.reader');
  const book = reader.classList.contains('book-mode');
  const panel = el('dialog','r4-index');
  panel.setAttribute('aria-label','Sumário e busca');
  panel.innerHTML = '<button class="icon-btn close" aria-label="Fechar sumário">×</button><h2>Sumário</h2><input type="search" placeholder="Buscar no texto…" aria-label="Buscar no texto"><form><label>Ir à página <input type="number" inputmode="numeric" min="1" required></label><button>Ir</button></form><div class="r4-list"></div>';
  const form = panel.querySelector('form');
  const field = form.querySelector('input');
  const search = panel.querySelector('[type=search]');
  const list = panel.querySelector('.r4-list');
  const dismiss = () => { panel.close();panel.remove();trigger.focus({preventScroll:true}); };
  panel.querySelector('.close').onclick=dismiss;
  panel.addEventListener('cancel',e=>{e.preventDefault();dismiss()});
  panel.addEventListener('click',e=>{
    if(e.target===panel){
      const box=panel.getBoundingClientRect();
      if (e.clientX<box.left || e.clientX>box.right || e.clientY<box.top || e.clientY>box.bottom) dismiss();
    }
  });
  if (book) {
    field.max=lastPages.length;
    field.value=$('.book-page-number').textContent;
    form.onsubmit=e=>{ e.preventDefault(); dismiss();host.jump(Number(field.value)-1); };
  } else form.remove();
  const entries = [];
  if(book) lastPages.forEach((page,i)=>page.forEach((block,j)=>entries.push({...block,i,j})));
  else reader.querySelectorAll('.reader-content h1,.reader-body>*').forEach(node=>{
    entries.push({type:node.matches('h1,h2')?'heading':'paragraph',text:node.textContent,node});
  });
  const normalize = s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  const draw = () => {
    list.textContent='';
    const q=normalize(search.value.trim());
    const found=entries.filter(b=>q?normalize(b.text).includes(q):b.type==='heading');
    if (!found.length) list.append(el('p','','Nenhum trecho encontrado.'));
    found.forEach(({i,j,node,text})=>{
      const offset=q?Math.max(0,normalize(text).indexOf(q)-32):0;
      const button = el('button','',(offset?'…':'')+text.slice(offset,offset+115)+(text.length>offset+115?'…':''));
      if(book) button.append(el('span','',String(i+1)));
      button.onclick=()=>{
        dismiss();
        if(book) host.jump(i);
        const target=node || Array.from(document.querySelectorAll('.book-sheet')).find(s=>s.querySelector('.book-page-number')?.textContent===String(i+1))?.querySelectorAll('.reader-body>*:not(.r4-byline)')[j];
        if(target){
          target.tabIndex=-1;
          target.focus({preventScroll:true});
          if(!book) target.scrollIntoView({block:'center'});
          target.classList.add('r4-match');
          setTimeout(()=>target.classList.remove('r4-match'),2200);
        }
      };
      list.append(button);
    });
  };
  search.oninput=draw;
  draw();reader.append(panel);panel.showModal();
}

function reflow(selector) {
  const fraction = host.currentFraction();
  prepareStyles();
  host.persist('prefs',host.prefs);
  refocus=selector;
  host.mapBookFraction(fraction);
  host.renderReader();
  if(host.prefs.readingMode==='scroll')host.restoreScroll(fraction);
  else window.scrollTo(0,0);
  if(selector?.startsWith('#')) $(selector)?.focus({preventScroll:true});
}

export function installReader(controller) {
  host=controller;prepareStyles();
  new MutationObserver(()=>{
    const reader=$('#app>.reader');
    if(reader) decorate(reader);
    if($('.settings')) enhancePanel($('.settings'));
  }).observe($('#app'),{childList:true});
  document.addEventListener('click',e=>{
    const button=e.target.closest('button');
    if(!button)return;
    if(button.dataset.r4==='index') showIndex(button);
    if(button.dataset.r4==='about') {
      const details=$('.reader-attribution');
      details.tabIndex=-1;
      details.focus({preventScroll:true});
      details.scrollIntoView({block:'center'});
    }
    if(button.dataset.r4==='top') {
      window.scrollTo(0,0);
      $('.book-sheet').focus({preventScroll:true});
    }
    if(button.dataset.r4==='zoom'){
      host.prefs.closeUp=!host.prefs.closeUp;
      reflow('[data-r4=zoom]');
    }
    if(['next-page','previous-page'].includes(button.dataset.action)) refocus='[data-action='+button.dataset.action+']';
  });
  document.addEventListener('change',e=>{
    if(e.target.id==='r4-spacing'){
      host.prefs.spacing=Number(e.target.value);
      reflow('#r4-spacing');
    }
    if(e.target.id==='font-family')queueMicrotask(()=>reflow('#font-family'));
  });
  document.addEventListener('keydown',e=>{
    if($('.r4-index')){
      if(e.key==='Escape'){
        e.preventDefault();
        $('.r4-index .close').click();
      }
      e.stopImmediatePropagation();
    }
  },true);
  window.addEventListener('folio-back',e=>{
    if($('.r4-index')){
      $('.r4-index .close').click();
      e.stopImmediatePropagation();
    }
  },true);
}
