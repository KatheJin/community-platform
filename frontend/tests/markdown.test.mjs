import test from 'node:test'
import assert from 'node:assert/strict'
import {blocks,inline,linkTarget} from '../src/markdown.ts'
test('markdown preserves literals, limits links and never emits an image element',()=>{
  for(const url of ['javascript:noop','data:text/plain,test','//host/path','https://u:p@example.org','https://exa mple.org']) assert.equal(linkTarget(url),undefined)
  assert.equal(linkTarget('https://example.org/guide'),'https://example.org/guide')
  assert.deepEqual(inline('![diagram](https://example.org/pic)').filter(n=>n.text),[{text:'diagram'}])
  assert.deepEqual(blocks('<b>literal</b>')[0].lines,['<b>literal</b>'])
  assert.deepEqual(blocks('> observation\n\n- one\n- two\n```js\nconst n=1\n```').map(b=>b.kind),['quote','list','code'])
})
