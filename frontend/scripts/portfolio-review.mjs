import {chromium,expect} from '@playwright/test'
import {mkdir,writeFile} from 'node:fs/promises'
const browser=await chromium.launch()
try{
  for(const [lang,width,height] of [['en',1240,860],['ja',390,844],['zh-CN',768,900]]){
    const page=await browser.newPage({ignoreHTTPSErrors:true,viewport:{width,height}})
    await page.goto('https://localhost:18541/')
    // The document can finish loading before React mounts its first focusable element.
    const skip=page.locator('a.skip')
    await expect(skip).toBeAttached()
    await page.keyboard.press('Tab')
    await expect(skip).toBeFocused()
    await page.keyboard.press('Enter')
    await expect(page.locator('main#content')).toBeFocused()
    await page.locator('header select').selectOption(lang)
    await page.locator('.thread-list .topic').first().waitFor()
    if(await page.locator('.thread-list .topic').count()!==8)throw Error('Missing demo topics')
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Page overflows')
    const links=page.locator('.thread-list .topic')
    const save=async(name)=>{
      const jpg=await page.screenshot({type:'jpeg',quality:65})
      await mkdir('.portfolio-shots',{recursive:true})
      await writeFile('.portfolio-shots/'+name+'.jpg',jpg)
    }
    if(lang!=='zh-CN')await save(lang==='en'?'desktop':'mobile')
    await links.first().click()
    await page.locator('article .markdown').waitFor()
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Post overflows')
    await page.locator('article + section [aria-live="polite"]').waitFor({state:'hidden'})
    if(lang==='en')await save('thread')
    await page.close()
  }
}finally{await browser.close()}
