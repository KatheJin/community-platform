import { useState } from 'react'
import { Action, Field, Result, CommunityNav, useLoad, value, api, home, type Community } from './shared'
import { request } from './transport'

interface Review { id:number; post_id:number; reply_id:number|null; author:string; reporter:string; reason:string;
  evidence:string; status:string; reviewer:string|null; rationale:string|null; appeal:string|null; resolution:string|null; moderatable:boolean }
export function CasesPage({id,user}:{id:string;user?:string}) {
  const [rev,refresh]=useState(0)
  const base=api(id)+'/reports', list=useLoad<Review[]>(base,rev), c=useLoad<Community>(api(id))
  return <Result state={c}>{community=><><CommunityNav id={id} c={community}/><h1>Reports and appeals</h1>
    <Result state={list}>{items=>items.length?<ul className="rows">{items.map(r=><li key={r.id}>
      <h2>Case #{r.id} · {r.status}</h2><p>Post #{r.post_id}{r.reply_id?' · Comment #'+r.reply_id:''} · {r.author}</p>
      {['OPEN','DISMISSED','RESTORED'].includes(r.status) && <a href={home(id)+'/posts/'+r.post_id+(r.reply_id?'#reply-'+r.reply_id:'')}>View discussion</a>}
      <blockquote className="prose">{r.evidence}</blockquote><p>{r.reason}</p>{r.rationale && <p>Decision · {r.rationale}</p>}{r.appeal && <p>Appeal · {r.appeal}</p>}
      {r.resolution && <p>Review · {r.resolution}</p>}
      {r.moderatable && r.author!==user && r.reporter!==user && r.status==='OPEN' && <Action label="Decide report" run={async d=>{
        await request(base+'/'+r.id+'/decision','POST',{outcome:value(d,'outcome'),reason:value(d,'reason')});refresh(v=>v+1)
      }}><label>Outcome<select aria-label="Outcome" name="outcome"><option>DISMISS</option><option>HIDE</option></select></label><Field name="reason" label="Decision reason" maxLength={500}/></Action>}
      {r.author===user && r.status==='HIDDEN' && <Action label="Submit appeal" run={async d=>{
        await request(base+'/'+r.id+'/appeal','POST',{reason:value(d,'reason')});refresh(v=>v+1)
      }}><Field label="Appeal reason" name="reason" maxLength={500}/></Action>}
      {r.moderatable && r.reviewer!==user && r.author!==user && r.reporter!==user && r.status==='APPEALED' && <Action label="Resolve appeal" run={async d=>{
        await request(base+'/'+r.id+'/review','POST',{outcome:value(d,'outcome'),reason:value(d,'reason')});refresh(v=>v+1)
      }}><label>Review outcome<select aria-label="Review outcome" name="outcome"><option>UPHOLD</option><option>RESTORE</option></select></label><Field label="Review reason" name="reason" maxLength={500}/></Action>}
    </li>)}</ul>:<p className="empty">No cases visible to you.</p>}</Result></>}</Result>
}
