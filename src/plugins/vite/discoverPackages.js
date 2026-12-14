/**
 * Discovers TaxonPages modules and panels from node_modules and local directories.
 *
 * NPM packages declare themselves via a `taxonpages` field in package.json:
 *   { "taxonpages": { "type": "panel", "entry": "./src/main.js" } }
 *
 * Local packages are discovered from ~/panels/* and ~/modules/* as before.
 *
 * Conflict resolution: local always wins over npm.
 */

import { resolve, join, sep } from 'node:path'
import { readdirSync, readFileSync, existsSync } from 'node:fs'

const VALID_TYPES = ['module', 'panel', 'plugin']

const DEFAULT_ENTRIES = {
  panel: './src/main.js',
  module: './src/router/index.js',
  plugin: './src/plugin.js'
}

/**
 * Discover NPM packages with a `taxonpages` manifest field.
 *
 * For security, only packages declared as direct dependencies in the project's
 * root package.json (dependencies, devDependencies, optionalDependencies) are
 * considered. Transitive dependencies are ignored even if they declare a
 * `taxonpages` manifest — this prevents a compromised transitive dep from
 * registering itself as a plugin. A warning is logged when a transitive
 * dependency declares the manifest, to surface potential supply chain attempts.
 *
 * @param {string} projectRoot - Absolute path to the user's project
 * @param {object} [options]
 * @param {string[]} [options.disabled] - Package names to skip
 * @returns {Array<{name: string, type: string, path: string, entry: string, source: 'npm', version: string}>}
 */
export function discoverNpmPackages(projectRoot, options = {}) {
  const nodeModulesDir = resolve(projectRoot, 'node_modules')
  if (!existsSync(nodeModulesDir)) return []

  const allowlist = readDirectDependencies(projectRoot)
  if (allowlist.size === 0) return []

  const disabled = new Set(options.disabled || [])
  const packages = []

  for (const pkgName of allowlist) {
    if (disabled.has(pkgName)) continue

    const pkgDir = pkgName.startsWith('@')
      ? join(nodeModulesDir, ...pkgName.split('/'))
      : join(nodeModulesDir, pkgName)

    if (!existsSync(pkgDir)) continue

    const descriptor = tryReadDescriptor(pkgDir, pkgName)
    if (descriptor) packages.push(descriptor)
  }

  auditTransitiveManifests(nodeModulesDir, allowlist)

  return packages
}

/**
 * Scan ~/panels/* for local panel packages.
 *
 * @param {string} projectRoot
 * @returns {Array<{name: string, type: string, path: string, entry: string, source: 'local'}>}
 */
export function discoverLocalPanels(projectRoot) {
  const panelsDir = resolve(projectRoot, 'panels')
  if (!existsSync(panelsDir)) return []

  return safeReaddir(panelsDir)
    .filter((d) => d.isDirectory())
    .filter((d) => existsSync(join(panelsDir, d.name, 'main.js')))
    .map((d) => {
      const panelPath = join(panelsDir, d.name)
      return {
        name: d.name,
        type: 'panel',
        path: panelPath,
        entry: join(panelPath, 'main.js'),
        source: 'local',
        configSchema: loadSchema(panelPath)
      }
    })
}

/**
 * Scan ~/modules/* for local module packages.
 *
 * @param {string} projectRoot
 * @returns {Array<{name: string, type: string, path: string, entry: string, source: 'local'}>}
 */
export function discoverLocalModules(projectRoot) {
  const modulesDir = resolve(projectRoot, 'modules')
  if (!existsSync(modulesDir)) return []

  return safeReaddir(modulesDir)
    .filter((d) => d.isDirectory())
    .filter((d) => {
      // Module must have at least a router/index.js or router/*.js
      const routerDir = join(modulesDir, d.name, 'router')
      return existsSync(routerDir)
    })
    .map((d) => {
      const modulePath = join(modulesDir, d.name)
      return {
        name: d.name,
        type: 'module',
        path: modulePath,
        entry: join(modulePath, 'router', 'index.js'),
        source: 'local',
        configSchema: loadSchema(modulePath)
      }
    })
}

/**
 * Extract a readable base name from an NPM package name.
 * "@acme/taxonpages-panel-foo" → "foo"
 * "taxonpages-module-bar"      → "bar"
 * "@acme/my-panel"             → "my-panel"
 *
 * @param {string} pkgName
 * @param {string} type
 * @returns {string}
 */
export function extractBaseName(pkgName, type) {
  const base = pkgName.includes('/') ? pkgName.split('/').pop() : pkgName
  const prefix = `taxonpages-${type}-`

  return base.startsWith(prefix) ? base.slice(prefix.length) : base
}

/**
 * Resolve conflicts between local and npm packages.
 * Local always wins over npm for the same panel id or module name.
 *
 * @param {Array} localDescriptors
 * @param {Array} npmDescriptors
 * @returns {Array} Merged list with conflicts resolved
 */
export function resolveConflicts(localDescriptors, npmDescriptors) {
  const localNames = new Set(
    localDescriptors.map((d) => d.name.toLowerCase())
  )
  const resolved = [...localDescriptors]

  for (const npm of npmDescriptors) {
    const baseName = extractBaseName(npm.name, npm.type)

    if (localNames.has(baseName.toLowerCase())) {
      console.warn(
        `[taxonpages] Local ${npm.type} "${baseName}" overrides ` +
          `NPM package "${npm.name}". Remove the local folder to use the NPM version.`
      )
      continue
    }

    resolved.push(npm)
  }

  return resolved
}

/**
 * Scan ~/plugins/* for local plugin packages.
 *
 * @param {string} projectRoot
 * @returns {Array<{name: string, type: string, path: string, entry: string, source: 'local'}>}
 */
export function discoverLocalPlugins(projectRoot) {
  const pluginsDir = resolve(projectRoot, 'plugins')
  if (!existsSync(pluginsDir)) return []

  return safeReaddir(pluginsDir)
    .filter((d) => d.isDirectory())
    .filter((d) => existsSync(join(pluginsDir, d.name, 'plugin.js')))
    .map((d) => {
      const pluginPath = join(pluginsDir, d.name)
      return {
        name: d.name,
        type: 'plugin',
        path: pluginPath,
        entry: join(pluginPath, 'plugin.js'),
        source: 'local',
        configSchema: loadSchema(pluginPath)
      }
    })
}

/**
 * Full discovery: find all packages from both local and npm sources,
 * resolve conflicts, and return a unified list.
 *
 * @param {string} projectRoot
 * @param {object} [options]
 * @param {string[]} [options.disabled] - Package names to skip
 * @returns {{ panels: Array, modules: Array, plugins: Array }}
 */
export function discoverAllPackages(projectRoot, options = {}) {
  const npmPackages = discoverNpmPackages(projectRoot, options)
  const npmPanels = npmPackages.filter((p) => p.type === 'panel')
  const npmModules = npmPackages.filter((p) => p.type === 'module')
  const npmPlugins = npmPackages.filter((p) => p.type === 'plugin')

  const localPanels = discoverLocalPanels(projectRoot)
  const localModules = discoverLocalModules(projectRoot)
  const localPlugins = discoverLocalPlugins(projectRoot)

  const panels = resolveConflicts(localPanels, npmPanels)
  const modules = resolveConflicts(localModules, npmModules)
  const plugins = resolveConflicts(localPlugins, npmPlugins)

  return { panels, modules, plugins, all: [...panels, ...modules, ...plugins] }
}

/**
 * Log discovered packages to console.
 *
 * @param {{ panels: Array, modules: Array }} discovered
 */
export function logDiscoveredPackages({ panels, modules }) {
  const npmPanels = panels.filter((p) => p.source === 'npm')
  const npmModules = modules.filter((p) => p.source === 'npm')
  const total = npmPanels.length + npmModules.length

  if (total === 0) return

  const lines = []
  for (const p of npmPanels) {
    lines.push(`  ${p.name}@${p.version} (panel)`)
  }
  for (const m of npmModules) {
    lines.push(`  ${m.name}@${m.version} (module)`)
  }

  console.log(`[taxonpages] Discovered ${total} NPM package(s):`)
  for (const line of lines) {
    console.log(line)
  }
}

// --- Internal helpers ---

/**
 * Load a setup.schema.json from a package directory.
 *
 * @param {string} dir - Package directory path
 * @returns {object|null} Parsed schema or null
 */
export function loadSchema(dir) {
  const schemaPath = join(dir, 'setup.schema.json')
  if (!existsSync(schemaPath)) return null

  try {
    return JSON.parse(readFileSync(schemaPath, 'utf-8'))
  } catch {
    return null
  }
}

function tryReadDescriptor(pkgDir, pkgName) {
  const pkgJsonPath = join(pkgDir, 'package.json')
  if (!existsSync(pkgJsonPath)) return null

  let pkgJson
  try {
    pkgJson = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'))
  } catch {
    return null
  }

  const manifest = pkgJson.taxonpages
  if (!manifest || typeof manifest !== 'object') return null
  if (!manifest.type) return null

  // Validate type
  if (!VALID_TYPES.includes(manifest.type)) {
    console.warn(
      `[taxonpages] Package "${pkgName}" has invalid type "${manifest.type}". ` +
        `Valid types: ${VALID_TYPES.join(', ')}. Skipping.`
    )
    return null
  }

  // Resolve entry point
  const entry = manifest.entry || DEFAULT_ENTRIES[manifest.type]
  const entryPath = resolve(pkgDir, entry)

  // Path traversal protection
  if (!isInside(pkgDir, entryPath)) {
    console.error(
      `[taxonpages] Package "${pkgName}": entry "${entry}" escapes package boundary. Skipping.`
    )
    return null
  }

  if (!existsSync(entryPath)) {
    console.error(
      `[taxonpages] Package "${pkgName}": entry "${entry}" not found at ${entryPath}. Skipping.`
    )
    return null
  }

  // Naming convention warning (non-blocking)
  const baseName = pkgName.includes('/') ? pkgName.split('/').pop() : pkgName
  const validPrefix = `taxonpages-${manifest.type}-`
  if (!baseName.startsWith(validPrefix)) {
    console.warn(
      `[taxonpages] Package "${pkgName}" doesn't follow naming convention "${validPrefix}*". Loading anyway.`
    )
  }

  // Load configuration schema if available
  let configSchema = null
  const schemaRelPath = manifest.setupSchema || './setup.schema.json'
  const schemaPath = resolve(pkgDir, schemaRelPath)

  if (isInside(pkgDir, schemaPath) && existsSync(schemaPath)) {
    try {
      configSchema = JSON.parse(readFileSync(schemaPath, 'utf-8'))
    } catch {
      // Skip invalid schema
    }
  }

  // Resolve vueSetup path for plugins
  let vueSetup = null
  if (manifest.type === 'plugin') {
    const vueSetupRelPath = manifest.vueSetup || './vueSetup.js'
    const vueSetupPath = resolve(pkgDir, vueSetupRelPath)

    if (isInside(pkgDir, vueSetupPath) && existsSync(vueSetupPath)) {
      vueSetup = vueSetupPath
    }
  }

  return {
    name: pkgName,
    type: manifest.type,
    path: pkgDir,
    entry: entryPath,
    source: 'npm',
    version: pkgJson.version || '0.0.0',
    // 'server': needs a TaxonPages server (serve / dev:ssr) and does not work
    // in a static build. Declared by the package; static when absent.
    runtime: manifest.runtime === 'server' ? 'server' : 'static',
    configSchema,
    vueSetup
  }
}

/**
 * Whether a resolved path lies inside a directory.
 *
 * A bare prefix test is not enough: `node_modules/foo-evil/x.js` starts with
 * `node_modules/foo`, so `../foo-evil/x.js` would pass as an entry of `foo`.
 *
 * @param {string} dir
 * @param {string} path
 * @returns {boolean}
 */
function isInside(dir, path) {
  return path.startsWith(dir.endsWith(sep) ? dir : dir + sep)
}

function safeReaddir(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true })
  } catch {
    return []
  }
}

const _auditedPackages = new Set()

function readDirectDependencies(projectRoot) {
  const pkgJsonPath = join(projectRoot, 'package.json')
  if (!existsSync(pkgJsonPath)) {
    console.error(
      `[taxonpages] No package.json found at ${pkgJsonPath}. No NPM packages will be discovered.`
    )
    return new Set()
  }

  let pkgJson
  try {
    pkgJson = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'))
  } catch (err) {
    console.error(
      `[taxonpages] Failed to parse ${pkgJsonPath}: ${err.message}. No NPM packages will be discovered.`
    )
    return new Set()
  }

  return new Set([
    ...Object.keys(pkgJson.dependencies || {}),
    ...Object.keys(pkgJson.devDependencies || {}),
    ...Object.keys(pkgJson.optionalDependencies || {})
  ])
}

function auditTransitiveManifests(nodeModulesDir, allowlist) {
  let entries
  try {
    entries = readdirSync(nodeModulesDir)
  } catch {
    return
  }

  for (const entry of entries) {
    if (entry.startsWith('.')) continue

    if (entry.startsWith('@')) {
      const scopeDir = join(nodeModulesDir, entry)
      let scopedEntries
      try {
        scopedEntries = readdirSync(scopeDir)
      } catch {
        continue
      }
      for (const scopedPkg of scopedEntries) {
        const fullName = `${entry}/${scopedPkg}`
        if (allowlist.has(fullName)) continue
        warnIfManifest(join(scopeDir, scopedPkg), fullName)
      }
    } else {
      if (allowlist.has(entry)) continue
      warnIfManifest(join(nodeModulesDir, entry), entry)
    }
  }
}

function warnIfManifest(pkgDir, pkgName) {
  if (_auditedPackages.has(pkgName)) return
  _auditedPackages.add(pkgName)

  const pkgJsonPath = join(pkgDir, 'package.json')
  if (!existsSync(pkgJsonPath)) return

  let pkgJson
  try {
    pkgJson = JSON.parse(readFileSync(pkgJsonPath, 'utf-8'))
  } catch {
    return
  }

  if (pkgJson.taxonpages && typeof pkgJson.taxonpages === 'object') {
    console.warn(
      `[taxonpages] Package "${pkgName}" declares a "taxonpages" manifest field but is not a direct dependency. ` +
        `Ignoring for security. To load it, add it to your project's package.json dependencies.`
    )
  }
}
