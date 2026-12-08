import { useEffect, useState } from 'react'
import { Button } from 'antd'
import { readHealth } from './api'

export function HealthPanel() {
  const [attempt, setAttempt] = useState(0)
  const [message, setMessage] = useState('Checking service…')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const controller = new AbortController()
    async function check() {
      try {
        const health = await readHealth(controller.signal)
        if (!controller.signal.aborted) {
          setMessage(health.status === 'UP' ? 'Operational' : `Service status: ${health.status}`)
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setMessage(error instanceof Error ? error.message : 'Unable to check service.')
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    }
    void check()
    return () => controller.abort()
  }, [attempt])

  function refresh() {
    setLoading(true)
    setMessage('Checking service…')
    setAttempt(previous => previous + 1)
  }

  return <section className="panel" aria-labelledby="api-heading">
    <h2 id="api-heading">Community API</h2>
    <p className="status-line" role="status">{message}</p>
    <Button type="primary" loading={loading} onClick={refresh}>Check again</Button>
  </section>
}
