import semver from 'semver'

/**
 * Package registries: static JSON files that list installable TaxonPages
 * packages. Sites choose theirs in config/packages.yml:
 *
 *   packages:
 *     registries:
 *       - https://speciesfilegroup.org/taxonpages-extensions/registry.json
 *
 * When `registries` is set it is the complete list; leaving the official
 * registry out removes it. When it is not set, only the official one is used.
 *
 * A registry only helps the user find packages: installing still goes through
 * `npm install`, so nothing in a registry is executed or trusted beyond the
 * package name it suggests.
 */

export const OFFICIAL_REGISTRY_URL =
  'https://speciesfilegroup.org/taxonpages-extensions/registry.json'

export const REGISTRY_SCHEMA_VERSION = 1

export const VALID_PKG_NAME = /^(@[\w.-]+\/)?[\w.-]+$/

const VALID_TYPES = ['panel', 'module', 'plugin']
const FETCH_TIMEOUT = 10000
const MAX_TEXT = 500

/**
 * Accept HTTPS URLs, and plain HTTP only for a registry on this machine.
 *
 * @param {string} url
 * @returns {boolean}
 */
export function isValidRegistryUrl(url) {
  if (typeof url !== 'string') return false

  try {
    const parsed = new URL(url)
    if (parsed.protocol === 'https:') return true
    return (
      parsed.protocol === 'http:' &&
      ['localhost', '127.0.0.1', '[::1]'].includes(parsed.hostname)
    )
  } catch {
    return false
  }
}

/**
 * The registry URLs a site uses.
 *
 * @param {object} configuration - Merged site configuration
 * @returns {string[]}
 */
export function getRegistryUrls(configuration) {
  const registries = configuration?.packages?.registries

  if (!Array.isArray(registries)) return [OFFICIAL_REGISTRY_URL]

  return [...new Set(registries.filter((url) => typeof url === 'string'))]
}

function text(value, max = MAX_TEXT) {
  return typeof value === 'string' ? value.slice(0, max) : null
}

function webUrl(value) {
  if (typeof value !== 'string') return null

  try {
    const { protocol } = new URL(value)
    return protocol === 'https:' || protocol === 'http:' ? value : null
  } catch {
    return null
  }
}

/**
 * Validate a registry document and keep only well-formed packages.
 *
 * Every string is type-checked and links must be http(s), so a registry
 * cannot inject `javascript:` URLs or markup into the wizard.
 *
 * @param {object} data - Parsed registry.json
 * @param {string} url - Where it was fetched from
 * @returns {{ id: string, name: string, homepage: string|null, packages: object[] }}
 */
export function normalizeRegistry(data, url) {
  if (!data || typeof data !== 'object') {
    throw new Error('Not a registry: expected a JSON object')
  }

  if (data.schemaVersion !== REGISTRY_SCHEMA_VERSION) {
    throw new Error(
      typeof data.schemaVersion === 'number' && data.schemaVersion > REGISTRY_SCHEMA_VERSION
        ? `Registry format ${data.schemaVersion} needs a newer TaxonPages`
        : 'Not a registry: missing or unknown schemaVersion'
    )
  }

  if (!Array.isArray(data.packages)) {
    throw new Error('Not a registry: "packages" must be a list')
  }

  const packages = data.packages
    .filter(
      (pkg) =>
        pkg &&
        typeof pkg.name === 'string' &&
        VALID_PKG_NAME.test(pkg.name) &&
        VALID_TYPES.includes(pkg.type) &&
        typeof pkg.version === 'string'
    )
    .map((pkg) => ({
      name: pkg.name,
      type: pkg.type,
      version: pkg.version,
      runtime: pkg.runtime === 'server' ? 'server' : 'static',
      title: text(pkg.title, 100),
      description: text(pkg.description) || '',
      author: text(pkg.author?.name, 100)
        ? { name: pkg.author.name.slice(0, 100), url: webUrl(pkg.author.url) }
        : null,
      keywords: Array.isArray(pkg.keywords)
        ? pkg.keywords.filter((k) => typeof k === 'string').map((k) => k.slice(0, 50))
        : [],
      taxonpages: text(pkg.taxonpages, 100),
      configurable: pkg.configurable === true,
      license: text(pkg.license, 50),
      repository: webUrl(pkg.repository),
      readme: webUrl(pkg.readme)
    }))

  return {
    id: text(data.id, 100) || new URL(url).hostname,
    name: text(data.name, 100) || new URL(url).hostname,
    homepage: webUrl(data.homepage),
    packages
  }
}

/**
 * Fetch and validate one registry.
 *
 * @param {string} url
 * @param {object} [options]
 * @param {typeof fetch} [options.fetchImpl]
 */
export async function fetchRegistry(url, { fetchImpl = fetch } = {}) {
  if (!isValidRegistryUrl(url)) {
    throw new Error('Registry URLs must use HTTPS')
  }

  const res = await fetchImpl(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT),
    headers: { Accept: 'application/json' }
  })

  // fetch follows redirects on its own: check where the request ended up, so
  // an HTTPS registry that redirects to plain HTTP is not read.
  if (res.url && !isValidRegistryUrl(res.url)) {
    throw new Error(`Registry redirected to an insecure URL (${res.url})`)
  }

  if (!res.ok) throw new Error(`Registry returned ${res.status}`)

  let data
  try {
    data = await res.json()
  } catch {
    throw new Error('Registry is not valid JSON')
  }

  return normalizeRegistry(data, url)
}

/**
 * Fetch every registry and merge their packages.
 *
 * Registries are independent: one that fails is reported and the others are
 * still used. When two registries list the same package, the one earlier in
 * the list wins.
 *
 * @param {string[]} urls
 * @param {object} [options]
 * @param {(url: string) => Promise<object>} [options.load] - Fetches one registry
 * @returns {Promise<{ registries: object[], packages: object[] }>}
 */
export async function loadRegistries(urls, { load = fetchRegistry } = {}) {
  const results = await Promise.allSettled(urls.map((url) => load(url)))

  const registries = []
  const packages = []
  const seen = new Set()

  results.forEach((result, index) => {
    const url = urls[index]
    const official = url === OFFICIAL_REGISTRY_URL

    if (result.status === 'rejected') {
      registries.push({ url, official, ok: false, error: result.reason?.message || 'Failed to load' })
      return
    }

    const { id, name, homepage, packages: listed } = result.value
    let count = 0

    for (const pkg of listed) {
      if (seen.has(pkg.name)) continue
      seen.add(pkg.name)
      count++
      packages.push({ ...pkg, registry: { id, name, url, official } })
    }

    registries.push({ url, official, ok: true, id, name, homepage, count })
  })

  return { registries, packages }
}

/**
 * Add install state and compatibility to registry packages.
 *
 * @param {object[]} packages - From loadRegistries
 * @param {object} context
 * @param {Map<string, string>} context.installed - name -> installed version
 * @param {string[]} [context.disabled] - packages.disabled
 * @param {string} context.frameworkVersion - Installed TaxonPages version
 */
export function annotatePackages(packages, { installed, disabled = [], frameworkVersion }) {
  return packages.map((pkg) => {
    const installedVersion = installed.get(pkg.name) || null
    let compatible = true
    let reason = null

    if (pkg.taxonpages) {
      if (!semver.validRange(pkg.taxonpages)) {
        compatible = false
        reason = `Declares an invalid TaxonPages range (${pkg.taxonpages})`
      } else if (
        semver.valid(frameworkVersion) &&
        !semver.satisfies(frameworkVersion, pkg.taxonpages, { includePrerelease: true })
      ) {
        compatible = false
        reason = `Requires TaxonPages ${pkg.taxonpages}`
      }
    }

    return {
      ...pkg,
      installed: Boolean(installedVersion),
      installedVersion,
      disabled: disabled.includes(pkg.name),
      hasUpdate: Boolean(
        installedVersion &&
          semver.valid(installedVersion) &&
          semver.valid(pkg.version) &&
          semver.gt(pkg.version, installedVersion)
      ),
      compatible,
      reason
    }
  })
}
