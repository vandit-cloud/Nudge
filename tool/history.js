import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export const HISTORY = fileURLToPath(new URL('../history/', import.meta.url))

/**
 * Every prompt, answer and decision for one project, kept after the tool closes.
 * Saving is never allowed to break the work itself, so problems are only reported.
 * Without a file, the history lasts for this session only.
 */
export function createHistory(file) {
  let entries = []
  if (file && fs.existsSync(file)) {
    try {
      entries = JSON.parse(fs.readFileSync(file, 'utf8'))
      if (!Array.isArray(entries)) throw new Error('not a list')
    } catch {
      entries = []
      const aside = `${file}.${Date.now()}.damaged`
      try { fs.renameSync(file, aside) } catch { /* reported below either way */ }
      console.warn(`The saved history could not be read, so a new one was started. The old file: ${aside}`)
    }
  }
  // The tool was closed in the middle of these.
  for (const entry of entries) {
    if (entry.status === 'running') entry.status = 'interrupted'
    if (entry.status === 'review') entry.status = 'undecided'
  }

  function save() {
    if (!file) return
    try {
      fs.mkdirSync(path.dirname(file), { recursive: true })
      // Written beside the old file first, so a crash cannot leave half a history.
      fs.writeFileSync(`${file}.new`, JSON.stringify(entries))
      fs.renameSync(`${file}.new`, file)
    } catch (error) { console.warn(`The history could not be saved: ${error.message}`) }
  }

  return {
    list: () => entries,
    /** kind: sent, copied, apply or rollback. Returns a function that adds to the entry later. */
    add(entry) {
      const saved = { time: new Date().toISOString(), ...entry }
      entries.push(saved)
      save()
      return (more) => { Object.assign(saved, more); save() }
    },
  }
}
