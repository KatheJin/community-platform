import { test, expect } from '@playwright/test'
import { account,send,login } from './clients'

test('edit conflicts, board duties, nested comments and filtered pagination',async({playwright,baseURL})=>{
  test.setTimeout(90000)
  const a=await playwright.request.newContext({baseURL}), b=await playwright.request.newContext({baseURL})
  const owner=account(), mod=account()
  try {
    for(const [client,user] of [[a,owner],[b,mod]] as const) {
      expect((await send(client,'/api/auth/register','POST',user)).ok()).toBeTruthy()
      expect((await login(client,user)).ok()).toBeTruthy()
    }
    const {id}=await (await send(a,'/api/communities','POST',{name:'Policy '+owner.handle,restricted:false})).json()
    const c='/api/communities/'+id
    expect((await send(b,c+'/join','POST')).ok()).toBeTruthy()
    expect((await send(a,c+'/members/'+mod.handle,'PUT',{role:'MODERATOR'})).ok()).toBeTruthy()
    const {id:board}=await (await send(a,c+'/boards','POST',{name:'Duty',restricted:true})).json()
    const create=(title:string)=>send(a,c+'/boards/'+board+'/posts','POST',{title,body:'release meeting'})
    const first=await (await create('First draft')).json()
    const path=c+'/posts/'+first.id
    expect((await b.get(path)).status()).toBe(404)
    expect((await send(a,c+'/boards/'+board+'/moderators/'+mod.handle,'PUT')).ok()).toBeTruthy()
    const edit={title:'Revised title',body:'release meeting',version:1}
    expect((await send(b,path,'PUT',edit)).status()).toBe(403)
    expect((await send(a,path,'PUT',edit)).ok()).toBeTruthy()
    expect((await send(a,path,'PUT',edit)).status()).toBe(409)
    const firstReply=await (await send(b,path+'/replies','POST',{body:'Proposal'})).json()
    expect((await send(a,path+'/replies','POST',{body:'Agreed',parentId:firstReply.id})).ok()).toBeTruthy()
    const second=await (await create('Second draft')).json()
    expect((await send(b,c+'/posts/'+second.id+'/replies','POST',{body:'Wrong parent',parentId:firstReply.id})).status()).toBe(404)
    expect((await send(b,path+'/flags','PUT',{pinned:true,locked:false,version:2})).ok()).toBeTruthy()
    for(let i=0;i<19;i++) expect((await create('Note '+i)).ok()).toBeTruthy()
    const listed=await (await b.get(c+'/posts?q=release&sort=oldest')).json()
    expect(listed).toHaveLength(20)
    expect(listed[0].id).toBe(first.id)
    expect(await (await b.get(c+'/posts?q=release&page=1')).json()).toHaveLength(1)
    expect(await (await b.get(c+'/posts?filter=pinned')).json()).toHaveLength(1)
    expect((await send(a,c+'/boards/'+board+'/moderators/'+mod.handle,'DELETE')).ok()).toBeTruthy()
    expect((await b.get(path)).status()).toBe(404)
    expect((await send(a,path+'?version=3','DELETE')).ok()).toBeTruthy()
    expect((await a.get(path)).status()).toBe(404)
    expect(await (await a.get(c+'/posts?filter=pinned')).json()).toHaveLength(0)
  } finally {await Promise.all([a.dispose(),b.dispose()])}
})
