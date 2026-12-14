// @ts-check

/**
 * Fill the client build's index.html with a server render: what the SSR
 * server sends for every page, and what a prerender writes to disk.
 *
 * @param {string} template - index.html of the client build (or the one
 *   Vite transformed, in development)
 * @param {[string, string, string, { headTags: string, bodyTagsOpen: string, bodyTags: string }]} rendered -
 *   The first four values `render()` of entry-server.js returns: app HTML,
 *   state script, preload links and head tags
 * @param {string} locale - Set as the `lang` of `<html>`
 * @returns {string}
 */
export function renderTemplate(template, rendered, locale) {
  const [appHtml, appState, preloadLinks, tagMeta] = rendered

  return setHtmlLang(
    template
      .replace(`<!--preload-links-->`, literal(preloadLinks))
      .replace(`<!--app-state-->`, literal(appState))
      .replace(`<!--head-tags-->`, literal(tagMeta.headTags))
      .replace(`<!--body-tags-open-->`, literal(tagMeta.bodyTagsOpen))
      .replace(`<!--body-tags-->`, literal(tagMeta.bodyTags))
      .replace(makeAppContainer(), literal(makeAppContainer(appHtml))),
    locale
  )
}

/**
 * A replacer that inserts the value as it is. A string replacement would
 * read `$&`, `$'`, `` $` `` and `$$` in it as patterns, and the rendered page
 * and state come from API data that can contain them.
 *
 * @param {string} value
 * @returns {() => string}
 */
function literal(value) {
  return () => value
}

/**
 * Set the lang attribute on the <html> tag of a rendered page.
 *
 * Done with a rewrite rather than a template placeholder because a project may
 * ship its own index.html, and those already exist without the placeholder.
 *
 * @param {string} html - Full rendered document
 * @param {string} locale
 * @returns {string}
 */
export function setHtmlLang(html, locale) {
  return html.replace(/<html\b([^>]*)>/i, (match, attrs) => {
    const withoutLang = attrs.replace(/\slang="[^"]*"/i, '')
    return `<html${withoutLang} lang="${locale}">`
  })
}

function makeAppContainer(app = '') {
  return `<div id="app">${app}</div>`
}
