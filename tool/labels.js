import { parse } from '@babel/parser'
import MagicString from 'magic-string'

// These accept no extra props, or render nothing the user could click.
const SKIP = /(^|\.)(Fragment|Suspense|StrictMode|Profiler|Provider|Consumer)$|^(html|head|body|title|meta|link|script|style)$/

function tagName(node) {
  if (node.type === 'JSXIdentifier') return node.name
  if (node.type === 'JSXMemberExpression') return `${tagName(node.object)}.${node.property.name}`
  return null
}

/**
 * Reads one source file.
 * tags: every JSX opening tag that can be labelled
 * components: name -> line where it is written
 * listText: short text inside arrays and objects -> its line, or null if it appears twice.
 *   This finds the entry for a column such as ["Price", 72].
 * bodyEnd: position of </body>, if this file has one
 */
export function readSource(code, file) {
  const plugins = /\.tsx$/.test(file) ? ['jsx', 'typescript'] : ['jsx']
  const ast = parse(code, { sourceType: 'module', plugins, errorRecovery: true })
  const found = { tags: [], components: {}, listText: {}, bodyEnd: null }
  const component = (id, node) => {
    if (id?.type === 'Identifier' && /^[A-Z]/.test(id.name)) found.components[id.name] ??= node.loc.start.line
  }
  const visit = (node, inList) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach((child) => visit(child, inList))
    if (node.type === 'JSXOpeningElement') {
      const name = tagName(node.name)
      if (name && !SKIP.test(name)) {
        const generics = node.typeArguments ?? node.typeParameters
        found.tags.push({
          name,
          html: /^[a-z]/.test(name) && !name.includes('.'),
          insertAt: generics?.end ?? node.name.end,
          line: node.loc.start.line,
          col: node.loc.start.column + 1,
        })
      }
    }
    if (node.type === 'JSXElement' && node.closingElement && tagName(node.openingElement.name) === 'body') {
      found.bodyEnd = node.closingElement.start
    }
    if (node.type === 'FunctionDeclaration') component(node.id, node)
    if (node.type === 'VariableDeclarator' && /Function|Call/.test(node.init?.type)) component(node.id, node)
    if (inList && node.type === 'StringLiteral' && node.value && node.value.length <= 40) {
      found.listText[node.value] = node.value in found.listText ? null : node.loc.start.line
    }
    const list = node.type === 'ArrayExpression' || node.type === 'ObjectExpression' || (inList && !/Function|JSX/.test(node.type))
    for (const key in node) {
      if (key !== 'loc' && !key.endsWith('Comments')) visit(node[key], list)
    }
  }
  visit(ast.program, false)
  return found
}

/**
 * Adds the source position to each tag.
 * HTML tags get data-ve (where the element is written). Components get data-ve-use
 * (where the component is used), which the overlay reads from React, so the component
 * does not need to pass it on.
 */
export function addLabels(code, file, overlayUrl) {
  const out = new MagicString(code)
  const { tags, bodyEnd } = readSource(code, file)
  for (const tag of tags) {
    const attr = tag.html ? 'data-ve' : 'data-ve-use'
    out.appendLeft(tag.insertAt, ` ${attr}=${JSON.stringify(`${file}:${tag.line}:${tag.col}`)}`)
  }
  if (overlayUrl && bodyEnd !== null) out.appendLeft(bodyEnd, `<script type="module" src=${JSON.stringify(overlayUrl)} />`)
  return { code: out.toString(), map: out.generateMap({ hires: true, source: file.split('/').pop(), includeContent: true }) }
}
