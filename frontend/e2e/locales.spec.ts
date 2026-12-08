import { test, expect } from '@playwright/test'
import { account, login, send } from './clients'

test('locale survives navigation and refresh, including management and opaque community names',async({page},info)=>{
  const owner=account()
  expect((await send(page.request,'/api/auth/register','POST',owner)).status()).toBe(201)
  expect((await login(page.request,owner)).status()).toBe(204)
  const community='Field Notes ・ 観察手帳'
  const {id}=await (await send(page.request,'/api/communities','POST',{name:community,restricted:false})).json()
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
    await page.goto('/c/'+id+'/manage')
    await expect(page.locator('select[name="capability"]').first()).toHaveValue('READ')
    await expect(page.locator('select[name="capability"]').first().locator('option:checked')).toHaveText({en:'Read',ja:'閲覧','zh-CN':'读取'}[locale])
    await page.screenshot({path:info.outputPath('manage-'+locale+'.png')})
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
    await page.goto('/discover')
  }
})
