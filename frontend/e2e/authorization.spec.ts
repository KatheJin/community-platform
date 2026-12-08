import { test, expect } from '@playwright/test'
import { account, send, login } from './clients'

test('session authentication and scoped permissions are enforced by the API',async({playwright,baseURL})=>{
  test.setTimeout(90000)
  const users=[account(),account(),account()]
  const clients=await Promise.all(users.map(()=>playwright.request.newContext({baseURL})))
  const [a,b,g]=clients
  try {
    expect((await g.get('/api/auth/me')).status()).toBe(401)
    expect((await send(g,'/api/communities','POST',{name:'No session',restricted:false})).status()).toBe(401)
    expect((await a.post('/api/auth/register',{data:users[0]})).status()).toBe(403)
    for(const [i,client] of [a,b].entries()) {
      expect((await send(client,'/api/auth/register','POST',users[i])).status()).toBe(201)
      const duplicate=await send(client,'/api/auth/register','POST',users[i])
      expect(duplicate.status()).toBe(409)
      expect((await duplicate.json()).code).toBe('HANDLE_UNAVAILABLE')
      expect((await login(client,{...users[i],password:'incorrect credentials'})).status()).toBe(401)
      const before=(await client.storageState()).cookies.find(c=>c.name==='JSESSIONID')!
      expect((await login(client,users[i])).status()).toBe(204)
      const after=(await client.storageState()).cookies.find(c=>c.name==='JSESSIONID')!
      expect(after.value).not.toBe(before.value)
      expect(after.sameSite).toBe('Lax')
      expect(await (await client.get('/api/auth/me')).json()).toEqual({handle:users[i].handle})
    }
    const base='/api/communities'
    expect((await send(a,base,'POST',{name:'Missing visibility'})).status()).toBe(400)
    const own=await (await send(a,base,'POST',{name:'Private lab',restricted:true})).json()
    const other=await (await send(b,base,'POST',{name:'Second lab',restricted:true})).json()
    const path=base+'/'+own.id, foreign=base+'/'+other.id
    expect((await b.get(path)).status()).toBe(404)
    expect((await g.get(path)).status()).toBe(404)
    expect((await g.get(path+'/members')).status()).toBe(401)
    expect((await g.get(path+'/reports')).status()).toBe(401)
    expect((await (await b.get(base)).json()).map((c:{id:number})=>c.id)).not.toContain(own.id)
    expect((await send(a,path+'/leave','POST')).status()).toBe(403)
    expect((await send(a,path+'/members','POST',{handle:users[1].handle})).ok()).toBeTruthy()
    const target=path+'/members/'+users[1].handle
    expect((await send(b,target,'PUT',{role:'ADMINISTRATOR'})).status()).toBe(403)
    expect((await send(a,target,'PUT',{role:'MODERATOR'})).ok()).toBeTruthy()
    const boards=[]
    for(const restricted of [true,false]) {
      const board=await (await send(a,path+'/boards','POST',{name:restricted?'Secret':'General',restricted})).json()
      const thread=await (await send(a,path+'/boards/'+board.id+'/posts','POST',{title:'quasar',body:'visible by policy'})).json()
      boards.push({board:board.id,thread:thread.id})
    }
    expect((await b.get(path+'/posts/'+boards[0].thread)).status()).toBe(404)
    expect((await (await b.get(path+'/posts?q=quasar')).json()).length).toBe(1)
    expect((await b.get(foreign+'/posts/'+boards[0].thread)).status()).toBe(404)
    const flags={pinned:true,locked:false,version:1}
    expect((await send(b,path+'/posts/'+boards[1].thread+'/flags','PUT',flags)).status()).toBe(403)
    const grant={name:'Room moderator',boardId:boards[0].board,capability:'MODERATE'}
    expect((await send(b,path+'/roles','POST',grant)).status()).toBe(403)
    expect((await send(a,path+'/roles','POST',grant)).ok()).toBeTruthy()
    const [role]=await (await a.get(path+'/roles')).json()
    const assignment=path+'/roles/'+role.id+'/members/'+users[1].handle
    expect((await send(a,assignment,'PUT')).ok()).toBeTruthy()
    expect((await send(b,path+'/posts/'+boards[0].thread+'/flags','PUT',flags)).ok()).toBeTruthy()
    expect((await send(b,path+'/posts/'+boards[1].thread+'/flags','PUT',flags)).status()).toBe(403)
    expect((await send(a,target,'PUT',{role:'MODERATOR'})).ok()).toBeTruthy()
    expect((await b.get(path+'/posts/'+boards[0].thread)).status()).toBe(200)
    expect((await send(a,path+'/roles/'+role.id,'PUT',{...grant,capability:'READ'})).ok()).toBeTruthy()
    expect((await send(b,path+'/posts/'+boards[0].thread+'/flags','PUT',{...flags,version:2})).status()).toBe(403)
    expect((await send(a,assignment,'DELETE')).ok()).toBeTruthy()
    expect((await b.get(path+'/posts/'+boards[0].thread)).status()).toBe(404)
    expect((await send(a,assignment,'PUT')).ok()).toBeTruthy()
    expect((await send(a,path+'/roles/'+role.id,'DELETE')).ok()).toBeTruthy()
    expect((await b.get(path+'/posts/'+boards[0].thread)).status()).toBe(404)
    expect((await send(a,target,'PUT',{role:'ADMINISTRATOR'})).ok()).toBeTruthy()
    expect((await send(a,foreign+'/boards','POST',{name:'outside',restricted:false})).status()).toBe(404)
    expect((await send(b,path+'/roles','POST',grant)).status()).toBe(403)
    expect((await send(g,'/api/auth/register','POST',users[2])).status()).toBe(201)
    expect((await login(g,users[2])).status()).toBe(204)
    const third=await (await send(g,base,'POST',{name:'Public outside',restricted:false})).json()
    expect((await send(b,base+'/'+third.id+'/boards','POST',{name:'Other tenant',restricted:false})).status()).toBe(403)
    expect((await send(a,path+'/members','POST',{handle:users[2].handle})).ok()).toBeTruthy()
    expect((await send(b,path+'/members/'+users[2].handle,'PUT',{role:'ADMINISTRATOR'})).status()).toBe(403)
    expect((await send(a,target,'PUT',{role:'BANNED'})).ok()).toBeTruthy()
    expect((await b.get(path)).status()).toBe(404)
    expect((await send(a,target,'PUT',{role:'MEMBER'})).ok()).toBeTruthy()
    expect((await b.get(path)).status()).toBe(200)
    expect((await send(b,path+'/leave','POST')).ok()).toBeTruthy()
    expect((await b.get(path)).status()).toBe(404)
    expect((await send(a,path+'/members','POST',{handle:users[1].handle})).ok()).toBeTruthy()
    expect((await send(a,target,'DELETE')).ok()).toBeTruthy()
    expect((await b.get(path)).status()).toBe(404)
    const previous=(await b.storageState()).cookies.find(c=>c.name==='JSESSIONID')!
    expect(previous.httpOnly).toBe(true)
    expect((await send(b,'/api/auth/logout','POST')).status()).toBe(204)
    expect((await b.get('/api/auth/me',{headers:{Cookie:'JSESSIONID='+previous.value}})).status()).toBe(401)
  } finally { await Promise.all(clients.map(c=>c.dispose())) }
})
