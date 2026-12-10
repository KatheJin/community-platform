import { useState } from 'react'
import { blocks, inline } from './markdown'
import { t } from './locale'
import { Action, api, home, value } from './shared'
import { request } from './transport'
import { DuplicateHint } from './SearchPage'

function spans(line:string){return inline(line).map((part,i)=>part.href?<a key={i} href={part.href} rel="nofollow noreferrer">{part.text}</a>:part.code?<code key={i}>{part.text}</code>:part.text)}
export function Markdown({source}:{source:string}){
  return <div className="markdown">{blocks(source).map((b,i)=>{
    if(b.kind==='code')return <pre key={i}><code>{b.lines.join('\n')}</code></pre>
    if(b.kind==='list')return <ul key={i}>{b.lines.map((l,j)=><li key={j}>{spans(l)}</li>)}</ul>
    const Tag=b.kind==='quote'?'blockquote':'p'
    return <Tag key={i}>{spans(b.lines.join('\n'))}</Tag>
  })}</div>
}

type Draft={title:string;body:string;tags:string}
const blank:Draft={title:'',body:'',tags:''}
function readDraft(key:string){
  try {const d=JSON.parse(sessionStorage.getItem(key)??'null')
    if(d && [d.title,d.body,d.tags].every(v=>typeof v==='string')) return d as Draft
  } catch { /* Storage can be disabled. */ }
  return blank
}
export function checkedBody(text:string,controlled:boolean) {
  if (controlled && Array.from(text).length>2000) throw new Error('BODY_TOO_LONG')
  return text
}

export function Composer({id,board,handle,controlled}:{id:string;board:number;handle:string;controlled:boolean}){
  const key='forum.draft.'+handle+'.'+id+'.'+board
  const [draft,set]=useState(()=>readDraft(key)),[preview,toggle]=useState(false)
  const [storageFailed,failed]=useState(false)
  function change(field:keyof Draft,text:string){
    const next={...draft,[field]:text};set(next)
    try {sessionStorage.setItem(key,JSON.stringify(next))}catch{failed(true)}
  }
  return <section className="panel composer"><h2>{t('New discussion')}</h2><Action label={t('Publish post')} run={async d=>{
    const thread=await request<{id:number}>(api(id)+'/boards/'+board+'/posts','POST',{title:value(d,'title'),body:checkedBody(draft.body,controlled),tags:draft.tags.split(',').map(v=>v.trim()).filter(Boolean)})
    try{sessionStorage.removeItem(key)}catch{ /* optional browser storage */ }
    location.assign(home(id)+'/posts/'+thread.id+'?published=1')
  }}>
    <label>{t('Post title')}<input name="title" value={draft.title} onChange={e=>change('title',e.target.value)} required maxLength={160}/></label>
    <label>{t('Post body')}<textarea name="body" value={draft.body} onChange={e=>change('body',e.target.value)} required maxLength={controlled?4000:16000}/></label>
    {controlled && <small>{t('Posts and replies allow up to 2,000 characters.')} {t('Up to three posts per five minutes, 1,000 posts per community and 10,000 across the forum.')}</small>}
    <button type="button" aria-expanded={preview} onClick={()=>toggle(!preview)}>{t('Markdown preview')}</button>
    {preview && <div className="preview"><Markdown source={draft.body}/></div>}
    <label>{t('Tags (comma-separated)')}<input name="tags" value={draft.tags} onChange={e=>change('tags',e.target.value)} maxLength={120}/></label>
    <small>{storageFailed?t('Draft storage unavailable.'):t('Draft saved in this tab.')}</small>
    <DuplicateHint id={id} board={board}/>
  </Action></section>
}
