import {nativeCall,isAndroid} from './capabilities.js'
const slug=(a,pt)=>a.paper+(pt&&a.localized?'-pt':'')
export async function downloadPaper(a,pt=true){
 const id=slug(a,pt)
 if(!/^[a-z0-9]+(-pt)?$/.test(id))throw Error('Identificador inválido.')
 if(isAndroid())return nativeCall('savePaper',[id])
 const link=document.createElement('a')
 link.href='./papers/'+id+'.pdf'
 link.download='Folio-'+id+'.pdf'
 document.body.append(link)
 link.click()
 link.remove()
}

export function readPaper(a,{pt=true,page=1,onPage,onText,onDone}){
 const d=document.createElement('dialog')
 d.className='paper-view'
 d.setAttribute('aria-label',a.localizedTitle)
 const buttons=Array.from({length:a.pages},(_,i)=>`<option value="${i+1}">${i+1} / ${a.pages}</option>`)
 d.innerHTML=`<header><button data-dismiss aria-label="Voltar">← <span>Voltar</span></button>
 <strong></strong>
 <button data-text title="Leitura com tamanho de letra ajustável">Texto</button>
 ${a.localized?'<button data-lang></button>':''}
 <button class="dl">Baixar PDF</button></header>
 <div class="paper-body" tabindex="0"></div>
 <footer><button data-prev aria-label="Página anterior">‹</button><select aria-label="Página">${buttons.join('')}</select>
 <button data-next aria-label="Próxima página">›</button><button data-fit aria-label="Ajustar à largura">↔</button>
 <button data-minus aria-label="Reduzir">−</button><button data-plus aria-label="Ampliar">+</button></footer>
 <div class="paper-state" role="status"></div>`
 const $=s=>d.querySelector(s), body=$('.paper-body'), select=$('select')
 const docs=new Map()
 async function paint(img,stem,n){
   try{
    const lib=await import('./pdf.min.mjs')
    lib.GlobalWorkerOptions.workerSrc=new URL('./pdf.worker.min.mjs',import.meta.url).href
    if(!docs.has(stem))docs.set(stem,lib.getDocument({url:'./papers/'+stem+'.pdf',disableRange:true,isEvalSupported:false}))
    const doc=await docs.get(stem).promise
    if(!img.isConnected)return
    const pdfPage=await doc.getPage(n)
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
    const viewport=pdfPage.getViewport({scale:1750/pdfPage.getViewport({scale:1}).width})
    canvas.width=viewport.width;canvas.height=viewport.height
    await pdfPage.render({canvasContext:ctx,viewport}).promise
    if(img.isConnected){img.src=canvas.toDataURL('image/jpeg',.93);message('')}
    canvas.width=0
   }catch{if(img.isConnected)message('PDF indisponível. Confira a conexão ou use Baixar PDF.')}
 }
 let scale=1,touch=null,handoff=false,timer
 function message(s){
   clearTimeout(timer);$('.paper-state').textContent=s
   timer=setTimeout(()=>$('.paper-state').textContent='',3800)
 }
 function width(){
  const ratio=0.707
  return Math.max(1, Math.round(Math.min(body.clientWidth-8,(body.clientHeight-10)*ratio)))
 }
 function resize(){
  const img=$('img');if(!img)return
  img.style.width=Math.round(width()*scale)+'px';body.style.touchAction=width()*scale>body.clientWidth?'pan-x pan-y pinch-zoom':'pan-y pinch-zoom'
 }
 function show(n){
  page=Math.max(1,Math.min(a.pages,n));select.value=String(page)
  $('strong').textContent=pt?a.localizedTitle:a.title
  $('[data-prev]').disabled=page===1;$('[data-next]').disabled=page===a.pages
  if($('[data-lang]'))$('[data-lang]').textContent=pt?(a.daily?'Original EN':'Original EN'):'Português'
  const img=new Image()
  img.alt='Página '+page+' de '+a.pages+' • '+$('strong').textContent
  img.onerror=()=>message('Não foi possível exibir a página. Use Texto ou Baixar PDF.')
  if(a.daily){message('Abrindo PDF…');paint(img,slug(a,pt),pt&&a.translatedPages?page*2-1:page)}else img.src='./papers/'+slug(a,pt)+'-'+page+'.webp'
  body.textContent="";body.append(img);resize()
  body.scrollTop=0;body.scrollLeft=0
  onPage(page)
 }
 function zoom(next){
  const old=scale, x=body.scrollLeft+body.clientWidth/2,y=body.scrollTop+body.clientHeight/2
  scale=Math.min(6,Math.max(1,next));resize()
  body.scrollTo(Math.max(0,x*scale/old-body.clientWidth/2),Math.max(0,y*scale/old-body.clientHeight/2))
 }
 $('[data-dismiss]').onclick=()=>d.close()
 $('[data-text]').onclick=()=>{handoff=true;d.close()}
 if($('[data-lang]'))$('[data-lang]').onclick=()=>{pt=!pt;show(page)}
 $('.dl').onclick=async()=>{try{await downloadPaper(a,pt);if(isAndroid())message('PDF salvo.')}catch(e){message(e.message)}}
 $('[data-fit]').onclick=()=>{zoom(scale===1?(body.clientWidth-8)/width():1);body.scrollTop=0}
 $('[data-plus]').onclick=()=>zoom(scale*1.35)
 $('[data-minus]').onclick=()=>zoom(scale/1.35)
 select.onchange=()=>show(+select.value)
 $('[data-prev]').onclick=()=>show(page-1)
 $('[data-next]').onclick=()=>show(page+1)
 d.onkeydown=e=>{
  if(e.target===select)return
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();show(page+(e.key==='ArrowRight'?1:-1))}
 }
 body.addEventListener('touchstart',e=>{touch=e.touches.length===1&&body.scrollWidth<=body.clientWidth+2?e.touches[0]:null},{passive:true})
 body.addEventListener('touchcancel',()=>touch=null,{passive:true})
 body.addEventListener('touchend',e=>{
  if(!touch)return
  const t=e.changedTouches[0],dx=t.clientX-touch.clientX,dy=t.clientY-touch.clientY
  touch=null
  if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.6)show(page+(dx<0?1:-1))
 },{passive:true})
 const observer=new ResizeObserver(resize)
 d.onclose=()=>{observer.disconnect();for(const task of docs.values())task.destroy();clearTimeout(timer);d.remove();document.documentElement.classList.remove('reading-paper');onDone();if(handoff)onText(pt)}
 document.documentElement.classList.add('reading-paper')
 document.body.append(d);d.showModal();observer.observe(body);show(page)
 
}