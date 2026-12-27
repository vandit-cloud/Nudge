// Stands in for the AI companies. It reads src/App.tsx, edits the heading, then finishes, in each
// company's format. It refuses a request that does not return its earlier messages unchanged.
import http from 'node:http'

const KEY = 'test-key-123'
const STEPS = [
  { name: 'read_file', input: { path: 'src/App.tsx' } },
  { name: 'read_file', input: { path: '../outside.txt' } },
  { name: 'edit_file', input: { path: 'src/App.tsx', old_text: 'Shop items', new_text: 'Edited by API' } },
]
const DONE = 'Changed the heading.'

const chatReply = (step) => STEPS[step]
  ? { role: 'assistant', content: null, reasoning_content: `hidden ${step}`, tool_calls: [{ id: `c${step}`, type: 'function', function: { name: STEPS[step].name, arguments: JSON.stringify(STEPS[step].input) }, extra_content: { google: { thought_signature: `sig ${step}` } } }] }
  : { role: 'assistant', content: DONE }
const responsesReply = (step) => STEPS[step]
  ? [{ type: 'reasoning', id: `r${step}`, encrypted_content: `hidden ${step}` }, { type: 'function_call', call_id: `c${step}`, name: STEPS[step].name, arguments: JSON.stringify(STEPS[step].input) }]
  : [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: DONE }] }]
const claudeReply = (step) => STEPS[step]
  ? [{ type: 'thinking', thinking: '', signature: `sig ${step}` }, { type: 'tool_use', id: `c${step}`, ...STEPS[step] }]
  : [{ type: 'text', text: DONE }]

export async function startFakeService() {
  const seen = []
  const server = http.createServer(async (req, res) => {
    let text = ''
    for await (const chunk of req) text += chunk
    const send = (status, data) => res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data))
    if (![req.headers['x-api-key'], req.headers.authorization?.replace('Bearer ', '')].includes(KEY)) return send(401, { error: { message: 'Wrong key' } })
    const path = req.url.split('?')[0]
    if (req.method === 'GET' && path.endsWith('/models')) {
      return send(200, { data: [{ id: 'old-coder', created: 1, display_name: 'Old coder' }, { id: 'text-embedding-9', created: 3 }, { id: 'new-coder', created: 2, display_name: 'New coder' }], has_more: false })
    }
    const body = JSON.parse(text)
    seen.push(body)
    if (body.model === 'old-coder') return send(400, { error: { message: 'This model cannot use tools' } })
    const list = body.messages ?? body.input
    const make = path.endsWith('/responses') ? responsesReply : path.endsWith('/v1/messages') ? claudeReply : chatReply
    const step = list.filter((m) => m.role === 'tool' || m.type === 'function_call_output' || (Array.isArray(m.content) && m.content[0]?.type === 'tool_result')).length
    for (let i = 0; i < step; i++) {
      for (const part of [make(i)].flat()) {
        if (!JSON.stringify(list).includes(JSON.stringify(part))) return send(400, { error: { message: 'Hidden reasoning data is missing' } })
      }
    }
    if (make === responsesReply) return send(200, { status: 'completed', output: make(step) })
    if (make === claudeReply) return send(200, { type: 'message', role: 'assistant', stop_reason: STEPS[step] ? 'tool_use' : 'end_turn', content: make(step) })
    send(200, { choices: [{ finish_reason: STEPS[step] ? 'tool_calls' : 'stop', message: make(step) }] })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  return { url: `http://127.0.0.1:${server.address().port}`, key: KEY, seen, close: () => server.close() }
}
