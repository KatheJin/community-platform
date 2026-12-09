import { useEffect, useRef, useState } from 'react'
import { api, home, Result, useLoad, type Board, type Community } from './shared'
import { errorText, t, type Message } from './locale'
import { request } from './transport'

type Mode='FTS'|'KEYWORD'|'SEMANTIC'|'HYBRID'
const labels:Record<Mode,Message>={FTS:'Full text',KEYWORD:'Keyword',SEMANTIC:'Semantic',HYBRID:'Hybrid'}
interface Hit {id:number;board_id:number;board_name:string;title:string;summary:string;author:string}
interface Response {items:Hit[];status:string;effectiveMode:Mode;hasMore:boolean}
interface State {result?:Response;error?:Error;loading?:boolean}
function Results({id,state}:{id:string;state:State}) {
  if(state.loading) return <p aria-live="polite">{t('Searching…')}</p>
  if(state.error) return <p role="alert">{errorText(state.error)}</p>
  if(!state.result) return null
  const {items,status}=state.result
  return <>{status==='MODEL_OFFLINE' && <p role="status">{t('Semantic model unavailable. Showing keyword matches.')}</p>}
    {status==='SHORT_QUERY' && <p role="status">{t('Using keyword search for a single character.')}</p>}
    {items.length?<ul className="rows">{items.map(h=><li key={h.id}><a href={home(id)+'/posts/'+h.id}>{h.title}</a>
      <small>{h.board_name} · {h.author}</small><p>{h.summary}</p></li>)}</ul>:<p className="empty">{t('No matching discussions.')}</p>}</>
}

export function SearchPage(){
  const communities=useLoad<Community[]>('/api/communities')
  const initial=new URLSearchParams(location.search)
  const [selected,select]=useState(initial.get('community')??'')
  return <><h1>{t('Search discussions')}</h1><p className="experiment">{t('Experimental search')} · {t('Semantic')} / {t('Hybrid')}</p><Result state={communities}>{rows=>{
    const id=rows.find(c=>String(c.id)===selected)?.id??rows[0]?.id
    if(!id) return <p className="empty">{t('No communities are visible yet.')}</p>
    return <><label>{t('Community')}<select value={id} onChange={e=>select(e.target.value)}>{rows.map(c=>
      <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
      <SearchForm key={id} id={String(id)} initialBoard={String(id)===initial.get('community')?initial.get('board')??'':''}/></>
  }}</Result></>
}
function SearchForm({id,initialBoard}:{id:string;initialBoard:string}) {
  const boards=useLoad<Board[]>(api(id)+'/boards')
  const [needle,setNeedle]=useState(''),[mode,setMode]=useState<Mode>('HYBRID'),[board,setBoard]=useState(initialBoard)
  const [filter,setFilter]=useState('all')
  const [sort,setSort]=useState('relevance'),[page,setPage]=useState(0),[state,set]=useState<State>({})
  async function submit(next:number){
    set({loading:true});setPage(next)
    try{set({result:await request<Response>(api(id)+'/search','POST',{query:needle,mode,board:Number(board)||null,sort,filter,page:next})})}
    catch(e){set({error:e instanceof Error?e:new Error()})}
  }
  return <><form onSubmit={e=>{e.preventDefault();void submit(0)}} onChange={()=>{set({});setPage(0)}}>
    <fieldset disabled={state.loading} className="filters"><legend>{t('Search options')}</legend>
    <label>{t('Search posts')}<input type="search" required maxLength={512} value={needle} onChange={e=>setNeedle(e.target.value)}/></label>
    <label>{t('Search mode')}<select value={mode} onChange={e=>setMode(e.target.value as Mode)}>
      {Object.entries(labels).map(([v,l])=><option key={v} value={v}>{t(l)}</option>)}</select></label>
    <label>{t('Boards')}<select value={board} onChange={e=>setBoard(e.target.value)}><option value="">{t('All visible boards')}</option>
      {boards.data?.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
    <label>{t('Filter')}<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">{t('All threads')}</option>
      <option value="pinned">{t('Pinned')}</option><option value="locked">{t('Locked')}</option></select></label>
    <label>{t('Order')}<select value={sort} onChange={e=>setSort(e.target.value)}><option value="relevance">{t('Relevance')}</option>
      <option value="newest">{t('Newest')}</option><option value="oldest">{t('Oldest')}</option></select></label>
    <button>{t('Search')}</button></fieldset></form>
    {boards.error && <p role="alert">{errorText(boards.error)}</p>}
    <Results id={id} state={state}/>{state.result && <div className="controls">
    {page>0 && <button onClick={()=>void submit(page-1)}>{t('Previous page')}</button>}
    {state.result.hasMore && <button onClick={()=>void submit(page+1)}>{t('Next page')}</button>}</div>}</>
}
export function Related({id,post,revision}:{id:string;post:string;revision:number}){
  const [state,set]=useState<State>({})
  useEffect(()=>{let active=true;set({loading:true})
    request<Response>(api(id)+'/search/related/'+post,'POST').then(result=>{if(active)set({result})})
      .catch(error=>{if(active)set({error})})
    return ()=>{active=false}
  },[id,post,revision])
  return <section><h2>{t('Related discussions')}</h2><small>{t('Experimental search')}</small><Results id={id} state={state}/></section>
}
export function DuplicateHint({id,board}:{id:string;board:number}){
  const [state,set]=useState<State>({})
  const button=useRef<HTMLButtonElement>(null),generation=useRef(0)
  useEffect(()=>{
    const form=button.current?.form
    const invalidate=()=>{generation.current++;set({})}
    form?.addEventListener('input',invalidate)
    form?.addEventListener('reset',invalidate)
    return ()=>{generation.current++;form?.removeEventListener('input',invalidate);form?.removeEventListener('reset',invalidate)}
  },[])
  return <><button ref={button} type="button" disabled={state.loading} onClick={async e=>{
    const attempt=++generation.current
    const form=e.currentTarget.form
    if(!form)return
    const data=new FormData(form),title=String(data.get('title')??'').trim()
    if(!title){set({error:new Error('INVALID_REQUEST')});return}
    set({loading:true})
    try {
      const result=await request<Response>(api(id)+'/search/duplicates','POST',{board,title,body:String(data.get('body')??'')})
      if(attempt===generation.current)set({result})
    } catch(error){if(attempt===generation.current)set({error:error instanceof Error?error:new Error()})}
  }}>{t('Check for similar posts')}</button><Results id={id} state={state}/></>
}
