import {test} from 'node:test'
import assert from 'node:assert/strict'
import {request, ApiError} from '../src/transport.ts'

test('mutations fetch a session CSRF token and send it with JSON',async t=>{
  const calls=t.mock.method(globalThis,'fetch',async (url,options)=>{
    if(url.endsWith('/csrf')) return Response.json({header:'X-CSRF-TOKEN',token:'masked'})
    assert.equal(options.headers.get('X-CSRF-TOKEN'),'masked')
    assert.equal(options.credentials,'same-origin')
    assert.deepEqual(JSON.parse(options.body),{name:'Studio'})
    return new Response(null,{status:204})
  })
  await request('/api/communities','POST',{name:'Studio'})
  assert.equal(calls.mock.calls.length,2)
})

test('permission failure becomes actionable feedback',async t=>{
  t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:403}))
  await assert.rejects(request('/api/communities/1/members'),e=>e instanceof ApiError && e.status===403)
})

test('concurrent first mutations share token acquisition and a later mutation reads the current session',async t=>{
  let fetches=0
  const observed=[]
  t.mock.method(globalThis,'fetch',async (url,options)=>{
    if(url.endsWith('/csrf')) return Response.json({header:'X-CSRF-TOKEN',token:String(++fetches)})
    observed.push(options.headers.get('X-CSRF-TOKEN'))
    return new Response(null,{status:204})
  })
  await Promise.all([request('/first','POST'),request('/second','POST')])
  await request('/after-login','POST')
  assert.deepEqual(observed,['1','1','2'])
})
