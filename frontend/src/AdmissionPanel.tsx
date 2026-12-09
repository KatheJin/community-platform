import { Action, Field, Result, useLoad, value, api } from './shared'
import { t, dateTime } from './locale'
import { request } from './transport'
import { confirmAction } from './Confirmation'

interface Intent {id:number; kind:'REQUEST'|'INVITE'; recipient:string; expires_at:string}
export function AdmissionPanel({id,owner,rev,changed}:{id:string;owner:boolean;rev:number;changed:()=>void}) {
  const pending=useLoad<Intent[]>(api(id)+'/intents',rev)
  return <section className="panel" id="admissions"><h2>{t('Pending admissions')}</h2>
    <label>{t('Request link')}<input readOnly value={location.origin+'/request-access?community='+id} onFocus={e=>e.target.select()}/></label><small>{t('Share this link with someone who wants to request access.')}</small>
    <Action label={t('Invite member')} run={async d=>{
      await request(api(id)+'/invitations','POST',{handle:value(d,'target')});changed()
    }}><Field label={t('Handle')} name="target" maxLength={32}/></Action>
    <Result state={pending}>{rows=>rows.length?<ul className="rows">{rows.map(row=><li key={row.id}>
      <strong>{row.recipient}</strong> · {t(row.kind==='INVITE'?'Invitation':'Join request')}
      <small>{t('Expires {date}',{date:dateTime(row.expires_at)})}</small><div className="controls">
      {(row.kind==='REQUEST'?['approve','reject']:['revoke']).map(op=><Action key={op} label={t(op==='approve'?'Approve':op==='reject'?'Reject':'Revoke')}
        run={async()=>{await request(api(id)+'/intents/'+row.id+'/'+op,'POST');changed()}}/>)}</div></li>)}</ul>:<p>{t('No pending admissions.')}</p>}</Result>
    {owner && <details><summary>{t('Transfer ownership')}</summary><Action label={t('Transfer ownership')} run={async d=>{
      if(await confirmAction('Transfer ownership and become a member?')){
        await request(api(id)+'/owner','POST',{handle:value(d,'target')});location.assign('/c/'+id)
      }
    }}><Field name="target" label={t('New owner handle')} maxLength={32}/></Action></details>}
  </section>
}
