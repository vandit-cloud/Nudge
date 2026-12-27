import assert from 'node:assert/strict'
import { test } from 'node:test'
import { addLabels, readSource } from '../labels.js'
import { looksSecret } from '../secrets.js'

test('labels HTML tags and components differently', () => {
  const { code } = addLabels('const a = <div>\n  <Button size="s" />\n</div>', 'src/A.tsx')
  assert.equal(code, 'const a = <div data-ve="src/A.tsx:1:11">\n  <Button data-ve-use="src/A.tsx:2:3" size="s" />\n</div>')
})

test('handles generics, dotted names and fragments', () => {
  const { code } = addLabels('const a = <><List<Item> x={1} /><Menu.Item /><React.Fragment key="1" /></>', 'A.tsx')
  assert.match(code, /<List<Item> data-ve-use="A.tsx:1:13" x=/)
  assert.match(code, /<Menu\.Item data-ve-use=/)
  assert.match(code, /<React\.Fragment key="1"/)
})

test('finds tags nested in expressions', () => {
  const { tags } = readSource('const a = <ul>{xs.map((x) => <li key={x}>{x ? <b/> : null}</li>)}</ul>', 'A.jsx')
  assert.deepEqual(tags.map((t) => t.name), ['ul', 'li', 'b'])
})

test('finds list entries, components and the end of body', () => {
  const code = 'const COLS = [\n["Price", 72],\n["Qty"], ["Qty"]]\nexport function Page() { return <body><p title="x"/></body> }'
  const found = readSource(code, 'A.tsx')
  assert.deepEqual(found.listText, { Price: 2, Qty: null })
  assert.equal(found.components.Page, 4)
  assert.match(addLabels(code, 'A.tsx', 'http://x/o.js').code, /<script type="module" src="http:\/\/x\/o\.js" \/><\/body>/)
})

test('secret-looking files are recognised', () => {
  for (const f of ['.env', '.env.local', 'supabase.env', 'live-db-url.txt', 'render-secrets.txt', 'a/server.key']) assert.ok(looksSecret(f), f)
  for (const f of ['.env.example', 'src/lib/env.ts', 'src/secret-santa.tsx', 'package.json']) assert.ok(!looksSecret(f), f)
})
