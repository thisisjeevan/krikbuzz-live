import test from 'node:test'
import assert from 'node:assert/strict'
process.env.SQLITE_PATH=':memory:'
const {migrate,query,closeDb}=await import('../server/db.ts')
const {tick}=await import('../server/core.ts')
const {api}=await import('../server/api.ts')
test('HTTP contract and roles',async t=>{
 await migrate()
 await tick(true)
 const server=api().listen(0,'127.0.0.1')
 await new Promise(r=>server.once('listening',r))
 t.after(async()=>{server.close();await closeDb()})
 const base='http://127.0.0.1:'+(server.address() as any).port+'/api/'
 let token=''
 const call=(path:string,data?:object)=>fetch(base+path,{method:data?'POST':'GET',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(data)})
 const root='matches/demo/'
 assert.ok((await (await call('health')).json()).ok)
 assert.equal((await (await call('matches')).json())[0].id,'demo')
 assert.equal((await (await call(root+'balls?since=0')).json()).balls[0].seq,1)
 assert.equal((await call(root+'balls?since=-1')).status,400)
 assert.equal((await call('matches/unknown/balls')).status,404)
 assert.equal((await call(root+'simulate',{})).status,401)
 const data={email:'tester@example.com',password:'test-only-123',name:'Tester',role:'admin'}
 const signup=await (await call('auth/signup',data)).json()
 assert.equal(signup.user.role,'fan')
 assert.equal((await call('auth/login',{...data,password:'wrongkey'})).status,401)
 token=(await (await call('auth/login',data)).json()).token
 assert.equal((await call(root+'simulate',{})).status,403)
 await query("UPDATE users SET role='admin' WHERE id=?",signup.user.id)
 assert.equal((await call(root+'simulate',{})).status,200)
})