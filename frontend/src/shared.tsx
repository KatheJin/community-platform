import { t, errorText } from './locale'
import { useState, useEffect, type FormEvent, type ReactNode } from 'react'
import { Button } from 'antd'
import { ApiError, request } from './transport'

export interface Community { id:number; name:string; restricted:boolean; role:string }
export interface Board { id:number; name:string; private:boolean; writable:boolean; moderatable:boolean }
export interface Thread { tags:string; reply_count:number; last_activity:string; id:number; title:string; author:string; board_id:number; board_name:string; pinned:boolean; locked:boolean; created_at:string }
export interface Reply { id:number; body:string; author:string; parent_id:number|null }
export interface Detail extends Thread { saved:boolean; hasMoreReplies:boolean; body:string; version:number; writable:boolean; moderatable:boolean; replies:Reply[] }

export function useLoad<T>(path: string | null, refresh = 0) {
  const [state,set] = useState<{data?:T; error?:Error}>({})
  useEffect(() => {
    let active = true
    set({})
    if (path===null) return
    request<T>(path).then(data => { if (active) set({data}) })
      .catch(error => { if (active) set({error}) })
    return () => { active = false }
  },[path,refresh])
  return state
}

export function Result<T>({state,children}:{state:{data?:T;error?:Error};children:(value:T)=>ReactNode}) {
  if (state.error) return <p role="alert">{errorText(state.error)} <a href={location.href}>{t("Reload")}</a></p>
  if (state.data === undefined) return <p aria-live="polite">{t("Loading…")}</p>
  return <>{children(state.data)}</>
}

export function Action({label,run,children,disabled=false}:{label:string;disabled?:boolean;run:(data:FormData)=>Promise<void>;children?:ReactNode}) {
  const [pending,setPending] = useState(false)
  const [error,setError] = useState<Error | null>(null)
  async function submit(e:FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (pending || disabled) return
    const form=e.currentTarget
    setPending(true); setError(null)
    try { await run(new FormData(form)); form.reset() }
    catch (err) { setError(err instanceof Error ? err : new Error()) }
    finally { setPending(false) }
  }
  return <form onSubmit={submit} className="action">{children}
    <Button htmlType="submit" disabled={disabled} loading={pending}>{label}</Button>
    {error && <span role="alert">{errorText(error)}</span>}</form>
}

export function Field({label,name,type='text',maxLength,initial}:{label:string;name:string;type?:string;maxLength?:number;initial?:string}) {
  return <label>{label}{type === 'textarea' ?
    <textarea name={name} required maxLength={maxLength} defaultValue={initial}/> :
    <input name={name} type={type} required maxLength={maxLength} defaultValue={initial}/>}</label>
}
export function value(data:FormData,key:string) { return String(data.get(key) ?? '') }
export function signedOut(error?:Error) { return error instanceof ApiError && error.status===401 }
export const api=(id:string)=>`/api/communities/${id}`
export const home=(id:string|number)=>`/c/${id}`
export function CommunityNav({id,c}:{id:string;c:Community}) {
  return <nav className="subnav" aria-label={t("Community")}>
    <span className={'monogram tone-'+(c.id%4)} aria-hidden="true">{Array.from(c.name)[0]}</span>
    <a href={home(id)}>{c.name}</a>
    <a href={home(id)+'#board-index'}>{t('Boards')}</a>
    {c.role!=='GUEST' && <a href={home(id)+'/cases'}>{t("Reports and appeals")}</a>}
    {['OWNER','ADMINISTRATOR'].includes(c.role) && <a href={home(id)+'/manage'}>{t("Manage community")}</a>}
  </nav>
}
