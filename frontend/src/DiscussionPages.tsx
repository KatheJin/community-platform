import { checkedBody, Composer, Markdown } from './Composer'
import { Related } from './SearchPage'
import { confirmAction } from './Confirmation'
import { t, term, dateTime } from './locale'
import { useState } from 'react'
import { Action, Field, Result, CommunityNav, api, home, useLoad, value } from './shared'
import type { Board, Community, Detail, Thread } from './shared'
import { request } from './transport'

export function CommunityPage({id,boardId,user,demo,controlled}:{id:string;boardId?:string;user?:string;demo:boolean;controlled:boolean}) {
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
      if (boardId && !board) return <p role="alert">{t("Board unavailable.")}</p>
      return <><h1>{board?.name??community.name}</h1><p>{community.restricted?t("Private community"):t("Public community")} · {term(community.role)}</p>
      <div className="columns"><section><h2>{t("Discussions")}</h2>
        <form className="filters" method="get"><a href={'/search?community='+id+(boardId?'&board='+boardId:'')}>{t('Search discussions')}</a>
          <label>{t("Tag")}<input name="tag" maxLength={24} defaultValue={query.get("tag")??""}/></label><label>{t("Order")}<select name="sort" defaultValue={query.get('sort')??'newest'}><option value="newest">{t("Newest")}</option><option value="oldest">{t("Oldest")}</option></select></label>
          <label>{t("Filter")}<select name="filter" defaultValue={query.get('filter')??'all'}><option value="all">{t("All threads")}</option><option value="pinned">{t("Pinned")}</option><option value="locked">{t("Locked")}</option></select></label><button>{t("Apply filters")}</button></form>
        <Result state={threads}>{rows=><>{rows.length?<ul className="rows">{rows.map(thread=><li key={thread.id}><a href={home(id)+'/posts/'+thread.id}>{thread.title}</a>
          <div className="tagline">{thread.tags?.split(',').filter(Boolean).map(tag=><a key={tag} className="tag" href={'?tag='+encodeURIComponent(tag)}>{tag}</a>)}</div><small>{thread.pinned?t("Pinned")+' · ':''}{thread.locked?t("Locked")+' · ':''}{thread.board_name} · {thread.author} · {t('Replies')} {thread.reply_count} · {dateTime(thread.last_activity)}</small></li>)}</ul>:<p className="empty">{t("No matching discussions.")}</p>}
          {(page>0 || rows.length===20) && <nav className="subnav">{page>0 && <a href={pageUrl(page-1)}>{t("Previous page")}</a>}{rows.length===20 && <a href={pageUrl(page+1)}>{t("Next page")}</a>}</nav>}</>}</Result>
        {board?.writable && user && <Composer key={board.id} id={id} board={board.id} handle={user} controlled={controlled}/>}
      </section><aside className="panel" id="board-index"><h2>{t("Boards")}</h2>{list.length?<ul>{list.map(b=><li key={b.id}><a href={home(id)+'/boards/'+b.id}>{b.name}</a>{b.private?' · '+t("Private"):''}</li>)}</ul>:<p>{t("No visible boards.")}</p>}
        {['OWNER','ADMINISTRATOR'].includes(community.role) && <Action label={t("Create board")} run={async d=>{
          await request(api(id)+'/boards','POST',{name:value(d,'name'),restricted:d.has('restricted')});reload(rev+1)
        }}>{controlled && <small>{t("Up to three boards per five minutes, 10 per community and 1,000 across the forum.")}</small>}<Field label={t("Board name")} name="name" maxLength={80}/><label><input type="checkbox" name="restricted"/>{t("Private board")}</label></Action>}
        {!demo && community.role==='GUEST' && (user?<Action label={t("Join community")} run={async()=>{await request(api(id)+'/join','POST');reload(rev+1)}}/>:<a href="/login">{t("Sign in to join")}</a>)}
        {!['OWNER','GUEST'].includes(community.role) && <Action label={t("Leave community")} run={async()=>{await request(api(id)+'/leave','POST');location.assign('/')}}/>}
      </aside></div></>
    }}</Result></>}</Result>
}

export function PostPage({id,post,user,controlled}:{id:string;post:string;user?:string;controlled:boolean}) {
  const [rev,reload]=useState(0), [parent,setParent]=useState<number|null>(null)
  const [edit,setEdit]=useState(false), [report,setReport]=useState<number|null|undefined>(undefined)
  const [commentPublished,setCommentPublished]=useState(false)
  const path=api(id)+'/posts/'+post
  const replyPage=Number(new URLSearchParams(location.search).get('replyPage')??0)
  const detail=useLoad<Detail>(path+'?replyPage='+replyPage,rev), c=useLoad<Community>(api(id),rev)
  return <Result state={c}>{community=><><CommunityNav id={id} c={community}/><Result state={detail}>{thread=>{
    const update=()=>reload(v=>v+1)
    return <><a href={home(id)+'/boards/'+thread.board_id}>{thread.board_name}</a><h1>{thread.title}</h1>
      <p>{user ? <a href={'/u/'+thread.author}>{thread.author}</a> : thread.author} · {dateTime(thread.created_at)}{thread.pinned?' · '+t("Pinned"):''}{thread.locked?' · '+t("Locked"):''}</p>
      {location.search==='?published=1' && <p role="status">{t('Discussion published.')}</p>}
      <div className="tagline">{thread.tags?.split(',').filter(Boolean).map(tag=><a key={tag} className="tag" href={home(id)+'?tag='+encodeURIComponent(tag)}>{tag}</a>)}</div>
      <article><Markdown source={thread.body}/></article>
      {user && <Action label={t(thread.saved?'Remove bookmark':'Save post to bookmarks')} run={async()=>{await request(path+'/bookmark',thread.saved?'DELETE':'PUT');update()}}/>}
      {thread.writable && !thread.locked && thread.author===user && <div className="controls"><button onClick={()=>setEdit(!edit)}>{t("Edit post")}</button>
        <Action label={t("Delete post")} run={async()=>{if(await confirmAction("Delete this post?")) {await request(path+'?version='+thread.version,'DELETE');location.assign(home(id))}}}/></div>}
      {edit && <Action label={t("Save post")} run={async d=>{await request(path,'PUT',{title:value(d,'title'),body:checkedBody(value(d,'body'),controlled),version:thread.version});setEdit(false);update()}}>
        <Field label={t("Post title")} name="title" initial={thread.title} maxLength={160}/><Field label={t("Post body")} name="body" type="textarea" initial={thread.body} maxLength={controlled?4000:16000}/>{controlled && <small>{t("Posts and replies allow up to 2,000 characters.")}</small>}</Action>}
      {thread.moderatable && <Action label={t("Save moderation settings")} run={async d=>{
        await request(path+'/flags','PUT',{locked:d.has('locked'),pinned:d.has('pinned'),version:thread.version});update()
      }}><div className="controls"><label><input type="checkbox" name="pinned" defaultChecked={thread.pinned}/>{t("Pin post")}</label>
        <label><input type="checkbox" name="locked" defaultChecked={thread.locked}/>{t("Lock post")}</label></div></Action>}
      <Related id={id} post={post} revision={rev}/><h2>{t("Comments")}</h2>{!thread.replies.length && <p className="empty">{t("No comments yet.")}</p>}
      <ol id="replies" className="rows comments">{thread.replies.map(r=><li key={r.id} id={'reply-'+r.id}>
        <strong>{r.author}</strong>{r.parent_id && <small>{thread.replies.some(parent=>parent.id===r.parent_id)?<a href={'#reply-'+r.parent_id}>{t('Reply to comment #{n}',{n:r.parent_id})}</a>:t('Reply to comment #{n}',{n:r.parent_id})}</small>}<Markdown source={r.body}/>
        <div className="controls">{thread.writable && !thread.locked && <button aria-label={t('Reply to #{n}',{n:r.id})} onClick={()=>setParent(r.id)}>{t('Reply')}</button>}
        {community.role!=='GUEST' && r.author!==user && <button aria-label={t('Report comment #{n}',{n:r.id})} onClick={()=>setReport(r.id)}>{t('Report comment')}</button>}</div></li>)}</ol>
      {(replyPage>0 || thread.hasMoreReplies) && <nav className="controls" aria-label={t("Comments")}>{replyPage>0 && <a href={'?replyPage='+(replyPage-1)+'#replies'}>{t("Previous page")}</a>}{thread.hasMoreReplies && <a href={'?replyPage='+(replyPage+1)+'#replies'}>{t("Next page")}</a>}</nav>}
      {commentPublished && <p role="status">{t("Comment published.")}</p>}
      {thread.writable && !thread.locked && <Action label={t("Publish comment")} run={async d=>{
        await request(path+'/replies','POST',{body:checkedBody(value(d,'body'),controlled),parentId:parent});setParent(null);setCommentPublished(true);update()
      }}>{parent!==null && <button type="button" aria-label={t('Cancel reply to #{n}',{n:parent})} onClick={()=>setParent(null)}>{t('Cancel reply')}</button>}
        <Field label={t("Comment")} name="body" type="textarea" maxLength={4000}/>{controlled && <small>{t("Posts and replies allow up to 2,000 characters.")} {t("Up to five replies per minute and 50,000 across the forum.")}</small>}</Action>}
      {community.role!=='GUEST' && thread.author!==user && <button onClick={()=>setReport(null)}>{t("Report post")}</button>}
      {report!==undefined && <Action label={t("Submit report")} run={async d=>{
        await request(api(id)+'/reports','POST',{postId:thread.id,replyId:report,reason:value(d,'reason')});location.assign(home(id)+'/cases')
      }}><Field label={t("Reason for report")} name="reason" maxLength={500}/></Action>}</>
  }}</Result></>}</Result>
}
