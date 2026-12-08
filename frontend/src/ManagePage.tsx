import { useState } from 'react'
import { Action, Field, Result, CommunityNav, api, useLoad, value } from './shared'
import type { Board, Community } from './shared'
import { request } from './transport'

interface Member { handle:string; role:string }
interface Role { id:number; name:string; capability:string; board_id:number|null; holders:string }

export function ManagePage({id}:{id:string}) {
  const [rev,refresh]=useState(0)
  const c=useLoad<Community>(api(id),rev)
  return <Result state={c}>{community=><><CommunityNav id={id} c={community}/><h1>Manage community</h1>
    {['OWNER','ADMINISTRATOR'].includes(community.role)?<Members id={id} owner={community.role==='OWNER'} rev={rev} changed={()=>refresh(v=>v+1)}/>:<p role="alert">Management permission required.</p>}</>}</Result>
}

function Members({id,owner,rev,changed}:{id:string;owner:boolean;rev:number;changed:()=>void}) {
  const base=api(id), members=useLoad<Member[]>(base+'/members',rev)
  return <><section className="panel"><h2>Members</h2><Action label="Add member" run={async d=>{
    await request(base+'/members','POST',{handle:value(d,'handle')});changed()
  }}><Field label="Existing account handle" name="handle" maxLength={32}/></Action>
  <Result state={members}>{list=><ul className="rows">{list.map(m=><li key={m.handle}><strong>{m.handle}</strong> · {m.role}
    {m.role!=='OWNER' && (owner || ['MEMBER','BANNED'].includes(m.role)) && <div className="controls"><Action label={'Update '+m.handle} run={async d=>{
      await request(base+'/members/'+m.handle,'PUT',{role:value(d,'role')});changed()
    }}><label>Role for {m.handle}<select name="role" defaultValue={m.role}>{(owner?['MEMBER','MODERATOR','ADMINISTRATOR','BANNED']:['MEMBER','BANNED']).map(r=><option key={r}>{r}</option>)}</select></label></Action>
    <Action label={'Remove '+m.handle} run={async()=>{if(window.confirm('Remove this member?')){await request(base+'/members/'+m.handle,'DELETE');changed()}}}/></div>}</li>)}</ul>}</Result></section>
    {owner && <Roles id={id} rev={rev} changed={changed}/>}<Audit id={id} rev={rev}/></>
}

function Roles({id,rev,changed}:{id:string;rev:number;changed:()=>void}) {
  const base=api(id)+'/roles', roles=useLoad<Role[]>(base,rev), boards=useLoad<Board[]>(api(id)+'/boards',rev)
  const duties=useLoad<{handle:string;board_id:number}[]>(api(id)+'/duties',rev)
  if (boards.error) return <p role="alert">{boards.error.message} <a href={location.href}>Reload boards</a></p>
  if (!boards.data) return <p aria-live="polite">Loading board permissions…</p>
  return <section className="panel"><h2>Board moderators</h2>
    <Result state={duties}>{list=>list.length?<ul>{list.map(d=><li key={d.board_id+'/'+d.handle}>{d.handle} · {boards.data?.find(b=>b.id===d.board_id)?.name}</li>)}</ul>:<p>No delegated boards.</p>}</Result>
    <Action label="Apply board duty" run={async d=>{
      await request(api(id)+'/boards/'+value(d,'board')+'/moderators/'+encodeURIComponent(value(d,'target')),value(d,'operation'));changed()
    }}><Field label="Moderator handle" name="target"/><label>Moderated board<select name="board" required>{boards.data?.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
      <label>Duty<select name="operation"><option value="PUT">Delegate</option><option value="DELETE">Revoke</option></select></label></Action>
    <h2>Custom roles</h2><Action label="Create role" run={async d=>{
    await request(base,'POST',{name:value(d,'name'),boardId:Number(value(d,'board'))||null,capability:value(d,'capability')});changed()
  }}><Field label="Role name" name="name" maxLength={60}/><label>Permission<select name="capability"><option>READ</option><option>WRITE</option><option>MODERATE</option></select></label>
  <label>Role scope<select name="board" required defaultValue=""><option value="" disabled>Select scope</option><option value="all">Community public boards</option>{boards.data?.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label></Action>
  <Result state={roles}>{list=>list.length?<ul className="rows">{list.map(r=><li key={r.id}><strong>{r.name}</strong> · {r.capability}
    <small>{boards.data?.find(b=>b.id===r.board_id)?.name??'Community public boards'} · {r.holders||'Unassigned'}</small>
    <Action label={'Apply assignment for '+r.name} run={async d=>{
      await request(base+'/'+r.id+'/members/'+encodeURIComponent(value(d,'target')),value(d,'operation'));changed()
    }}><Field label="Member handle" name="target"/><label>Assignment<select name="operation"><option value="PUT">Grant</option><option value="DELETE">Revoke</option></select></label></Action>
    <details><summary>Edit role</summary><Action label={'Save role '+r.name} run={async d=>{
      await request(base+'/'+r.id,'PUT',{name:value(d,'name'),capability:value(d,'capability'),boardId:Number(value(d,'board'))||null});changed()
    }}><Field label="New role name" name="name" initial={r.name} maxLength={60}/>
      <label>New permission<select name="capability" defaultValue={r.capability}><option>READ</option><option>WRITE</option><option>MODERATE</option></select></label>
      <label>New scope<select name="board" defaultValue={r.board_id??''}><option value="">Community public boards</option>{boards.data?.map(b=><option key={b.id} value={b.id}>{b.name}</option>)}</select></label></Action>
      <Action label={'Retire '+r.name} run={async()=>{if(window.confirm('Retire this role and revoke its assignments?')){await request(base+'/'+r.id,'DELETE');changed()}}}/></details>
    </li>)}</ul>:<p>No custom roles.</p>}</Result></section>
}

function Audit({id,rev}:{id:string;rev:number}) {
  const events=useLoad<{id:number;actor:string;action:string;target:string;occurred_at:string}[]>(api(id)+'/audit',rev)
  return <section><h2>Recent management activity</h2><Result state={events}>{list=><ol className="rows">{list.map(e=><li key={e.id}>{e.action} · {e.actor}<small>{e.target} · {new Date(e.occurred_at).toLocaleString()}</small></li>)}</ol>}</Result></section>
}
