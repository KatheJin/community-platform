import { useState } from 'react'
import { Action, Result, api, home, useLoad, value } from './shared'
import { t, term, dateTime } from './locale'
import { request } from './transport'

interface Bio {handle:string;bio:string;bio_visible:boolean}
interface Post {id:number;community_id:number;title:string}
interface Notice {id:number;kind:string;community_id:number|null;name:string|null;post_id:number|null;unread:boolean;created_at:string}
interface Invitation {id:number;community_id:number;name:string;expires_at:string}

export function PublicProfile({handle}:{handle:string}) {
  const profile=useLoad<Bio>('/api/profiles/'+encodeURIComponent(handle))
  return <Result state={profile}>{p=><section className="panel"><div className="profile-heading"><span className="monogram tone-1" aria-hidden="true">{p.handle[0].toUpperCase()}</span><h1>{p.handle}</h1></div><p className="prose">{p.bio}</p></section>}</Result>
}
export function ProfileDetails({handle}:{handle:string}) {
  const [revision,refresh]=useState(0)
  const profile=useLoad<Bio>('/api/profiles/'+encodeURIComponent(handle),revision)
  const posts=useLoad<Post[]>('/api/profiles/me/posts')
  return <div className="columns"><section className="panel"><h2>{t('Biography')}</h2><Result state={profile}>{p=>
    <Action label={t('Save profile')} run={async d=>{
      await request('/api/profiles/me','PUT',{bio:value(d,'bio'),visible:d.has('visible')});refresh(v=>v+1)
    }}><label>{t('Biography')}<textarea name="bio" defaultValue={p.bio} maxLength={320}/></label>
      <label><input name="visible" type="checkbox" defaultChecked={p.bio_visible}/>{t('Show biography to signed-in users')}</label>
    </Action>}</Result>{revision>0 && <p role="status">{t('Saved.')}</p>}</section><section className="panel"><h2>{t('Your latest posts')}</h2>
    <Result state={posts}>{list=>list.length?<ul>{list.map(p=><li key={p.id}><a href={home(p.community_id)+'/posts/'+p.id}>{p.title}</a></li>)}</ul>:<p>{t('No visible posts.')}</p>}</Result>
    </section><section className="panel"><h2>{t('Account settings')}</h2><Action label={t('Change password')} run={async d=>{
      await request('/api/auth/password','POST',{currentPassword:value(d,'current'),newPassword:value(d,'next')});location.assign('/login?changed=1')
    }}><label>{t('Current password')}<input name="current" type="password" autoComplete="current-password" required maxLength={128}/></label>
      <label>{t('New password')}<input name="next" type="password" autoComplete="new-password" minLength={12} maxLength={128} required/></label></Action></section></div>
}
export function ActivityPage() {
  const [rev,setRev]=useState(0),[sent,setSent]=useState(false)
  const notifications=useLoad<Notice[]>('/api/notifications',rev)
  const invites=useLoad<Invitation[]>('/api/membership/invitations',rev)
  const reload=()=>{setRev(v=>v+1);window.dispatchEvent(new Event('forum-notice'))}
  const shared=new URLSearchParams(location.search).get('community')
  const target=shared && /^[1-9][0-9]{0,14}$/.test(shared)?Number(shared):null
  return <><h1>{t('Notifications')}</h1><div className="columns"><section>
    <Result state={notifications}>{rows=>rows.length?<ul className="rows">{rows.map(n=><li key={n.id}>
      <strong>{term(n.kind)}</strong> · {t(n.unread?'Unread':'Read notification')}
      <small>{dateTime(n.created_at)}</small>
      {n.name && (n.kind==='INVITATION'?<span>{n.name}</span>:<a href={home(n.community_id!)+(n.post_id?'/posts/'+n.post_id:
        ['APPEAL_REVIEWED','REPORT_DECIDED'].includes(n.kind)?'/cases':'')}>{n.name}</a>)}
      {n.unread && <Action label={t('Mark as read')} run={async()=>{await request('/api/notifications/'+n.id+'/read','POST');reload()}}/>}</li>)}</ul>:
      <p className="empty">{t('No notifications.')}</p>}</Result></section>
    <aside className="panel"><h2>{t('Invitations')}</h2><Result state={invites}>{rows=>rows.length?<ul className="rows">{rows.map(i=><li key={i.id}>
      <strong>{i.name}</strong><small>{t('Expires {date}',{date:dateTime(i.expires_at)})}</small>
      <Action label={t('Accept invitation')} run={async()=>{await request(api(String(i.community_id))+'/intents/'+i.id+'/accept','POST');reload()}}/>
    </li>)}</ul>:<p>{t('No invitations.')}</p>}</Result>
    <h2>{t('Join request')}</h2>{target?<Action label={t('Request access')} run={async()=>{
      await request('/api/membership/requests','POST',{communityId:target});setSent(true)
    }}/>:<p>{t('Open an access request link from a community manager.')}</p>}
    {sent && <p role="status">{t('Request submitted.')}</p>}</aside></div></>
}
