import { readFileSync, statSync } from 'node:fs'
import { dirname, extname, join, relative, resolve } from 'node:path'

const CLIENT_RESTRICTED_EXACT = new Set([
  '@/db',
  '@/db/index',
  '@/db/schema/relations',
  '@/features/storefront/utils/seo',
  '@/lib/auth/server',
  '@/lib/i18n/messages',
  '@/lib/safe-action',
  'next-intl/server',
  'server-only',
])

const BARREL_DIRECT_RESTRICTED_EXACT = new Set([
  ...CLIENT_RESTRICTED_EXACT,
  './i18n.server',
  './seo',
  './utils/seo',
])

const FEATURE_SERVER_PATTERN = /^@\/features\/[^/]+\/(?:server|i18n\.server)$/

const TARGET_RESTRICTED_EXACT = new Set([
  '@/db',
  '@/db/index',
  '@/db/schema/relations',
  '@/features/storefront/utils/seo',
  '@/lib/auth/server',
  '@/lib/i18n/messages',
  '@/lib/safe-action',
  'next-intl/server',
  'server-only',
])

const resolveCache = new Map()
const moduleAnalysisCache = new Map()

function isFile(filePath) {
  try {
    return statSync(filePath).isFile()
  } catch {
    return false
  }
}

function getFileMtime(filePath) {
  try {
    return statSync(filePath).mtimeMs
  } catch {
    return null
  }
}

function isTypeOnlyImport(node) {
  if (node.importKind === 'type') return true
  return (
    Array.isArray(node.specifiers) &&
    node.specifiers.length > 0 &&
    node.specifiers.every(specifier => specifier.importKind === 'type')
  )
}

function isTypeOnlyExport(node) {
  if (node.exportKind === 'type') return true
  return (
    Array.isArray(node.specifiers) &&
    node.specifiers.length > 0 &&
    node.specifiers.every(specifier => specifier.exportKind === 'type')
  )
}

function getStaticDynamicImportSource(node) {
  if (node.source?.type === 'Literal' && typeof node.source.value === 'string') {
    return node.source.value
  }
  if (node.source?.type === 'TemplateLiteral' && node.source.expressions.length === 0) {
    return node.source.quasis[0]?.value?.cooked ?? null
  }
  return null
}

function hasUseClientDirective(programNode) {
  if (!programNode || !Array.isArray(programNode.body)) return false
  for (const statement of programNode.body) {
    if (statement.type !== 'ExpressionStatement') break
    if (
      statement.directive === 'use client' ||
      (statement.expression?.type === 'Literal' && statement.expression.value === 'use client')
    ) {
      return true
    }
    if (typeof statement.directive === 'string' || statement.expression?.type === 'Literal') {
      continue
    }
    break
  }
  return false
}

function isMessageJsonSpecifier(specifier) {
  return specifier.startsWith('@/lib/i18n/messages/') && specifier.endsWith('.json')
}

function isDrizzleSpecifier(specifier) {
  return specifier === 'drizzle-orm' || specifier.startsWith('drizzle-orm/')
}

function isClientRestrictedSpecifier(specifier) {
  return (
    CLIENT_RESTRICTED_EXACT.has(specifier) ||
    isMessageJsonSpecifier(specifier) ||
    isDrizzleSpecifier(specifier) ||
    FEATURE_SERVER_PATTERN.test(specifier) ||
    specifier.startsWith('node:')
  )
}

function isBarrelDirectRestrictedSpecifier(specifier) {
  return (
    BARREL_DIRECT_RESTRICTED_EXACT.has(specifier) ||
    specifier.startsWith('@/db/') ||
    isMessageJsonSpecifier(specifier) ||
    isDrizzleSpecifier(specifier) ||
    FEATURE_SERVER_PATTERN.test(specifier) ||
    specifier.startsWith('node:')
  )
}

function isTargetModuleRestrictedSpecifier(specifier) {
  return (
    TARGET_RESTRICTED_EXACT.has(specifier) ||
    isMessageJsonSpecifier(specifier) ||
    isDrizzleSpecifier(specifier) ||
    FEATURE_SERVER_PATTERN.test(specifier) ||
    specifier.startsWith('node:')
  )
}

function isRelativeSpecifier(specifier) {
  return specifier.startsWith('./') || specifier.startsWith('../')
}

function resolveRelativeModule(fromFile, specifier) {
  const fromDir = dirname(fromFile)
  const cacheKey = `${fromDir}\0${specifier}`
  if (resolveCache.has(cacheKey)) {
    const cached = resolveCache.get(cacheKey)
    if (cached === null || isFile(cached)) return cached
  }

  const base = resolve(fromDir, specifier)
  const ext = extname(base)
  const candidates =
    ext === '.ts' || ext === '.tsx' || ext === '.mts' || ext === '.cts'
      ? [base]
      : [`${base}.ts`, `${base}.tsx`, join(base, 'index.ts'), join(base, 'index.tsx')]

  let resolved = null
  for (const candidate of candidates) {
    if (isFile(candidate)) {
      resolved = candidate
      break
    }
  }

  resolveCache.set(cacheKey, resolved)
  return resolved
}

function findStringEnd(source, startIndex, quote) {
  let i = startIndex + 1
  while (i < source.length) {
    if (source[i] === '\\') {
      i += 2
      continue
    }
    if (source[i] === quote) return i + 1
    i += 1
  }
  return source.length
}

function findLineCommentEnd(source, startIndex) {
  const newlineIndex = source.indexOf('\n', startIndex + 2)
  return newlineIndex === -1 ? source.length : newlineIndex
}

function findBlockCommentEnd(source, startIndex) {
  const closeIndex = source.indexOf('*/', startIndex + 2)
  return closeIndex === -1 ? source.length : closeIndex + 2
}

function stripComments(source) {
  let out = ''
  let i = 0

  while (i < source.length) {
    const ch = source[i]
    const next = source[i + 1]

    if (ch === "'" || ch === '"' || ch === '`') {
      const end = findStringEnd(source, i, ch)
      out += source.slice(i, end)
      i = end
      continue
    }
    if (ch === '/' && next === '/') {
      i = findLineCommentEnd(source, i)
      continue
    }
    if (ch === '/' && next === '*') {
      i = findBlockCommentEnd(source, i)
      continue
    }

    out += ch
    i += 1
  }

  return out
}

function areAllNamedSpecifiersTypeOnly(clause) {
  const trimmed = clause.trim()
  if (!trimmed.startsWith('{') || !trimmed.endsWith('}')) return false
  const inner = trimmed.slice(1, -1).trim()
  if (!inner) return true
  const parts = inner
    .split(',')
    .map(part => part.trim())
    .filter(Boolean)
  return parts.length > 0 && parts.every(part => /^type\s+/.test(part))
}

function isTypeOnlyClause(clause) {
  return /^type(?=\s|\{)/.test(clause) || areAllNamedSpecifiersTypeOnly(clause)
}

function parseImportAt(content, startIndex) {
  let pos = startIndex
  while (pos < content.length && /\s/.test(content[pos])) pos += 1
  if (pos >= content.length) return null

  const ch = content[pos]
  if (ch === "'" || ch === '"') {
    const endQuote = content.indexOf(ch, pos + 1)
    if (endQuote === -1) return null
    return { isTypeOnly: false, specifier: content.slice(pos + 1, endQuote) }
  }

  const singleQuote = content.indexOf("'", pos)
  const doubleQuote = content.indexOf('"', pos)
  let quoteIndex = -1
  if (singleQuote !== -1 && doubleQuote !== -1) {
    quoteIndex = Math.min(singleQuote, doubleQuote)
  } else {
    quoteIndex = Math.max(singleQuote, doubleQuote)
  }
  if (quoteIndex === -1) return null

  const semicolonIndex = content.indexOf(';', pos)
  if (semicolonIndex !== -1 && semicolonIndex < quoteIndex) return null

  const beforeQuote = content.slice(pos, quoteIndex).trimEnd()
  const fromMatch = /\bfrom$/.exec(beforeQuote)
  if (!fromMatch) return null

  const clause = beforeQuote.slice(0, fromMatch.index).trim()
  const quoteChar = content[quoteIndex]
  const endQuote = content.indexOf(quoteChar, quoteIndex + 1)
  if (endQuote === -1) return null

  return {
    isTypeOnly: isTypeOnlyClause(clause),
    specifier: content.slice(quoteIndex + 1, endQuote),
  }
}

function findDirectModuleViolation(content) {
  const importStartRe = /(?:^|[;\n])[ \t]*import\b/g
  let match = importStartRe.exec(content)
  while (match !== null) {
    const parsed = parseImportAt(content, match.index + match[0].length)
    if (parsed && !parsed.isTypeOnly && isTargetModuleRestrictedSpecifier(parsed.specifier)) {
      return parsed.specifier
    }
    match = importStartRe.exec(content)
  }
  return null
}

function collectRelativeReexports(content) {
  const targets = []
  const exportFromRe =
    /(?:^|[;\n])[ \t]*export[ \t]+(\*|\{[^}]*\})[ \t]+from[ \t]+['"]([^'"]+)['"]/g
  let match = exportFromRe.exec(content)
  while (match !== null) {
    const clause = match[1].trim()
    const specifier = match[2]
    if (
      !(clause.startsWith('{') && areAllNamedSpecifiersTypeOnly(clause)) &&
      isRelativeSpecifier(specifier)
    ) {
      targets.push(specifier)
    }
    match = exportFromRe.exec(content)
  }
  return targets
}

function analyzeModuleText(filePath) {
  const mtimeMs = getFileMtime(filePath)
  if (mtimeMs === null) return null

  const cached = moduleAnalysisCache.get(filePath)
  if (cached && cached.mtimeMs === mtimeMs) return cached

  const content = stripComments(readFileSync(filePath, 'utf8'))
  const analysis = {
    directViolation: findDirectModuleViolation(content),
    mtimeMs,
    reexportTargets: collectRelativeReexports(content),
  }
  moduleAnalysisCache.set(filePath, analysis)
  return analysis
}

function findTransitiveServerImport(fromFile, specifier, cwd, visited = new Set()) {
  const resolved = resolveRelativeModule(fromFile, specifier)
  if (!resolved) return null
  if (visited.has(resolved)) return null
  visited.add(resolved)

  const analysis = analyzeModuleText(resolved)
  if (!analysis) return null

  if (analysis.directViolation) {
    return {
      importedSpecifier: analysis.directViolation,
      targetFile: relative(cwd, resolved).replaceAll('\\', '/'),
    }
  }

  for (const nestedSpecifier of analysis.reexportTargets) {
    const nestedHit = findTransitiveServerImport(resolved, nestedSpecifier, cwd, visited)
    if (nestedHit) return nestedHit
  }

  return null
}

const noClientServerImports = {
  meta: {
    type: 'problem',
    schema: [],
    docs: {
      description: 'Disallow runtime imports of server-only modules in Client Components',
    },
    messages: {
      restrictedClientImport:
        "Client Component ('use client') must not import server-only module '{{specifier}}' at runtime.",
    },
  },
  create(context) {
    let isClientModule = false

    function checkSpecifier(node, specifier) {
      if (!isClientModule || !specifier) return
      if (isClientRestrictedSpecifier(specifier)) {
        context.report({
          data: { specifier },
          messageId: 'restrictedClientImport',
          node,
        })
      }
    }

    return {
      ImportDeclaration(node) {
        if (isTypeOnlyImport(node)) return
        checkSpecifier(node.source, node.source.value)
      },
      ImportExpression(node) {
        const specifier = getStaticDynamicImportSource(node)
        checkSpecifier(node.source, specifier)
      },
      Program(node) {
        isClientModule = hasUseClientDirective(node)
      },
    }
  },
}

const noClientBarrelServerReexports = {
  meta: {
    type: 'problem',
    schema: [],
    docs: {
      description: 'Disallow re-exporting server-only modules from client-safe feature barrels',
    },
    messages: {
      directServerExport:
        "Client-safe feature barrel must not import or re-export server-only module '{{specifier}}'.",
      transitiveServerExport:
        "Client-safe feature barrel must not re-export '{{specifier}}' because '{{targetFile}}' imports server-only module '{{importedSpecifier}}'.",
    },
  },
  create(context) {
    const filename = context.filename ?? context.getFilename()
    const cwd = context.cwd ?? process.cwd()

    function checkSource(node, sourceNode) {
      if (!sourceNode || typeof sourceNode.value !== 'string') return
      const specifier = sourceNode.value

      if (isBarrelDirectRestrictedSpecifier(specifier)) {
        context.report({
          data: { specifier },
          messageId: 'directServerExport',
          node: sourceNode,
        })
        return
      }

      if (isRelativeSpecifier(specifier)) {
        const hit = findTransitiveServerImport(filename, specifier, cwd)
        if (hit) {
          context.report({
            messageId: 'transitiveServerExport',
            node: sourceNode,
            data: {
              importedSpecifier: hit.importedSpecifier,
              specifier,
              targetFile: hit.targetFile,
            },
          })
        }
      }
    }

    return {
      ExportAllDeclaration(node) {
        if (isTypeOnlyExport(node)) return
        checkSource(node, node.source)
      },
      ExportNamedDeclaration(node) {
        if (!node.source || isTypeOnlyExport(node)) return
        checkSource(node, node.source)
      },
      ImportDeclaration(node) {
        if (isTypeOnlyImport(node)) return
        checkSource(node, node.source)
      },
    }
  },
}

const noBrowserServerOnlyMock = {
  meta: {
    type: 'problem',
    schema: [],
    docs: {
      description: "Disallow vi.mock('server-only', ...) in browser component tests (*.spec.tsx)",
    },
    messages: {
      noBrowserServerOnlyMock:
        "Browser component specs (*.spec.tsx) must not mock 'server-only'; import client-safe modules or split server imports.",
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        if (node.callee?.type !== 'MemberExpression' || node.callee.computed) return
        if (
          node.callee.object?.type !== 'Identifier' ||
          node.callee.object.name !== 'vi' ||
          node.callee.property?.type !== 'Identifier' ||
          node.callee.property.name !== 'mock'
        ) {
          return
        }
        const firstArg = node.arguments?.[0]
        if (firstArg?.type === 'Literal' && firstArg.value === 'server-only') {
          context.report({
            messageId: 'noBrowserServerOnlyMock',
            node: firstArg,
          })
        }
      },
    }
  },
}

const CACHE_OR_RATELIMIT_NAME_PATTERN = /cache|rate[-_]?limit|limiter|throttle|window|timestamps?/i

function hasDirective(programNode, directiveValue) {
  if (!programNode || !Array.isArray(programNode.body)) return false
  for (const statement of programNode.body) {
    if (statement.type !== 'ExpressionStatement') break
    if (
      statement.directive === directiveValue ||
      (statement.expression?.type === 'Literal' && statement.expression.value === directiveValue)
    ) {
      return true
    }
    if (typeof statement.directive === 'string' || statement.expression?.type === 'Literal') {
      continue
    }
    break
  }
  return false
}

function isModuleLevelExpression(node) {
  let current = node.parent
  while (current) {
    if (
      current.type === 'FunctionDeclaration' ||
      current.type === 'FunctionExpression' ||
      current.type === 'ArrowFunctionExpression'
    ) {
      return false
    }
    if (current.type === 'PropertyDefinition' && !current.static) {
      return false
    }
    if (current.type === 'Program') {
      return true
    }
    current = current.parent
  }
  return false
}

function getMapBindingName(node) {
  const parent = node.parent
  if (!parent) return ''
  if (parent.type === 'VariableDeclarator' && parent.id?.type === 'Identifier') {
    return parent.id.name
  }
  if (parent.type === 'Property' && parent.key?.type === 'Identifier') {
    return parent.key.name
  }
  if (parent.type === 'PropertyDefinition' && parent.key?.type === 'Identifier') {
    return parent.key.name
  }
  if (parent.type === 'AssignmentExpression' && parent.left?.type === 'Identifier') {
    return parent.left.name
  }
  return ''
}

function isMapNewExpression(node) {
  if (node.callee?.type === 'Identifier' && node.callee.name === 'Map') {
    return true
  }
  return (
    node.callee?.type === 'MemberExpression' &&
    !node.callee.computed &&
    node.callee.object?.type === 'Identifier' &&
    node.callee.object.name === 'globalThis' &&
    node.callee.property?.type === 'Identifier' &&
    node.callee.property.name === 'Map'
  )
}

const noFeatureModuleLevelMapState = {
  meta: {
    type: 'problem',
    schema: [],
    docs: {
      description:
        'Disallow module-level Map caches and rate limiters inside src/features/ and src/app/api/',
    },
    messages: {
      apiModuleLevelMap:
        'Route Handlers under src/app/api/ must not declare module-level Map state; use @/lib/rate-limit or @/lib/redis.',
      featureCacheOrLimiterMap:
        "Module-level Map '{{name}}' in src/features/ is prohibited for caches or rate limiters; use @/lib/rate-limit or @/lib/redis.",
      serverFeatureModuleLevelMap:
        'Server-only feature modules must not declare module-level Map state; use @/lib/rate-limit or @/lib/redis.',
    },
  },
  create(context) {
    const rawFilename = context.filename ?? context.getFilename()
    const filename = rawFilename.replaceAll('\\', '/')
    const isApiRoute = filename.includes('/src/app/api/')
    const isFeature = filename.includes('/src/features/')
    if (!isApiRoute && !isFeature) {
      return {}
    }

    let isClientModule = false
    let isServerModule = false
    const pendingNodes = []

    return {
      ImportDeclaration(node) {
        if (!isTypeOnlyImport(node) && node.source?.value === 'server-only') {
          isServerModule = true
        }
      },
      NewExpression(node) {
        if (isMapNewExpression(node) && isModuleLevelExpression(node)) {
          pendingNodes.push(node)
        }
      },
      Program(node) {
        isClientModule = hasDirective(node, 'use client')
        if (hasDirective(node, 'use server')) {
          isServerModule = true
        }
      },
      'Program:exit': function () {
        for (const node of pendingNodes) {
          if (isApiRoute) {
            context.report({
              messageId: 'apiModuleLevelMap',
              node,
            })
            continue
          }

          if (isServerModule && !isClientModule) {
            context.report({
              messageId: 'serverFeatureModuleLevelMap',
              node,
            })
            continue
          }

          const name = getMapBindingName(node)
          if (name && CACHE_OR_RATELIMIT_NAME_PATTERN.test(name)) {
            context.report({
              data: { name },
              messageId: 'featureCacheOrLimiterMap',
              node,
            })
          }
        }
      },
    }
  },
}

const noDeprecatedZodFlatten = {
  meta: {
    type: 'problem',
    schema: [],
    docs: {
      description: 'Disallow deprecated ZodError .flatten() calls in favor of z.flattenError()',
    },
    messages: {
      deprecatedFlatten:
        'Do not call deprecated .flatten(); use z.flattenError(error) from zod instead.',
    },
  },
  create(context) {
    return {
      CallExpression(node) {
        if (
          node.arguments.length === 0 &&
          node.callee?.type === 'MemberExpression' &&
          !node.callee.computed &&
          node.callee.property?.type === 'Identifier' &&
          node.callee.property.name === 'flatten'
        ) {
          context.report({
            messageId: 'deprecatedFlatten',
            node: node.callee.property,
          })
        }
      },
    }
  },
}

const DEBOUNCE_TEST_PATTERN = /\b(?:debounc\w*|autosav\w*|throttl\w*)\b/i
const VITEST_TEST_KINDS = new Set(['it', 'test'])
const VITEST_HOOK_KINDS = new Set(['beforeAll', 'beforeEach'])

function getVitestCallKind(node) {
  if (!node || node.type !== 'CallExpression') return null
  let current = node.callee
  while (current) {
    if (current.type === 'Identifier') {
      return VITEST_TEST_KINDS.has(current.name) ||
        VITEST_HOOK_KINDS.has(current.name) ||
        current.name === 'describe'
        ? current.name
        : null
    }
    if (current.type === 'MemberExpression' && current.object) {
      current = current.object
      continue
    }
    if (current.type === 'CallExpression' && current.callee) {
      current = current.callee
      continue
    }
    return null
  }
  return null
}

function isViMemberCall(node, objectName, propertyName) {
  return (
    node.callee?.type === 'MemberExpression' &&
    !node.callee.computed &&
    node.callee.object?.type === 'Identifier' &&
    node.callee.object.name === objectName &&
    node.callee.property?.type === 'Identifier' &&
    node.callee.property.name === propertyName
  )
}

function isRawTimerCall(node) {
  if (
    node.callee?.type === 'Identifier' &&
    (node.callee.name === 'setTimeout' || node.callee.name === 'sleep')
  ) {
    return node.callee.name
  }
  if (
    node.callee?.type === 'MemberExpression' &&
    !node.callee.computed &&
    node.callee.object?.type === 'Identifier' &&
    (node.callee.object.name === 'window' || node.callee.object.name === 'globalThis') &&
    node.callee.property?.type === 'Identifier' &&
    node.callee.property.name === 'setTimeout'
  ) {
    return `${node.callee.object.name}.setTimeout`
  }
  return null
}

function getFakeTimerScopeNode(useFakeTimersCall, programNode) {
  let current = useFakeTimersCall.parent
  let insideHook = false
  while (current) {
    if (current.type === 'CallExpression') {
      const kind = getVitestCallKind(current)
      if (VITEST_HOOK_KINDS.has(kind)) {
        insideHook = true
      } else if (kind === 'describe') {
        return current
      } else if (!insideHook && VITEST_TEST_KINDS.has(kind)) {
        return current
      }
    }
    current = current.parent
  }
  return programNode
}

function isInsideScopeNode(node, scopeNode) {
  let current = node
  while (current) {
    if (current === scopeNode) return true
    current = current.parent
  }
  return false
}

function getEnclosingTestTitle(node) {
  let current = node.parent
  while (current) {
    if (current.type === 'CallExpression' && VITEST_TEST_KINDS.has(getVitestCallKind(current))) {
      const firstArg = current.arguments?.[0]
      if (firstArg?.type === 'Literal' && typeof firstArg.value === 'string') {
        return firstArg.value
      }
      if (firstArg?.type === 'TemplateLiteral') {
        return firstArg.quasis.map(q => q.value.cooked ?? '').join(' ')
      }
      return ''
    }
    current = current.parent
  }
  return ''
}

function getWaitForNumericTimeout(optionsNode) {
  if (!optionsNode || optionsNode.type !== 'ObjectExpression') return null
  for (const prop of optionsNode.properties) {
    if (prop.type !== 'Property' || prop.computed) continue
    const keyName =
      prop.key?.type === 'Identifier'
        ? prop.key.name
        : prop.key?.type === 'Literal'
          ? prop.key.value
          : null
    if (
      keyName === 'timeout' &&
      prop.value?.type === 'Literal' &&
      typeof prop.value.value === 'number'
    ) {
      return prop.value.value
    }
  }
  return null
}

function hasDebounceLeadingComment(node, sourceCode) {
  if (!sourceCode || typeof sourceCode.getCommentsBefore !== 'function') return false
  const targets = [node]
  let current = node.parent
  while (
    current &&
    (current.type === 'AwaitExpression' ||
      current.type === 'ExpressionStatement' ||
      current.type === 'VariableDeclarator' ||
      current.type === 'VariableDeclaration')
  ) {
    targets.push(current)
    current = current.parent
  }
  return targets.some(target =>
    sourceCode.getCommentsBefore(target).some(comment => DEBOUNCE_TEST_PATTERN.test(comment.value)),
  )
}

const noWallClockDebounceWait = {
  meta: {
    type: 'problem',
    schema: [],
    docs: {
      description:
        'Disallow wall-clock timer or debounce waits in Vitest specs without vi.useFakeTimers()',
    },
    messages: {
      noRawTimerWait:
        "Spec calls '{{callee}}' without vi.useFakeTimers(); use vi.useFakeTimers() + vi.advanceTimersByTimeAsync() or vi.waitFor().",
      noWallClockDebounceWait:
        'Debounce/autosave wait uses wall-clock polling without vi.useFakeTimers(); use vi.useFakeTimers() + vi.advanceTimersByTimeAsync() instead.',
    },
  },
  create(context) {
    const sourceCode = context.sourceCode ?? context.getSourceCode?.()
    let programNode = null
    const fakeTimerCalls = []
    const rawTimerNodes = []
    const waitForNodes = []

    return {
      CallExpression(node) {
        if (isViMemberCall(node, 'vi', 'useFakeTimers')) {
          fakeTimerCalls.push(node)
          return
        }
        const rawTimerName = isRawTimerCall(node)
        if (rawTimerName) {
          rawTimerNodes.push({ name: rawTimerName, node })
          return
        }
        if (isViMemberCall(node, 'vi', 'waitFor') || isViMemberCall(node, 'expect', 'poll')) {
          waitForNodes.push(node)
        }
      },
      Program(node) {
        programNode = node
      },
      'Program:exit': function () {
        const fakeTimerScopes = fakeTimerCalls.map(callNode =>
          getFakeTimerScopeNode(callNode, programNode),
        )
        const hasFakeTimers = node => fakeTimerScopes.some(scope => isInsideScopeNode(node, scope))

        for (const { name, node } of rawTimerNodes) {
          if (!hasFakeTimers(node)) {
            context.report({
              data: { callee: name },
              messageId: 'noRawTimerWait',
              node,
            })
          }
        }

        for (const node of waitForNodes) {
          if (hasFakeTimers(node)) continue
          const timeoutMs = getWaitForNumericTimeout(node.arguments?.[1])
          const testTitle = getEnclosingTestTitle(node)
          if (
            (timeoutMs !== null && timeoutMs > 1000) ||
            DEBOUNCE_TEST_PATTERN.test(testTitle) ||
            hasDebounceLeadingComment(node, sourceCode)
          ) {
            context.report({
              messageId: 'noWallClockDebounceWait',
              node,
            })
          }
        }
      },
    }
  },
}

const plugin = {
  meta: {
    name: 'boundaries-ast',
  },
  rules: {
    'no-browser-server-only-mock': noBrowserServerOnlyMock,
    'no-client-barrel-server-reexports': noClientBarrelServerReexports,
    'no-client-server-imports': noClientServerImports,
    'no-deprecated-zod-flatten': noDeprecatedZodFlatten,
    'no-feature-module-level-map-state': noFeatureModuleLevelMapState,
    'no-wall-clock-debounce-wait': noWallClockDebounceWait,
  },
}

export default plugin
