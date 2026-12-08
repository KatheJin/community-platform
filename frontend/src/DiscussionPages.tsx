import { useState } from 'react'
import { Action, Field, Result, CommunityNav, api, home, useLoad, value } from './shared'
import type { Board, Community, Detail, Thread } from './shared'
import { request } from './transport'

export function CommunityPage({id,boardId,user}:{id:string;boardId?:string;user?:string}) {
  const [rev,reload]=useState(0)
  const c=useLoad<Community>(api(id),rev), boards=useLoad<Board[]>(api(id)+'/boards',rev)
  const query=new URLSearchParams(location.search)
  if(boardId) query.set('board',boardId)
  const page=Number(query.get('page')??0)
  const threads=useLoad<Thread[]>(api(id)+'/posts?'+query,rev)
  function pageUrl(num:number) { const params=new URLSearchParams(location.search);params.set('page',String(num));return '?'+params }
  return <Result state={c}>{community=><><CommunityNav id={id} c={community}/>
    <Result state={boards}>{list=>{
      const board=list.find(b=>String(b.id)===boardId)
      if (boardId && !board) return <p role="alert">Board unavailable.</p>
      return <><h1>{board?.name??community.name}</h1><p>{community.restricted?'Private community':'Public community'} · {community.role.toLowerCase()}</p>
      <div className="columns"><section><h2>Discussions</h2>
        <form className="filters" method="get"><label>Search posts<input name="q" defaultValue={query.get('q')??''} maxLength={160}/></label>
          <label>Order<select name="sort" defaultValue={query.get('sort')??'newest'}><option value="newest">Newest</option><option value="oldest">Oldest</option></select></label>
          <label>Filter<select name="filter" defaultValue={query.get('filter')??'all'}><option value="all">All threads</option><option value="pinned">Pinned</option><option value="locked">Locked</option></select></label><button>Apply filters</button></form>
        <Result state={threads}>{rows=><>{rows.length?<ul className="rows">{rows.map(t=><li key={t.id}><a href={home(id)+'/posts/'+t.id}>{t.title}</a>
          <small>{t.pinned?'Pinned · ':''}{t.locked?'Locked · ':''}{t.board_name} · {t.author}</small></li>)}</ul>:<p className="empty">No matching discussions.</p>}
          <nav className="subnav">{page>0 && <a href={pageUrl(page-1)}>Previous page</a>}{rows.length===20 && <a href={pageUrl(page+1)}>Next page</a>}</nav></>}</Result>
        {board?.writable && <section className="panel"><h2>New discussion</h2><Action label="Publish post" run={async d=>{
          const t=await request<{id:number}>(api(id)+'/boards/'+board.id+'/posts','POST',{title:value(d,'title'),body:value(d,'body')})
          location.assign(home(id)+'/posts/'+t.id)
        }}><Field label="Post title" name="title" maxLength={160}/><Field label="Post body" name="body" type="textarea" maxLength={16000}/></Action></section>}
      </section><aside className="panel"><h2>Boards</h2>{list.length?<ul>{list.map(b=><li key={b.id}><a href={home(id)+'/boards/'+b.id}>{b.name}</a>{b.private?' · Private':''}</li>)}</ul>:<p>No visible boards.</p>}
        {['OWNER','ADMINISTRATOR'].includes(community.role) && <Action label="Create board" run={async d=>{
          await request(api(id)+'/boards','POST',{name:value(d,'name'),restricted:d.has('restricted')});reload(rev+1)
        }}><Field label="Board name" name="name" maxLength={80}/><label><input type="checkbox" name="restricted"/>Private board</label></Action>}
        {community.role==='GUEST' && (user?<Action label="Join community" run={async()=>{await request(api(id)+'/join','POST');reload(rev+1)}}/>:<a href="/login">Sign in to join</a>)}
        {!['OWNER','GUEST'].includes(community.role) && <Action label="Leave community" run={async()=>{await request(api(id)+'/leave','POST');location.assign('/')}}/>}
      </aside></div></>
    }}</Result></>}</Result>
}

export function PostPage({id,post,user}:{id:string;post:string;user?:string}) {
  const [rev,reload]=useState(0), [parent,setParent]=useState<number|null>(null)
  const [edit,setEdit]=useState(false), [report,setReport]=useState<number|null|undefined>(undefined)
  const path=api(id)+'/posts/'+post
  const detail=useLoad<Detail>(path,rev), c=useLoad<Community>(api(id),rev)
  return <Result state={c}>{community=><><CommunityNav id={id} c={community}/><Result state={detail}>{t=>{
    const update=()=>reload(v=>v+1)
    return <><a href={home(id)+'/boards/'+t.board_id}>{t.board_name}</a><h1>{t.title}</h1>
      <p>{t.author} · {new Date(t.created_at).toLocaleString()}{t.pinned?' · Pinned':''}{t.locked?' · Locked':''}</p>
      <article className="prose">{t.body}</article>
      {t.writable && !t.locked && t.author===user && <div className="controls"><button onClick={()=>setEdit(!edit)}>Edit post</button>
        <Action label="Delete post" run={async()=>{if(window.confirm('Delete this post?')) {await request(path+'?version='+t.version,'DELETE');location.assign(home(id))}}}/></div>}
      {edit && <Action label="Save post" run={async d=>{await request(path,'PUT',{title:value(d,'title'),body:value(d,'body'),version:t.version});setEdit(false);update()}}>
        <Field label="Post title" name="title" initial={t.title} maxLength={160}/><Field label="Post body" name="body" type="textarea" initial={t.body} maxLength={16000}/></Action>}
      {t.moderatable && <Action label="Save moderation settings" run={async d=>{
        await request(path+'/flags','PUT',{locked:d.has('locked'),pinned:d.has('pinned'),version:t.version});update()
      }}><div className="controls"><label><input type="checkbox" name="pinned" defaultChecked={t.pinned}/>Pin post</label>
        <label><input type="checkbox" name="locked" defaultChecked={t.locked}/>Lock post</label></div></Action>}
      <h2>Comments</h2>{!t.replies.length && <p className="empty">No comments yet.</p>}
      <ol className="rows comments">{t.replies.map(r=><li key={r.id} id={'reply-'+r.id}>
        <strong>{r.author}</strong>{r.parent_id && <small>Reply to comment #{r.parent_id}</small>}<p className="prose">{r.body}</p>
        <div className="controls">{t.writable && !t.locked && <button onClick={()=>setParent(r.id)}>Reply to #{r.id}</button>}
        {community.role!=='GUEST' && r.author!==user && <button onClick={()=>setReport(r.id)}>Report comment #{r.id}</button>}</div></li>)}</ol>
      {t.writable && !t.locked && <Action label="Publish comment" run={async d=>{
        await request(path+'/replies','POST',{body:value(d,'body'),parentId:parent});setParent(null);update()
      }}>{parent!==null && <button type="button" onClick={()=>setParent(null)}>Cancel reply to #{parent}</button>}
        <Field label="Comment" name="body" type="textarea" maxLength={4000}/></Action>}
      {community.role!=='GUEST' && t.author!==user && <button onClick={()=>setReport(null)}>Report post</button>}
      {report!==undefined && <Action label="Submit report" run={async d=>{
        await request(api(id)+'/reports','POST',{postId:t.id,replyId:report,reason:value(d,'reason')});location.assign(home(id)+'/cases')
      }}><Field label="Reason for report" name="reason" maxLength={500}/></Action>}</>
  }}</Result></>}</Result>
}
