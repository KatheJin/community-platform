import { StrictMode, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ConfigProvider } from 'antd'
import { HealthPanel } from './HealthPanel'
import { Action, Field, Result, useLoad, signedOut, value, home, type Community } from './shared'
import { CommunityPage, PostPage } from './DiscussionPages'
import { ManagePage } from './ManagePage'
import { CasesPage } from './CasesPage'
import { request } from './transport'
import './styles.css'

function Account({register}:{register:boolean}) {
  return <><h1>{register?'Create an account':'Sign in'}</h1>
    <section className="panel"><Action label={register?'Register':'Sign in'} run={async d=>{
      const handle=value(d,'handle'), password=value(d,'password')
      if (register) {
        await request('/api/auth/register','POST',{handle,password}); location.assign('/login?registered=1')
      } else {
        await request('/api/auth/login','POST',new URLSearchParams({username:handle,password})); location.assign('/')
      }
    }}>
      {location.search==='?registered=1' && <p>Account created. Sign in to continue.</p>}
      <label>Handle<input name="handle" required pattern="[a-z][a-z0-9_]{2,31}" maxLength={32} autoComplete="username"/></label>
      {register && <small>Use 3–32 lowercase letters, digits or underscores. Start with a letter.</small>}
      <label>Password<input name="password" type="password" required minLength={register?12:1} maxLength={128} autoComplete={register?'new-password':'current-password'}/></label>
      {register && <small>Use at least 12 characters.</small>}
    </Action><a href={register?'/login':'/register'}>{register?'Already registered? Sign in':'Create an account'}</a></section></>
}

function Discover({user}:{user?:string}) {
  const communities=useLoad<Community[]>('/api/communities')
  const [expanded,setExpanded]=useState(false)
  return <><h1>Communities</h1><div className="columns"><section>
    <Result state={communities}>{items=>items.length ? <ul className="rows">{items.map(c=><li key={c.id}>
      <a href={home(c.id)}>{c.name}</a><small>{c.restricted?'Private':'Public'}</small></li>)}</ul> :
      <p className="empty">No communities are visible yet.</p>}</Result></section>
    <aside className="panel"><h2>Start a community</h2>{user ? <>
      {!expanded && <button onClick={()=>setExpanded(true)}>New community</button>}
      {expanded && <Action label="Create community" run={async d=>{
        const c=await request<{id:number}>('/api/communities','POST',{name:value(d,'name'),restricted:d.has('restricted')})
        location.assign(home(c.id))
      }}><Field label="Community name" name="name" maxLength={80}/><label><input type="checkbox" name="restricted"/>Private community</label></Action>}
    </> : <a href="/login">Sign in to create a community</a>}</aside></div></>
}

function Profile({handle}:{handle:string}) {
  const memberships=useLoad<Community[]>('/api/communities')
  return <><h1>{handle}</h1><section className="panel"><h2>Your communities</h2>
    <Result state={memberships}>{list=>{
      const joined=list.filter(c=>c.role!=='GUEST')
      return joined.length?<ul className="rows">{joined.map(c=><li key={c.id}><a href={home(c.id)}>{c.name}</a><small>{c.role.toLowerCase()}</small></li>)}</ul>:
        <p>You have not joined a community yet. <a href="/discover">Discover communities</a></p>
    }}</Result></section></>
}

function App() {
  const route=location.pathname.replace(/\/$/,'') || '/'
  const session=useLoad<{handle:string}>('/api/auth/me')
  const who=session.data?.handle
  const path=route.split('/')
  let page
  if(route==='/status') page=<><h1>Service status</h1><HealthPanel/></>
  else if(route==='/login' || route==='/register') page=<Account register={route==='/register'}/>
  else if(route==='/profile') page=<Result state={session}>{user=><Profile handle={user.handle}/>}</Result>
  else if(route==='/' || route==='/discover') page=<Discover user={who}/>
  else if(path[1]==='c' && /^\d+$/.test(path[2]??'')) {
    const id=path[2]
    if(!path[3] || path[3]==='boards') page=<CommunityPage id={id} boardId={path[4]} user={who}/>
    else if(path[3]==='posts' && path[4]) page=<PostPage id={id} post={path[4]} user={who}/>
    else if(path[3]==='manage') page=<ManagePage id={id}/>
    else if(path[3]==='cases') page=<CasesPage id={id} user={who}/>
  }
  return <ConfigProvider theme={{token:{colorPrimary:'#265d54',borderRadius:5}}}>
    <header><div className="bar"><a className="brand" href="/">CommunityPlatform</a><nav aria-label="Main navigation">
      <a href="/discover">Discover</a>{who?<><a href="/profile">{who}</a><Action label="Sign out" run={async()=>{await request('/api/auth/logout','POST');location.assign('/')}}/></>:
      <><a href="/login">Sign in</a><a href="/register">Register</a></>}</nav></div></header>
    <main>{session.error && !signedOut(session.error) && <p role="alert">Unable to load your session. <a href={location.href}>Retry</a></p>}
      {page??<h1>Page not found</h1>}</main><footer><a href="/status">View service status</a></footer>
  </ConfigProvider>
}
createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>)
