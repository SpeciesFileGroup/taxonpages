import { Router, json } from 'express'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadConfiguration } from '../../../src/utils/loadConfiguration.js'
import {
  discoverNpmPackages,
  discoverAllPackages
} from '../../../src/plugins/vite/discoverPackages.js'
import { checkPackageUpdates } from '../../commands/packageOutdated.js'
import { packageAddCore } from '../../commands/packageAdd.js'
import { packageRemoveCore } from '../../commands/packageRemove.js'
import { packageUpdateCore } from '../../commands/packageUpdate.js'
import {
  VALID_PKG_NAME,
  getRegistryUrls,
  fetchRegistry,
  loadRegistries,
  annotatePackages
} from '../../utils/packageRegistries.js'

const REGISTRY_CACHE_TTL = 5 * 60 * 1000

/**
 * Create package API routes.
 *
 * @param {string} packageRoot
 * @param {string} projectRoot
 * @param {object} [hooks]
 * @param {() => void} [hooks.onPackagesChanged] - Called after install/uninstall/update
 * @param {object} [options]
 * @param {(url: string) => Promise<object>} [options.fetchRegistry] - Fetches one registry
 * @returns {Router}
 */
export function createPackageRoutes(packageRoot, projectRoot, hooks = {}, options = {}) {
  const router = Router()
  router.use(json())

  const loadOne = options.fetchRegistry || fetchRegistry
  const registryCache = new Map()

  /** Fetch a registry, reusing a recent result unless `refresh` is set. */
  function cachedRegistry(url, refresh) {
    const cached = registryCache.get(url)

    if (!refresh && cached && Date.now() - cached.at < REGISTRY_CACHE_TTL) {
      return cached.promise
    }

    const promise = loadOne(url)
    registryCache.set(url, { at: Date.now(), promise })
    // A failure is not cached, so the next request retries
    promise.catch(() => registryCache.delete(url))

    return promise
  }

  function frameworkVersion() {
    try {
      return JSON.parse(readFileSync(resolve(packageRoot, 'package.json'), 'utf-8')).version
    } catch {
      return null
    }
  }

  /**
   * GET /api/packages
   * Returns all discovered panels, modules and plugins.
   */
  router.get('/', (req, res) => {
    const configuration = loadConfiguration(projectRoot)
    const disabled = configuration.packages?.disabled || []

    const { panels, modules, plugins } = discoverAllPackages(projectRoot, { disabled })

    res.json({ panels, modules, plugins })
  })

  /**
   * GET /api/packages/hub[?refresh=1]
   * Packages listed by the site's registries, with install state and
   * compatibility with the installed TaxonPages version.
   */
  router.get('/hub', async (req, res) => {
    const configuration = loadConfiguration(projectRoot)
    const disabled = configuration.packages?.disabled || []
    const refresh = req.query.refresh === '1'

    const { registries, packages } = await loadRegistries(
      getRegistryUrls(configuration),
      { load: (url) => cachedRegistry(url, refresh) }
    )

    const installed = new Map(
      discoverNpmPackages(projectRoot).map((pkg) => [pkg.name, pkg.version])
    )

    res.json({
      registries,
      packages: annotatePackages(packages, {
        installed,
        disabled,
        frameworkVersion: frameworkVersion()
      })
    })
  })

  /**
   * GET /api/packages/outdated
   * Returns update info for installed npm packages.
   */
  router.get('/outdated', async (req, res) => {
    try {
      const updates = await checkPackageUpdates(projectRoot)
      res.json(updates)
    } catch (err) {
      res.status(500).json({ error: err.message })
    }
  })

  /**
   * POST /api/packages/install
   * Install a TaxonPages package.
   */
  router.post('/install', (req, res) => {
    const { name } = req.body || {}

    if (!name || !VALID_PKG_NAME.test(name)) {
      return res.status(400).json({ ok: false, error: 'Invalid package name.' })
    }

    try {
      const result = packageAddCore({ packageRoot, projectRoot, name })
      if (result.type === 'module') hooks.onPackagesChanged?.()
      res.json({ ok: true, ...result })
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message })
    }
  })

  /**
   * POST /api/packages/uninstall
   * Uninstall a TaxonPages package.
   */
  router.post('/uninstall', (req, res) => {
    const { name } = req.body || {}

    if (!name || !VALID_PKG_NAME.test(name)) {
      return res.status(400).json({ ok: false, error: 'Invalid package name.' })
    }

    try {
      // Check if the package being removed is a module before uninstalling
      const isModule = discoverNpmPackages(projectRoot)
        .some((p) => p.name === name && p.type === 'module')

      const result = packageRemoveCore({ projectRoot, name })
      if (isModule) hooks.onPackagesChanged?.()
      res.json({ ok: true, ...result })
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message })
    }
  })

  /**
   * POST /api/packages/update
   * Update a TaxonPages package to latest version.
   */
  router.post('/update', (req, res) => {
    const { name } = req.body || {}

    if (!name || !VALID_PKG_NAME.test(name)) {
      return res.status(400).json({ ok: false, error: 'Invalid package name.' })
    }

    try {
      const result = packageUpdateCore({ projectRoot, name })
      if (result.type === 'module') hooks.onPackagesChanged?.()
      res.json({ ok: true, ...result })
    } catch (err) {
      res.status(500).json({ ok: false, error: err.message })
    }
  })

  return router
}
