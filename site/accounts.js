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
  pending=pending.catch(()=>{}).then(()=>flush(s))
  pending.catch(()=>onError('Falha ao salvar a conta. Exporte a biblioteca antes de sair.'))
}
export async function enter(name,password,create){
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
  if(!create) {
    try {
      s.data=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(record.iv)},key,decode(record.data))))
    } catch {throw Error('Nome ou senha incorretos neste dispositivo.')}
  }else await flush(s)
  session=s
}
export async function leave(remove=false){
  await pending
  if(remove) localStorage.removeItem(session.id)
  session=undefined
}
