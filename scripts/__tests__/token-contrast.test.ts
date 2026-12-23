import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * Token contrast guards.
 *
 * Filled controls must not hard-code `color: 'white'` / `#fff` text: they pair
 * a fill token (--accent, --success, --danger, --warning) with its
 * contrast-safe foreground token (*-fg). This suite resolves those aliases
 * through src/styles/tokens.generated.css for every theme block in
 * src/styles/semantic.css and asserts WCAG AA (4.5:1) for each pair, plus a
 * repository guard against reintroduced white text literals.
 */

const GENERATED_CSS = readFileSync('src/styles/tokens.generated.css', 'utf8')
const SEMANTIC_CSS = readFileSync('src/styles/semantic.css', 'utf8')

/** Fill token -> foreground token pairs backing coloured controls. */
const FG_PAIRS: Array<[string, string]> = [
  ['--accent', '--accent-fg'],
  ['--success', '--success-fg'],
  ['--danger', '--danger-fg'],
  ['--warning', '--warning-fg'],
]

type Vars = Record<string, string>

function parseBlock(css: string, selector: string): Vars {
  const at = css.indexOf(`${selector} {`)
  if (at === -1) throw new Error(`missing selector ${selector}`)
  const openAt = css.indexOf('{', at)
  let depth = 1
  let i = openAt + 1
  while (i < css.length && depth > 0) {
    if (css[i] === '{') depth += 1
    else if (css[i] === '}') depth -= 1
    i += 1
  }
  const body = css.slice(openAt + 1, i - 1)
  const vars: Vars = {}
  const declRe = /(--[A-Za-z0-9_-]+)\s*:\s*([^;}]+)[;}]/g
  let m: RegExpExecArray | null
  while ((m = declRe.exec(body)) !== null) vars[m[1]] = m[2].trim()
  return vars
}

function applyOverrides(target: Vars, overrides: Vars): Vars {
  return { ...target, ...overrides }
}

/** Compose the four effective theme variable maps. */
function themeMaps(): Record<string, Vars> {
  const generatedLight = parseBlock(GENERATED_CSS, ':root')
  const generatedDarkOnly = parseBlock(GENERATED_CSS, ':root[data-theme="dark"]')

  const semanticRoot = parseBlock(SEMANTIC_CSS, ':root')
  const semanticOsDark = parseBlock(SEMANTIC_CSS, ':root:not([data-theme="light"])')
  const semanticManualDark = parseBlock(SEMANTIC_CSS, ':root[data-theme="dark"]')
  const semanticManualLight = parseBlock(SEMANTIC_CSS, ':root[data-theme="light"]')

  const light = applyOverrides(generatedLight, semanticRoot)
  const darkBase = applyOverrides(applyOverrides(generatedLight, generatedDarkOnly), semanticRoot)

  return {
    'default (light)': light,
    'prefers-color-scheme dark': applyOverrides(darkBase, semanticOsDark),
    'manual dark': applyOverrides(darkBase, semanticManualDark),
    'manual light': applyOverrides(light, semanticManualLight),
  }
}

function resolveHex(name: string, vars: Vars, depth = 0): string {
  const raw = vars[name]
  if (raw === undefined) throw new Error(`undefined variable --${name}`)
  const value = raw.split('/*')[0].trim()
  const varRef = /^var\(\s*(--[A-Za-z0-9_-]+)\s*(?:,[^)]*)?\)$/.exec(value)
  if (varRef) {
    if (depth > 5) throw new Error(`reference cycle at --${name}`)
    return resolveHex(varRef[1], vars, depth + 1)
  }
  if (/^#[0-9A-Fa-f]{6}$/.test(value)) return value
  throw new Error(`cannot resolve --${name} to a hex colour, got "${value}"`)
}

function lum(hex: string): number {
  const channels = [0, 2, 4].map((i) => parseInt(hex.slice(i + 1, i + 3), 16) / 255)
  const linear = channels.map((v) => (v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4)))
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2]
}

function contrast(a: string, b: string): number {
  const [l1, l2] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (l1 + 0.05) / (l2 + 0.05)
}

/** Collect non-test app source files under src/pages and src/components. */
function appSourceFiles(): string[] {
  const files: string[] = []
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir)) {
      const full = join(dir, entry)
      if (statSync(full).isDirectory()) {
        if (entry === '__tests__') continue
        walk(full)
      } else if (/\.(tsx|ts)$/.test(entry) && !/\.test\./.test(entry)) {
        files.push(full)
      }
    }
  }
  walk('src/pages')
  walk('src/components')
  return files
}

describe('semantic fill/foreground token contrast', () => {
  const themes = themeMaps()

  it('composes the four theme maps (default, os-dark, manual dark, manual light)', () => {
    expect(Object.keys(themes)).toHaveLength(4)
    expect(themes['manual light']['--accent']).toBe('var(--color-accent)')
  })

  it.each(FG_PAIRS)('defines %s in every theme map', (fill: string, fg: string) => {
    for (const [theme, vars] of Object.entries(themes)) {
      expect(vars[fill], `${theme} is missing ${fill}`).toBeDefined()
      expect(vars[fg], `${theme} is missing ${fg}`).toBeDefined()
    }
  })

  it.each(FG_PAIRS)('keeps %s text at 4.5:1 or better in every theme', (fill: string, fg: string) => {
    for (const [theme, vars] of Object.entries(themes)) {
      const ratio = contrast(resolveHex(fill, vars), resolveHex(fg, vars))
      expect(ratio, `${fg} on ${fill} in ${theme} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('keeps accent usable as plain text on the theme background', () => {
    for (const [theme, vars] of Object.entries(themes)) {
      const ratio = contrast(resolveHex('--accent', vars), resolveHex('--bg', vars))
      expect(ratio, `--accent text on --bg in ${theme} is ${ratio.toFixed(2)}:1`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('has no hard-coded white/#fff text colour literals in app source', () => {
    const literalRe = /color\s*:\s*(['"])(white|#fff)\1|color\s*:\s*#fff\b/i
    const offenders = appSourceFiles()
      .map((file) => ({ file, src: readFileSync(file, 'utf8') }))
      .filter(({ src }) => literalRe.test(src))
      .map(({ file }) => file)
    expect(offenders).toEqual([])
  })
})
