// Per-field stamps keep independent edits, including removals, when devices reconnect.
const utf=new TextEncoder()
const api='https://folio-leitura-sync.diego08av.workers.dev/v1'
const hex=b=>Array.from(b,v=>v.toString(16).padStart(2,'0')).join('')
export async function credentials(name,password){
 const material=await crypto.subtle.importKey('raw',utf.encode(password),'PBKDF2',false,['deriveBits'])
 const bytes=new Uint8Array(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',iterations:600000,salt:utf.encode('folio-sync-v1/'+name.normalize('NFC').trim().toLowerCase())},material,512))
 const key=await crypto.subtle.importKey('raw',bytes.slice(32),'AES-GCM',false,['encrypt','decrypt'])
 return {token:hex(bytes.slice(0,32)),key}
}
async function seal(s,doc){
 const iv=crypto.getRandomValues(new Uint8Array(12))
 const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},s.auth.key,utf.encode(JSON.stringify(doc))))
 const bytes=new Uint8Array(ciphertext.length+12)
 bytes.set(iv);bytes.set(ciphertext,12)
 let raw=''
 for(let i=0;i<bytes.length;i+=8192)raw+=String.fromCharCode(...bytes.subarray(i,i+8192))
 return btoa(raw)
}
export async function request(s,action,version,doc){
 const body=doc?await seal(s,doc):undefined
 const result=await fetch(api,{method:'POST',mode:'cors',credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',headers:{'Content-Type':'application/json',Authorization:'Bearer '+s.auth.token},body:JSON.stringify({action,version,body}),signal:AbortSignal.timeout(13000),keepalive:!body||body.length<50000})
 if(result.status===409)return {retry:true}
 if(result.status===404)return {missing:true}
 if(!result.ok)throw Error(result.status===413?'Biblioteca excede o limite de sincronização.':'Serviço de sincronização indisponível.')
 const obj=await result.json()
 if(obj.body){
   const bytes=Uint8Array.from(atob(obj.body),x=>x.charCodeAt(0))
   obj.doc=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},s.auth.key,bytes.slice(12))))
   if(obj.doc.schema!==1)throw Error('Atualize o Fólio para sincronizar.')
 }
 return obj
}
export function blank(){return {schema:1,fields:{},clock:{}}}
function device(s){return s.data.link.device}
function snapshot(data){
 const out={}
 for(const [id,p] of Object.entries(data.progress||{})){
  const {notes,like,rating,read,paperPage,...position}=p
  if(position.started)out['pos:'+id]=position
  for(const [k,v] of Object.entries({like,rating,read,paperPage}))if(v!==undefined)out[k+':'+id]=v
  for(const n of notes||[])out['note:'+id+':'+n.time]=n
 }
 for(const k of ['library','history'])for(const id of Object.keys(data[k]||{}))out[k+':'+id]=true
 if(data.prefs?.dailyGoal)out.goal=data.prefs.dailyGoal
 if(data.last)out.last=data.last
 return structuredClone(out)
}
export function setup(s,remote,initial=false){
 const doc=remote?.doc||blank()
 s.data.link={device:crypto.randomUUID(),doc,revision:remote?.revision||0,dirty:!remote}
 if(initial){
   s.before={};s.day={}
   capture(s,true)
 }
 materialize(s)
}
export function capture(s,initial=false){
 const l=s.data.link
 if(!l)return
 const after=snapshot(s.data),day=s.data['reading-time']?.daily||{}
 const fields=l.doc.fields
 for(const k of new Set([...Object.keys(s.before),...Object.keys(after)])){
   if(JSON.stringify(after[k])===JSON.stringify(s.before[k]))continue
   const prior=fields[k]
   if(initial&&prior&&(!k.startsWith('pos:')||Date.parse(after[k]?.updatedAt||0)<=Date.parse(prior.v?.updatedAt||0)))continue
   fields[k]={t:Math.max(Date.now(),(prior?.t||0)+1),d:device(s),v:after[k]??null}
   l.dirty=true
 }
 for(const [date,n] of Object.entries(day)){
   const diff=n-(s.day[date]||0)
   if(diff<=0)continue
   const key=date+':'+device(s)
   l.doc.clock[key]=(l.doc.clock[key]||0)+diff
   l.dirty=true
 }
 s.before=after;s.day={...day}
}
export function merge(local,remote){
 for(const [k,x] of Object.entries(remote.fields)){
   const y=local.fields[k]
   if(!y||x.t>y.t||x.t===y.t&&x.d>y.d)local.fields[k]=x
 }
 for(const [k,x] of Object.entries(remote.clock))local.clock[k]=Math.max(local.clock[k]||0,x)
}
export function remember(s){
 s.before=snapshot(s.data);s.day={...s.data['reading-time']?.daily}
}
export function materialize(s){
 const data=s.data,doc=data.link.doc,progress={},library={},history={}
 const time={daily:{},totalSeconds:0}
 for(const [k,{v}] of Object.entries(doc.fields)){
   if(v===null)continue
   if(k==='last'){data.last=v;continue}
   if(k==='goal'){data.prefs={...data.prefs,dailyGoal:v};continue}
   const [field,id]=k.split(':')
   if(!id||!/^[-a-zA-Z0-9_]+$/.test(id)||id in Object.prototype)continue
   if(field==='library')library[id]={ref:id}
   else if(field==='history')history[id]={ref:id}
   else{
     const p=progress[id]??={}
     if(field==='pos')Object.assign(p,v)
     else if(field==='note')(p.notes??=[]).push(v)
     else if(['rating','read','like','paperPage'].includes(field))p[field]=v
   }
 }
 for(const [key,n] of Object.entries(doc.clock)){
   const day=key.split(':')[0]
   time.daily[day]=(time.daily[day]||0)+n;time.totalSeconds+=n
 }
 Object.assign(data,{progress,library,history,'reading-time':time})
 remember(s)
}
