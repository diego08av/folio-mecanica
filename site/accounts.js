import {credentials,request,capture,setup,materialize,remember,merge} from './sync.js'
// Local vault. Only the display name, salt and encrypted record are persistent.
const utf = new TextEncoder()
const encode = bytes => {
  let s = ''
  for (let i = 0; i < bytes.length; i += 16384) s += String.fromCharCode(...bytes.subarray(i,i+16384))
  return btoa(s)
}
const decode = s => Uint8Array.from(atob(s), c=>c.charCodeAt(0))
const random = n => crypto.getRandomValues(new Uint8Array(n))
const keyFor = name => 'folio-vault-v1-' + name.normalize('NFC').trim().toLowerCase()
let session, pending = Promise.resolve()
export const user = () => session?.name
export function read(key,fallback){
  if(session && key !== 'feed') return session.data[key] ?? fallback
  return JSON.parse(localStorage.getItem('folio-'+key)) ?? fallback
}
async function flush(s){
  const iv = random(12)
  const encrypted = await crypto.subtle.encrypt({name:'AES-GCM',iv}, s.key, utf.encode(JSON.stringify(s.data)))
  if(localStorage.getItem(s.id)!==s.previous) throw Error('Conta alterada em outra janela. Entre novamente.')
  const value = JSON.stringify({name:s.name,salt:s.salt,iv:encode(iv),data:encode(new Uint8Array(encrypted))})
  localStorage.setItem(s.id,value)
  s.previous=value
}
export function write(key,value,onError){
  if(!session || key==='feed') {localStorage.setItem('folio-'+key,JSON.stringify(value));return}
  const s=session
  s.data[key]=value
  if(s.data.link){capture(s);if(s.data.link.dirty)schedule()}
  pending=pending.catch(()=>{}).then(()=>flush(s))
  pending.catch(()=>onError('Falha ao salvar a conta. Exporte a biblioteca antes de sair.'))
}
export async function enter(name,password,create,cloud=false,include=false){
  name=name.normalize('NFC').trim()
  if(name.length<2||name.length>32||password.length<8) throw Error('Use um nome com 2 a 32 caracteres e uma senha com pelo menos 8.')
  if(!crypto.subtle) throw Error('A conta precisa de um navegador atualizado em localhost ou HTTPS.')
  const id=keyFor(name), previous=localStorage.getItem(id)
  if(create&&previous) throw Error('Já existe uma conta com esse nome neste dispositivo.')
  const record=JSON.parse(previous)
  const salt=record?.salt||encode(random(16))
  const material=await crypto.subtle.importKey('raw',utf.encode(password),'PBKDF2',false,['deriveKey'])
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt:decode(salt),iterations:600000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt'])
  const s={name:record?.name||name,id,previous,key,salt,data:{}}
  s.auth=await credentials(name,password)
  if(!create&&!previous){
    if(!cloud)throw Error('Conta não encontrada neste aparelho. Marque a sincronização para procurar na nuvem.')
    const remote=await request(s,'read',0)
    if(remote.missing)throw Error('Conta sincronizada não encontrada. Confira o nome e a senha ou ative a sincronização no primeiro aparelho.')
    setup(s,remote)
    await flush(s)
  }else if(!create) {
    try {
      s.data=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(record.iv)},key,decode(record.data))))
    } catch {throw Error('Nome ou senha incorretos neste dispositivo.')}
  }else{
    if(include)for(const k of ['library','progress','history','reading-time','last','prefs']){
      const value=JSON.parse(localStorage.getItem('folio-'+k))
      if(value!==null)s.data[k]=value
    }
    if(cloud){
      const existing=await request(s,'read',0)
      if(!existing.missing)throw Error('Já há uma biblioteca com esses dados. Use Entrar.')
      setup(s,null,true)
      const result=await request(s,'put',0,s.data.link.doc)
      if(result.retry)throw Error('Conta já criada. Use Entrar.')
      Object.assign(s.data.link,{revision:result.revision,dirty:false,at:Date.now()})
    }
    await flush(s)
  }
  remember(s)
  session=s
  update(s.data.link?'Verificando alterações…':'Somente neste aparelho')
  if(s.data.link)await sync()
}
export async function leave(remove=false){
  if(connected())await sync()
  clearTimeout(timer);timer=null
  await pending
  if(remove) localStorage.removeItem(session.id)
  session=undefined
}

let timer,notice=''
export const connected=()=>!!session?.data.link
export const status=()=>notice
function update(text){
 notice=text
 document.dispatchEvent(new Event('folio-status'))
}
function schedule(){
 if(!connected()||timer)return
 timer=setTimeout(()=>{timer=null;sync()},1500)
}
function saveSession(s){
 const task=pending.catch(()=>{}).then(()=>flush(s))
 pending=task
 return task
}
function adopt(s,remote){
 capture(s)
 merge(s.data.link.doc,remote.doc)
 s.data.link.revision=remote.revision
 materialize(s)
 document.dispatchEvent(new Event('folio-merged'))
}
export async function enableSync(){
 const s=session
 if(!s||connected())return
 update('Conectando…')
 const remote=await request(s,'read',0)
 if(s!==session)return
 setup(s,remote.missing?null:remote,true)
 await saveSession(s)
 document.dispatchEvent(new Event('folio-merged'))
 return sync()
}
export async function sync(){
 const s=session,l=s?.data.link
 if(!l)return
 if(s.busy)return s.busy
 s.busy=(async()=>{
   if(!navigator.onLine)throw Error('Offline · alterações guardadas neste aparelho.')
   if(localStorage.getItem(s.id)!==s.previous)throw Error('Outra aba alterou a conta. Entre novamente.')
   update('Sincronizando…')
   for(let attempt=0;attempt<5;attempt++){
     if(session!==s||l!==s.data.link)return
     capture(s)
     if(l.dirty){
       const doc=structuredClone(l.doc)
       const result=await request(s,'put',l.revision,doc)
       if(s!==session)return
       if(!result.retry){
         l.revision=result.revision
         capture(s)
         l.dirty=JSON.stringify(doc)!==JSON.stringify(l.doc)
         if(l.dirty)continue
         break
       }
     }
     const remote=await request(s,'read',l.revision)
     if(s!==session)return
     if(remote.missing){
       delete s.data.link;await saveSession(s)
       update('Cópia na nuvem removida. Esta conta voltou ao modo local.')
       return
     }
     if(remote.doc)adopt(s,remote)
     if(!l.dirty)break
   }
   if(l.dirty)throw Error('Alterações pendentes. Tentaremos de novo.')
   l.at=Date.now()
   await saveSession(s)
   if(session===s)update('Sincronizado às '+new Date(l.at).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}))
   return true
 })().catch(err=>{
   if(s!==session)return
   update(err.message.includes('aba')||err.message.includes('limite')?err.message:'Alterações locais pendentes. Tentaremos novamente ao conectar.')
   return false
 }).finally(()=>{s.busy=null;if(session===s&&l.dirty&&navigator.onLine&&!document.hidden)clearTimeout(timer),timer=setTimeout(()=>{timer=null;sync()},30000)})
 return s.busy
}
export async function unlink(remove=false){
 const s=session
 if(!s?.data.link)return
 await s.busy
 if(remove){
   const res=await request(s,'delete',s.data.link.revision)
   if(res.retry)throw Error('A biblioteca mudou. Sincronize antes de excluir.')
 }
 delete s.data.link
 clearTimeout(timer);timer=null
 await saveSession(s)
 update('Somente neste aparelho')
}
setInterval(()=>{if(!document.hidden&&connected())sync()},45000)
window.addEventListener('online',()=>sync())
window.addEventListener('focus',()=>{if(connected()&&Date.now()-(session.data.link.at||0)>4000)sync()})
document.addEventListener('visibilitychange',()=>{if(connected())sync()})
