# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.9.0] - 2026-12-14

### Added

- `renderTemplate()` (`src/ssr/utils/renderTemplate.js`) fills the client's index.html with a server render. The SSR server now uses it instead of its own inline code.
- The setup wizard's Packages section has a **Browse** tab that lists installable packages from package registries. Installing by npm name is still available in the Installed tab.
  - A registry is a JSON file listing packages published on npm. The official one lists the packages maintained by the SpeciesFileGroup.
  - Packages that need a different TaxonPages version are shown disabled, with the version they require.
  - Packages from a registry other than the official one ask for confirmation before installing.
  - Search, and filters by type, registry and static hosting.
- Sites can use their own registries next to the official one, under `packages.registries` in `config/packages.yml`. The list is complete: leaving the official registry out removes it.
- `config/packages.yml` holds the whole `packages` block (`registries` and `disabled`). A template is available at `templates/config/packages.yml.example`.
- Packages can declare `"runtime": "server"` in their `taxonpages` manifest field when they need a TaxonPages server and do not work in a static build such as GitHub Pages. The wizard marks them **Requires server** and asks for confirmation before installing them.
- The `vite()` plugin hook receives `{ ssr, command }` as a second argument, so a plugin can tell a static build (`command: 'build'`, `ssr: false`) from the rest and warn or stop the build.
- The wizard lists installed plugins next to panels and modules.

### Changed

- `semver` is a direct dependency.
- Updated dependencies

### Fixed

- Dichotomous keys did not open when the API `url` is relative (an API served by a plugin, such as offline mode): "Failed to construct 'URL': Invalid URL". The key is given the URL resolved against the page.
- A server-rendered page came out corrupted when its content or state had `$&`, `$'`, `` $` `` or `$$` in it (from API data, for example): the template filling read them as replacement patterns. They are now inserted as they are.
- The taxon page no longer fails for an invalid name whose valid name is missing from the API response; the "invalid name" notice is left out instead.
- Installing a plugin with `taxonpages package add` or from the setup wizard failed after installing it ("Could not extract panel ID"): plugins were handled as panels.

## [0.8.7] - 2026-11-19

### Added

- The map panel and its OTU search show a marker in place of a shape (polygon or line) too small to see at the current zoom, and far from any visible shape. [#382]
  - Each part of a shape is measured on its own, so the islands of a MultiPolygon get a marker each, and small parts that touch count as one, so neighbouring provinces still draw their country.
  - Close markers of the same feature are merged into one, so a group of islets gets a single marker.
  - The marker opens the same popup as the shape. Zooming in brings the shape back.
  - Maps of aggregated data are not affected.
  - Available in `VMap` with the prop `small-shapes-as-markers`, off by default.

### Changed

- Updated dependencies

### Fixed

- A point in the map panel whose records are all absences was drawn with the asserted distribution marker instead of the asserted absent one.

## [0.8.6] - 2026-11-04

### Added

- Pages for invalid names.
  - Synonyms in the descendants and synonyms panel link to their page.
  - The page shows a notice under the title with the valid name, linked to its page.
  - The nomenclature, nomenclature references, references, map, gallery and type specimen panels show only the data of the invalid name and its OTU, not of the valid name and its other synonyms.
- The type specimen panel lists the type material of related names (synonyms).

### Fixed

- Type material with type `syntypes` was sorted ahead of holotypes and every other type in the type specimen panel, so it could be shown as the main type.

## [0.8.5] - 2026-10-29

### Added

- The biological associations panel can show a Tags column with the tags of each association. Turn it on with the prop `tags`.

## [0.8.4] - 2026-10-26

### Changed

- Updated dependencies

## [0.8.3] - 2026-10-15

### Added

- Plugins can ship a `setup.schema.json`, shown in the setup wizard under a new **Plugins** group, and add their own wizard routes with a `setupServer()` hook, mounted at `/api/plugins/<name>`.
- The API `url` can be relative (`/my-plugin/api/v1`), for an API served by the site's own server. Server renders resolve it against the address the request arrived on, never the `Host` header.
- The OTU page breadcrumb shows a parent without an `id` as plain text instead of a link. Before, such a parent broke the whole page render.
- `VButton` has a `base` variant, drawn with the theme's neutral colors. Unlike `primary`, it stays visible in dark mode whatever primary color a site configures. Available as solid, `outline` and `ghost`.
- `IconSpinner`, a small spinner that takes the current text color, for loading states inside buttons.

### Changed

- Node.js 22.12 or later is required.
- The DwC filter's classification filter is a list of rows instead of one input per rank: pick a rank, type a name, and add more rows with **Add rank**. Each rank can be used once. Subfamily, tribe and subtribe are new ranks. [#377]
- The DwC filter's **Download DwC** and **JSON Data** actions are icon buttons next to the results, replacing the menu. The download button shows a spinner while the file is prepared. [#378]
- The "Show all" row in the nomenclature, nomenclature references and references panels is a button that also collapses the list (**Show 12 more** / **Show less**).

### Fixed

- Sites with translated pages (`about.es.md`) failed to build from a deeply nested directory with `File name too long`. The generated module id embedded every absolute page path, and became a chunk file name.
- A panel, module or plugin package could point its `entry`, `setupSchema` or `vueSetup` at a sibling package whose name starts with its own (`../foo-evil/` from `foo`), passing the check meant to keep them inside the package. `taxonpages package add`, `remove` and `update` did not check the entry at all; they now ignore such a package, as discovery does.
- The image viewer listened to the keyboard from its setup instead of on mount, so rendering it on the server would fail.
- An unhandled promise rejection during a server render (a panel or module starting a request in setup without catching its error) ended the whole `serve` or `dev:ssr` process. It is now logged, in one line, and the server keeps running.
- Plugins always received an empty `configuration` in their context when TaxonPages was started from the CLI: the CLI loaded them first, without it, and every later hook got that cached copy.
- The "Show all" row in the nomenclature panels logged a Vue warning on every click, and could not be reached with the keyboard.

[#377]: https://github.com/SpeciesFileGroup/taxonpages/issues/377
[#378]: https://github.com/SpeciesFileGroup/taxonpages/issues/378

## [0.8.2] - 2026-09-17

### Added

- The content panel accepts request `params` from its `bind` config in `taxa_page.yml`.

### Fixed

- Autocomplete showed nothing when a search returned no results. It now displays a `No results found` message.
- New modules, panels, layouts and `config/style` stylesheets are now picked up while `dev` is running. Adding one had no effect until the server was restarted by hand.
- Editing a site's `locales/*.yml` now reloads the page. The change was only picked up on the next restart.

## [0.8.1] - 2026-09-14

### Fixed

- Internationalization with `hash_mode: true`. The locale was carried as a path segment ahead of the fragment (`/base/es/#/about`), which asks the host to serve a document at every locale prefix — the one thing hash mode exists to avoid — so every non-default locale 404'd on a static host, and the language switcher never reached the requested page. Under `hash_mode` the locale is now a route the router owns (`/base/#/es/about`), so switching language is an ordinary in-app navigation with no page reload. The default locale keeps unprefixed URLs. Sites using the default `hash_mode: false` carry the locale in the router's history base as before and are unaffected.
  - The locale cannot ride in the history base under `hash_mode`: that base is the path the host serves, and the fragment below it is the router's own, which rewrites any locale written into it from outside. Nesting the route table under an optional `/:locale` segment — restricted to the configured locales, so it cannot swallow an ordinary first segment — is what lets the router perform the switch itself.
  - Links that resolve by route name carry the locale automatically, since vue-router inherits an optional parent param from the current route. Links that resolve by path do not: `header_links[].link` and similar config values are localized on the way to the router. A panel or module whose links use `:to="{ name }"` keeps the reader's language with no changes; one that builds a path string does not.
  - The footer citation URL and the schema.org `@id` of a taxon dropped the locale, citing the default locale's URL on every translated page. The citation URL also omitted `base_url`.

## [0.8.0] - 2026-09-14

### Added

- Internationalization. A site can be served in several languages by adding `config/i18n.yml`. Without that file a site stays single-locale and ships no extra JavaScript. See the developer guide.
  - The default locale keeps its unprefixed URLs (`/about`) and the others are served under a prefix (`/es/about`), so links already published keep resolving.
  - Interface strings come from message catalogs (`locales/<locale>.yml`), merged across core, NPM packages, local panels and modules, and the site itself. Panels, modules, and plugins can ship their own.
  - Config values are translatable one value at a time: a string in `header.yml`, `copyright.yml`, `project.yml`, `metadata.yml`, `tracker.yml`, `news.yml`, or a tab label or panel `bind` value in `taxa_page.yml` may be replaced by a map of locales. Existing config files stay valid as they are.
  - Pages are translated with a filename suffix (`about.es.md`). A page with no variant is served as it is.
  - Common names are ordered by the reader's language, `<html lang>` follows the active locale, and `hreflang` alternates are emitted for every configured locale.
- Setup wizard: a `Languages` section that writes `config/i18n.yml` and warns before removing a locale, one input per locale on every translatable field, and a `Translations` section listing every translatable value with its status in each language. Modules and panels opt a field in with `"translatable": true` in `setup.schema.json`.

### Fixed

- Taxa page: a panel's `rank_group` in `taxa_page.yml` had no effect and now applies, overriding the rank group a panel declares for itself. Config that previously did nothing will start hiding panels; tab-level `rank_group` is unchanged.

## [0.7.4] - 2026-09-10

### Fixed

- Missing figure caption in dichotomous key interface

## [0.7.3] - 2026-09-10

### Changed

- ESLint configuration
- Update packages

### Fixed

- The console no longer reports built-in panels as unknown when TaxonPages is installed as a package. Running `dev` or `dev:ssr` printed `[taxonpages] Unknown panel id "panel:<name>" in the taxa_page configuration`.
- Figure labels were missing in dichotomous key interface

## [0.7.2] - 2026-09-09

### Changed

- Update packages

## [0.7.1] - 2026-09-09

### Added

- `taxonpages doctor`, a new command that checks your project for known dependency problems. Right now it reports libraries installed twice: if something pulls in a second copy of Vue, Vue Router, Pinia or unhead, it lists each version and where it lives. Your site keeps working, TaxonPages resolves the conflict on its own, so this is information rather than an emergency: it lets you report the problem to the author of the package that brought the extra copy, since that package is now running against a version it was not built for. It exits with an error code when it finds something, so you can also run it in CI. If you write panels, modules or plugins yourself, the new "Shared dependencies" section of the developer guide explains how to declare these libraries so this never happens.

### Fixed

- Panels and plugins that broke for no apparent reason should now work. If you installed a panel or plugin and it failed with an error like `getActivePinia() was called with no active Pinia`, or the page title stopped updating, the cause was usually the same: the package brought its own copy of a library TaxonPages already provides (Vue, Vue Router, Pinia or unhead). Two copies were loaded at once and could not see each other's data. TaxonPages now makes sure a single copy of each is used. Nothing to change in your site, reinstall or rebuild and the problem is gone. Previously this protection was applied to only one of the two bundles an SSR site produces, the one that runs on the server. That is why an SSR page could render correctly and then break the moment it finished loading in the browser. It now covers every command: `dev`, `dev:ssr`, `build`, `build:ssr`, `preview` and the setup wizard.

## [0.7.0] - 2026-09-01

### Added

- Taxa page regions: panels can now be placed outside the tab layout, in named regions of the taxon page — next to the taxon name, next to the rank, beside the download buttons, below the title bar, at the bottom of the header, and above the content shared by every tab. Regions are configured under `taxa_page_regions`, a key of its own next to `taxa_page` in `taxa_page.yml`, and entries take the same shape used in the tab layout: a bare panel id, or an object with `bind`, `rank_group` and `order`. A panel listed only in a region is not rendered in any tab. Panels receive the same props in both places, so one component can serve both. Unknown region names and unknown panel ids are reported in the console and skipped. See the layout section of the developer guide for the region list and the data each one guarantees.
- Layout slots: an entry in a `layout.js` file can now carry `bind`, the props passed to the contributed component, and `meta`, an arbitrary object the layout registry carries through without interpreting, so a module can attach its own rules to a contribution. The taxon page uses `meta.rankGroup` to restrict a contribution to certain rank groups.

### Changed

- Taxa page header: the taxon name heading is now wrapped in a flex row together with the `taxa_page:header:taxonname:after` region, so contributed content renders next to the name without becoming part of the `<h1>`. This keeps the heading's accessible name limited to the taxon name and keeps the markup valid when a contributed panel renders block-level content. Sites with custom CSS targeting the markup around the heading may need to adjust it.

### Fixed

- Layout slots: a `layout.js` file placed in a local `panels/*` folder is now discovered. Previously only panels installed from NPM could contribute to a layout region, so the same panel behaved differently depending on where it came from.

## [0.6.8] - 2026-08-26

### Added

- Panel nomenclature references: `title` configuration setting

### Changed

- Updated dependencies

## [0.6.7] - 2026-08-13

### Added

- Header navigation: a `link` in `header.yml` can now be an external URL. Links open in the same tab by default, an entry can set `target: _blank`.

## [0.6.6] - 2026-08-12

### Changed

- Favicon: icons placed in the project's `public/` folder (`favicon.svg`, `favicon.ico`, `apple-touch-icon.png`) are now linked from the document head automatically, with no configuration. The generated tags apply `base_url`, so the icon is also found when the site is deployed under a sub-path — previously it relied on the browser's implicit request for `/favicon.ico`, which ignores the sub-path and produced no icon at all. See the theming section of the user guide.

## [0.6.5] - 2026-08-12

### Added

- Fonts: the typeface can now be changed. A project can create a `config/vendor/fonts.css` that replaces the built-in font stylesheet, so its own webfont is loaded and Inter is no longer requested. The family is exposed as the `--tp-font-main` and can also be set from `config/style/theme.css`.

### Fixed

- Panel priority: panels from the project's `panels/` folder and from NPM packages now override built-in panels that declare the same id, following the source priority described in the developer guide. Previously the built-in panel always won, so a local or NPM panel reusing a core id was silently ignored. This is what makes it possible to replace a built-in panel without writing a `taxa_page.yml`. Note that sites reusing a core panel id by accident will now render the overriding panel instead of the built-in one.

### Changed

- Taxa page layout: a panel id listed in `taxa_page.yml` that no panel declares is now reported in the console and skipped, instead of rendering an empty component.

## [0.6.4] - 2026-08-07

### Fixed

- Panel Descendants: the expanded branches of the tree are kept when navigating back to a previously visited OTU page, and their already loaded children are no longer requested again.
- Panel nomenclature references: made URLs clickable for DOI

[#368]: https://github.com/SpeciesFileGroup/taxonpages/issues/368
[#364]: https://github.com/SpeciesFileGroup/taxonpages/pull/364

## [0.6.3] - 2026-07-08

### Added

- Gallery carousel: optional `citations` prop that fetches image citations and shows the original citation (`Depicted in:`) in the carousel label.

## [0.6.2] - 2026-07-02

### Fixed

- Missing taxon names in panel type designation.

## [0.6.1] - 2026-07-01

### Fixed

- Loading a config `.yml` file that only contains comments no longer throws with js-yaml 5. Empty, whitespace-only, and comment-only config files are now treated as having no overrides.

## [0.6.0] - 2026-06-26

### Added

- Layout regions: modules and the project root can inject components into named regions of the main layout (`header:before`, `header:after`, `main:before`, `footer:before`) through a `layout.js` file. See the developer guide.
- News module: a dismissible announcement bar above the main navigation, configured in `news.yml`. Dismissed announcements are remembered per browser.

## [0.5.5] - 2026-06-03

### Added

- `package update` command to update the project's packages from the CLI.
- Migration guide (`docs/migration.md`).

### Changed

- Panel References: Unified reference rendering across the References panel and citation rows. [#361]
- Updated the default theme styles.
- Updated the plugin example in the developer guide.
- Updated dependencies.

### Fixed

- Panel Biological associations: Added missing links for anatomical parts and collection objects with taxon determinations.

[#361]: https://github.com/SpeciesFileGroup/taxonpages/issues/361

## [0.5.4] - 2026-05-13

### Fixed

- Prevent `taxonpages` from being discovered as a transitive dependency.

### Changed

- Updated dependencies.

## [0.5.3] - 2026-05-13

### Changed

- Renamed the Citations panel to the References panel.

## [0.5.2] - 2026-05-11

### Changed

- Updated the link color in the gallery carousel.

## [0.5.1] - 2026-05-11

### Fixed

- Prevent prose styles from applying a margin to the image carousel.

## [0.5.0] - 2026-05-11

- Start of the 0.5.x release series.
