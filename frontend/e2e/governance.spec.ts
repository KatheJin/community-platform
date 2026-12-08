import { test, expect } from '@playwright/test'
import { account, send, login } from './clients'

test('a scoped report removes a comment and an independent review restores it',async({browser,baseURL})=>{
  test.setTimeout(90000)
  const sessions=await Promise.all(Array.from({length:4},()=>browser.newContext({baseURL})))
  const users=sessions.map(()=>account())
  try {
    const pages=await Promise.all(sessions.map(s=>s.newPage()))
    for (const [i,p] of pages.entries()) {
      expect((await send(p.request,'/api/auth/register','POST',users[i])).status()).toBe(201)
      expect((await login(p.request,users[i])).status()).toBe(204)
    }
    const [owner,author,reporter,reviewer]=pages
    const {id}=await (await send(owner.request,'/api/communities','POST',{name:'Appeals '+users[0].handle,restricted:false})).json()
    const api='/api/communities/'+id, url='/c/'+id
    for(const p of pages.slice(1)) expect((await send(p.request,api+'/join','POST')).ok()).toBeTruthy()
    expect((await send(owner.request,api+'/members/'+users[3].handle,'PUT',{role:'ADMINISTRATOR'})).ok()).toBeTruthy()
    const {id:board}=await (await send(owner.request,api+'/boards','POST',{name:'Meeting',restricted:false})).json()
    const {id:post}=await (await send(author.request,api+'/boards/'+board+'/posts','POST',{title:'Quasar session',body:'Details'})).json()
    const {id:comment}=await (await send(author.request,api+'/posts/'+post+'/replies','POST',{body:'Content for review'})).json()
    await reporter.goto(url+'/posts/'+post)
    await reporter.getByRole('button',{name:'Report comment #'+comment}).click()
    await reporter.getByLabel('Reason for report').fill('Review this comment')
    await reporter.getByRole('button',{name:'Submit report'}).click()
    await expect(reporter.getByRole('heading',{name:/Case #.*OPEN/})).toBeVisible()
    const [ticket]=await (await reporter.request.get(api+'/reports')).json()
    const path=api+'/reports/'+ticket.id
    expect((await send(reporter.request,path+'/decision','POST',{outcome:'HIDE',reason:'own report'})).status()).toBe(403)
    await owner.goto(url+'/cases')
    await owner.getByLabel('Outcome',{exact:true}).selectOption('HIDE')
    await owner.getByLabel('Decision reason').fill('Hide pending review')
    await owner.getByRole('button',{name:'Decide report'}).click()
    await expect(owner.getByRole('heading',{name:/Case #.*HIDDEN/})).toBeVisible()
    expect((await (await reporter.request.get(api+'/posts/'+post)).json()).replies).toHaveLength(0)
    await author.goto(url+'/cases')
    await author.getByLabel('Appeal reason').fill('Please reconsider the context')
    await author.getByRole('button',{name:'Submit appeal'}).click()
    await expect(author.getByRole('heading',{name:/Case #.*APPEALED/})).toBeVisible()
    expect((await send(owner.request,path+'/review','POST',{outcome:'RESTORE',reason:'same reviewer'})).status()).toBe(403)
    await reviewer.goto(url+'/cases')
    await reviewer.getByLabel('Review outcome').selectOption('RESTORE')
    await reviewer.getByLabel('Review reason').fill('Context verified')
    await reviewer.getByRole('button',{name:'Resolve appeal'}).click()
    await expect(reviewer.getByRole('heading',{name:/Case #.*RESTORED/})).toBeVisible()
    expect((await (await reporter.request.get(api+'/posts/'+post)).json()).replies).toHaveLength(1)
    const postCase=await (await send(reporter.request,api+'/reports','POST',{postId:post,reason:'Thread review'})).json()
    const decisions=await Promise.all([owner,reviewer].map(p=>send(p.request,api+'/reports/'+postCase.id+'/decision','POST',{outcome:'HIDE',reason:'Hide thread'})))
    expect(decisions.map(r=>r.status()).sort()).toEqual([200,409])
    expect((await author.request.get(api+'/posts/'+post)).status()).toBe(404)
    expect(await (await reporter.request.get(api+'/posts?q=quasar')).json()).toHaveLength(0)
    const actions=(await (await owner.request.get(api+'/audit')).json()).map((r:{action:string})=>r.action)
    expect(actions).toEqual(expect.arrayContaining(['HIDE','APPEAL','RESTORE']))
    expect((await reporter.request.get(api+'/audit')).status()).toBe(403)
  } finally { await Promise.allSettled(sessions.map(s=>s.close())) }
})
