import { describe, it, expect, afterEach } from 'vitest'
import express from 'express'
import { createPackageRoutes } from '../../../../cli/setup/routes/packages.js'
import { OFFICIAL_REGISTRY_URL, normalizeRegistry } from '../../../../cli/utils/packageRegistries.js'
import { createProject, npmPackage, panelEntry } from '../../../helpers/project.js'

let server

afterEach(() => new Promise((done) => (server ? server.close(done) : done())))

/** Mount the router on an ephemeral port and return a fetch bound to it. */
async function serve(projectRoot, options = {}) {
  const app = express()
  app.use('/api/packages', createPackageRoutes(projectRoot, projectRoot, {}, options))

  await new Promise((done) => (server = app.listen(0, '127.0.0.1', done)))
  const base = `http://127.0.0.1:${server.address().port}/api/packages`

  return (path, init = {}) =>
    fetch(base + path, {
      ...init,
      headers: { 'Content-Type': 'application/json' },
      body: init.body && JSON.stringify(init.body)
    })
}

const PANEL = 'taxonpages-panel-foo'
const MODULE = 'taxonpages-module-bar'
const PLUGIN = 'taxonpages-plugin-baz'

describe('packages API', () => {
  it('lists panels, modules and plugins from npm and local folders', async () => {
    const root = createProject({
      'package.json': { dependencies: { [PANEL]: '1.0.0', [MODULE]: '1.0.0', [PLUGIN]: '1.0.0' } },
      [`node_modules/${PANEL}/package.json`]: npmPackage(PANEL, { type: 'panel' }),
      [`node_modules/${PANEL}/src/main.js`]: panelEntry('panel:foo'),
      [`node_modules/${MODULE}/package.json`]: npmPackage(MODULE, { type: 'module' }),
      [`node_modules/${MODULE}/src/router/index.js`]: 'export default []\n',
      [`node_modules/${PLUGIN}/package.json`]: npmPackage(PLUGIN, { type: 'plugin' }),
      [`node_modules/${PLUGIN}/src/plugin.js`]: 'export default function plugin() {}\n',
      'plugins/local-plugin/plugin.js': 'export default function plugin() {}\n'
    })

    const body = await (await (await serve(root))('/')).json()

    expect(body.panels.map((p) => p.name)).toEqual([PANEL])
    expect(body.modules.map((p) => p.name)).toEqual([MODULE])
    expect(body.plugins.map((p) => [p.name, p.source]).sort()).toEqual([
      ['local-plugin', 'local'],
      [PLUGIN, 'npm']
    ])
  })

  it('reports which packages need a TaxonPages server', async () => {
    const root = createProject({
      'package.json': { dependencies: { [PLUGIN]: '1.0.0', [PANEL]: '1.0.0' } },
      [`node_modules/${PLUGIN}/package.json`]: npmPackage(PLUGIN, { type: 'plugin', runtime: 'server' }),
      [`node_modules/${PLUGIN}/src/plugin.js`]: 'export default function plugin() {}\n',
      [`node_modules/${PANEL}/package.json`]: npmPackage(PANEL, { type: 'panel' }),
      [`node_modules/${PANEL}/src/main.js`]: panelEntry('panel:foo')
    })

    const body = await (await (await serve(root))('/')).json()

    expect(body.plugins[0].runtime).toBe('server')
    expect(body.panels[0].runtime).toBe('static')
  })

  it('skips packages listed in packages.disabled', async () => {
    const root = createProject({
      'package.json': { dependencies: { [PLUGIN]: '1.0.0' } },
      [`node_modules/${PLUGIN}/package.json`]: npmPackage(PLUGIN, { type: 'plugin' }),
      [`node_modules/${PLUGIN}/src/plugin.js`]: 'export default function plugin() {}\n',
      'config/packages.yml': `packages:\n  disabled:\n    - ${PLUGIN}\n`
    })

    const body = await (await (await serve(root))('/')).json()

    expect(body.plugins).toEqual([])
  })
})

const INSTITUTION_URL = 'https://example.org/registry.json'

/** Registries served from memory; counts how often each one is fetched. */
function fakeRegistries(documents) {
  const calls = {}
  const fetchRegistry = async (url) => {
    calls[url] = (calls[url] || 0) + 1
    if (!documents[url]) throw new Error('Registry returned 404')
    return normalizeRegistry(documents[url], url)
  }
  return { fetchRegistry, calls }
}

describe('packages hub API', () => {
  const official = {
    schemaVersion: 1,
    id: 'sfgrp',
    name: 'TaxonPages Official',
    packages: [
      { name: PANEL, type: 'panel', version: '1.1.0', taxonpages: '>=0.0.1' },
      { name: '@sfgrp/taxonpages-plugin-future', type: 'plugin', version: '1.0.0', taxonpages: '>=99.0.0' }
    ]
  }

  it('reads the official registry by default and annotates install state', async () => {
    const root = createProject({
      'package.json': { version: '0.8.7', dependencies: { [PANEL]: '1.0.0' } },
      [`node_modules/${PANEL}/package.json`]: npmPackage(PANEL, { type: 'panel' }),
      [`node_modules/${PANEL}/src/main.js`]: panelEntry('panel:foo')
    })
    const { fetchRegistry } = fakeRegistries({ [OFFICIAL_REGISTRY_URL]: official })

    const body = await (await (await serve(root, { fetchRegistry }))('/hub')).json()

    expect(body.registries).toMatchObject([{ url: OFFICIAL_REGISTRY_URL, ok: true, official: true, count: 2 }])
    expect(body.packages.map((p) => [p.name, p.installed, p.hasUpdate, p.compatible])).toEqual([
      [PANEL, true, true, true],
      ['@sfgrp/taxonpages-plugin-future', false, false, false]
    ])
  })

  it('uses the registries configured in packages.yml and caches them', async () => {
    const root = createProject({
      'package.json': { version: '0.8.7' },
      'config/packages.yml': `packages:\n  registries:\n    - ${INSTITUTION_URL}\n`
    })
    const { fetchRegistry, calls } = fakeRegistries({
      [INSTITUTION_URL]: { schemaVersion: 1, id: 'inst', name: 'Institution', packages: [{ name: 'inst-panel', type: 'panel', version: '1.0.0' }] }
    })
    const request = await serve(root, { fetchRegistry })

    const body = await (await request('/hub')).json()
    await request('/hub')

    expect(body.packages.map((p) => [p.name, p.registry.id])).toEqual([['inst-panel', 'inst']])
    expect(calls).toEqual({ [INSTITUTION_URL]: 1 })

    await request('/hub?refresh=1')
    expect(calls[INSTITUTION_URL]).toBe(2)
  })
})
