import {chromium} from '@playwright/test'
import {mkdir,writeFile} from 'node:fs/promises'
const browser=await chromium.launch()
try{
  const page=await browser.newPage({ignoreHTTPSErrors:true})
  for(const [lang,width,height] of [['en',1240,860],['ja',390,844],['zh-CN',768,900]]){
    await page.setViewportSize({width,height})
    await page.goto('https://localhost:18541/')
    await page.locator('header select').selectOption(lang)
    await page.locator('.thread-list .topic').first().waitFor()
    if(await page.locator('.thread-list .topic').count()!==8)throw Error('Missing demo topics')
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Page overflows')
    const links=page.locator('.thread-list .topic')
    const save=async(name)=>{
      const jpg=await page.screenshot({type:'jpeg',quality:65})
      await mkdir('.portfolio-shots',{recursive:true})
      await writeFile('.portfolio-shots/'+name+'.jpg',jpg)
      const data=jpg.toString('base64');for(let i=0;i<data.length;i+=4000)console.log('RC_SHOT '+name+' '+i+' '+data.slice(i,i+4000))
    }
    if(lang!=='zh-CN')await save(lang==='en'?'desktop':'mobile')
    await links.first().click()
    await page.locator('article .markdown').waitFor()
    if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Post overflows')
    if(lang==='en')await save('thread')
  }
}finally{await browser.close()}
