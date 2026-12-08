import { t, term } from './locale'
import { useState } from 'react'
import { Action, Field, Result, CommunityNav, useLoad, value, api, home, type Community } from './shared'
import { request } from './transport'

interface Review { id:number; post_id:number; reply_id:number|null; author:string; reporter:string; reason:string;
  evidence:string; status:string; reviewer:string|null; rationale:string|null; appeal:string|null; resolution:string|null; moderatable:boolean }
export function CasesPage({id,user}:{id:string;user?:string}) {
  const [rev,refresh]=useState(0)
  const base=api(id)+'/reports', list=useLoad<Review[]>(base,rev), c=useLoad<Community>(api(id))
  return <Result state={c}>{community=><><CommunityNav id={id} c={community}/><h1>{t("Reports and appeals")}</h1>
    <Result state={list}>{items=>items.length?<ul className="rows">{items.map(r=><li key={r.id}>
      <h2>{t('Case #{n}',{n:r.id})} · {term(r.status)}</h2><p>{t('Post #{n}',{n:r.post_id})}{r.reply_id?' · '+t('Comment #{n}',{n:r.reply_id}):''} · {r.author}</p>
      {['OPEN','DISMISSED','RESTORED'].includes(r.status) && <a href={home(id)+'/posts/'+r.post_id+(r.reply_id?'#reply-'+r.reply_id:'')}>{t("View discussion")}</a>}
      <blockquote className="prose">{r.evidence}</blockquote><p>{r.reason}</p>{r.rationale && <p>{t("Decision")} · {r.rationale}</p>}{r.appeal && <p>{t("Appeal")} · {r.appeal}</p>}
      {r.resolution && <p>{t("Review")} · {r.resolution}</p>}
      {r.moderatable && r.author!==user && r.reporter!==user && r.status==='OPEN' && <Action label={t("Decide report")} run={async d=>{
        await request(base+'/'+r.id+'/decision','POST',{outcome:value(d,'outcome'),reason:value(d,'reason')});refresh(v=>v+1)
      }}><label>{t("Outcome")}<select aria-label={t("Outcome")} name="outcome"><option value="DISMISS">{term('DISMISS')}</option><option value="HIDE">{term('HIDE')}</option></select></label><Field name="reason" label={t("Decision reason")} maxLength={500}/></Action>}
      {r.author===user && r.status==='HIDDEN' && <Action label={t("Submit appeal")} run={async d=>{
        await request(base+'/'+r.id+'/appeal','POST',{reason:value(d,'reason')});refresh(v=>v+1)
      }}><Field label={t("Appeal reason")} name="reason" maxLength={500}/></Action>}
      {r.moderatable && r.reviewer!==user && r.author!==user && r.reporter!==user && r.status==='APPEALED' && <Action label={t("Resolve appeal")} run={async d=>{
        await request(base+'/'+r.id+'/review','POST',{outcome:value(d,'outcome'),reason:value(d,'reason')});refresh(v=>v+1)
      }}><label>{t("Review outcome")}<select aria-label={t("Review outcome")} name="outcome"><option value="UPHOLD">{term('UPHOLD')}</option><option value="RESTORE">{term('RESTORE')}</option></select></label><Field label={t("Review reason")} name="reason" maxLength={500}/></Action>}
    </li>)}</ul>:<p className="empty">{t("No cases visible to you.")}</p>}</Result></>}</Result>
}
