import path from 'node:path'

/** Files that often hold passwords or live addresses. They never enter the copy, and no AI may open them. */
export const looksSecret = (file) => {
  const name = path.basename(file).toLowerCase()
  if (name === '.env.example') return false
  return /^\.env|\.env$|\.(pem|key|p12|pfx|ppk|jks|keystore)$|^id_(rsa|dsa|ecdsa|ed25519)|^\.(netrc|pgpass)$/.test(name)
    || /(secret|credential|db-url|database-url|service-?account).*\.(txt|json|ya?ml)$/.test(name)
}

/** Package manager settings. Installing may need them, but they can hold login tokens, so no AI may open them. */
export const mayHoldLogin = (file) => /^\.(npmrc|yarnrc(\.yml)?)$/i.test(path.basename(file))

const PROTECTED_FOLDERS = new Set(['node_modules', '.git', '.next', '.nudge', '.github', '.husky', '.vscode', '.idea', '.claude'])

/**
 * Files that are run by themselves: by the app's server, by installing, by Git or by an editor.
 * A visual change never needs them, and a harmful edit would act before anyone has looked at it.
 */
export function isProtected(file) {
  const parts = file.toLowerCase().split(/[\\/]/)
  const name = parts.at(-1)
  return parts.some((part) => PROTECTED_FOLDERS.has(part)) || mayHoldLogin(name) || looksSecret(name)
    || /^(package(-lock)?\.json|npm-shrinkwrap\.json|pnpm-(lock|workspace)\.yaml|yarn\.lock|\.pnpmfile\.c?js|\.mcp\.json)$/.test(name)
    || /\.config(\.original)?\.[cm]?[jt]s$/.test(name)
}

/** The same list in the form Claude Code understands. */
export const PROTECTED_PATTERNS = [
  ...[...PROTECTED_FOLDERS].map((folder) => `${folder}/**`),
  'package.json', 'package-lock.json', 'npm-shrinkwrap.json', 'pnpm-*.yaml', 'yarn.lock', '.pnpmfile.*', '.mcp.json', '.npmrc', '.yarnrc*',
  '*.config.js', '*.config.cjs', '*.config.mjs', '*.config.ts', '*.config.cts', '*.config.mts', '*.config.original.*',
]
