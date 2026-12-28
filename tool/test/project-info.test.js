import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'node:test'
import { projectInfo } from '../project-info.js'

test('only changed files are read again, and the answer is always the same as reading everything', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'nudge-info-'))
  const write = (file, text) => fs.writeFileSync(path.join(root, file), text)
  const known = new Map()
  const check = async () => {
    const info = await projectInfo(root, known)
    assert.deepEqual(info, await projectInfo(root))
    return info
  }
  try {
    write('a.tsx', 'export function A() { return <b className="bg-brand">x</b> }')
    write('b.tsx', "const list = ['Price']\nexport const B = () => <A />")
    write('c.css', '@theme { --color-brand: #f00; }')
    assert.equal((await check()).uses.A, 1)
    const [a, b] = ['a.tsx', 'b.tsx'].map((file) => known.get(file))

    write('b.tsx', "\nconst list = ['Price']\nexport const B = () => <><A /><A /></>")
    const changed = await check()
    assert.deepEqual([changed.uses.A, changed.written.B, changed.listText['b.tsx'].Price], [2, 'b.tsx:3', 2])
    assert.equal(known.get('a.tsx'), a) // not read again
    assert.notEqual(known.get('b.tsx'), b)

    fs.rmSync(path.join(root, 'b.tsx'))
    write('d.tsx', 'export function A() { return <i /> }')
    const last = await check()
    assert.deepEqual([last.uses.A, last.written.A, last.listText, known.has('b.tsx')], [undefined, null, {}, false])
  } finally { fs.rmSync(root, { recursive: true, force: true }) }
})
