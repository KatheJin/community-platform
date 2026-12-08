import { expect, type APIRequestContext, type Page } from '@playwright/test'
import { randomBytes } from 'node:crypto'

export const account=()=>({handle:'u'+randomBytes(6).toString('hex'),password:randomBytes(18).toString('base64url')})
export async function send(api:APIRequestContext,path:string,method:string,data?:unknown) {
  const csrf=await api.get('/api/auth/csrf')
  expect(csrf.status()).toBe(200)
  const token=await csrf.json()
  return api.fetch(path,{method,headers:{[token.header]:token.token},data})
}
export async function login(api:APIRequestContext,user:ReturnType<typeof account>) {
  const token=await (await api.get('/api/auth/csrf')).json()
  return api.post('/api/auth/login',{headers:{[token.header]:token.token},form:{username:user.handle,password:user.password}})
}
export async function registerUI(page:Page,user:ReturnType<typeof account>) {
  await page.goto('/register')
  await page.getByLabel('Handle',{exact:true}).fill(user.handle)
  await page.getByLabel('Password',{exact:true}).fill(user.password)
  await page.getByRole('button',{name:'Register',exact:true}).click()
  await expect(page.getByText('Account created. Sign in to continue.')).toBeVisible()
  await page.getByLabel('Handle',{exact:true}).fill(user.handle)
  await page.getByLabel('Password',{exact:true}).fill(user.password)
  await page.getByRole('button',{name:'Sign in',exact:true}).click()
  await expect(page.getByRole('link',{name:user.handle,exact:true})).toBeVisible()
}
