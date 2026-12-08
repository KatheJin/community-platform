import { t, term, errorText } from './locale'
import { useEffect, useState } from 'react'
import { Button } from 'antd'
import { readHealth } from './api'

export function HealthPanel() {
  const [attempt, setAttempt] = useState(0)
  const [status,setStatus] = useState<string>('')
  const [error,setError] = useState<Error | null>(null)
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    const controller = new AbortController()
    async function check() {
      try {
        const health = await readHealth(controller.signal)
        if (!controller.signal.aborted) {
          setStatus(health.status)
        }
      } catch (error) {
        if (!controller.signal.aborted) {
          setError(error instanceof Error ? error : new Error())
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
    setError(null)
    setAttempt(previous => previous + 1)
  }

  return <section className="panel" aria-labelledby="api-heading">
    <h2 id="api-heading">{t("Community API")}</h2>
    <p className="status-line" role="status">{loading ? t('Checking service…') : error ? errorText(error) : status === 'UP' ? t('Operational') : t('Service status: {name}',{name:term(status)})}</p>
    <Button type="primary" loading={loading} onClick={refresh}>{t("Check again")}</Button>
  </section>
}
