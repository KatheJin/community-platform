import {test,expect} from '@playwright/test'
import {account,login,send} from './clients'

test('feed, bookmarks and aggregate counts track current access; changing a password ends older sessions',async({page,playwright,baseURL},info)=>{
  test.setTimeout(90000)
  const owner=account(),reader=account()
  const other=await playwright.request.newContext({baseURL}),old=await playwright.request.newContext({baseURL})
  try{
    for(const [client,user] of [[page.request,owner],[other,reader]] as const){
      expect((await send(client,'/api/auth/register','POST',user)).status()).toBe(201)
      expect((await login(client,user)).status()).toBe(204)
    }
    expect((await login(old,owner)).status()).toBe(204)
    const create=async(path:string,data:object)=>{const r=await send(page.request,path,'POST',data);expect(r.ok()).toBe(true);return r.json()}
    const {id}=await create('/api/communities',{name:'Release workspace '+owner.handle,restricted:true})
    const path='/api/communities/'+id
    const board=await create(path+'/boards',{name:'Lab notes',restricted:false})
    await page.goto('/c/'+id+'/boards/'+board.id)
    await page.getByLabel('Post title').fill('Scoped release notebook')
    await page.getByLabel('Post body').fill('> Evidence\n\n- first\n- second\n\n```js\nconst n = 1\n```\n<b>literal</b> [unsafe](data:text/plain,example) ![remote](https://example.invalid/pic)')
    await page.getByLabel('Tags (comma-separated)').fill('release,java')
    await page.reload()
    await expect(page.getByLabel('Post title')).toHaveValue('Scoped release notebook')
    await page.getByRole('button',{name:'Markdown preview'}).click()
    const preview=page.locator('.preview')
    await expect(preview.locator('pre code')).toHaveText('const n = 1')
    await expect(preview.locator('img,b,a')).toHaveCount(0)
    await page.getByRole('button',{name:'Publish post'}).click()
    await expect(page.getByRole('heading',{name:'Scoped release notebook'})).toBeVisible()
    const pid=Number(new URL(page.url()).pathname.split('/').pop())
    expect((await(await page.request.get(path+'/posts?tag=java')).json()).map((r:{id:number})=>r.id)).toContain(pid)
    expect(await(await page.request.get(path+'/posts?tag=none')).json()).toEqual([])
    expect((await send(other,path+'/posts/'+pid+'/bookmark','PUT')).status()).toBe(404)
    const feed=async()=> (await(await other.get('/api/discussions?sort=active')).json()).map((r:{id:number})=>r.id)
    expect(await feed()).not.toContain(pid)
    expect((await send(page.request,path+'/members','POST',{handle:reader.handle})).ok()).toBe(true)
    expect(await feed()).toContain(pid)
    const url=path+'/posts/'+pid+'/bookmark'
    const writes=await Promise.all([send(other,url,'PUT'),send(other,url,'PUT')])
    expect(writes.every(r=>r.ok())).toBe(true)
    const saved=async()=> (await(await other.get('/api/bookmarks')).json()).map((r:{id:number})=>r.id)
    expect(await saved()).toEqual([pid])
    expect((await other.get(path+'/overview')).status()).toBe(403)
    expect(await(await page.request.get(path+'/overview')).json()).toMatchObject({members:2,posts:1,replies:0,week:1})
    expect((await send(page.request,path+'/members/'+reader.handle,'DELETE')).ok()).toBe(true)
    expect(await saved()).toEqual([])
    expect(await feed()).not.toContain(pid)
    await page.goto('/c/'+id+'/manage')
    await expect(page.getByRole('heading',{name:'Overview'})).toBeVisible()
    await page.screenshot({path:info.outputPath('rc-management.png')})
    const updated=account().password
    expect((await send(page.request,'/api/auth/password','POST',{currentPassword:'incorrect-secret',newPassword:updated})).status()).toBe(403)
    expect((await send(page.request,'/api/auth/password','POST',{currentPassword:owner.password,newPassword:updated})).status()).toBe(204)
    expect((await old.get('/api/auth/me')).status()).toBe(401)
    expect((await login(old,owner)).status()).toBe(401)
    expect((await login(old,{...owner,password:updated})).status()).toBe(204)
    await page.goto('/login')
    await page.getByLabel('Handle',{exact:true}).fill(owner.handle)
    await page.getByLabel('Password',{exact:true}).fill(owner.password)
    await page.getByRole('button',{name:'Sign in',exact:true}).click()
    await expect(page.getByRole('alert')).toHaveText('Check your handle and password.')
  }finally{await other.dispose();await old.dispose()}
})
