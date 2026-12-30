import {DurableObject} from 'cloudflare:workers'
export class Library extends DurableObject {
 constructor(ctx,env){
  super(ctx,env)
  this.db=ctx.storage.sql
  this.db.exec('CREATE TABLE IF NOT EXISTS vault (key INTEGER PRIMARY KEY, revision INTEGER NOT NULL, body TEXT NOT NULL)')
 }
 async transact(action,version,body){
  const row=this.db.exec('SELECT revision FROM vault WHERE key=1').toArray()[0]
  const current=row?.revision||0
  if(action==='read'){
   if(!row)return {status:404}
   if(current===version)return {status:304}
   return {status:200,revision:current,body:this.db.exec('SELECT body FROM vault WHERE key=1').one().body}
  }
  if(current!==version)return {status:409}
  if(action==='delete'){
   this.db.exec('DELETE FROM vault WHERE key=1')
   return {status:200}
  }
  this.db.exec('INSERT OR REPLACE INTO vault VALUES(1,?,?)',current+1,body)
  return {status:200,revision:current+1}
 }
}
export default {
 async fetch(req,env){
  const origin=req.headers.get('Origin')
  const cors={'Access-Control-Allow-Origin':env.FOLIO_ORIGIN,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'Authorization, Content-Type','Access-Control-Max-Age':'7200','Cache-Control':'no-store','Vary':'Origin','X-Content-Type-Options':'nosniff'}
  const reply=(status,data)=>Response.json(data||{status},{status,headers:cors})
  if(origin!==env.FOLIO_ORIGIN||new URL(req.url).pathname!=='/v1')return new Response(null,{status:403})
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors})
  const auth=req.headers.get('Authorization')||''
  if(req.method!=='POST'||!/^Bearer [a-f0-9]{64}$/.test(auth))return reply(401)
  if(+req.headers.get('Content-Length')>1500000)return reply(413)
  const payload=await req.json().catch(()=>null)
  const {action,version,body}=payload||{}
  if(!['read','put','delete'].includes(action)||!Number.isSafeInteger(version)||version<0)return reply(400)
  if(action==='put'&&(typeof body!=='string'||body.length>1450000||body.length<40||!/^[A-Za-z0-9+/=]+$/.test(body)))return reply(400)
  const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(auth)))
  const key=Array.from(hash,x=>x.toString(16).padStart(2,'0')).join('')
  const result=await env.LIBRARIES.getByName(key).transact(action,version,body)
  return result.status===304?reply(200,{unchanged:true}):reply(result.status,result)
 }
}