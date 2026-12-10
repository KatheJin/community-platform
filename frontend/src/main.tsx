import { Home } from './Home'
import { Feed, InboxLink } from './Feed'
import { ApiError } from './transport'
import { SearchPage } from './SearchPage'
import { t, term, currentLocale, selectLocale, subscribe } from './locale'
import enUS from 'antd/locale/en_US'
import zhCN from 'antd/locale/zh_CN'
import jaJP from 'antd/locale/ja_JP'
import { StrictMode, useEffect, useState, useSyncExternalStore, useLayoutEffect } from 'react'
import { createRoot } from 'react-dom/client'
import { ConfigProvider } from 'antd'
import { HealthPanel } from './HealthPanel'
import { Action, Result, useLoad, signedOut, value, home, type Community } from './shared'
import { CommunityPage, PostPage } from './DiscussionPages'
import { ManagePage } from './ManagePage'
import { CasesPage } from './CasesPage'
import { request } from './transport'
import { ProfileDetails, ActivityPage, PublicProfile } from './AccountPages'
import { Confirmation } from './Confirmation'
import './styles.css'

function Account({register,controlled}:{register:boolean;controlled:boolean}) {
  const needsTicket = register && controlled
  const [attempt, setAttempt] = useState(0)
  const ticket = useLoad<{ticket:string}>(needsTicket ? '/api/auth/registration-ticket' : null, attempt)
  const [readyTicket, setReadyTicket] = useState<string>()
  useEffect(() => {
    if (!ticket.data) return
    const token = ticket.data.ticket
    // The server requires two seconds between issuing a ticket and submission.
    const timer = window.setTimeout(() => setReadyTicket(token), 2000)
    return () => window.clearTimeout(timer)
  }, [ticket.data])
  return <><h1>{register?t("Create an account"):t("Sign in")}</h1>
    <section className="panel">{needsTicket && ticket.error && <Result state={ticket}>{() => null}</Result>}
    <Action disabled={needsTicket && (!readyTicket || readyTicket !== ticket.data?.ticket)} label={register?t("Register"):t("Sign in")} run={async d=>{
      const handle=value(d,'handle'), password=value(d,'password')
      if (register) {
        try {
          await request('/api/auth/register','POST',{handle,password,ticket:ticket.data?.ticket,website:value(d,'website')})
        } catch (error) {
          if (needsTicket) {
            setReadyTicket(undefined)
            setAttempt(previous => previous + 1)
          }
          throw error
        }
        location.assign('/login?registered=1')
      } else {
        try {await request('/api/auth/login','POST',new URLSearchParams({username:handle,password}))}
        catch(err){if(err instanceof ApiError && err.status===401)throw new Error('Check your handle and password.');throw err}
        let target:string|null=null
        try{target=sessionStorage.getItem('forum.request.community');sessionStorage.removeItem('forum.request.community')}catch{/* Optional browser storage. */}
        location.assign(target && /^[1-9][0-9]{0,14}$/.test(target)?'/request-access?community='+target:'/')
      }
    }}>
      {location.search==='?changed=1' && <p role="status">{t('Password changed. Sign in again.')}</p>}
      {location.search==='?registered=1' && <p>{t("Account created. Sign in to continue.")}</p>}
      <label>{t("Handle")}<input name="handle" required pattern="[a-z][a-z0-9_]{2,31}" maxLength={32} autoComplete="username"/></label>
      {register && <small>{t("Use 3–32 lowercase letters, digits or underscores. Start with a letter.")}</small>}
      <label>{t("Password")}<input name="password" type="password" required minLength={register?12:1} maxLength={128} autoComplete={register?'new-password':'current-password'}/></label>
      {needsTicket && <input hidden name="website" tabIndex={-1} autoComplete="off"/>}
      {register && <small>{t("Use at least 12 characters.")}</small>}
    </Action><a href={register?'/login':'/register'}>{register?t("Already registered? Sign in"):t("Create an account")}</a></section></>
}

function Discover() {
  const communities=useLoad<Community[]>('/api/communities')
  const [search,setSearch]=useState('')
  return <><div className="masthead"><h1>{t('Community directory')}</h1>
    <label>{t('Search communities')}<input type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label></div>
    <Result state={communities}>{all=>{
      const items=all.filter(c=>c.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))
      return items.length?<ul className="directory">{items.map(c=><li key={c.id}><span aria-hidden="true" className={'avatar tone-'+c.id%4}>{Array.from(c.name)[0]}</span>
        <div><a href={home(c.id)}>{c.name}</a><small>{t(c.restricted?'Private community':'Public community')} · {term(c.role)}</small></div></li>)}</ul>:<p className="empty">{t('No communities are visible yet.')}</p>
    }}</Result></>
}

function Profile({handle}:{handle:string}) {
  const memberships=useLoad<Community[]>('/api/communities')
  return <><div className="profile-heading"><span aria-hidden="true" className="monogram tone-0">{handle[0].toUpperCase()}</span><h1>{handle}</h1></div><ProfileDetails handle={handle}/><div id="saved"><Feed saved/></div><section className="panel"><h2>{t("Your communities")}</h2>
    <Result state={memberships}>{list=>{
      const joined=list.filter(c=>c.role!=='GUEST')
      return joined.length?<ul className="rows">{joined.map(c=><li key={c.id}><a href={home(c.id)}>{c.name}</a><small>{term(c.role)}</small></li>)}</ul>:
        <p>{t("You have not joined a community yet.")} <a href="/discover">{t("Discover communities")}</a></p>
    }}</Result></section></>
}

const antLocales = {en:enUS,'zh-CN':zhCN,ja:jaJP}

function App() {
  const language = useSyncExternalStore(subscribe,currentLocale)
  useLayoutEffect(() => { document.documentElement.lang = language },[language])
  const route=location.pathname.replace(/\/$/,'') || '/'
  const session=useLoad<{handle:string}>('/api/auth/me')
  const site=useLoad<{demo:boolean; controlled?:boolean; registration?:boolean; writes?:boolean}>('/api/site')
  const who=session.data?.handle
  const path=route.split('/')
  let page
  if(route==='/status') page=<><h1>{t("Service status")}</h1><HealthPanel/></>
  else if(route==='/login' || route==='/register') page=<Result state={site}>{mode =>
    route==='/register' && mode.registration===false ? <p>{t('Registration is closed.')}</p> :
    mode.demo ? <a href="/">{t('Community forum')}</a> : <Account register={route==='/register'} controlled={mode.controlled===true}/>
  }</Result>
  else if(route==='/search') page=<SearchPage/>
  else if(route==='/request-access' && signedOut(session.error)) page=<section className="panel"><h1>{t('Request access')}</h1><a href="/login" onClick={()=>{const id=new URLSearchParams(location.search).get('community');if(id && /^[1-9][0-9]{0,14}$/.test(id))sessionStorage.setItem('forum.request.community',id)}}>{t('Sign in')}</a></section>
  else if(route==='/notifications' || route==='/request-access') page=<Result state={session}>{()=> <ActivityPage/>}</Result>
  else if(path[1]==='u' && path[2]) page=<PublicProfile handle={path[2]}/>
  else if(route==='/profile') page=<Result state={session}>{user=><Profile handle={user.handle}/>}</Result>
  else if(route==='/') page=<Home user={who} demo={site.data?.demo===true}/>
  else if(route==='/discover') page=<Discover/>
  else if(path[1]==='c' && /^\d+$/.test(path[2]??'')) {
    const id=path[2]
    if(!path[3] || path[3]==='boards') page=<CommunityPage controlled={site.data?.controlled===true} demo={site.data?.demo===true} id={id} boardId={path[4]} user={who}/>
    else if(path[3]==='posts' && path[4]) page=<PostPage controlled={site.data?.controlled===true} id={id} post={path[4]} user={who}/>
    else if(path[3]==='manage') page=<ManagePage id={id}/>
    else if(path[3]==='cases') page=<CasesPage id={id} user={who}/>
  }
  return <ConfigProvider locale={antLocales[language]} theme={{token:{colorPrimary:'#364ebb',borderRadius:8}}}>
    <a className="skip" href="#content">{t('Skip to content')}</a>
    <header><div className="bar"><a className="brand" href="/"><span className="brand-mark" aria-hidden="true">C</span>CommunityPlatform</a><nav aria-label={t("Main navigation")}>
      <a href="/discover">{t("Discover")}</a><a href="/search">{t('Search')}</a>{who?<><InboxLink/><a href="/profile">{who}</a><details className="user-menu"><summary>{t("Account settings")}</summary><div><a href="/profile">{t("Account settings")}</a><a href="/profile#saved">{t("Saved posts")}</a><Action label={t("Sign out")} run={async()=>{await request('/api/auth/logout','POST');try{Object.keys(sessionStorage).filter(k=>k.startsWith('forum.draft.')).forEach(k=>sessionStorage.removeItem(k))}catch{/* storage unavailable */}location.assign('/')}}/></div></details></>:
      !site.data?.demo && <><a href="/login">{t("Sign in")}</a>{site.data?.registration!==false && <a href="/register">{t("Register")}</a>}</>}<label className="language"><span className="sr-only">{t('Language')}</span><select value={language} onChange={e=>selectLocale(e.target.value)}>
        <option value="en" lang="en">English</option><option value="zh-CN" lang="zh-CN">简体中文</option><option value="ja" lang="ja">日本語</option></select></label></nav></div></header>
    <main className={path[1]==='c'?'tenant':undefined} onInvalidCapture={e=>{
      const field = e.target as HTMLInputElement
      if (field.validity) field.setCustomValidity(t(field.validity.valueMissing?'Fill in this field.':'Enter a valid value.'))
    }} onInputCapture={e=>{const field=e.target as HTMLInputElement;field.setCustomValidity?.('')}} id="content" tabIndex={-1}>{session.error && !signedOut(session.error) && <p role="alert">{t("Unable to load your session.")} <a href={location.href}>{t("Retry")}</a></p>}
      {site.data?.demo && <p className="experiment demo-label">{t('Read-only demo · Sample communities and discussions')}
        {route==='/' && <><br/>{t('For security and ease of maintenance, this public demo is read-only. The platform supports registration, authentication, role-based access control (RBAC), community management, and content editing. These features are disabled in the public demo.')}{' '}
          <a href="https://github.com/KatheJin/community-platform">{t('View the source on GitHub')}</a></>}
      </p>}
      {site.data?.controlled && !site.data.demo && route==='/' && <p className="experiment">{t(site.data.writes?'Join a community to post or reply. You can own up to two communities.':'Posting is paused.')} {t('Posts and replies allow up to 2,000 characters.')} {site.data.registration===false && t('Registration is closed.')} {' '}<a href="https://github.com/KatheJin/community-platform">{t('View the source on GitHub')}</a></p>}
      {site.data?.controlled && !site.data.demo && route==='/' && <details><summary>{t('Posting limits')}</summary>
        <p>{t('Per community: 10 boards and 1,000 posts. Site-wide: 10,000 accounts, 100 communities, 1,000 boards, 10,000 posts and 50,000 replies.')}</p><p>{t('Per account: create 2 communities per hour, 3 boards and 3 posts per 5 minutes, and 5 replies per minute.')}</p></details>}
      {page??<h1>{t("Page not found")}</h1>}</main><footer><a href="/status">{t("View service status")}</a></footer>
  <Confirmation/></ConfigProvider>
}
createRoot(document.getElementById('root')!).render(<StrictMode><App/></StrictMode>)
