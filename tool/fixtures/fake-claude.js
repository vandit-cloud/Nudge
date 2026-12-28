// Stands in for Claude Code in tests. It checks how it was started and edits files in the current folder.
import fs from 'node:fs'

let prompt = ''
for await (const chunk of process.stdin.setEncoding('utf8')) prompt += chunk
const answer = (data) => console.log(JSON.stringify({ type: 'result', subtype: 'success', is_error: false, ...data }))
const replace = (file, from, to) => fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(from, to))

const args = process.argv.slice(2)
if (!args.includes('--restricted') || args[args.indexOf('--tools') + 1] !== 'Read,Edit,Grep,Glob') {
  answer({ is_error: true, result: 'started without limits' })
} else if (prompt.includes('"Wait"')) {
  replace('src/App.tsx', 'Shop items', 'Half done')
  setTimeout(() => {}, 60_000)
} else if (prompt.includes('"Break"')) {
  replace('src/App.tsx', 'Shop items', 'Broken')
  answer({ is_error: true, result: 'Usage limit reached' })
} else if (prompt.includes('"Stray"')) {
  replace('src/App.tsx', 'Shop items', 'Stray')
  replace('src/Button.tsx', 'px-4', 'px-6')
  fs.writeFileSync('src/new.ts', 'export {}\n')
  answer({ result: 'Changed the heading.' })
} else if (prompt.includes('"Types"')) {
  replace('src/App.tsx', 'Shop items', 'Types')
  replace('src/Button.tsx', /onClick\?:/, 'onPress:')
  answer({ result: 'Changed the heading.' })
} else {
  replace('src/App.tsx', 'Shop items', 'Our items')
  answer({ result: 'Changed the heading to Our items.' })
}
