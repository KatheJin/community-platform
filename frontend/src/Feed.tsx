import { useEffect, useState } from 'react'
import { Result, home, useLoad, type Thread } from './shared'
import { dateTime, t } from './locale'
interface Entry extends Thread {community_id:number;community_name:string}
export function Feed({saved=false}:{saved?:boolean}){
  const [order,sort]=useState('newest'),[page,move]=useState(0)
  const result=useLoad<Entry[]>(saved?'/api/bookmarks?page='+page:'/api/discussions?sort='+order+'&page='+page)
  return <section className="feed"><div className="section-head"><h2>{t(saved?'Saved posts':'Discussions')}</h2>
    {!saved && <div className="switch">{(['newest','active'] as const).map(k=><button key={k} aria-pressed={order===k} onClick={()=>{sort(k);move(0)}}>{t(k==='newest'?'Latest discussions':'Recently active')}</button>)}</div>}</div>
    <Result state={result}>{rows=><>{rows.length?<ul className="thread-list">{rows.map(row=><li key={row.id}>
      <span className={'avatar tone-'+(row.community_id%4)} aria-hidden="true">{row.author[0].toUpperCase()}</span>
      <div><small>{row.community_name} / {row.board_name}</small><a className="topic" href={home(row.community_id)+'/posts/'+row.id}>{row.title}</a>
      <small>{row.author} · <time dateTime={row.created_at}>{dateTime(row.created_at)}</time>{row.pinned?' · '+t('Pinned'):''}{row.locked?' · '+t('Locked'):''}</small>
      <div className="tagline">{row.tags?.split(',').filter(Boolean).map(tag=><a className="tag" key={tag} href={home(row.community_id)+'?tag='+encodeURIComponent(tag)}>{tag}</a>)}</div></div>
      <div className="activity"><strong>{row.reply_count}</strong><small>{t('Replies')}</small><time title={t('Last activity')}>{dateTime(row.last_activity)}</time></div></li>)}</ul>:<p className="empty">{t('No visible posts.')}</p>}
      <div className="controls">{page>0 && <button onClick={()=>move(page-1)}>{t('Previous page')}</button>}{rows.length===20 && <button onClick={()=>move(page+1)}>{t('Next page')}</button>}</div></>}</Result></section>
}
export function InboxLink(){
  const [revision,set]=useState(0)
  useEffect(()=>{const notify=()=>set(v=>v+1);window.addEventListener('forum-notice',notify);window.addEventListener('focus',notify)
    return ()=>{window.removeEventListener('forum-notice',notify);window.removeEventListener('focus',notify)}
  },[])
  const count=useLoad<{count:number}>('/api/notifications/unread-count',revision)
  return <a href="/notifications">{t('Notifications')}{Boolean(count.data?.count) && <span className="counter">{count.data!.count}</span>}</a>
}
