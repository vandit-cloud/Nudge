// Runs inside the copied app: select, drag, right-click, and build the prompt.
const host = document.createElement('div')
host.id = 'nudge'
document.body.append(host)
const ui = host.attachShadow({ mode: 'open' })
const CROSS = '<svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 2.5l7 7m0-7l-7 7"/></svg>'
ui.innerHTML = `
<style>
  /* The prefix matters: the app's own --muted and so on must still reach the colour squares. */
  :host { all: initial; --nudge-ink: #2b1a2f; --nudge-muted: #6b5f71; --nudge-line: #ddd5e1; --nudge-edge: #a294a8; --nudge-mist: #f6f3f7; --nudge-mark: #cf1259; --nudge-deep: #b00e4b; --nudge-good: #0b6b52; --nudge-bad: #a3123a }
  * { box-sizing: border-box; font: 13px/1.45 "Segoe UI Variable Text", "SF Pro Text", system-ui, sans-serif }
  [hidden] { display: none !important }
  :focus-visible { outline: 2px solid var(--nudge-mark); outline-offset: 2px }
  button { cursor: pointer } button:disabled { opacity: .5; cursor: default }
  svg { display: block; width: 12px; height: 12px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round }

  /* The selection, drawn like a measurement */
  #box { position: fixed; z-index: 2147483000; border: 1.5px solid var(--nudge-mark); pointer-events: none }
  #name, #size { position: absolute; padding: 2px 7px; background: var(--nudge-mark); color: #fff; font-size: 12px; font-weight: 600; white-space: nowrap }
  #name { left: -1.5px; bottom: 100%; max-width: 60vw; overflow: hidden; text-overflow: ellipsis; border-radius: 3px 3px 0 0 } #box.high #name { bottom: auto; top: 0; border-radius: 0 0 3px }
  #size { right: -1.5px; top: calc(100% + 5px); border-radius: 3px; background: var(--nudge-ink); font-variant-numeric: tabular-nums } #box.low #size { top: auto; bottom: 5px; right: 5px }
  #box.many .handle, #box.moving .handle, #box.many #size, #box.moving #size { display: none }
  .also { position: fixed; z-index: 2147483000; border: 1.5px dashed var(--nudge-mark); pointer-events: none }
  #drop { position: fixed; z-index: 2147483001; border-radius: 2px; background: var(--nudge-mark); pointer-events: none } #drop.swap { background: #cf125926; outline: 2px solid var(--nudge-mark) }
  #where { position: fixed; z-index: 2147483003; max-width: 320px; padding: 4px 9px; overflow: hidden; border-radius: 5px; background: var(--nudge-ink); color: #fff; font-size: 12px; font-weight: 600; text-overflow: ellipsis; white-space: nowrap; pointer-events: none }
  .handle { position: absolute; background: #fff; border: 1.5px solid var(--nudge-mark); border-radius: 2px; pointer-events: auto; touch-action: none }
  .handle:hover { background: var(--nudge-mark) }
  #right { right: -6px; top: calc(50% - 10px); width: 10px; height: 20px; cursor: ew-resize }
  #bottom { bottom: -6px; left: calc(50% - 10px); width: 20px; height: 10px; cursor: ns-resize }
  #typing { position: fixed; z-index: 2147483001; margin: 0; border: 0; outline: 2px solid var(--nudge-mark); outline-offset: 0; resize: none; overflow: hidden }

  /* Fields, shared by the menu and the panel */
  input, select { display: block; width: 100%; height: 32px; padding: 4px 8px; border: 1px solid var(--nudge-edge); border-radius: 5px; background: #fff; color: var(--nudge-ink) }
  label { color: var(--nudge-muted); font-size: 12px } label input, label select { margin-top: 3px }

  #menu { position: fixed; z-index: 2147483002; width: 268px; max-height: calc(100vh - 16px); overflow: auto; padding: 5px; border: 1px solid var(--nudge-line); border-radius: 9px; background: #fff; color: var(--nudge-ink); box-shadow: 0 2px 4px #2b1a2f1f, 0 14px 34px #2b1a2f33 }
  #menu button { display: block; width: 100%; padding: 6px 10px; border: 0; border-radius: 5px; background: none; color: inherit; text-align: left }
  #menu button:hover, #menu button:focus-visible { background: var(--nudge-mist) } #menu button.danger { color: var(--nudge-bad) } #menu button.danger:hover { background: #fce8ee }
  #menu p { margin: 5px 10px 3px; color: var(--nudge-muted); font-size: 12px; overflow-wrap: anywhere } #menu p.about { color: var(--nudge-ink); font-size: 13px; font-weight: 650 }
  #menu hr { border: 0; border-top: 1px solid var(--nudge-line); margin: 5px 0 }
  form { padding: 7px 9px } form label { display: block }
  .tabs, #modes { display: flex; border-radius: 7px } .tabs { gap: 2px; padding: 2px; background: var(--nudge-mist) }
  #menu .tabs button { padding: 4px; text-align: center } #menu .tabs button[aria-pressed=true] { background: #fff; box-shadow: 0 1px 3px #2b1a2f40; font-weight: 600 }
  .swatches { display: grid; grid-template-columns: repeat(8, 1fr); gap: 6px; margin: 10px 0 4px }
  #menu .swatches button { width: auto; height: 23px; padding: 0; border: 1px solid #2b1a2f40; text-align: center; line-height: 1 }
  #menu .swatches button[aria-pressed=true] { outline: 2px solid var(--nudge-mark); outline-offset: 1.5px }
  #menu #colourName { min-height: 18px; margin: 0 0 6px }
  .fields { display: grid; grid-template-columns: 1fr 1fr; gap: 9px; margin: 12px 0 }
  form .other { display: flex; gap: 8px; align-items: center } input[type=color] { width: 40px; height: 26px; margin: 0; padding: 2px }
  #menu #done { background: var(--nudge-mark); color: #fff; text-align: center; font-weight: 600 } #menu #done:hover { background: var(--nudge-deep) }

  #panel { position: fixed; z-index: 2147483001; display: flex; flex-direction: column; width: 360px; max-width: calc(100vw - 16px); max-height: min(560px, calc(100vh - 16px)); overflow: hidden; border-radius: 11px; background: #fff; color: var(--nudge-ink); box-shadow: 0 0 0 1px #2b1a2f2e, 0 3px 6px #2b1a2f1f, 0 20px 48px #2b1a2f3d }
  #panel > header { display: flex; flex: none; gap: 8px; align-items: center; height: 44px; padding: 0 8px 0 13px; background: var(--nudge-ink); color: #fff; cursor: move; touch-action: none; user-select: none }
  #panel > header b { flex: 1; font-size: 14px; font-weight: 650 }
  #logo { width: 20px; height: 20px; stroke-width: 1.5 } #logo .was { stroke: #c9b8cf; stroke-dasharray: 2 2.2 } #logo .is { fill: var(--nudge-mark); stroke: none }
  .busy #logo .is { animation: nudge 1.1s cubic-bezier(.3, 0, .2, 1) infinite } @keyframes nudge { 0%, 15% { transform: translate(-5px, -5px) } 50%, 80% { transform: none } }
  @media (prefers-reduced-motion: reduce) { .busy #logo .is { animation: none } }
  #modes { padding: 2px; background: #ffffff1f } #modes button, #fold { border: 0; border-radius: 5px; background: none; color: #eadfee }
  #modes button { padding: 3px 10px } #modes button[aria-pressed=true] { background: #fff; color: var(--nudge-ink); font-weight: 600 }
  #fold { display: grid; place-items: center; width: 28px; height: 28px } #fold:hover { background: #ffffff1f } .folded #fold svg { transform: rotate(180deg) }
  #panel header :focus-visible { outline-color: #fff }
  /* Something is going on. Nobody knows how far it is, so the bar moves but claims no percentage. */
  #panel > header { position: relative }
  #bar { position: absolute; left: 0; right: 0; bottom: 0; height: 4px; overflow: hidden; background: #ffffff33 }
  #bar::after { content: ""; position: absolute; top: 0; bottom: 0; left: 0; width: 35%; border-radius: 2px; background: #ff5c96; animation: along 1.3s ease-in-out infinite } @keyframes along { from { transform: translateX(-100%) } to { transform: translateX(290%) } }
  @media (prefers-reduced-motion: reduce) { #bar::after { width: 100%; animation: none } }
  #working { margin: 8px 0 12px; padding: 10px 12px; border-left: 4px solid var(--nudge-mark); border-radius: 6px; background: var(--nudge-mist) }
  #working b { display: block; font-size: 14px; font-weight: 650 } #working small { color: var(--nudge-muted); font-size: 12px; font-variant-numeric: tabular-nums }
  .folded > :not(header) { display: none !important }

  #scroll { flex: 1; min-height: 0; overflow: auto; padding: 13px 14px 4px }
  #scroll p { margin: 0 0 10px; overflow-wrap: anywhere } #scroll p:empty { display: none }
  .row { display: flex; gap: 8px; align-items: center } .row strong { flex: 1; font-size: 14px; font-weight: 650 }
  .button { min-height: 32px; padding: 5px 12px; border: 1px solid var(--nudge-edge); border-radius: 6px; background: #fff; color: var(--nudge-ink) } .button:hover:enabled { background: var(--nudge-mist) }
  .main { border-color: var(--nudge-mark); background: var(--nudge-mark); color: #fff; font-weight: 600 } .main:hover:enabled { background: var(--nudge-deep) }
  .plain { padding: 4px 6px; border: 0; border-radius: 5px; background: none; color: var(--nudge-muted) } .plain:hover:enabled { background: var(--nudge-mist); color: var(--nudge-ink) }
  #help { margin: 8px 0 12px; padding: 0; list-style: none; color: var(--nudge-muted) } #help li { display: flex; gap: 10px; padding: 4px 0 } #help b { flex: 0 0 92px; color: var(--nudge-ink); font-weight: 600 }
  #list { margin: 8px 0 6px; padding: 0; list-style: none }
  #list li { display: flex; gap: 6px; padding: 9px 0; border-top: 1px solid var(--nudge-line); overflow-wrap: anywhere } #list li > div { flex: 1; min-width: 0 }
  #list b { display: block; font-weight: 600 } #list small { display: block; margin-top: 1px; color: var(--nudge-muted); font-size: 12px }
  #list s { color: var(--nudge-muted); text-decoration: none } #list em { color: var(--nudge-mark); font-style: normal; font-weight: 600 }
  #list i { display: inline-block; width: 11px; height: 11px; margin-right: 4px; border: 1px solid #2b1a2f40; border-radius: 3px; vertical-align: -1px }
  #list button { flex: none; display: grid; place-items: center; width: 26px; height: 26px; padding: 0 }
  #outside, #types.bad { padding: 9px 11px; border-radius: 6px; background: #fdf0d2; color: #6b4300 } #types { color: var(--nudge-muted); white-space: pre-line } #types.good { color: var(--nudge-good); font-weight: 600 }
  #review .row { margin: 12px 0 10px }
  summary { cursor: pointer }
  #diff { max-height: 210px; margin: 8px 0; padding: 8px 0; overflow: auto; border: 1px solid var(--nudge-line); border-radius: 6px }
  #diff div { width: max-content; min-width: 100%; padding: 0 10px; white-space: pre; font: 11.5px/1.6 ui-monospace, "Cascadia Code", Consolas, monospace } .added { background: #e3f4ee; color: var(--nudge-good) } .removed { background: #fce8ee; color: var(--nudge-bad) }
  /* Messages that can be closed */
  .note { display: flex; gap: 6px; align-items: flex-start } .note > :first-child { flex: 1; min-width: 0 }
  .close { flex: none; display: grid; place-items: center; width: 24px; height: 24px; padding: 0; border: 0; border-radius: 5px; background: none; color: var(--nudge-muted) } .close:hover { background: var(--nudge-mist); color: var(--nudge-ink) } :empty + .close { display: none }
  #original { margin: 4px -14px 0; padding: 12px 14px; background: var(--nudge-mist) } #original p { margin: 0 0 8px } #apply:not([hidden]) + #applied { margin-top: 12px }
  #status:not(:empty) { margin-top: 4px }

  #ask { flex: none; padding: 11px 14px 12px; border-top: 1px solid var(--nudge-line) }
  #picker { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin-bottom: 10px } #actions { display: flex; gap: 8px } #send, #stop { flex: 1 }
  #more { display: flex; flex: none; justify-content: space-between; padding: 5px 8px; background: var(--nudge-mist) } #more .plain:hover { background: #e9e2ec }

  /* Nudge's own pages, over the app */
  #sheet { width: min(840px, calc(100vw - 32px)); height: min(660px, calc(100vh - 32px)); max-width: none; max-height: none; margin: auto; padding: 0; overflow: hidden; border: 0; border-radius: 12px; background: #fff; color: var(--nudge-ink); box-shadow: 0 24px 70px #2b1a2f66 }
  #sheet[open] { display: flex; flex-direction: column } #sheet::backdrop { background: #2b1a2f8c }
  #sheet header { display: flex; flex: none; align-items: center; height: 44px; padding: 0 8px 0 18px; background: var(--nudge-ink); color: #fff } #sheet header strong { flex: 1; font-size: 14px; font-weight: 650 }
  #sheet header button { display: grid; place-items: center; width: 30px; height: 30px; border: 0; border-radius: 5px; background: none; color: #fff } #sheet header button:hover { background: #ffffff1f }
  #sheet iframe { flex: 1; width: 100%; border: 0; background: #fff } #blocked { margin: 0; padding: 14px 18px; border-top: 1px solid var(--nudge-line) } #blocked button { margin-left: 10px }
</style>
<div id="box" hidden><div id="name"></div><div id="size"></div><div id="right" class="handle"></div><div id="bottom" class="handle"></div></div>
<div id="others"></div><div id="drop" hidden></div><div id="where" hidden></div>
<textarea id="typing" aria-label="Text on the page" rows="1" hidden></textarea>
<div id="menu" role="menu" hidden></div>
<section id="panel" aria-label="Nudge">
  <header title="Drag to move. Double-click to put it back.">
    <svg id="logo" viewBox="0 0 20 20" aria-hidden="true"><rect class="was" x="2" y="2" width="11" height="11" rx="1.5"/><rect class="is" x="7" y="7" width="11.5" height="11.5" rx="1.5"/></svg>
    <b>Nudge</b>
    <div id="modes"><button id="edit">Edit</button><button id="use">Use the app</button></div>
    <button id="fold" aria-label="Fold the panel" aria-expanded="true"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5L6 8l3.5-3.5"/></svg></button>
    <div id="bar" role="progressbar" aria-label="Working" hidden></div>
  </header>
  <div id="scroll">
    <div class="row"><strong id="title"></strong><button id="undo" class="plain">Undo</button></div>
    <div id="working" class="note" hidden><div><b></b><small></small></div><button class="close" aria-label="Close this message">${CROSS}</button></div>
    <ul id="help">
      <li><b>Drag</b><span>Move it, or swap it with another</span></li>
      <li><b>Drag an edge</b><span>Resize it</span></li>
      <li><b>Shift + click</b><span>Select several</span></li>
      <li><b>Double-click</b><span>Type over its text</span></li>
      <li><b>Right-click</b><span>Colours, style, hide and delete</span></li>
    </ul>
    <ol id="list"></ol>
    <div id="review" hidden>
      <p id="message"></p>
      <p id="outside" hidden></p>
      <div class="note"><p id="types" role="status"></p><button class="close" aria-label="Close this message">${CROSS}</button></div>
      <details><summary id="files"></summary><pre id="diff"></pre></details>
      <div class="row"><button id="keep" class="button main">Keep</button><button id="reject" class="button">Undo</button></div>
    </div>
    <div class="note"><p id="status" role="status"></p><button class="close" aria-label="Close this message">${CROSS}</button></div>
    <div id="original" hidden>
      <p id="waiting"></p><button id="apply" class="button">Apply to project…</button>
      <div id="applied"><div class="note"><p id="last"></p><button class="close" aria-label="Close this message">${CROSS}</button></div><button id="rollback" class="button">Roll back…</button></div>
    </div>
  </div>
  <div id="ask">
    <div id="picker" hidden>
      <label>AI <select id="ai"></select></label>
      <label>Model <select id="model"></select></label>
    </div>
    <div id="actions"><button id="send" class="button main">Send to AI</button><button id="stop" class="button" hidden>Stop</button><button id="copy" class="button">Copy prompt</button></div>
  </div>
  <nav id="more" aria-label="More"><button id="history" class="plain">History</button><button id="recover" class="plain" title="Roll back changes in your real project">Recover</button><button id="add" class="plain">Add AI</button></nav>
</section>
<dialog id="sheet" aria-labelledby="sheetTitle">
  <header><strong id="sheetTitle"></strong><button id="closeSheet" aria-label="Close">${CROSS}</button></header>
  <p id="blocked" hidden>Your app does not allow pages inside it.<button id="separate" class="button">Open in a new window</button></p>
</dialog>`
const $ = (id) => ui.getElementById(id)
const serverUrl = (name) => new URL(name + new URL(import.meta.url).search, import.meta.url)

let editing = true
let selected = null // the one clicked last
let picked = [] // everything selected, with Shift
let changes = [] // { el, prop, from, to, unit, name }, or { el, prop: 'move', other, side }, and what remembers them, see "Changes that outlive the page"
let sent = false // the changes in the list are with the AI
let history = []
let project = { uses: {}, written: {}, listText: {}, colours: [] } // see project-info.js
let projectRead = false
let real = null // what can be applied or rolled back
let connected = null // the AIs to choose from, see ai-settings.js
let job = { status: 'idle' } // the AI's progress, see ai.js
const scopes = new Map() // el -> 'all'; anything missing means "only this one"
const originals = new Map() // el -> what it looked like before any preview
fetch(serverUrl('project.json')).then((r) => r.json()).then((data) => { project = data }).catch(() => {
  $('status').textContent = 'Could not read shared uses'
}).finally(() => { projectRead = true })

// ---------- What was clicked ----------

const short = (text) => {
  const clean = (text ?? '').replace(/\s+/g, ' ').trim()
  return clean.length > 30 ? `${clean.slice(0, 29)}…` : clean
}
const quoted = (kind, text) => (short(text) ? `${kind} "${short(text)}"` : kind)
const LABELLED = '[data-ve], [data-ve-use]'

// Tables are read as a grid, because merged cells shift the position of the cells after them.
const span = (cell) => originals.get(cell)?.colSpan ?? cell.colSpan
const isCell = (el) => el.matches('td, th')
const isColumn = (el) => isCell(el) && span(el) === 1
const shapes = new Map() // table -> its cells and <col>s before any column was moved, see "Moving"
const grid = (table) => shapes.get(table)?.cells ?? readGrid(table)
const colsOf = (table) => shapes.get(table)?.cols ?? [...table.querySelectorAll(':scope > colgroup > col')]
function readGrid(table) {
  const rows = [...table.rows]
  const cells = rows.map(() => [])
  rows.forEach((row, y) => {
    let x = 0
    for (const cell of row.cells) {
      while (cells[y][x]) x++
      for (let down = 0; down < (cell.rowSpan || rows.length); down++) {
        for (let right = 0; right < span(cell); right++) if (cells[y + down]) cells[y + down][x + right] = cell
      }
      x += span(cell)
    }
  })
  return cells
}
function columnIndex(cell) {
  for (const row of grid(cell.closest('table'))) if (row.includes(cell)) return row.indexOf(cell)
}
const cellsAt = (table, index) => [...new Set(grid(table).map((row) => row[index]).filter(Boolean))]
const columnCells = (cell) => cellsAt(cell.closest('table'), columnIndex(cell)).filter((c) => span(c) === 1)
/** The <col> that sets this column's width, if the table uses them. */
const colOf = (cell) => colsOf(cell.closest('table'))[columnIndex(cell)]

/** A click on any normal cell means its column, represented by the column's first cell. */
const toTarget = (el) => (el && isColumn(el) ? columnCells(el)[0] : el)

function tableName(table) {
  const label = table.getAttribute('aria-label') ?? table.caption?.textContent
  return quoted('Table', label ?? owners(table).find((o) => o.name !== 'Table')?.name)
}

/** The first words inside a box, so that two boxes can be told apart. Read once, because edits change them. */
const firstWords = new WeakMap()
function wordsIn(el) {
  if (!firstWords.has(el)) {
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT)
    while (walk.nextNode() && !walk.currentNode.nodeValue.trim());
    firstWords.set(el, short(walk.currentNode.nodeValue ?? ''))
  }
  return firstWords.get(el)
}

/** exact: only what stays the same after a reload, for finding the element again. */
function describe(el, exact = false) {
  if (isColumn(el)) {
    return `${tableName(el.closest('table'))} -> ${quoted(`column ${columnIndex(el) + 1}`, el.tagName === 'TH' ? originalText(el) : '')}`
  }
  if (isCell(el)) return `${tableName(el.closest('table'))} -> ${quoted('merged cell', originalText(el))}`
  const text = el.children.length ? '' : originalText(el)
  // A card that is a link holds many texts; run together they make no sense.
  const words = el.children.length && !exact ? wordsIn(el) : originalText(el)
  const label = el.getAttribute('aria-label')
  switch (el.tagName) {
    case 'TABLE': return tableName(el)
    case 'BUTTON': return quoted('Button', label ?? words)
    case 'A': return quoted('Link', label ?? words)
    case 'IMG': return quoted('Image', el.alt)
    case 'SELECT': return quoted('Dropdown', label ?? el.labels?.[0]?.textContent ?? el.name)
    case 'TEXTAREA':
    case 'INPUT': {
      const kind = { checkbox: 'Checkbox', radio: 'Radio', submit: 'Button', button: 'Button' }[el.type] ?? 'TextBox'
      return quoted(kind, label ?? el.labels?.[0]?.textContent ?? (el.placeholder || el.name))
    }
  }
  if (/^H[1-6]$/.test(el.tagName)) return quoted('Heading', originalText(el))
  if (text) return quoted('Text', text)
  return `<${el.tagName.toLowerCase()}>${!exact && wordsIn(el) ? ` with "${wordsIn(el)}"` : ''}`
}

const originalText = (el) => originals.get(el)?.text ?? el.textContent

/**
 * The components around an element, nearest first: the one that rendered it, the one that
 * rendered that, and so on. use is the line where each is used. In the browser React keeps
 * this on its own nodes; for server components it sends a short description instead.
 */
function owners(el) {
  const key = Object.keys(el).find((k) => k.startsWith('__reactFiber$'))
  const list = []
  let owner = key && el[key]._debugOwner
  while (owner) {
    const type = owner.type?.render ?? owner.type?.type ?? owner.type
    list.push({
      name: owner.name ?? type?.displayName ?? type?.name,
      use: (owner.memoizedProps ?? owner.props)?.['data-ve-use'],
    })
    owner = owner._debugOwner ?? owner.owner
  }
  return list
}

/** The line where this element itself is written. */
function writtenAt(el) {
  return el.dataset.ve ?? project.written[owners(el)[0]?.name] ?? el.dataset.veUse
}

/**
 * Where a column is written, and which component holds the table. Projects often wrap <th>
 * in a small component; the useful line is where that wrapper is used for this table.
 */
function columnSource(cell) {
  const around = owners(cell)
  const tableOwners = owners(cell.closest('table'))
  const shared = around.findIndex((o) => tableOwners.some((t) => t.name === o.name && t.use === o.use))
  return { written: (shared > 0 && around[shared - 1].use) || writtenAt(cell), holder: around[shared] }
}

const SHAREABLE = 'button, input, textarea, select, a, label, table'

/** The wider group this element belongs to, or null if it is only written once. */
function sharedGroup(el) {
  const component = isColumn(el) ? columnSource(el).holder : owners(el)[0]
  const count = project.uses[component?.name]
  if (component?.use && count > 1) return { type: 'component', name: component.name, count, use: component.use }
  const tag = el.tagName.toLowerCase()
  if (el.matches(SHAREABLE) && project.uses[tag] > 1) return { type: 'tag', name: tag, count: project.uses[tag] }
  return null
}

const allLabel = (group) => group.type === 'component'
  ? `all ${group.count} places that use ${group.name}`
  : `every <${group.name}> in the project (${group.count})`

const sourceKey = (el) => `${el.tagName} ${el.dataset.ve ?? owners(el)[0]?.name ?? el.dataset.veUse}`
const sameSource = (el) => {
  const key = sourceKey(el)
  const same = [...document.querySelectorAll(el.tagName)].filter((other) => other.matches(LABELLED) && sourceKey(other) === key)
  return order.size ? same.sort((a, b) => order.get(a) - order.get(b)) : same
}

/** Elements on this page that should preview a change made to el. */
function previewTargets(el) {
  if (scopes.get(el) !== 'all') return isColumn(el) ? columnCells(el) : [el]
  const group = sharedGroup(el)
  if (group?.type === 'tag') return [...document.querySelectorAll(group.name)].filter((other) => other.matches(LABELLED))
  if (!isColumn(el)) return sameSource(el)
  const index = columnIndex(el)
  return sameSource(el.closest('table')).flatMap((table) => cellsAt(table, index).filter((c) => span(c) === 1))
}

// ---------- Changes and live preview ----------

/** The one piece of text directly inside an element, such as the label beside an icon. Null if there are none or several. */
function textNode(el) {
  const found = [...el.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE && n.nodeValue.trim())
  return found.length === 1 ? found[0] : null
}
const hasHint = (el) => el.matches('textarea, input:not([type=checkbox], [type=radio], [type=submit], [type=button], [type=range], [type=color], [type=file], [type=hidden])')
/** The words the user may change here, and which property they are. */
function wordsOf(el) {
  if (hasHint(el)) return { prop: 'placeholder', text: el.placeholder }
  const node = el.tagName === 'TD' ? null : textNode(el)
  return node && { prop: 'text', text: node.nodeValue.trim() }
}

const NONE = 'transparent'
const px = (label, css) => ({ label, css, unit: 'px' })
/** Looks that can be set exactly. css: the properties that show it on the page. */
const STYLES = {
  background: { label: 'background', css: ['backgroundColor'] },
  textColour: { label: 'text colour', css: ['color'] },
  borderColour: { label: 'border colour', css: ['borderColor'] },
  fontSize: px('text size', ['fontSize']),
  fontWeight: { label: 'text weight', css: ['fontWeight'] },
  radius: px('rounded corners', ['borderRadius']),
  borderWidth: px('border thickness', ['borderWidth']),
  paddingX: px('space inside, left and right', ['paddingLeft', 'paddingRight']),
  paddingY: px('space inside, top and bottom', ['paddingTop', 'paddingBottom']),
  gap: px('space between items', ['gap']),
}
const WEIGHTS = { 400: 'normal', 500: 'medium', 600: 'semibold', 700: 'bold' }

const paint = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true })
/** Any CSS colour as #rrggbb, or null if it cannot be seen. */
function hex(colour) {
  paint.clearRect(0, 0, 1, 1)
  paint.fillStyle = colour
  paint.fillRect(0, 0, 1, 1)
  const [red, green, blue, alpha] = paint.getImageData(0, 0, 1, 1).data
  return alpha ? `#${[red, green, blue].map((n) => n.toString(16).padStart(2, '0')).join('')}` : null
}

/** How this element looks now, in words for the prompt. */
function currentStyle(el, prop) {
  const computed = getComputedStyle(el)
  const values = [...new Set(STYLES[prop].css.map((name) => computed[name]))]
  if (/colour|background/i.test(prop)) return hex(values[0]) ?? 'none'
  return values.join(' and ').replace('normal', '0px')
}

function save(el) {
  if (!originals.has(el)) originals.set(el, { css: el.style.cssText, text: el.textContent, node: textNode(el)?.nodeValue, hint: el.placeholder, colSpan: el.colSpan })
}

function preview() {
  showMoves()
  for (const [el, before] of originals) {
    el.style.cssText = before.css
    if (before.colSpan) el.colSpan = before.colSpan
    const node = before.node && textNode(el)
    if (node && node.nodeValue !== before.node) node.nodeValue = before.node
    if (before.hint !== undefined && el.placeholder !== before.hint) el.placeholder = before.hint
  }
  for (const change of changes) {
    if (!change.el?.isConnected || change.prop === 'move') continue
    const { prop, to, unit } = change
    const column = isColumn(change.el)
    const targets = previewTargets(change.el).filter((t) => prop !== 'text' || !column || t.tagName === 'TH')
    const cols = column ? [...new Set(targets.map(colOf).filter(Boolean))] : []
    const removed = prop === 'hide' || prop === 'delete'
    if (column && removed) {
      for (const table of new Set(targets.map((t) => t.closest('table')))) {
        for (const cell of cellsAt(table, columnIndex(change.el)).filter((c) => span(c) > 1)) {
          save(cell)
          cell.colSpan -= 1
        }
      }
    }
    for (const col of cols) {
      save(col)
      if (prop === 'width') col.style.width = `${to}${unit}`
      if (removed) col.style.display = 'none'
    }
    for (const el of targets) {
      save(el)
      if (prop === 'height' || (prop === 'width' && !cols.length)) {
        const Prop = prop === 'width' ? 'Width' : 'Height'
        if (getComputedStyle(el).display === 'inline') el.style.display = 'inline-block'
        el.style.boxSizing = 'border-box'
        el.style[prop] = `${to}px`
        el.style[`min${Prop}`] = column ? `${to}px` : '0'
        el.style[`max${Prop}`] = column ? `${to}px` : 'none'
        el.style.flexShrink = '0'
        if (column) { el.style.overflow = 'hidden'; el.style.overflowWrap = 'anywhere' }
      }
      // Spaces around the words stay, because they separate the text from an icon.
      if (prop === 'text' && textNode(el)) textNode(el).nodeValue = originals.get(el).node.replace(/\S(?:[^]*\S)?/, () => to)
      if (prop === 'placeholder') el.placeholder = to
      if (STYLES[prop]) for (const name of STYLES[prop].css) el.style[name] = `${to}${unit ?? ''}`
      if (prop === 'borderWidth' && to > 0 && getComputedStyle(el).borderStyle === 'none') el.style.borderStyle = 'solid'
      if (removed) el.style.display = 'none'
    }
  }
}

// ---------- Moving ----------

// A move is shown by really moving the element, so spacing and inherited styles are right. But React
// expects to find its elements where it put them, and fails if they are not. So every parent involved
// is guarded: when React is about to change it, all moves are taken back first, and shown again after.

let steps = [] // what was moved, in order: { move, node, parent, next }
let shown = [] // the moves on the page now
let order = new Map() // element -> its position on the page before any move
const guarded = new Set()
const GUARDS = ['insertBefore', 'appendChild', 'removeChild', 'replaceChild']

const isMove = (change) => change.prop === 'move'
const readyMoves = () => changes.filter((c) => isMove(c) && c.el?.isConnected && c.other?.isConnected)
const homeOf = (el) => steps.find((s) => s.node === el)?.parent ?? el.parentElement

function step(move, node, parent, next) {
  steps.push({ move, node, parent: node.parentNode, next: node.nextSibling })
  Node.prototype.insertBefore.call(parent, node, next)
}

function takeBack() {
  for (const parent of guarded) for (const name of GUARDS) delete parent[name]
  guarded.clear()
  for (const { node, parent, next } of steps.reverse()) {
    Node.prototype.insertBefore.call(parent, node, next?.parentNode === parent ? next : null)
  }
  steps = []
  shown = []
  shapes.clear()
  order = new Map()
}

function place(move, el, other, side) {
  if (side !== 'swap') return step(move, el, other.parentNode, side === 'before' ? other : other.nextSibling)
  const { parentNode, nextSibling } = el
  if (nextSibling === other) return step(move, other, parentNode, el)
  step(move, el, other.parentNode, other)
  step(move, other, parentNode, nextSibling)
}

/** Moves a column in every row where that is possible without splitting a merged cell. */
function placeColumn(move) {
  const { el, other, side } = move
  const table = el.closest('table')
  const [from, to] = [columnIndex(el), columnIndex(other)]
  const done = new Set()
  for (const row of grid(table)) {
    const [cell, beside] = [row[from], row[to]]
    if (!cell || !beside || cell === beside || done.has(cell) || span(cell) > 1 || cell.parentNode !== beside.parentNode) continue
    if (span(beside) > 1 && (side === 'swap' || row[side === 'before' ? to - 1 : to + 1] === beside)) continue
    done.add(cell)
    place(move, cell, beside, side)
  }
  const cols = colsOf(table)
  if (cols[from] && cols[to]) place(move, cols[from], cols[to], side)
}

function showMoves() {
  const moves = readyMoves()
  const same = moves.length === shown.length && moves.every((m, i) => ['el', 'other', 'side'].every((key) => m[key] === shown[i][key]))
  if (same && steps.every((s) => s.node.isConnected && s.parent.isConnected)) return
  takeBack()
  if (!moves.length) return
  order = new Map([...document.querySelectorAll(LABELLED)].map((el, i) => [el, i]))
  for (const { el } of moves) {
    const table = isColumn(el) && el.closest('table')
    if (table && !shapes.has(table)) shapes.set(table, { cells: readGrid(table), cols: colsOf(table) })
  }
  for (const move of moves) {
    if (isColumn(move.el)) placeColumn(move)
    else if (!move.el.contains(move.other) && !(move.side === 'swap' && move.other.contains(move.el))) place(move, move.el, move.other, move.side)
  }
  shown = moves
  for (const { node, parent } of steps) guarded.add(parent).add(node.parentNode)
  for (const parent of guarded) {
    for (const name of GUARDS) parent[name] = (...args) => { takeBack(); return Node.prototype[name].apply(parent, args) }
  }
}

/**
 * People often reach a layout in several drags. This looks for a shorter list of moves that gives
 * exactly the same layout, so the AI gets "table after box 2" and not two moves that depend on each
 * other. A move that changes nothing disappears. Every shorter list is tried on the page and compared.
 */
function simplifyMoves() {
  showMoves()
  const goal = new Map([...guarded].map((parent) => [parent, [...parent.children]]))
  // Each moved element's final place, as one move.
  const direct = new Map()
  for (const { el } of readyMoves()) {
    const [previous, next] = [neighbour(el, 'previousElementSibling'), neighbour(el, 'nextElementSibling')]
    if (previous || next) direct.set(el, { el, prop: 'move', other: previous ?? next, side: previous ? 'after' : 'before' })
  }
  const reaches = (list) => {
    changes = list
    showMoves()
    return [...guarded].every((parent) => goal.has(parent))
      && [...goal].every(([parent, children]) => parent.children.length === children.length && children.every((child, i) => parent.children[i] === child))
  }
  function* shorter(list) {
    const moves = readyMoves()
    const without = (...gone) => list.filter((c) => !gone.includes(c))
    for (const one of moves) yield without(one)
    for (const two of moves) {
      for (const one of moves.slice(0, moves.indexOf(two))) {
        yield without(one, two)
        for (const { el } of [one, two]) if (direct.has(el)) yield [...without(one, two), direct.get(el)]
      }
    }
  }
  for (let list = changes, found = true; found;) {
    found = [...shorter(list)].find(reaches)
    changes = list = found ?? list
  }
}

/** Puts these elements, in page order, beside another one. One Undo step. */
function move(els, other, side) {
  remember()
  const before = changes
  let beside = other
  for (const el of els) {
    changes = [...changes, { el, prop: 'move', other: beside, side }]
    if (side === 'after') beside = el
  }
  simplifyMoves()
  if (changes.length === before.length && changes.every((c, i) => c === before[i])) history.pop()
  render()
}

const inPageOrder = (els) => [...els].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
const PART = 'button, a, label, select, svg'
/**
 * What really moves: columns inside one table, otherwise whole tables and elements, never one inside
 * another. Something inside a link or button takes all of it along, unless it stays in there: a card
 * is often one big link. others: what it moves beside.
 */
function movable(els, table, others = els) {
  if (els.every((el) => isColumn(el) && el.closest('table') === table)) return inPageOrder(els)
  const lift = (el) => {
    const part = el.closest(PART)
    return part?.matches(LABELLED) && !others.every((other) => part.contains(other)) ? part : el
  }
  const whole = [...new Set(els.map((el) => (isCell(el) ? el.closest('table') : lift(el))))]
  return inPageOrder(whole.filter((el) => !whole.some((o) => o !== el && o.contains(el))))
}
const sharedTable = (els) => (els.every(isColumn) && new Set(els.map((el) => el.closest('table'))).size === 1 ? els[0].closest('table') : null)

const canSee = (el) => el.matches(LABELLED) && el.getClientRects().length > 0
function neighbour(el, direction) {
  let next = el[direction]
  while (next && !canSee(next)) next = next[direction]
  return isColumn(el) ? (next && isColumn(next) ? toTarget(next) : null) : next
}
/** How an element and its neighbours are laid out: side by side or stacked, and whether the first comes last. */
function layout(el) {
  if (!el.parentElement) return { across: false, reversed: false }
  const next = neighbour(el, 'nextElementSibling')
  const one = next ? el : neighbour(el, 'previousElementSibling')
  const two = next ?? el
  if (!one) return { across: false, reversed: false }
  const [a, b] = [one.getBoundingClientRect(), two.getBoundingClientRect()]
  const across = isColumn(el) || Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > Math.min(a.height, b.height) / 2
  return { across, reversed: across ? b.left < a.left : b.top < a.top }
}

/** Where a drop at this point would go: { els, other, side }, or null. */
function dropAt(x, y) {
  const hit = document.elementFromPoint(x, y)
  if (!hit || hit === host) return null
  let other = hit.closest(LABELLED)
  if (!other) return null
  const els = movable(picked, other.closest('table'), [other])
  const inside = (el) => els.some((one) => one.contains(el))
  if (isColumn(els[0])) {
    const cell = other.closest('td, th')
    if (!cell || !isColumn(cell)) return null
    other = toTarget(cell)
    if (els.includes(other)) return null
  } else {
    if (inside(other)) return null
    const holds = (el) => els.some((one) => el.contains(one))
    const table = other.closest('table')
    if (table && !holds(table)) other = table
    const part = other.closest(PART)
    if (part && !holds(part)) other = part
    if (holds(other)) {
      // The gap between elements: the nearest one counts.
      const far = (el) => {
        const { left, right, top, bottom } = el.getBoundingClientRect()
        return Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom))
      }
      other = [...other.children].filter((el) => canSee(el) && !inside(el)).sort((a, b) => far(a) - far(b))[0]
    } else {
      // Prefer a neighbour in the same place over something deep inside that neighbour.
      for (let up = other; up; up = up.parentElement) if (up.parentElement === els[0].parentElement) other = up
    }
    if (!other || other.matches('thead, tbody, tfoot, tr, td, th, col, colgroup')) return null
  }
  const { across, reversed } = layout(other)
  const box = rectOf(other)
  const part = across ? (x - box.left) / box.width : (y - box.top) / box.height
  const swap = els.length === 1 && part > 0.3 && part < 0.7 && !other.contains(els[0])
  return { els, other, side: swap ? 'swap' : (part < 0.5) !== reversed ? 'before' : 'after', box, across, first: part < 0.5 }
}

let dragging = null // { x, y, el, started, drop, timer }

function startDragging(event, el) {
  dragging = { x: event.clientX, y: event.clientY, el }
}
function drag(event) {
  if (!event.buttons) return stopDragging()
  const { x, y, el, started } = dragging
  if (!started) {
    if (Math.hypot(event.clientX - x, event.clientY - y) < 6) return
    // Dragging anything inside the selection moves the selection.
    const held = picked.some((one) => one === toTarget(el) || (!isCell(one) && one.contains(el)))
    if (held) { finishTyping(); $('menu').hidden = true } else select(el)
    dragging.started = true
    dragging.timer = setInterval(() => { scrollNearEdge(); showDrop() }, 30)
  }
  Object.assign(dragging, { x: event.clientX, y: event.clientY })
  showDrop()
}
function scrollNearEdge() {
  const { y, el } = dragging
  const speed = y < 50 ? -14 : y > innerHeight - 50 ? 14 : 0
  if (!speed) return
  let box = el
  while (box && !(box.scrollHeight > box.clientHeight && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement
  ;(box ?? document.scrollingElement).scrollBy({ top: speed, behavior: 'instant' })
}
function showDrop() {
  const { x, y } = dragging
  const drop = dragging.drop = dropAt(x, y)
  placeBox()
  const names = (els) => (els.length > 1 ? `${els.length} items` : describe(els[0]))
  $('where').hidden = false
  $('where').textContent = !drop ? `Moving ${names(picked)}`
    : drop.side === 'swap' ? `Swap ${names(drop.els)} with ${besideName(drop.els[0], drop.other)}` : `Move ${names(drop.els)} ${drop.side} ${besideName(drop.els[0], drop.other)}`
  Object.assign($('where').style, { left: `${Math.max(8, Math.min(x + 14, innerWidth - $('where').offsetWidth - 8))}px`, top: `${Math.min(y + 18, innerHeight - 34)}px` })
  $('drop').hidden = !drop
  if (!drop) return
  const { box, across, first, side } = drop
  $('drop').classList.toggle('swap', side === 'swap')
  const spot = side === 'swap' ? box
    : across ? { left: (first ? box.left : box.left + box.width) - 2, top: box.top, width: 4, height: box.height }
      : { left: box.left, top: (first ? box.top : box.top + box.height) - 2, width: box.width, height: 4 }
  for (const key of ['left', 'top', 'width', 'height']) $('drop').style[key] = `${spot[key]}px`
}
function stopDragging(dropped = false) {
  const { drop, timer } = dragging
  clearInterval(timer)
  dragging = null
  $('drop').hidden = $('where').hidden = true
  if (dropped && drop) move(drop.els, drop.other, drop.side)
  else placeBox()
}

/** The unit the project already uses for this size: % only where a <col> is set in %. */
const unitOf = (el, prop) => (prop === 'width' && isColumn(el) && colOf(el)?.style.width.endsWith('%') ? '%' : 'px')

/** Turns a size on screen into that unit. */
function toUnit(el, prop, pixels) {
  if (unitOf(el, prop) === 'px') return Math.round(pixels)
  return Math.round((pixels / el.closest('table').getBoundingClientRect().width) * 1000) / 10
}

/** The size now: what the code sets for this column if it says so, otherwise what is on screen. */
function currentSize(el, prop) {
  const set = prop === 'width' && isColumn(el) ? parseFloat(colOf(el)?.style.width) : NaN
  return set || toUnit(el, prop, el.getBoundingClientRect()[prop])
}

const remember = () => { rememberPlace(); history.push({ changes: changes.map((c) => ({ ...c })), scopes: new Map(scopes) }) }

/** name: the project's own name for a colour. */
function setChange(el, prop, to, name) {
  const size = prop === 'width' || prop === 'height'
  const existing = changes.find((c) => c.el === el && c.prop === prop)
  if (existing) Object.assign(existing, { to, name })
  else {
    const from = size ? currentSize(el, prop) : STYLES[prop] ? currentStyle(el, prop) : /text|placeholder/.test(prop) ? wordsOf(el).text : null
    changes.push({ el, prop, from, to, name, unit: size ? unitOf(el, prop) : STYLES[prop]?.unit ?? null })
  }
  render()
}

function undo() {
  const last = history.pop()
  if (!last) return
  changes = last.changes
  scopes.clear()
  last.scopes.forEach((value, el) => scopes.set(el, value))
  render()
}

// ---------- The prompt ----------

const onPage = (change) => Boolean(change.el?.isConnected && (!isMove(change) || change.other?.isConnected))
/** The other element's name, without repeating the table both columns are in. */
function besideName(el, other) {
  const table = isColumn(el) && el.closest('table') === other.closest('table') ? `${tableName(el.closest('table'))} -> ` : ''
  return describe(other).slice(table.length)
}

/** One change in pieces: name, what, now and was. The panel shows the pieces; the prompt joins them. */
function parts(change) {
  const { el, prop, from, to, unit, name } = change
  if (!onPage(change)) return change.said.parts
  if (isMove(change)) {
    const name = besideName(el, change.other)
    return { name: describe(el), ...(change.side === 'swap' ? { what: 'swap places', now: `with ${name}` } : { what: 'move', now: `${change.side} ${name}` }) }
  }
  if (STYLES[prop]) {
    const now = name ? `project colour "${name}"` : to === NONE ? 'none' : WEIGHTS[to] ?? `${to}${unit ?? ''}`
    return { name: describe(el), what: STYLES[prop].label, now, was: String(WEIGHTS[from] ?? from) }
  }
  return { name: describe(el), ...{
    width: () => ({ what: 'width', now: `${to}${unit}`, was: `${from}${unit}` }),
    height: () => ({ what: 'height', now: `${to}px`, was: `${from}px` }),
    text: () => ({ what: 'text', now: `"${to}"`, was: `"${from}"` }),
    placeholder: () => ({ what: 'hint', now: `"${to}"`, was: from ? `"${from}"` : 'empty' }),
    looks: () => ({ what: 'looks', now: to }),
    hide: () => ({ what: 'hide (keep the code)' }),
    delete: () => ({ what: 'delete' }),
  }[prop]() }
}
const promptLine = ({ name, what, now, was }) => `${name} -> ${what}${now === undefined ? '' : ` -> ${now}`}${was === undefined ? '' : ` (was ${was})`}`

function scopeText(el) {
  const group = sharedGroup(el)
  if (group && scopes.get(el) === 'all') return allLabel(group)
  if (isColumn(el)) return group ? 'this column, only in this table' : 'this column'
  const use = owners(el)[0]?.use
  const repeats = sameSource(el).filter((other) => owners(other)[0]?.use === use)
  return repeats.length > 1 ? `only this one (item ${repeats.indexOf(el) + 1} of ${repeats.length} from this line)` : 'only this one'
}

const line = (label) => /^.*?:\d+/.exec(label)[0]

/** A column drawn from a list is changed in the list, so point there. */
function columnWhere(el, prop) {
  const col = prop === 'width' ? colOf(el) : null
  const drawn = line(col?.dataset.ve ?? columnSource(el).written)
  const file = drawn.replace(/:\d+$/, '')
  const entry = el.tagName === 'TH' && project.listText[file]?.[originalText(el).trim()]
  return entry ? `${file}:${entry} (column list, drawn at line ${drawn.split(':').pop()})` : drawn
}

function whereText({ el, prop }) {
  const written = isColumn(el) ? columnWhere(el, prop) : line(writtenAt(el))
  const group = sharedGroup(el)
  if (group?.type !== 'component') return written
  // A shared table usually receives its columns from the page that uses it.
  const page = line(group.use).replace(/:\d+$/, '')
  const entry = isColumn(el) && project.listText[page]?.[originalText(el).trim()]
  if (entry && scopes.get(el) !== 'all') return `${page}:${entry} (column list, shown by ${group.name})`
  return scopes.get(el) === 'all' ? written : `${line(group.use)} (uses ${group.name}, written in ${written})`
}

/**
 * The line to move for this element. A table that is all its component shows is moved where that
 * component is used, not where the table is written. exact: the same, to the character.
 * inside: the component that holds that line.
 */
function slot(el) {
  if (isColumn(el)) return { text: whereText({ el }), exact: columnSource(el).written }
  const list = owners(el)
  const home = homeOf(el)
  const around = home ? owners(home) : []
  let i = 0
  while (list[i]?.use && !around.some((o) => o.name === list[i].name && o.use === list[i].use)) i++
  const written = line(writtenAt(el))
  return { text: i ? `${line(list[i - 1].use)} (uses ${list[i - 1].name}, written in ${written})` : written, exact: i ? list[i - 1].use : writtenAt(el), inside: list[i]?.name }
}

/** What the prompt says about where a change is, how far it reaches, and which files it names. */
function placeOf(change) {
  const { el, other } = change
  if (!isMove(change)) { const where = whereText(change); return { where, scope: scopeText(el), files: filesIn(where) } }
  const [from, to] = [slot(el), slot(other)]
  const where = from.text === to.text && from.exact === to.exact ? `${from.text} (this line draws both from a list, so change the order in the list)` : `${from.text}; ${besideName(el, other)} is at ${to.text}`
  const uses = project.uses[from.inside]
  const scope = isColumn(el) ? scopeText(el) : !(uses > 1) ? 'only here'
    : from.inside === to.inside ? `all ${uses} places that use ${from.inside}, because the order is written there`
      : `only here. ${from.inside} is used in ${uses} places, and the others must stay the same`
  return { where, scope, files: [...new Set([...filesIn(from.text), ...filesIn(to.text)])] }
}

/** The files named in a "where" text: the ones this change is expected to touch. */
const filesIn = (where) => where
  .split(/ \(uses [^,]*, written in | \(column list/)
  .flatMap((part) => /^(.+):\d+\)*$/.exec(part)?.[1] ?? [])

function buildPrompt() {
  rememberPlace()
  const lines = changes.map(({ said }, i) => `${i + 1}. ${said.line}\n   where: ${said.where} | apply to: ${said.scope}`)
  // Also in the copied prompt, for tools that never see Nudge's own rules.
  const leaves = changes.some(({ prop }) => prop === 'move' || prop === 'delete')
  const after = leaves ? '\nAfter a move or delete, also remove a wrapper it left empty, and correct comments it made untrue.\n' : ''
  return `Make only these changes. Leave everything else as it is.\n\n${lines.join('\n')}\n${after}`
}

// ---------- Changes that outlive the page ----------

// The page can reload, or React can replace an element, before the changes are sent. Each change
// therefore keeps its prompt text, and enough to find its element again. One that cannot be found
// stays in the list and is still sent, but is never shown on some other element by mistake.

const store = {
  get: (name) => { try { return JSON.parse(sessionStorage.getItem(`nudge-${name}`)) } catch { return null } },
  set: (name, value) => { try { sessionStorage.setItem(`nudge-${name}`, JSON.stringify(value)) } catch { /* full or blocked: they last until a reload */ } },
}

/** Notes, for every change whose element is on the page, what it says and where it is. */
function rememberPlace() {
  for (const change of changes) {
    const { el } = change
    if (!onPage(change)) continue
    const said = parts(change)
    change.said = { parts: said, line: promptLine(said), ...placeOf(change) }
    change.path = location.pathname
    change.all = scopes.get(el) === 'all'
    change.at = addressOf(el)
    if (isMove(change)) change.otherAt = addressOf(change.other)
  }
}
const addressOf = (el) => ({ tag: el.tagName, source: sourceKey(el), index: sameSource(el).indexOf(el), name: describe(el, true) })

function findAgain(at) {
  const named = [...document.querySelectorAll(at.tag)].filter((el) => el.matches(LABELLED) && describe(el, true) === at.name)
  const same = named.filter((el) => sourceKey(el) === at.source)
  const exact = same.find((el) => sameSource(el).indexOf(el) === at.index)
  if (exact || same.length) return exact ?? (same.length === 1 ? same[0] : null)
  // The code above it may have moved: accept the only one in the same file.
  const file = (key) => key.replace(/:\d+(:\d+)?$/, '')
  const near = named.filter((el) => file(sourceKey(el)) === file(at.source))
  return near.length === 1 ? near[0] : null
}

/** Reconnects changes to their elements. Waits for React, which must see its own page first. */
function reconnect() {
  if (!projectRead) return
  let news = false
  for (const change of changes) {
    for (const [key, at, seen] of [['el', 'at', 'seen'], ['other', 'otherAt', 'seenOther']]) {
      if (!change[at]) continue
      if (change[key] && !change[key].isConnected) { change[key] = null; news = true }
      if (change[key] || change.path !== location.pathname) continue
      const el = findAgain(change[at])
      const ready = el && Object.keys(el).some((k) => k.startsWith('__reactFiber$'))
      if (ready && change[seen] === el) {
        change[key] = el
        if (key === 'el' && change.all) scopes.set(el, 'all')
        news = true
      }
      change[seen] = ready ? el : null
    }
  }
  // React changed something, so the moves were taken back. While the AI works, the code itself is moving.
  if (job.status !== 'running' && !dragging && readyMoves().length !== shown.length) news = true
  if (news) render()
}

// ---------- Drawing ----------

/** Where an element is on screen. A column is as tall as its table. */
function rectOf(el) {
  const { left, top, width, height } = el.getBoundingClientRect()
  if (!isColumn(el)) return { left, top, width, height }
  const table = el.closest('table').getBoundingClientRect()
  return { left, top: table.top, width, height: table.height }
}

function placeBox() {
  const onScreen = (el) => editing && el?.isConnected && el.getClientRects().length > 0
  // While dragging, outline what will really move: perhaps a whole table instead of its column.
  const outlined = dragging?.drop?.els ?? picked
  const main = outlined.at(-1)
  $('others').replaceChildren(...outlined.filter((el) => el !== main && onScreen(el)).map((el) => {
    const box = make('div', { className: 'also' })
    for (const [key, value] of Object.entries(rectOf(el))) box.style[key] = `${value}px`
    return box
  }))
  const visible = onScreen(main)
  $('box').hidden = !visible
  if (!visible) return
  const { left, top, width, height } = rectOf(main)
  $('box').classList.toggle('many', outlined.length > 1)
  $('box').classList.toggle('moving', Boolean(dragging?.started))
  Object.assign($('box').style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` })
  $('name').textContent = outlined.length > 1 ? `${outlined.length} selected` : describe(main)
  $('size').textContent = `${Math.round(width)} × ${Math.round(height)}`
  $('box').classList.toggle('high', top < 24)
  $('box').classList.toggle('low', top + height > innerHeight - 30)
  $('bottom').hidden = isColumn(main)
  placeTyping()
}

function render() {
  preview()
  const busy = job.status === 'running'
  const review = job.status === 'review'
  $('title').textContent = review ? 'Check the result' : busy ? `${job.ai ?? 'The AI'} is making the changes…`
    : changes.length ? `${changes.length} change${changes.length > 1 ? 's' : ''}` : 'Click something to change it'
  $('edit').setAttribute('aria-pressed', String(editing))
  $('use').setAttribute('aria-pressed', String(!editing))
  showWorking()
  $('modes').hidden = $('undo').hidden = $('copy').hidden = $('send').hidden = busy || review
  $('help').hidden = busy || review || changes.length > 0 || !editing
  $('stop').hidden = !busy
  $('ask').hidden = review
  const noteClosed = Boolean(real?.last) && closed.has(`applied ${real.last.time}`)
  $('applied').hidden = !real?.last || noteClosed
  $('original').hidden = busy || review || !(real?.waiting.length || (real?.last && !noteClosed))
  $('review').hidden = !review
  $('picker').hidden = busy || review || !connected
  $('copy').disabled = $('send').disabled = !changes.length
  $('undo').disabled = !history.length
  $('status').textContent = ''
  rememberPlace()
  store.set('changes', { sent, changes: changes.map(({ el, other, seen, seenOther, ...kept }) => kept) })
  $('list').replaceChildren(...changes.map((change) => {
    const { name, what, now, was } = change.said.parts
    const chip = (colour) => {
      const dot = make('i')
      dot.style.background = colour
      return /colour|background/i.test(change.prop) && colour !== 'none' && colour !== NONE ? [dot] : []
    }
    const step = make('div', {}, what)
    if (now !== undefined) {
      step.append(' ', ...(was === undefined ? [] : [...chip(was), make('s', { textContent: was }), ' → ']), ...chip(change.to), make('em', { textContent: change.name ?? now }))
    }
    const away = onPage(change) ? '' : change.path === location.pathname ? '. Not on the page right now' : `. On ${change.path}`
    const remove = make('button', { className: 'plain', innerHTML: CROSS, title: 'Remove', hidden: busy })
    remove.setAttribute('aria-label', 'Remove')
    remove.onclick = () => { remember(); changes = changes.filter((c) => c !== change); render() }
    const scope = change.said.scope
    const item = make('li', {}, make('div', {}, make('b', { textContent: name.replaceAll(' -> ', ', ') }), step, make('small', { textContent: `${scope[0].toUpperCase()}${scope.slice(1)}${away}` })), remove)
    return item
  }))
  placeBox()
  placePanel()
}

/** Keeps the panel where the user put it, but always fully in view. */
function placePanel() {
  const panel = $('panel')
  const { right, bottom } = store.get('panel') ?? { right: 16, bottom: 16 }
  const fit = (wanted, size, room) => `${Math.max(8, Math.min(wanted, room - size - 8))}px`
  panel.style.right = fit(right, panel.offsetWidth, innerWidth)
  panel.style.bottom = fit(bottom, panel.offsetHeight, innerHeight)
}

/** add: with Shift, adds this one to the selection, or takes it out again. */
function select(el, add = false) {
  finishTyping()
  const target = toTarget(el)
  picked = picked.filter((one) => one.isConnected)
  if (!add) picked = target ? [target] : []
  else if (target) picked = picked.includes(target) ? picked.filter((one) => one !== target) : [...picked, target]
  selected = picked.at(-1) ?? null
  $('menu').hidden = true
  placeBox()
}

// ---------- Right-click menu ----------

const menuButton = (label, action) => {
  const button = document.createElement('button')
  button.setAttribute('role', 'menuitem')
  button.textContent = label
  button.onclick = action
  return button
}

function ask(label, value, type, done) {
  const form = document.createElement('form')
  const caption = document.createElement('label')
  const input = document.createElement('input')
  caption.textContent = label
  Object.assign(input, { type, value, required: true })
  if (type === 'number') Object.assign(input, { min: 0.1, step: 'any' })
  caption.append(input)
  form.append(caption)
  form.onsubmit = (event) => {
    event.preventDefault()
    $('menu').hidden = true
    remember()
    done(type === 'number' ? Number(input.value) : input.value.trim())
  }
  $('menu').replaceChildren(form)
  input.focus()
  input.select()
}

function placeMenu(x, y) {
  const menu = $('menu')
  menu.hidden = false
  menu.style.left = `${Math.max(8, Math.min(x, innerWidth - menu.offsetWidth - 8))}px`
  menu.style.top = `${Math.max(8, Math.min(y, innerHeight - menu.offsetHeight - 8))}px`
}

const make = (tag, props, ...inside) => {
  const node = Object.assign(document.createElement(tag), props)
  node.append(...inside)
  return node
}

/** Colours, text, border and spacing. Everything shows on the page at once; one Undo step per setting. */
function openStyles(els) {
  const el = els.at(-1) // the form shows this one's values
  let last = null
  const set = (prop, to, name) => {
    if (last !== prop) { remember(); last = prop }
    for (const one of els) setChange(one, prop, to, name)
  }
  const chosen = (prop) => changes.find((c) => c.el === el && c.prop === prop)
  const fields = {}
  const number = (label, prop) => {
    const input = make('input', { type: 'number', min: 0, step: 'any', value: chosen(prop)?.to ?? (parseFloat(currentStyle(el, prop)) || 0) })
    input.oninput = () => { if (input.value !== '' && input.validity.valid) set(prop, Number(input.value)) }
    fields[prop] = input
    return make('label', {}, label, input)
  }

  const swatches = make('div', { className: 'swatches' })
  const colourName = make('p', { id: 'colourName' })
  const other = make('input', { type: 'color' })
  let part = 'background'
  const sayChosen = () => {
    const now = chosen(part)
    colourName.textContent = now ? now.name ?? (now.to === NONE ? 'None' : now.to) : `Now ${currentStyle(el, part)}`
  }
  const showColours = () => {
    const now = chosen(part)
    sayChosen()
    const buttons = [{ name: 'None', value: NONE }, ...project.colours].map(({ name, value }) => {
      const none = value === NONE
      const button = make('button', { type: 'button', title: name })
      button.setAttribute('aria-label', name)
      button.setAttribute('aria-pressed', String(none ? now?.to === NONE : now?.name === name))
      if (none) button.textContent = '×'
      else button.style.background = value
      button.onclick = () => { pickColour(value, none ? undefined : name); showColours() }
      button.onpointerenter = () => { colourName.textContent = name }
      button.onpointerleave = sayChosen
      return button
    })
    swatches.replaceChildren(...(part === 'textColour' ? buttons.slice(1) : buttons))
    // A colour the page does not know cannot be shown, so it is not offered. Projects often give one
    // colour many names; only the most used name is offered, as the squares would look the same.
    const seen = new Set()
    const known = [...swatches.children].filter((b) => {
      const colour = b.textContent ? 'none' : hex(getComputedStyle(b).backgroundColor)
      return colour && !seen.has(colour) && seen.add(colour)
    })
    swatches.replaceChildren(...known.slice(0, 28))
    other.value = hex(getComputedStyle(el)[STYLES[part].css[0]]) ?? '#ffffff'
  }
  const pickColour = (value, name) => {
    const bare = part === 'borderColour' && value !== NONE
      ? els.filter((one) => !changes.some((c) => c.el === one && c.prop === 'borderWidth') && !parseFloat(getComputedStyle(one).borderWidth)) : []
    set(part, value, name)
    for (const one of bare) setChange(one, 'borderWidth', 1) // a colour alone would not show
    if (bare.includes(el)) fields.borderWidth.value = 1
  }
  other.oninput = () => { pickColour(other.value); const { value } = other; showColours(); other.value = value }
  const tabs = Object.entries({ background: 'Background', textColour: 'Text', borderColour: 'Border' }).map(([id, label]) => {
    const tab = make('button', { type: 'button', textContent: label })
    tab.setAttribute('aria-pressed', String(id === part))
    tab.onclick = () => {
      part = id
      tabs.forEach((t) => t.setAttribute('aria-pressed', String(t === tab)))
      showColours()
    }
    return tab
  })

  const weightNow = chosen('fontWeight')?.to ?? getComputedStyle(el).fontWeight
  const weight = make('select', {}, ...Object.entries({ [weightNow]: weightNow, ...WEIGHTS }).map(([id, label]) => new Option(label, id)))
  weight.value = weightNow
  weight.onchange = () => set('fontWeight', weight.value)

  const grid = make('div', { className: 'fields' },
    number('Text size', 'fontSize'), make('label', {}, 'Text weight', weight),
    number('Rounded corners', 'radius'), number('Border thickness', 'borderWidth'),
    number('Space inside ↔', 'paddingX'), number('Space inside ↕', 'paddingY'))
  if (/flex|grid/.test(getComputedStyle(el).display)) grid.append(number('Space between items', 'gap'))
  const form = make('form', {}, make('div', { className: 'tabs' }, ...tabs), swatches, colourName,
    make('label', { className: 'other' }, other, 'Another colour'), grid, make('button', { id: 'done', textContent: 'Done' }))
  form.onsubmit = (event) => { event.preventDefault(); $('menu').hidden = true }
  $('menu').replaceChildren(form)
  showColours()
  // Beside the element, so the change stays visible.
  const box = el.getBoundingClientRect()
  const wide = $('menu').offsetWidth + 12
  placeMenu(box.right + wide < innerWidth ? box.right + 12 : box.left > wide ? box.left - wide : box.left, box.bottom + $('menu').offsetHeight < innerHeight ? box.bottom + 12 : box.top)
}

// ---------- Typing on the page ----------

let typing = null // { el, prop, changed }

function startTyping(el) {
  const words = wordsOf(el)
  if (!words) {
    $('status').textContent = el.tagName === 'TD' ? 'This text comes from the table’s data, so it cannot be typed over here.' : 'There is no single text to type over here. Right-click for other changes.'
    return
  }
  typing = { el, prop: words.prop, changed: false }
  const look = getComputedStyle(el)
  let behind = el
  while (behind && !hex(getComputedStyle(behind).backgroundColor)) behind = behind.parentElement
  const box = $('typing')
  for (const name of ['font', 'letterSpacing', 'textTransform', 'textAlign', 'color', 'padding', 'borderRadius']) box.style[name] = look[name]
  box.style.background = behind ? getComputedStyle(behind).backgroundColor : '#fff'
  box.value = words.text
  box.hidden = false
  placeTyping()
  box.focus()
  box.select()
}
function placeTyping() {
  if (!typing?.el.isConnected) return
  const { left, top, width, height } = typing.el.getBoundingClientRect()
  Object.assign($('typing').style, { left: `${left}px`, top: `${top}px`, width: `${Math.max(width + 4, 80)}px`, height: `${height}px` })
}
function finishTyping(cancel = false) {
  if (!typing) return
  const { el, prop, changed } = typing
  typing = null
  $('typing').hidden = true
  if (!changed) return
  const change = changes.find((c) => c.el === el && c.prop === prop)
  if (cancel || change?.to === change?.from) undo()
}
$('typing').oninput = () => {
  const to = $('typing').value.replace(/\s+/g, ' ').trim()
  if (!to) return // to remove a text, use Delete
  if (!typing.changed) { remember(); typing.changed = true }
  setChange(typing.el, typing.prop, to)
}
$('typing').onblur = () => finishTyping()

/** The menu for several elements: what can sensibly be done to all of them. */
function openSharedMenu(x, y) {
  const els = [...picked]
  const all = (prop) => (value) => els.forEach((el) => setChange(el, prop, value))
  const now = (prop) => () => { $('menu').hidden = true; remember(); all(prop)(true) }
  const size = (prop, unit = 'pixels') => ask(`${prop === 'width' ? 'Width' : 'Height'} in ${unit}`, currentSize(els.at(-1), prop), 'number', all(prop))
  const items = []
  const [one, two, ...more] = movable(els, sharedTable(els))
  if (two && !more.length) items.push(menuButton(one.tagName === 'TABLE' && els.some(isCell) ? 'Swap the two tables' : 'Swap places', () => { $('menu').hidden = true; move([one], two, 'swap') }))
  const units = new Set(els.map((el) => unitOf(el, 'width')))
  if (units.size === 1) items.push(menuButton('Width…', () => size('width', units.has('%') ? 'percent' : 'pixels')))
  if (!els.some(isColumn)) items.push(menuButton('Height…', () => size('height')))
  items.push(menuButton('Colours and style…', () => openStyles(els)),
    menuButton('Describe a look…', () => ask('What should they look like?', '', 'text', all('looks'))),
    menuButton('Hide', now('hide')), Object.assign(menuButton('Delete', now('delete')), { className: 'danger' }))
  if (els.some(isCell)) {
    items.push(make('hr'), menuButton('Select whole tables', () => {
      const whole = movable(els, null)
      select(null)
      for (const el of whole) select(el, true)
    }))
  }
  $('menu').replaceChildren(make('p', { className: 'about', textContent: `${els.length} selected` }), ...items)
  placeMenu(x, y)
}

function openMenu(x, y) {
  if (picked.length > 1) return openSharedMenu(x, y)
  const el = selected
  const cell = isColumn(el)
  const inUnit = unitOf(el, 'width') === '%' ? 'percent' : 'pixels'
  const now = (prop) => () => { $('menu').hidden = true; remember(); setChange(el, prop, true) }
  const items = [menuButton('Width…', () => ask(`Width in ${inUnit}`, currentSize(el, 'width'), 'number', (v) => setChange(el, 'width', v)))]
  if (!cell) items.push(menuButton('Height…', () => ask('Height in pixels', currentSize(el, 'height'), 'number', (v) => setChange(el, 'height', v))))
  const words = wordsOf(el)
  if (words) {
    const hint = words.prop === 'placeholder'
    items.unshift(menuButton(cell ? 'Heading text…' : hint ? 'Hint text…' : 'Text…', () => ask(hint ? 'New hint' : 'New text', words.text, 'text', (v) => setChange(el, words.prop, v))))
  }
  const label = [...el.labels ?? []].find((one) => one.matches(LABELLED) && wordsOf(one))
  if (label) items.unshift(menuButton('Label text…', () => ask('New label', wordsOf(label).text, 'text', (v) => setChange(label, 'text', v))))
  items.push(menuButton('Colours and style…', () => openStyles([el])))
  items.push(menuButton('Describe a look…', () => ask('What should it look like?', '', 'text', (v) => setChange(el, 'looks', v))))
  if (cell || !isCell(el)) {
    const { across, reversed } = layout(el)
    for (const [direction, side, first] of [['previousElementSibling', 'before', !reversed], ['nextElementSibling', 'after', reversed]]) {
      const other = neighbour(el, direction)
      if (other) items.push(menuButton(`Move ${across ? (first ? 'left' : 'right') : first ? 'up' : 'down'}`, () => { $('menu').hidden = true; move([el], other, side) }))
    }
  }
  items.push(menuButton(cell ? 'Hide column' : 'Hide', now('hide')), Object.assign(menuButton(cell ? 'Delete column' : 'Delete', now('delete')), { className: 'danger' }))

  const parent = (isCell(el) ? el.closest('table') : el.parentElement?.closest(LABELLED))
  if (parent) items.push(document.createElement('hr'), menuButton(`Select ${describe(parent)}`, () => select(parent)))

  const group = sharedGroup(el)
  if (group) {
    const heading = document.createElement('p')
    heading.textContent = 'Apply changes to'
    const choose = (scope) => () => {
      $('menu').hidden = true
      remember()
      if (scope === 'all') scopes.set(el, 'all')
      else scopes.delete(el)
      render()
    }
    const mark = (on) => (on ? '● ' : '○ ')
    const all = scopes.get(el) === 'all'
    const everywhere = allLabel(group)
    items.push(document.createElement('hr'), heading,
      menuButton(`${mark(!all)}Only this one`, choose('one')),
      menuButton(`${mark(all)}${everywhere[0].toUpperCase()}${everywhere.slice(1)}`, choose('all')))
  }
  const menu = $('menu')
  menu.replaceChildren(make('p', { className: 'about', textContent: describe(el) }), ...items)
  placeMenu(x, y)
}

// ---------- Input ----------

const inOverlay = (event) => event.composedPath().includes(host)
const labelled = (event) => event.composedPath().find((n) => n instanceof Element && n.closest(LABELLED))?.closest(LABELLED)

// Before the listeners below, which stop these events.
let justDragged = false
window.addEventListener('pointermove', (event) => {
  if (!dragging) return
  event.stopImmediatePropagation()
  drag(event)
}, true)
for (const type of ['pointerup', 'pointercancel']) {
  window.addEventListener(type, () => {
    if (!dragging) return
    justDragged = Boolean(dragging.started)
    stopDragging(type === 'pointerup')
  }, true)
}

// While editing, the app must not react: selecting a Delete button must never press it.
for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'submit', 'touchstart', 'touchend', 'dragstart']) {
  window.addEventListener(type, (event) => {
    if (!editing || inOverlay(event)) return
    event.preventDefault()
    event.stopImmediatePropagation()
    const el = labelled(event)
    if (type === 'pointerdown') {
      justDragged = false
      if (el && event.button === 0 && !event.shiftKey) startDragging(event, el)
    }
    if (type === 'dblclick' && el && !event.shiftKey) startTyping(el)
    if (type !== 'click' && type !== 'contextmenu') return
    if (type === 'click' && justDragged) return // the end of a drag, not a new selection
    if (type === 'contextmenu') {
      if (!el || !picked.includes(toTarget(el))) select(el ?? null, event.shiftKey)
      if (el) openMenu(event.clientX, event.clientY)
    } else if (el || !event.shiftKey) select(el ?? null, event.shiftKey)
  }, { capture: true, passive: false })
}

window.addEventListener('keydown', (event) => {
  if ($('sheet').open) return event.stopImmediatePropagation() // the dialog closes itself on Escape
  if (!editing) return
  if (typing && (event.key === 'Escape' || event.key === 'Enter') && !event.isComposing) {
    event.preventDefault()
    event.stopImmediatePropagation()
    return finishTyping(event.key === 'Escape')
  }
  if (event.key === 'Escape' && dragging?.started) { justDragged = true; return stopDragging() }
  if (event.key === 'Escape' && picked.length > 1 && !$('menu').hidden) { $('menu').hidden = true; return }
  if (event.key === 'Escape') return select($('menu').hidden ? null : selected)
  if (inOverlay(event)) return event.stopImmediatePropagation()
  if ((event.ctrlKey || event.metaKey) && event.key === 'z') undo()
  else if (event.key === 'Delete' && selected) { remember(); for (const el of picked) setChange(el, 'delete', true) }
  else if (event.key !== 'Enter' && event.key !== ' ') return
  event.preventDefault()
  event.stopImmediatePropagation()
}, true)

for (const [id, prop, axis] of [['right', 'width', 'clientX'], ['bottom', 'height', 'clientY']]) {
  $(id).onpointerdown = (down) => {
    const el = selected
    const start = el.getBoundingClientRect()[prop]
    let moved = false
    let wanted
    $(id).setPointerCapture(down.pointerId)
    $(id).onpointermove = (move) => {
      if (!moved) { remember(); moved = true }
      wanted = Math.max(8, start + move[axis] - down[axis])
      setChange(el, prop, toUnit(el, prop, wanted))
    }
    $(id).onpointerup = $(id).onpointercancel = () => {
      $(id).onpointermove = $(id).onpointerup = $(id).onpointercancel = null
      // Content can stop an element shrinking further, so record the size actually reached.
      const reached = el.getBoundingClientRect()[prop]
      if (moved && Math.abs(reached - wanted) > 2) setChange(el, prop, toUnit(el, prop, reached))
    }
  }
}

$('panel').querySelector('header').onpointerdown = (down) => {
  if (down.target.closest('button, #modes')) return
  const header = down.currentTarget
  const from = $('panel').getBoundingClientRect()
  header.setPointerCapture(down.pointerId)
  header.onpointermove = (move) => {
    store.set('panel', { right: innerWidth - from.right - move.clientX + down.clientX, bottom: innerHeight - from.bottom - move.clientY + down.clientY })
    placePanel()
  }
  header.onpointerup = header.onpointercancel = () => { header.onpointermove = null }
}
$('panel').querySelector('header').ondblclick = (event) => {
  if (event.target.closest('button, #modes')) return
  store.set('panel', null)
  placePanel()
}
$('fold').onclick = () => {
  const folded = $('panel').classList.toggle('folded')
  $('fold').setAttribute('aria-expanded', String(!folded))
  $('fold').setAttribute('aria-label', folded ? 'Open the panel' : 'Fold the panel')
  placePanel()
}
const setMode = (next) => () => { finishTyping(); editing = next; $('menu').hidden = true; render() }
$('edit').onclick = setMode(true)
$('use').onclick = setMode(false)
$('undo').onclick = undo
$('copy').onclick = async () => {
  try {
    const prompt = buildPrompt()
    await navigator.clipboard.writeText(prompt)
    $('status').textContent = 'Copied'
    server('history/copied', { prompt }).catch(() => {}) // the copy itself worked
  } catch {
    $('status').textContent = 'Copy was blocked by the browser'
  }
}

// ---------- Nudge's own pages, over the app ----------

// Keys, old prompts and the Apply button live in a frame from Nudge's own address. It sits in the
// same window, but the app being edited, and any script it loads, cannot read it or press anything in it.
let frame = null
let frameTimer

function openSheet(page, title, extra = {}) {
  finishTyping()
  $('menu').hidden = true
  const url = serverUrl(page)
  for (const [name, value] of Object.entries(extra)) url.searchParams.set(name, value)
  frame?.remove()
  frame = make('iframe', { src: url.href, title, allow: 'clipboard-write' })
  $('sheetTitle').textContent = title
  $('blocked').hidden = true
  $('sheet').append(frame)
  if (!$('sheet').open) $('sheet').showModal()
  // Some apps forbid frames. The page says when it has opened, so silence means it was blocked.
  clearTimeout(frameTimer)
  frameTimer = setTimeout(() => { $('blocked').hidden = false }, 4000)
  $('separate').onclick = () => { window.open(url, '_blank', 'noopener'); $('sheet').close() }
}
$('sheet').onclose = () => { clearTimeout(frameTimer); frame?.remove(); frame = null }
$('sheet').onclick = (event) => { if (event.target === $('sheet')) $('sheet').close() }
$('closeSheet').onclick = () => $('sheet').close()
window.addEventListener('message', (event) => {
  if (!frame || event.source !== frame.contentWindow || event.origin !== new URL(import.meta.url).origin || !event.data?.nudge) return
  const { ready, ais, applied, close } = event.data
  if (ready) { clearTimeout(frameTimer); $('blocked').hidden = true; frame.focus() }
  if (ais) loadAis()
  if (applied) loadProject(applied).catch(() => {})
  if (close) $('sheet').close()
})
$('history').onclick = () => openSheet('history', 'History')
$('add').onclick = () => openSheet('settings', 'AI connections')
$('apply').onclick = () => openSheet('apply', 'Your project', { action: 'apply' })
$('recover').onclick = () => openSheet('recover', 'Recover')
$('rollback').onclick = () => openSheet('apply', 'Your project', { action: 'rollback' })

// ---------- Send to AI ----------

async function server(name, body) {
  const response = await fetch(serverUrl(name), body && { method: 'POST', body: JSON.stringify(body) })
  return response.json()
}

const options = (list, chosen) => list.map(({ id, name, label }) => new Option(name ?? label, id, false, id === chosen))

function showAis(next) {
  if (!next.ais) throw new Error(next.message)
  connected = next
  const { id, model } = next.selected
  const models = next.ais.find((ai) => ai.id === id).models
  $('ai').replaceChildren(...options(next.ais, id))
  // A model chosen when the tool was started may not be in the list.
  $('model').replaceChildren(...options(models.some((m) => m.id === model) ? models : [{ id: model, label: model }, ...models], model))
  $('picker').hidden = job.status === 'running' || job.status === 'review'
}

function showDiff(box, diff) {
  box.replaceChildren(...diff.split('\n').map((text) => {
    const row = document.createElement('div')
    row.className = /^\+(?!\+\+)/.test(text) ? 'added' : /^-(?!--)/.test(text) ? 'removed' : ''
    row.textContent = text || ' '
    return row
  }))
}

// Messages the user closed stay closed, also after a reload. The next one is shown again.
const closed = new Set(store.get('closed') ?? [])
const close = (name) => { closed.add(name); store.set('closed', [...closed]) }
$('working').querySelector('.close').onclick = () => { close(`working ${(job.types ?? job).started}`); showWorking(); placePanel() }
$('types').nextElementSibling.onclick = () => { close(`types ${job.types?.started}`); $('types').textContent = ''; $('types').className = ''; placePanel() }
$('status').nextElementSibling.onclick = () => { $('status').textContent = ''; placePanel() }
$('last').nextElementSibling.onclick = () => { close(`applied ${real.last.time}`); render() }

/** The moving bar and a line about it, for anything worth waiting for. */
function showWorking() {
  const checking = job.status === 'review' && job.types?.status === 'running'
  const working = checking || job.status === 'running'
  $('panel').classList.toggle('busy', working)
  $('bar').hidden = !working
  $('working').hidden = !working || closed.has(`working ${(job.types ?? job).started}`)
  $('keep').textContent = checking ? 'Keep without waiting' : 'Keep'
  $('keep').classList.toggle('main', !checking)
  if (!working) return
  const { started, last } = checking ? job.types : job
  const seconds = (n) => `${n} second${n === 1 ? '' : 's'}`
  const [title, detail] = $('working').firstElementChild.children
  title.textContent = checking ? 'Please wait: checking the code…' : 'Please wait: the AI is working…'
  detail.textContent = `${seconds(Math.max(0, Math.round((Date.now() - started) / 1000)))} so far. ${!checking ? 'The page reloads when it is done.'
    : `Looking for anything this change broke. ${last ? `The last check took ${seconds(last)}.` : 'The first check can take a minute.'}`}`
}
setInterval(showWorking, 1000)

/** What the type check says about this result. Asks again until it is finished. */
function showTypes() {
  const { status, problems = [], unsure, started } = job.types ?? { status: 'none' }
  if (closed.has(`types ${started}`)) return
  const count = `${problems.length}${unsure ? '' : ' new'} problem${problems.length === 1 ? '' : 's'}`
  showWorking()
  $('types').classList.toggle('bad', problems.length > 0)
  $('types').classList.toggle('good', status === 'done' && !problems.length)
  $('types').textContent = status === 'running' ? '' // the bar says it
    : status === 'none' ? 'Type check: not possible for this project. Check the code yourself.'
      : !problems.length ? '✓ Type check: no new problems.'
        : [`Type check: ${count}. ${unsure ? 'Some may have been there before.' : 'This change probably broke something, so think before keeping it.'}`,
          ...problems.slice(0, 3).map(({ file, line: at, text }) => `${file}:${at} ${text.length > 70 ? `${text.slice(0, 69)}…` : text}`), ...(problems.length > 3 ? [`and ${problems.length - 3} more`] : [])].join('\n')
  if (status !== 'running') return
  setTimeout(async () => {
    const next = await server('job').catch(() => job)
    if (job.status !== 'review' || next.status !== 'review') return
    job.types = next.types
    showTypes()
    placePanel()
  }, 700)
}

function showReview() {
  showTypes()
  $('message').textContent = job.message
  $('outside').hidden = !job.outside.length
  $('outside').textContent = `Also changed files you did not select: ${job.outside.join(', ')}. Look at these before keeping.`
  $('files').textContent = `Code changes in ${job.files.length} file${job.files.length > 1 ? 's' : ''}`
  showDiff($('diff'), job.diff)
}

function setJob(next) {
  job = next
  // Once the AI has made the changes, they are in the code and no longer waiting.
  if (job.status === 'review' && sent) { changes = []; history = [] }
  if (job.status !== 'running') sent = false
  // While the AI works, and while its result is checked, the page behaves normally.
  if (job.status === 'running' || job.status === 'review') { if (dragging) stopDragging(); editing = false; selected = null; picked = []; $('menu').hidden = true }
  if (job.status === 'review') showReview()
  render()
  if (job.status === 'idle' || job.status === 'failed') $('status').textContent = job.message ?? ''
}

/** Waits for the AI, then reloads so the page shows the real result and not the preview. */
async function follow() {
  while (job.status === 'running') {
    await new Promise((resolve) => setTimeout(resolve, 700))
    const next = await server('job')
    if (next.status === 'review') return location.reload()
    if (next.status !== 'running') { editing = true; setJob(next) }
  }
}

const attempt = (action) => async () => {
  try { await action() } catch { $('status').textContent = 'Nudge is not answering. Is it still running?' }
}
let choosing = Promise.resolve() // Send waits for this, or it could still go to the AI chosen before
const choose = (choice) => { choosing = attempt(async () => showAis(await server('ais/select', choice)))() }
$('send').onclick = attempt(async () => {
  finishTyping()
  await choosing
  const prompt = buildPrompt()
  const files = [...new Set(changes.flatMap(({ said }) => said.files))]
  sent = true
  setJob(await server('send', { prompt, files }))
  await follow()
})
$('ai').onchange = () => choose({ id: $('ai').value })
$('model').onchange = () => choose({ id: $('ai').value, model: $('model').value })
// Coming back from another window that changed the choice.
const loadAis = () => server('ais').then(showAis).catch(() => {})
window.addEventListener('focus', loadAis)
loadAis()
$('stop').onclick = attempt(async () => { await server('cancel', {}) })
$('keep').onclick = attempt(async () => { editing = true; setJob(await server('keep', {})); await loadProject(job.message) })
$('reject').onclick = attempt(async () => { await server('undo', {}); location.reload() })
attempt(async () => { setJob(await server('job')); await follow() })()

// ---------- The real project: apply and roll back ----------

const files = (list) => `${list.length} file${list.length > 1 ? 's' : ''}`

async function loadProject(message) {
  const next = await server('original')
  if (!next.waiting) return
  real = next
  const { waiting, last } = next
  $('waiting').textContent = `Kept changes in ${files(waiting)}, not in your real project yet.`
  $('waiting').hidden = $('apply').hidden = !waiting.length
  $('last').textContent = last ? `Applied to your real project ${new Date(last.time).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}: ${files(last.files)}${last.committed ? ', now committed' : ''}.` : ''
  const text = message ?? $('status').textContent // read now, as another refresh may have written it
  render()
  $('status').textContent = text
}

loadProject().catch(() => {})
window.addEventListener('focus', () => loadProject().catch(() => {}))

window.addEventListener('scroll', placeBox, true)
window.addEventListener('resize', () => { placeBox(); placePanel() })
const saved = store.get('changes')
if (saved) { sent = saved.sent; changes = saved.changes.map((change) => ({ ...change, el: null })) }
setInterval(reconnect, 400)
render()
