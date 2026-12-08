import { randomBytes } from 'node:crypto'
import { request } from '@playwright/test'

const port=Number(process.env.COMMUNITY_API_PORT??18082)
if (!Number.isInteger(port) || port<1 || port>65535) throw new Error('Invalid COMMUNITY_API_PORT')
const baseURL='http://127.0.0.1:'+port
const suffix=randomBytes(5).toString('hex')
const clients=[]
const accounts=[]
try {
  for(const prefix of ['owner','reader']) {
    const client=await request.newContext({baseURL})
    clients.push(client)
    const account={handle:prefix+'_'+suffix,password:randomBytes(20).toString('base64url')}
    accounts.push(account)
    await change(client,'/api/auth/register',account)
    await change(client,'/api/auth/login',{username:account.handle,password:account.password},true)
  }
  const [owner,reader]=clients
  const c=await change(owner,'/api/communities',{name:'Workshop '+suffix,restricted:false})
  const path='/api/communities/'+c.id
  const b=await change(owner,path+'/boards',{name:'Introductions',restricted:false})
  const t=await change(owner,path+'/boards/'+b.id+'/posts',{title:'Welcome to the workshop',body:'Introduce yourself and share a project idea.'})
  await change(reader,path+'/join')
  await change(reader,path+'/posts/'+t.id+'/replies',{body:'I would like to plan a community meetup.'})
  console.log('Community path: /c/'+c.id)
  const published=await owner.get(path+'/posts/'+t.id)
  if (!published.ok() || (await published.json()).replies.length!==1) throw new Error('Demo verification failed.')
  if (!process.argv.includes('--verify')) {
    console.log('Local demo credentials (store privately):')
    for(const a of accounts) console.log(a.handle+' '+a.password)
  }
} finally {
  await Promise.all(clients.map(c=>c.dispose()))
}

async function change(client,path,data,form=false) {
  const csrf=await client.get('/api/auth/csrf')
  if(!csrf.ok()) throw new Error('Start the postgres-profile demo API first.')
  const token=await csrf.json()
  const response=await client.post(path,{headers:{[token.header]:token.token},...(form?{form:data}:{data})})
  if(!response.ok()) throw new Error(path+' returned '+response.status())
  const text=await response.text()
  return text?JSON.parse(text):undefined
}
