import { test } from 'node:test'
import assert from 'node:assert/strict'
import { messages } from '../src/messages.ts'
import { translate, asLocale, selectLocale, term, errorText } from '../src/locale.ts'

test('every locale preserves every interpolation argument', () => {
  const slots = text => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort()
  for (const [key, values] of Object.entries(messages)) {
    assert.equal(values.length,2)
    for (const value of values) {
      assert.ok(value.trim(),key)
      assert.deepEqual(slots(value),slots(key),key)
    }
  }
  assert.equal(asLocale('unsupported'),'en')
  assert.equal(translate('ja','Role for {name}',{name:'Member'}),'Member の役職')
})

test('codes are localized while untrusted error details stay private', () => {
  selectLocale('zh-CN')
  assert.equal(term('MODERATOR'),'版主')
  assert.equal(errorText(new Error('FORBIDDEN')),'你没有执行此操作的权限。')
  assert.equal(errorText(new Error('database internal detail')),'请求失败，请重试。')
  selectLocale('en')
})
