import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { listModels, PROVIDERS } from './providers.js'

export const SETTINGS_FILE = path.join(os.homedir(), '.nudge', 'ais.json')

const CLAUDE_CODE = {
  id: 'claude-code',
  name: 'Claude Code',
  models: ['sonnet', 'opus', 'haiku', 'fable'].map((id) => ({ id, label: id[0].toUpperCase() + id.slice(1) })),
}

/** The connected AIs, their keys and the current choice. Keys stay in one file in the user's home folder. */
export function createSettings({ file = SETTINGS_FILE, model } = {}) {
  let data = { ais: [], selected: null }
  if (fs.existsSync(file)) {
    try { data = { ...data, ...JSON.parse(fs.readFileSync(file, 'utf8')) } } catch { throw new Error(`The AI settings file is damaged: ${file}`) }
  }
  if (model) data.selected = { id: CLAUDE_CODE.id, model }

  const save = () => {
    fs.mkdirSync(path.dirname(file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify(data, null, 2), { mode: 0o600 })
  }
  const all = () => [CLAUDE_CODE, ...data.ais]

  function current() {
    const ai = all().find((a) => a.id === data.selected?.id) ?? CLAUDE_CODE
    const known = ai.models.some((m) => m.id === data.selected?.model) || (ai === CLAUDE_CODE && data.selected?.model)
    return { ai, model: known ? data.selected.model : ai.models[0].id }
  }

  return {
    current,

    /** For the browser: never includes a key. */
    list() {
      const { ai, model: chosen } = current()
      return { ais: all().map(({ id, name, models }) => ({ id, name, models })), selected: { id: ai.id, model: chosen } }
    },

    select({ id, model: chosen }) {
      const ai = all().find((a) => a.id === id)
      if (!ai) throw new Error('That AI is no longer connected.')
      const known = ai.models.some((m) => m.id === chosen)
      data.selected = { id, model: known ? chosen : ai.models[0].id }
      save()
    },

    /** Checks the key by asking for the company's model list, and only then saves it. */
    async add({ provider, key = '', name = '', baseUrl = '' }) {
      const known = Object.hasOwn(PROVIDERS, provider) ? PROVIDERS[provider] : null
      if (!known) throw new Error('Choose which company the key belongs to.')
      key = String(key).trim()
      if (!key && !known.noKey) throw new Error('Paste an API key first.')
      if (/\s/.test(key)) throw new Error('That does not look like one API key. Paste only the key.')
      const ai = { id: randomUUID(), provider, style: known.style, name: known.name, baseUrl: known.baseUrl, key }
      if (known.custom) {
        const url = URL.canParse(baseUrl) ? new URL(baseUrl) : null
        const local = url && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
        if (!url || !(url.protocol === 'https:' || (url.protocol === 'http:' && local))) {
          throw new Error('The address must start with https://, or http://localhost for an AI on this computer.')
        }
        ai.baseUrl = baseUrl.trim().replace(/\/+$/, '')
        ai.name = String(name).trim().slice(0, 40) || url.hostname
      }
      ai.models = await listModels(ai)
      if (!ai.models.length) throw new Error(`${ai.name} has no models that can edit code with this key.`)
      const same = data.ais.find((a) => a.provider === provider && a.baseUrl === ai.baseUrl)
      if (same) ai.id = same.id
      data.ais = [...data.ais.filter((a) => a !== same), ai]
      data.selected = { id: ai.id, model: ai.models[0].id }
      save()
    },

    remove({ id }) {
      data.ais = data.ais.filter((a) => a.id !== id)
      save()
    },
  }
}
