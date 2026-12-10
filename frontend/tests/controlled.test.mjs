import test from 'node:test'
import assert from 'node:assert/strict'
import { errorText, selectLocale } from '../src/locale.ts'
import { ApiError } from '../src/transport.ts'

test('controlled error messages and retry intervals are localized', () => {
  try {
    for (const [locale,expected] of [['en','Try again in 37 seconds.'],['zh-CN','请在 37 秒后重试。'],['ja','37秒後にもう一度お試しください。']]) {
      selectLocale(locale)
      assert.equal(errorText(new ApiError(429,'AUTH_THROTTLED',37)),expected)
      for (const code of ['QUOTA_EXHAUSTED','REGISTRATION_CLOSED','WRITES_CLOSED','BODY_TOO_LONG','ACCOUNT_SUSPENDED']) {
        assert.notEqual(errorText(new ApiError(403,code)),errorText(new Error('unknown')))
      }
    }
  } finally { selectLocale('en') }
})
