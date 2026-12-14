import { describe, it, expect } from 'vitest'
import {
  OFFICIAL_REGISTRY_URL,
  isValidRegistryUrl,
  getRegistryUrls,
  normalizeRegistry,
  fetchRegistry,
  loadRegistries,
  annotatePackages
} from '../../../cli/utils/packageRegistries.js'

const URL_A = 'https://a.org/registry.json'
const URL_B = 'https://b.org/registry.json'

function registry(id, packages) {
  return { schemaVersion: 1, id, name: `Registry ${id}`, packages }
}

function entry(name, extra = {}) {
  return { name, type: 'panel', version: '1.0.0', description: 'd', ...extra }
}

describe('isValidRegistryUrl', () => {
  it('accepts HTTPS, and HTTP only on this machine', () => {
    expect(isValidRegistryUrl('https://a.org/r.json')).toBe(true)
    expect(isValidRegistryUrl('http://localhost:8080/r.json')).toBe(true)
    expect(isValidRegistryUrl('http://a.org/r.json')).toBe(false)
    expect(isValidRegistryUrl('file:///etc/passwd')).toBe(false)
    expect(isValidRegistryUrl('not a url')).toBe(false)
  })
})

describe('getRegistryUrls', () => {
  it('defaults to the official registry', () => {
    expect(getRegistryUrls({})).toEqual([OFFICIAL_REGISTRY_URL])
  })

  it('uses the configured list as the complete list', () => {
    expect(getRegistryUrls({ packages: { registries: [URL_A, URL_A, 3] } })).toEqual([URL_A])
    expect(getRegistryUrls({ packages: { registries: [] } })).toEqual([])
  })
})

describe('normalizeRegistry', () => {
  it('keeps well-formed packages and drops the rest', () => {
    const result = normalizeRegistry(
      registry('a', [
        entry('@sfgrp/taxonpages-panel-a'),
        entry('bad name!'),
        entry('@sfgrp/x', { type: 'widget' }),
        { name: '@sfgrp/no-version', type: 'panel' }
      ]),
      URL_A
    )

    expect(result.packages.map((p) => p.name)).toEqual(['@sfgrp/taxonpages-panel-a'])
  })

  it('treats packages as static unless they declare a server runtime', () => {
    const packages = normalizeRegistry(
      registry('a', [entry('a', { runtime: 'server' }), entry('b'), entry('c', { runtime: 'edge' })]),
      URL_A
    ).packages

    expect(packages.map((p) => p.runtime)).toEqual(['server', 'static', 'static'])
  })

  it('drops links that are not http(s)', () => {
    const [pkg] = normalizeRegistry(
      registry('a', [entry('a', { repository: 'javascript:alert(1)', readme: 'https://x.org/README.md' })]),
      URL_A
    ).packages

    expect(pkg.repository).toBeNull()
    expect(pkg.readme).toBe('https://x.org/README.md')
  })

  it('keeps the author name and an http(s) author URL only', () => {
    const [named, linked, unsafe, none] = normalizeRegistry(
      registry('a', [
        entry('a', { author: { name: 'Ana' } }),
        entry('b', { author: { name: 'Ana', url: 'https://x.org', email: 'a@x.org' } }),
        entry('c', { author: { name: 'Ana', url: 'javascript:alert(1)' } }),
        entry('d', { author: 'Ana' })
      ]),
      URL_A
    ).packages

    expect(named.author).toEqual({ name: 'Ana', url: null })
    expect(linked.author).toEqual({ name: 'Ana', url: 'https://x.org' })
    expect(unsafe.author).toEqual({ name: 'Ana', url: null })
    expect(none.author).toBeNull()
  })

  it('rejects unknown and newer formats', () => {
    expect(() => normalizeRegistry({ packages: [] }, URL_A)).toThrow(/schemaVersion/)
    expect(() => normalizeRegistry({ schemaVersion: 2, packages: [] }, URL_A)).toThrow(/newer TaxonPages/)
  })
})

describe('fetchRegistry', () => {
  it('refuses plain HTTP registries without fetching them', async () => {
    let called = false
    const fetchImpl = async () => { called = true }

    await expect(fetchRegistry('http://a.org/r.json', { fetchImpl })).rejects.toThrow(/HTTPS/)
    expect(called).toBe(false)
  })

  it('refuses a registry that redirects to plain HTTP', async () => {
    const fetchImpl = async () => ({
      ok: true,
      status: 200,
      url: 'http://a.org/registry.json',
      json: async () => registry('a', [])
    })

    await expect(fetchRegistry(URL_A, { fetchImpl })).rejects.toThrow(/insecure URL/)
  })

  it('follows redirects that stay on HTTPS', async () => {
    const fetchImpl = async () => ({
      ok: true,
      status: 200,
      url: 'https://b.org/registry.json',
      json: async () => registry('b', [entry('a')])
    })

    const result = await fetchRegistry(URL_A, { fetchImpl })

    expect(result.packages.map((p) => p.name)).toEqual(['a'])
  })

  it('reports HTTP errors', async () => {
    const fetchImpl = async () => ({ ok: false, status: 404 })
    await expect(fetchRegistry(URL_A, { fetchImpl })).rejects.toThrow('Registry returned 404')
  })
})

describe('loadRegistries', () => {
  it('merges registries in order and reports the ones that fail', async () => {
    const sources = {
      [URL_A]: normalizeRegistry(registry('a', [entry('shared'), entry('only-a')]), URL_A),
      [URL_B]: normalizeRegistry(registry('b', [entry('shared', { version: '9.0.0' }), entry('only-b')]), URL_B)
    }
    const load = async (url) => {
      if (!sources[url]) throw new Error('Registry returned 500')
      return sources[url]
    }

    const result = await loadRegistries([URL_A, 'https://down.org/r.json', URL_B], { load })

    expect(result.packages.map((p) => [p.name, p.registry.id, p.version])).toEqual([
      ['shared', 'a', '1.0.0'],
      ['only-a', 'a', '1.0.0'],
      ['only-b', 'b', '1.0.0']
    ])
    expect(result.registries.map((r) => [r.url, r.ok, r.count ?? r.error])).toEqual([
      [URL_A, true, 2],
      ['https://down.org/r.json', false, 'Registry returned 500'],
      [URL_B, true, 1]
    ])
  })

  it('marks packages from the official registry', async () => {
    const load = async (url) => normalizeRegistry(registry('sfgrp', [entry('a')]), url)
    const { packages, registries } = await loadRegistries([OFFICIAL_REGISTRY_URL], { load })

    expect(packages[0].registry.official).toBe(true)
    expect(registries[0].official).toBe(true)
  })
})

describe('annotatePackages', () => {
  const context = {
    installed: new Map([['installed', '1.0.0']]),
    disabled: ['installed'],
    frameworkVersion: '0.8.7'
  }

  it('reports install state and available updates', () => {
    const [pkg] = annotatePackages([entry('installed', { version: '1.2.0' })], context)

    expect(pkg).toMatchObject({ installed: true, installedVersion: '1.0.0', hasUpdate: true, disabled: true })
  })

  it('disables packages outside their TaxonPages range, with the reason', () => {
    const result = annotatePackages(
      [
        entry('ok', { taxonpages: '>=0.8.2' }),
        entry('newer', { taxonpages: '>=0.9.0' }),
        entry('broken', { taxonpages: 'not a range' }),
        entry('any')
      ],
      context
    )

    expect(result.map((p) => [p.name, p.compatible, p.reason])).toEqual([
      ['ok', true, null],
      ['newer', false, 'Requires TaxonPages >=0.9.0'],
      ['broken', false, 'Declares an invalid TaxonPages range (not a range)'],
      ['any', true, null]
    ])
  })
})
