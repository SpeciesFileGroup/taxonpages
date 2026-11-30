import { describe, it, expect } from 'vitest'
import { renderTemplate, setHtmlLang } from '@/ssr/utils/renderTemplate.js'

const TEMPLATE = `<!DOCTYPE html>
<html lang="en">
<head><!--preload-links--><!--head-tags--></head>
<body><!--body-tags-open--><div id="app"></div><!--app-state--><!--body-tags--></body>
</html>`

const tags = { headTags: '<title>T</title>', bodyTagsOpen: '<noscript>n</noscript>', bodyTags: '<script>b</script>' }

describe('renderTemplate', () => {
  it('fills every placeholder and the app container', () => {
    const html = renderTemplate(
      TEMPLATE,
      ['<main>page</main>', '<script>state</script>', '<link rel="modulepreload" href="a.js">', tags],
      'es'
    )

    expect(html).toContain('<html lang="es">')
    expect(html).toContain('<head><link rel="modulepreload" href="a.js"><title>T</title></head>')
    expect(html).toContain('<noscript>n</noscript><div id="app"><main>page</main></div><script>state</script><script>b</script>')
    expect(html).not.toContain('<!--')
  })

  it('inserts values with $ patterns as they are', () => {
    const page = "<p>$& $' $` $$ $1</p>"
    const state = '<script>window.s={"a":"$&"}</script>'
    const html = renderTemplate(TEMPLATE, [page, state, '', tags], 'en')

    expect(html).toContain(`<div id="app">${page}</div>${state}`)
  })

  it('ignores the fifth value render() returns (the status code)', () => {
    const html = renderTemplate(TEMPLATE, ['', '', '', tags, 404], 'en')

    expect(html).toContain('<div id="app"></div>')
  })
})

describe('setHtmlLang', () => {
  it('replaces an existing lang and keeps other attributes', () => {
    expect(setHtmlLang('<html class="dark" lang="en">', 'pt')).toBe('<html class="dark" lang="pt">')
  })

  it('adds lang when there is none', () => {
    expect(setHtmlLang('<html>', 'es')).toBe('<html lang="es">')
  })
})
