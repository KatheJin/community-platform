import { test, expect } from '@playwright/test'
import { account, login, send } from './clients'

test('search, recommendations and composer hints use live authorized posts in three languages',async({page,playwright,baseURL},info)=>{
  test.setTimeout(120000)
  const owner=account(), real=process.env.SEARCH_REAL==='1'
  expect((await send(page.request,'/api/auth/register','POST',owner)).status()).toBe(201)
  expect((await login(page.request,owner)).status()).toBe(204)
  const create=async(path:string,data:unknown)=>{
    const res=await send(page.request,path,'POST',data)
    expect(res.ok()).toBeTruthy()
    return res.json()
  }
  const tenant=await create('/api/communities',{name:'Cycle club '+owner.handle,restricted:false})
  const api='/api/communities/'+tenant.id
  const board=await create(api+'/boards',{name:'Workshop',restricted:false})
  const secret=await create(api+'/boards',{name:'Committee',restricted:true})
  const post=(boardId:number,title:string,body:string)=>create(api+'/boards/'+boardId+'/posts',{title,body})
  const title='Patching a bicycle tyre', body='Locate the puncture, patch the inner tube, then inflate the repaired bicycle tyre.'
  const visible=await post(board.id,title,body)
  const other=await post(board.id,title+' at home',body)
  const guest=await playwright.request.newContext({baseURL})
  try {
    const query=real?'自転車のタイヤがパンクしたらどうやって修理しますか？':title
    const lookup=async(mode:string,text:string)=>{
      const res=await send(guest,api+'/search','POST',{query:text,mode})
      expect(res.status()).toBe(200)
      return res.json()
    }
    if(real) await expect.poll(async()=> (await lookup('SEMANTIC',query)).items.map((r:{id:number})=>r.id),
      {timeout:45000}).toEqual(expect.arrayContaining([visible.id,other.id]))
    const modes=['FTS','KEYWORD','SEMANTIC','HYBRID']
    const before=[]
    for(const mode of modes) before.push(await lookup(mode,title))
    const privatePost=await post(secret.id,title,body)
    if(real) await expect.poll(async()=>{
      const res=await send(page.request,api+'/search','POST',{query:title,mode:'SEMANTIC',board:secret.id})
      return (await res.json()).items.map((r:{id:number})=>r.id)
    },{timeout:45000}).toContain(privatePost.id)
    for(const [i,mode] of modes.entries()) expect(await lookup(mode,title)).toEqual(before[i])
    const recommendations=await send(guest,api+'/search/related/'+visible.id,'POST')
    expect(recommendations.status()).toBe(200)
    const ids=(await recommendations.json()).items.map((r:{id:number})=>r.id)
    expect(ids).toContain(other.id)
    expect(ids).not.toContain(visible.id)
    expect(ids).not.toContain(privatePost.id)
    expect((await send(guest,api+'/search/related/'+privatePost.id,'POST')).status()).toBe(404)
    const closed=await create('/api/communities',{name:'Private cycle club',restricted:true})
    for(const mode of modes) expect((await send(guest,'/api/communities/'+closed.id+'/search','POST',{query:title,mode})).status()).toBe(404)
    await page.goto('/search?community='+tenant.id+'&board='+board.id)
    for(const [locale,heading,width] of [['en','Search discussions',1280],['zh-CN','搜索讨论',768],['ja','スレッドを検索',390]] as const){
      await page.setViewportSize({width,height:850})
      await page.locator('header select').selectOption(locale)
      await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible()
      const form=page.locator('form').filter({has:page.getByRole('searchbox')})
      await form.getByRole('searchbox').fill(query)
      await form.getByRole('button').click()
      await expect(page.getByRole('link',{name:title,exact:true})).toBeVisible()
      if(!real) await expect(page.getByRole('status').filter({hasText:/keyword|关键词|キーワード/i})).toBeVisible()
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
      await page.screenshot({path:info.outputPath('search-'+locale+'.png')})
    }
    await page.locator('header select').selectOption('en')
    await page.goto('/c/'+tenant.id+'/boards/'+board.id)
    await page.getByLabel('Post title').fill(title)
    await page.getByLabel('Post body').fill(body)
    const composer=page.locator('form').filter({has:page.getByLabel('Post title')})
    await composer.getByRole('button',{name:'Check for similar posts'}).click()
    await expect(composer.getByRole('link',{name:title,exact:true})).toBeVisible()
    await expect(composer.getByRole('button',{name:'Publish post'})).toBeEnabled()
    await page.getByLabel('Post title').fill('A different discussion')
    await expect(composer.getByRole('link',{name:title,exact:true})).toHaveCount(0)
  } finally {await guest.dispose()}
})
