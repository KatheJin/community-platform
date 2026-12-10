import {useState} from 'react'
import {Feed} from './Feed'
import {Action,Field,Result,home,useLoad,value,type Community} from './shared'
import {t} from './locale'
import {request} from './transport'

function Spaces({rows}:{rows:Community[]}){
  return <ul className="space-list">{rows.map(c=><li key={c.id}><span className={'avatar tone-'+c.id%4} aria-hidden="true">{Array.from(c.name)[0]}</span>
    <div><a href={home(c.id)}>{c.name}</a><small>{t(c.restricted?'Private community':'Public community')}</small></div></li>)}</ul>
}

export function Home({user,demo,controlled}:{user?:string;demo:boolean;controlled:boolean}){
  const spaces=useLoad<Community[]>('/api/communities')
  const [create,setCreate]=useState(false)
  return <><div className="masthead"><h1>{t('Community forum')}</h1>{user &&
    <button aria-expanded={create} onClick={()=>setCreate(!create)}>{t('New community')}</button>}</div>
    {create && <section className="panel"><h2>{t('Start a community')}</h2><Action label={t('Create community')} run={async data=>{
      const c=await request<{id:number}>('/api/communities','POST',{name:value(data,'name'),restricted:data.has('restricted')});location.assign(home(c.id))
    }}>{controlled && <small>{t('You can own up to two communities and create two per hour. The forum supports 100 communities.')}</small>}<Field label={t('Community name')} name="name" maxLength={80}/><label><input type="checkbox" name="restricted"/>{t('Private community')}</label></Action></section>}
    <div className="columns"><Feed/><aside className="panel"><Result state={spaces}>{rows=>{
      const joined=rows.filter(c=>c.role!=='GUEST'),publicSpaces=rows.filter(c=>!c.restricted && c.role==='GUEST')
      return <>{joined.length>0 && <><h2>{t('Your spaces')}</h2><Spaces rows={joined}/></>}
        <h2>{t('Community directory')}</h2><Spaces rows={publicSpaces.slice(0,8)}/>
        <a href="/discover">{t('Discover communities')}</a></>
    }}</Result>{!user && !demo && <p><a href="/login">{t('Sign in to create a community')}</a></p>}</aside></div></>
}
