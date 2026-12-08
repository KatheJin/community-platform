import { AdmissionPanel } from './AdmissionPanel'
import { confirmAction } from './Confirmation'
import { t, term, dateTime, errorText } from './locale'
import { useState } from 'react'
import { Action, Field, Result, CommunityNav, api, useLoad, value } from './shared'
import type { Board, Community } from './shared'
import { request } from './transport'

interface Member { handle:string; role:string }
interface Role { id:number; name:string; capability:string; board_id:number|null; holders:string }

export function ManagePage({id}:{id:string}) {
  const [rev,refresh]=useState(0)
  const c=useLoad<Community>(api(id),rev)
  return <Result state={c}>{community=><><CommunityNav id={id} c={community}/><h1>{t("Manage community")}</h1>
    {['OWNER','ADMINISTRATOR'].includes(community.role) && <nav className="subnav" aria-label={t('Manage community')}>
      <a href="#members">{t('Members')}</a><a href="#admissions">{t('Pending admissions')}</a>
      {community.role==='OWNER' && <a href="#permissions">{t('Custom roles')}</a>}<a href="#audit">{t('Recent management activity')}</a>
    </nav>}
    {['OWNER','ADMINISTRATOR'].includes(community.role)?<Members id={id} owner={community.role==='OWNER'} rev={rev} changed={()=>refresh(v=>v+1)}/>:<p role="alert">{t("Management permission required.")}</p>}</>}</Result>
}

function Members({id,owner,rev,changed}:{id:string;owner:boolean;rev:number;changed:()=>void}) {
  const base=api(id), members=useLoad<Member[]>(base+'/members',rev)
  return <><section className="panel" id="members"><h2>{t("Members")}</h2><Action label={t("Add member")} run={async d=>{
    await request(base+'/members','POST',{handle:value(d,'handle')});changed()
  }}><Field label={t("Existing account handle")} name="handle" maxLength={32}/></Action>
  <Result state={members}>{list=><ul className="rows">{list.map(m=><li key={m.handle}><strong>{m.handle}</strong> · {term(m.role)}
    {m.role!=='OWNER' && (owner || ['MEMBER','BANNED'].includes(m.role)) && <div className="controls"><Action label={t('Update {name}',{name:m.handle})} run={async d=>{
      await request(base+'/members/'+m.handle,'PUT',{role:value(d,'role')});changed()
    }}><label>{t('Role for {name}',{name:m.handle})}<select name="role" defaultValue={m.role}>{(owner?['MEMBER','MODERATOR','ADMINISTRATOR','BANNED']:['MEMBER','BANNED']).map(r=><option key={r} value={r}>{term(r)}</option>)}</select></label></Action>
    <Action label={t('Remove {name}',{name:m.handle})} run={async()=>{if(await confirmAction("Remove this member?")){await request(base+'/members/'+m.handle,'DELETE');changed()}}}/></div>}</li>)}</ul>}</Result></section>
    <AdmissionPanel id={id} owner={owner} rev={rev} changed={changed}/>{owner && <Roles id={id} rev={rev} changed={changed}/>}<Audit id={id} rev={rev}/></>
}

function Roles({id,rev,changed}:{id:string;rev:number;changed:()=>void}) {
  const base=api(id)+'/roles', roles=useLoad<Role[]>(base,rev), boards=useLoad<Board[]>(api(id)+'/boards',rev)
  const duties=useLoad<{handle:string;board_id:number}[]>(api(id)+'/duties',rev)
  if (boards.error) return <p role="alert">{errorText(boards.error)} <a href={location.href}>{t("Reload boards")}</a></p>
  if (!boards.data) return <p aria-live="polite">{t("Loading board permissions…")}</p>
  return <section className="panel"><h2>{t("Board moderators")}</h2>
    <Result state={duties}>{list=>list.length?<ul>{list.map(d=><li key={d.board_id+'/'+d.handle}>{d.handle} · {boards.data?.find(b=>b.id===d.board_id)?.name}</li>)}</ul>:<p>{t("No delegated boards.")}</p>}</Result>
    <Action label={t("Apply board duty")} run={async d=>{
      await request(api(id)+'/boards/'+value(d,'board')+'/moderators/'+encodeURIComponent(value(d,'target')),value(d,'operation'));changed()
    }}><Field label={t("Moderator handle")} name="target"/><label>{t("Moderated board")}<select name="board" required>{boards.data?.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      <label>{t("Duty")}<select name="operation"><option value="PUT">{t("Delegate")}</option><option value="DELETE">{t("Revoke")}</option></select></label></Action>
    <h2 id="permissions">{t("Custom roles")}</h2><Action label={t("Create role")} run={async d=>{
    await request(base,'POST',{name:value(d,'name'),boardId:Number(value(d,'board'))||null,capability:value(d,'capability')});changed()
  }}><Field label={t("Role name")} name="name" maxLength={60}/><label>{t("Permission")}<select aria-label={t('Permission')} name="capability"><option value="READ">{term('READ')}</option><option value="WRITE">{term('WRITE')}</option><option value="MODERATE">{term('MODERATE')}</option></select></label>
  <label>{t("Role scope")}<select aria-label={t('Role scope')} name="board" required defaultValue=""><option value="" disabled>{t("Select scope")}</option><option value="all">{t("Community public boards")}</option>{boards.data?.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label></Action>
  <Result state={roles}>{list=>list.length?<ul className="rows">{list.map(r=><li key={r.id}><strong>{r.name}</strong> · {term(r.capability)}
    <small>{boards.data?.find(b=>b.id===r.board_id)?.name??t("Community public boards")} · {r.holders||t("Unassigned")}</small>
    <Action label={t('Apply assignment for {name}',{name:r.name})} run={async d=>{
      await request(base+'/'+r.id+'/members/'+encodeURIComponent(value(d,'target')),value(d,'operation'));changed()
    }}><Field label={t("Member handle")} name="target"/><label>{t("Assignment")}<select name="operation"><option value="PUT">{t("Grant")}</option><option value="DELETE">{t("Revoke")}</option></select></label></Action>
    <details><summary>{t("Edit role")}</summary><Action label={t('Save role {name}',{name:r.name})} run={async d=>{
      await request(base+'/'+r.id,'PUT',{name:value(d,'name'),capability:value(d,'capability'),boardId:Number(value(d,'board'))||null});changed()
    }}><Field label={t("New role name")} name="name" initial={r.name} maxLength={60}/>
      <label>{t("New permission")}<select name="capability" defaultValue={r.capability}><option value="READ">{term('READ')}</option><option value="WRITE">{term('WRITE')}</option><option value="MODERATE">{term('MODERATE')}</option></select></label>
      <label>{t("New scope")}<select aria-label={t('New scope')} name="board" defaultValue={r.board_id??''}><option value="">{t("Community public boards")}</option>{boards.data?.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label></Action>
      <Action label={t('Retire {name}',{name:r.name})} run={async()=>{if(await confirmAction("Retire this role and revoke its assignments?")){await request(base+'/'+r.id,'DELETE');changed()}}}/></details>
    </li>)}</ul>:<p>{t("No custom roles.")}</p>}</Result></section>
}

function Audit({id,rev}:{id:string;rev:number}) {
  const events=useLoad<{id:number;actor:string;action:string;target:string;occurred_at:string}[]>(api(id)+'/audit',rev)
  return <section id="audit"><h2>{t("Recent management activity")}</h2><Result state={events}>{list=><ol className="rows">{list.map(e=><li key={e.id}>{term(e.action)} · {e.actor}<small>{e.target} · {dateTime(e.occurred_at)}</small></li>)}</ol>}</Result></section>
}
