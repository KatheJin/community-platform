import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { Button, ConfigProvider } from 'antd'
import { HealthPanel } from './HealthPanel'
import './styles.css'

const route = window.location.pathname.replace(/\/$/, '') || '/'
const overview = route === '/'
const status = route === '/status'

function App() {
  return (
    <ConfigProvider theme={{ token: { colorPrimary: '#245d50', borderRadius: 6, fontFamily: 'system-ui, sans-serif' } }}>
      <header><div className="bar">
        <a className="brand" href="/">CommunityPlatform</a>
        <nav aria-label="Main navigation">
          <a href="/" aria-current={overview ? 'page' : undefined}>Overview</a>
          <a href="/status" aria-current={status ? 'page' : undefined}>Service status</a>
        </nav>
      </div></header>
      <main>
        {overview ? <>
          <h1>Community workspace</h1>
          <p className="intro">Independent communities with their own members, boards and moderation teams.</p>
          <section className="panel"><h2>Platform availability</h2>
            <p>Check the current response from the community service.</p>
            <Button type="primary" href="/status">View service status</Button>
          </section>
        </> : status ? <>
          <h1>Service status</h1>
          <p className="intro">Check the connection between this workspace and the community API.</p>
          <HealthPanel />
        </> : <>
          <h1>Page not found</h1><Button href="/">Return to overview</Button>
        </>}
      </main>
    </ConfigProvider>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
