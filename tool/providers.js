import Anthropic from '@anthropic-ai/sdk'
import { TOOLS } from './file-tools.js'

const MAX_STEPS = 40
// Models that cannot chat or edit code: speech, pictures, search indexes and so on.
const NOT_FOR_CODE = /(^|[-_/.:])(embed(ding)?s?|moderation|image|imagen|audio|transcribe|realtime|live|whisper|tts|speech|voice|dall-e|sora|veo|davinci|babbage|guard|rerank|ocr|aqa|instruct)([-_/.:\d]|$)/i

/**
 * The companies the tool knows. style is how to talk to them:
 * anthropic (their SDK), responses (OpenAI's own format), or chat (the format most others share).
 * key matches the start of their keys, where that is distinctive.
 */
export const PROVIDERS = {
  openai: { name: 'OpenAI (ChatGPT)', style: 'responses', baseUrl: 'https://api.openai.com/v1', key: /^sk-(proj|svcacct)-/ },
  anthropic: { name: 'Anthropic (Claude)', style: 'anthropic', baseUrl: 'https://api.anthropic.com', key: /^sk-ant-/ },
  google: { name: 'Google (Gemini)', style: 'chat', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', key: /^(AIza|AQ\.)/ },
  openrouter: { name: 'OpenRouter', style: 'chat', baseUrl: 'https://openrouter.ai/api/v1', key: /^sk-or-/ },
  groq: { name: 'Groq', style: 'chat', baseUrl: 'https://api.groq.com/openai/v1', key: /^gsk_/ },
  xai: { name: 'xAI (Grok)', style: 'chat', baseUrl: 'https://api.x.ai/v1', key: /^xai-/ },
  deepseek: { name: 'DeepSeek', style: 'chat', baseUrl: 'https://api.deepseek.com' },
  mistral: { name: 'Mistral', style: 'chat', baseUrl: 'https://api.mistral.ai/v1' },
  ollama: { name: 'Ollama (on this computer)', style: 'chat', baseUrl: 'http://127.0.0.1:11434/v1', noKey: true },
  other: { name: 'Other (OpenAI-compatible)', style: 'chat', custom: true, noKey: true },
}

function explain(name, status, message = '') {
  const detail = String(message).slice(0, 300)
  if (status === 401 || status === 403) return `${name} did not accept the API key. ${detail}`
  if (status === 402 || status === 429) return `${name} says a usage limit or credit limit was reached. ${detail}`
  if (status === 404) return `${name} could not find that model or address. ${detail}`
  return `${name} answered with an error (${status}). ${detail}`
}

async function request(ai, path, { body, signal, method } = {}) {
  for (let attempt = 0; ; attempt++) {
    let response
    try {
      response = await fetch(ai.baseUrl + path, {
        method: method ?? (body ? 'POST' : 'GET'),
        headers: { 'Content-Type': 'application/json', ...(ai.key && { Authorization: `Bearer ${ai.key}` }) },
        body: body && JSON.stringify(body),
        redirect: 'error', // a redirect could carry the key somewhere else
        signal: signal ?? AbortSignal.timeout(20_000),
      })
    } catch (error) {
      if (signal?.aborted) throw error
      throw new Error(`${ai.name} could not be reached at ${ai.baseUrl}.`, { cause: error })
    }
    const text = await response.text()
    if (response.ok) {
      try { return JSON.parse(text) } catch { throw new Error(`${ai.name} sent an answer the tool could not read.`) }
    }
    const wait = Number(response.headers.get('retry-after')) || 2 ** attempt
    if ((response.status === 429 || response.status >= 500) && attempt < 2 && wait <= 20) {
      await new Promise((resolve) => setTimeout(resolve, wait * 1000))
      signal?.throwIfAborted()
      continue
    }
    let message = text
    try {
      const data = JSON.parse(text)
      const error = [data].flat()[0]?.error ?? data
      message = typeof error === 'string' ? error : error.message ?? error.detail ?? text
    } catch { /* not JSON: show it as it is */ }
    throw new Error(explain(ai.name, response.status, message))
  }
}

// authToken is cleared so that a sign-in left in the environment is not sent as well.
const anthropicClient = (ai) => new Anthropic({ apiKey: ai.key, authToken: null, baseURL: ai.baseUrl })

/** Models this key can use for editing code, newest first where the company says how old they are. */
export async function listModels(ai) {
  let models
  if (ai.style === 'anthropic') {
    models = []
    try {
      for await (const model of anthropicClient(ai).models.list()) models.push({ id: model.id, label: model.display_name })
    } catch (error) { throw anthropicError(ai, error) }
    return models
  }
  const { data } = await request(ai, ai.provider === 'openrouter' ? '/models?supported_parameters=tools' : '/models')
  if (!Array.isArray(data)) throw new Error(`${ai.name} did not send a list of models.`)
  models = data.filter((m) => m.id && !NOT_FOR_CODE.test(m.id) && m.capabilities?.function_calling !== false)
  if (ai.provider === 'ollama') {
    const checked = await Promise.all(models.map((m) =>
      request({ ...ai, baseUrl: ai.baseUrl.replace(/\/v1$/, '') }, '/api/show', { body: { model: m.id } }).catch(() => null)))
    models = models.filter((_, i) => checked[i]?.capabilities?.includes('tools'))
  }
  models.sort((a, b) => (b.created ?? 0) - (a.created ?? 0) || a.id.localeCompare(b.id))
  return [...new Map(models.map((m) => [m.id, { id: m.id, label: m.name ?? m.id.replace(/^models\//, '') }])).values()]
}

function parse(json) {
  try { return JSON.parse(json || '{}') } catch { return null }
}

const tooLong = () => new Error('The AI took too many steps, so it was stopped.')
const anthropicError = (ai, error) => (error instanceof Anthropic.APIError && error.status
  ? new Error(explain(ai.name, error.status, error.error?.error?.message ?? error.message)) : error)

// In each of these, the AI's own messages go back exactly as they came. Several companies
// attach hidden reasoning data to them and refuse the next request without it.

async function runAnthropic(ai, { model, rules, prompt, tool, signal }) {
  const client = anthropicClient(ai)
  const messages = [{ role: 'user', content: prompt }]
  for (let step = 0; step < MAX_STEPS; step++) {
    let reply
    try {
      reply = await client.messages.create({
        model, max_tokens: 16000, system: rules, messages, cache_control: { type: 'ephemeral' },
        tools: TOOLS.map(({ parameters, ...rest }) => ({ ...rest, input_schema: parameters })),
      }, { signal })
    } catch (error) { throw anthropicError(ai, error) }
    if (reply.stop_reason === 'refusal') throw new Error(`${ai.name} declined this request.`)
    if (reply.stop_reason === 'max_tokens') throw new Error('The answer was too long and was cut off. Try fewer changes at once.')
    if (reply.stop_reason !== 'tool_use') return reply.content.filter((b) => b.type === 'text').map((b) => b.text).join('\n')
    messages.push({ role: 'assistant', content: reply.content })
    const results = []
    for (const call of reply.content.filter((b) => b.type === 'tool_use')) {
      const { text, failed } = await tool(call.name, call.input)
      results.push({ type: 'tool_result', tool_use_id: call.id, content: text, is_error: failed })
    }
    messages.push({ role: 'user', content: results })
  }
  throw tooLong()
}

async function runResponses(ai, { model, rules, prompt, tool, signal }) {
  const input = [{ role: 'user', content: prompt }]
  const tools = TOOLS.map((t) => ({ type: 'function', strict: false, ...t }))
  for (let step = 0; step < MAX_STEPS; step++) {
    const reply = await request(ai, '/responses', { signal, body: { model, instructions: rules, input, tools, store: false } })
    if (reply.status === 'incomplete') throw new Error('The answer was cut off. Try fewer changes at once.')
    if (reply.error) throw new Error(explain(ai.name, reply.status, reply.error.message))
    const output = reply.output ?? []
    const calls = output.filter((item) => item.type === 'function_call')
    if (!calls.length) {
      return output.filter((item) => item.type === 'message').flatMap((item) => item.content).map((part) => part.text ?? part.refusal ?? '').join('\n')
    }
    input.push(...output)
    for (const call of calls) {
      const { text } = await tool(call.name, parse(call.arguments))
      input.push({ type: 'function_call_output', call_id: call.call_id, output: text })
    }
  }
  throw tooLong()
}

async function runChat(ai, { model, rules, prompt, tool, signal }) {
  const messages = [{ role: 'system', content: rules }, { role: 'user', content: prompt }]
  const tools = TOOLS.map((t) => ({ type: 'function', function: t }))
  for (let step = 0; step < MAX_STEPS; step++) {
    const reply = await request(ai, '/chat/completions', { signal, body: { model, messages, tools } })
    const choice = reply.choices?.[0]
    if (!choice?.message) throw new Error(`${ai.name} sent an empty answer. ${reply.error?.message ?? ''}`)
    if (choice.finish_reason === 'length') throw new Error('The answer was too long and was cut off. Try fewer changes at once.')
    if (!choice.message.tool_calls?.length) return choice.message.content ?? ''
    messages.push(choice.message)
    for (const call of choice.message.tool_calls) {
      const { text } = await tool(call.function.name, parse(call.function.arguments))
      messages.push({ role: 'tool', tool_call_id: call.id, content: text })
    }
  }
  throw tooLong()
}

/** Lets the chosen model work with the given tools until it is done. Returns its closing words. */
export const runProvider = (ai, task) => ({ anthropic: runAnthropic, responses: runResponses, chat: runChat })[ai.style](ai, task)
