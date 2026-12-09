import { test,expect } from '@playwright/test'
import { account, login, send } from './clients'

test('role settings grant private read access and revoke case visibility immediately',async({browser,baseURL})=>{
  test.setTimeout(90000)
  const sessions=await Promise.all(Array.from({length:3},()=>browser.newContext({baseURL})))
  const users=sessions.map(()=>account())
  try {
    const [owner,reader,moderator]=await Promise.all(sessions.map(c=>c.newPage()))
    for(const [i,p] of [owner,reader,moderator].entries()) {
      expect((await send(p.request,'/api/auth/register','POST',users[i])).ok()).toBeTruthy()
      expect((await login(p.request,users[i])).ok()).toBeTruthy()
    }
    const {id}=await (await send(owner.request,'/api/communities','POST',{name:'Closed rooms',restricted:false})).json()
    const api='/api/communities/'+id
    for(const p of [reader,moderator]) expect((await send(p.request,api+'/join','POST')).ok()).toBeTruthy()
    const createBoard=async(name:string,restricted:boolean)=>(await send(owner.request,api+'/boards','POST',{name,restricted})).json()
    const secret=await createBoard('Planning',true), general=await createBoard('General',false)
    const {id:post}=await (await send(owner.request,api+'/boards/'+secret.id+'/posts','POST',{title:'Schedule',body:'Planning meeting'})).json()
    await owner.goto('/c/'+id+'/manage?section=roles')
    await owner.getByLabel('Role name',{exact:true}).fill('Planning reader')
    await owner.getByLabel('Role scope').selectOption(String(secret.id))
    await owner.getByRole('button',{name:'Create role',exact:true}).click()
    await owner.getByLabel('Member handle',{exact:true}).fill(users[1].handle)
    await owner.getByRole('button',{name:'Apply assignment for Planning reader'}).click()
    await expect.poll(async()=>(await reader.request.get(api+'/posts/'+post)).status()).toBe(200)
    const searchPlanning=async()=>{
      const res=await send(reader.request,api+'/search','POST',{query:'Schedule',mode:'HYBRID'})
      expect(res.status()).toBe(200)
      return (await res.json()).items.map((item:{id:number})=>item.id)
    }
    expect(await searchPlanning()).toContain(post)
    expect((await send(reader.request,api+'/boards/'+secret.id+'/posts','POST',{title:'Denied',body:'Read only'})).status()).toBe(403)
    expect((await send(owner.request,api+'/members/'+users[2].handle,'PUT',{role:'MODERATOR'})).ok()).toBeTruthy()
    expect((await send(owner.request,api+'/boards/'+general.id+'/moderators/'+users[2].handle,'PUT')).ok()).toBeTruthy()
    const {id:ticket}=await (await send(reader.request,api+'/reports','POST',{postId:post,reason:'Review schedule'})).json()
    expect((await (await reader.request.get('/api/notifications')).json()).some((n:{kind:string})=>n.kind==='ROLE_CHANGED')).toBe(true)
    expect(await (await moderator.request.get(api+'/reports')).json()).toEqual([])
    expect((await send(moderator.request,api+'/reports/'+ticket+'/decision','POST',{outcome:'HIDE',reason:'Outside board'})).status()).toBe(404)
    const {id:other}=await (await send(moderator.request,'/api/communities','POST',{name:'Unrelated',restricted:true})).json()
    expect((await send(moderator.request,'/api/communities/'+other+'/reports/'+ticket+'/decision','POST',{outcome:'HIDE',reason:'Wrong tenant'})).status()).toBe(404)
    expect((await owner.request.get('/api/communities/'+other+'/audit')).status()).toBe(404)
    expect((await send(owner.request,api+'/members/'+users[2].handle,'PUT',{role:'ADMINISTRATOR'})).ok()).toBeTruthy()
    expect((await send(moderator.request,api+'/reports/'+ticket+'/decision','POST',{outcome:'DISMISS',reason:'Reviewed'})).ok()).toBeTruthy()
    const caseNotice=(await (await reader.request.get('/api/notifications')).json()).find((n:{kind:string})=>n.kind==='REPORT_DECIDED')
    expect(caseNotice).toBeDefined()
    await owner.getByLabel('Member handle',{exact:true}).fill(users[1].handle)
    await owner.getByLabel('Assignment',{exact:false}).first().selectOption('DELETE')
    await owner.getByRole('button',{name:'Apply assignment for Planning reader'}).click()
    await expect.poll(async()=>(await reader.request.get(api+'/posts/'+post)).status()).toBe(404)
    expect(await searchPlanning()).not.toContain(post)
    expect((await send(reader.request,api+'/search/related/'+post,'POST')).status()).toBe(404)
    expect(await (await reader.request.get(api+'/reports')).json()).toEqual([])
    expect((await send(reader.request,'/api/notifications/'+caseNotice.id+'/read','POST')).status()).toBe(404)
    expect((await (await reader.request.get('/api/notifications')).json()).some((n:{id:number})=>n.id===caseNotice.id)).toBe(false)
  } finally { await Promise.allSettled(sessions.map(c=>c.close())) }
})
