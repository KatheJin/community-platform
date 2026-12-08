import { readdir,readFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'

const root=new URL('../test-results/',import.meta.url)
const files=(await readdir(root,{recursive:true})).filter(p=>p.endsWith('.png')).sort()
if (!files.length) throw new Error('Missing browser screenshots')
const sources=await Promise.all(files.map(async p=>'data:image/png;base64,'+(await readFile(new URL(p,root))).toString('base64')))
const browser=await chromium.launch()
try {
  const page=await browser.newPage({viewport:{width:900,height:320*Math.ceil(files.length/3)}})
  await page.setContent('<style>*{box-sizing:border-box}body{margin:0;display:grid;grid-template-columns:repeat(3,1fr);background:white}figure{margin:0;height:320px;text-align:center;font:12px sans-serif}img{width:100%;height:294px;object-fit:contain;display:block}</style>')
  await page.evaluate(async({sources,files})=>{
    for(const [i,src] of sources.entries()){
      const figure=document.createElement('figure'), image=document.createElement('img')
      image.src=src; figure.append(image,files[i].split('/').pop());document.body.append(figure)
      await image.decode()
    }
  },{sources,files})
  const preview=await page.screenshot({type:'jpeg',quality:70})
  const base64=preview.toString('base64')
  for(let i=0;i<base64.length;i+=5000) console.log('BETA_PREVIEW '+i+' '+base64.slice(i,i+5000))
} finally {await browser.close()}
