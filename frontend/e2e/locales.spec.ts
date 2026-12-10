import { test, expect } from '@playwright/test'
import { account, login, send } from './clients'

test('registration status and entry points follow the site gates',async({page})=>{
  let registration=false
  await page.route('**/api/site',route=>route.fulfill({json:{controlled:true,demo:false,writes:true,registration}}))
  for (const open of [false,true]) {
    registration=open
    await page.goto('/')
    await expect(page.locator('footer')).toContainText(open?'Registration is open.':'Registration is closed.')
    await expect(page.locator('header a[href="/register"]')).toHaveCount(open?1:0)
    await expect(page.locator('footer a[href="https://github.com/KatheJin/community-platform"]')).toBeVisible()
    await page.goto('/login')
    await expect(page.locator('main a[href="/register"]')).toHaveCount(open?1:0)
  }
})

test('locale survives navigation and refresh, including management and opaque community names',async({page},info)=>{
  test.setTimeout(90000)
  const owner=account()
  expect((await send(page.request,'/api/auth/register','POST',owner)).status()).toBe(201)
  expect((await login(page.request,owner)).status()).toBe(204)
  const community='Field Notes ・ 観察手帳'
  const {id}=await (await send(page.request,'/api/communities','POST',{name:community,restricted:false})).json()
  const api='/api/communities/'+id
  const board=await (await send(page.request,api+'/boards','POST',{name:'観察記録',restricted:false})).json()
  const post=await (await send(page.request,api+'/boards/'+board.id+'/posts','POST',{title:'River walk / 川沿いの散策',body:'Which birds did you see along the river this morning?'})).json()
  await page.goto('/discover')
  const switcher=page.locator('header select')
  await expect(switcher).toHaveValue('en')
  for(const [locale,width,heading] of [['en',1280,'Community directory'],['ja',390,'コミュニティを探す'],['zh-CN',768,'社区目录']] as const){
    await page.setViewportSize({width,height:850})
    await switcher.selectOption(locale)
    await expect(page.locator('html')).toHaveAttribute('lang',locale)
    await page.reload()
    await expect(page.getByRole('heading',{name:heading,exact:true})).toBeVisible()
    await page.getByRole('searchbox').fill(community)
    await expect(page.getByRole('link',{name:community,exact:true})).toBeVisible()
    await page.screenshot({path:info.outputPath('directory-'+locale+'.png')})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    await page.goto('/c/'+id+'/manage?section=roles')
    await expect(page.locator('select[name="capability"]').first()).toHaveValue('READ')
    await expect(page.locator('select[name="capability"]').first().locator('option:checked')).toHaveText({en:'Read',ja:'閲覧','zh-CN':'读取'}[locale])
    if(locale==='ja'){
      await page.getByLabel('役職名',{exact:true}).fill('READ')
      await page.getByLabel('適用範囲',{exact:true}).selectOption('all')
      await page.getByRole('button',{name:'役職を作成',exact:true}).click()
      await expect(page.locator('strong').filter({hasText:/^READ$/}).first()).toBeVisible()
      const role=(await (await page.request.get(api+'/roles')).json()).find((r:{name:string})=>r.name==='READ')
      expect(role.capability).toBe('READ')
    }
    await page.screenshot({path:info.outputPath('manage-'+locale+'.png')})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    const routes = locale==='ja' ? [['post','/c/'+id+'/posts/'+post.id],['board','/c/'+id+'/boards/'+board.id]] :
      locale==='zh-CN' ? [['profile','/profile'],['inbox','/notifications']] : [['cases','/c/'+id+'/cases']]
    for(const [name,path] of routes){
      await page.goto(path)
      await expect(page.getByRole('heading').first()).toBeVisible()
      await expect(page.locator('main [aria-live="polite"]')).toHaveCount(0)
      expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
      if(name==='board') await expect(page.locator('main nav:empty')).toHaveCount(0)
      if(name==='post'){
        await page.getByRole('button',{name:'投稿を削除'}).click()
        await expect(page.getByRole('dialog')).toBeVisible()
        await expect(page.getByRole('button',{name:'キャンセル'})).toBeFocused()
        await page.keyboard.press('Escape')
        await expect(page.getByRole('dialog')).not.toBeVisible()
        await expect(page.getByRole('heading',{name:'River walk / 川沿いの散策'})).toBeVisible()
      }
      await page.screenshot({path:info.outputPath(name+'-'+locale+'.png')})
    }
    await page.goto('/discover')
  }
})
