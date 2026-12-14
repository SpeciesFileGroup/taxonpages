<template>
  <div class="tp-card p-5 sm:p-6">
    <!-- Tabs -->
    <div
      role="tablist"
      class="flex gap-1 mb-5 border-b border-base-border"
    >
      <button
        v-for="item in TABS"
        :key="item.key"
        role="tab"
        :aria-selected="tab === item.key"
        class="px-3 py-2 -mb-px text-sm font-medium border-b-2 transition-colors"
        :class="
          tab === item.key
            ? 'border-secondary-color text-secondary-color'
            : 'border-transparent text-base-soft hover:text-base-content'
        "
        @click="tab = item.key"
      >
        {{ item.label }}
      </button>
    </div>

    <!-- Status message -->
    <div
      v-if="statusMessage"
      class="flex items-center gap-2 text-sm px-3 py-2 rounded-lg mb-4"
      :class="
        statusError
          ? 'bg-danger/10 text-danger'
          : 'bg-success-light text-success'
      "
    >
      <svg
        v-if="statusError"
        class="w-4 h-4 shrink-0"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        stroke-width="2"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
        />
      </svg>
      <svg
        v-else
        class="w-4 h-4 shrink-0"
        fill="none"
        viewBox="0 0 24 24"
        stroke="currentColor"
        stroke-width="2"
      >
        <path
          stroke-linecap="round"
          stroke-linejoin="round"
          d="M5 13l4 4L19 7"
        />
      </svg>
      {{ statusMessage }}
    </div>

    <template v-if="tab === 'installed'">
      <!-- Install input -->
      <div class="flex gap-2 mb-5">
        <input
          v-model="installName"
          type="text"
          placeholder="Package name, e.g. @sfgrp/taxonpages-panel-gbif-taxon-page"
          class="tp-input flex-1"
          :disabled="busy"
          @keyup.enter="installPackage()"
        />
        <button
          class="tp-btn tp-btn-primary shrink-0"
          :disabled="busy || !installName.trim()"
          @click="installPackage()"
        >
          <div
            v-if="busy && busyAction === 'install' && busyPackage === installName.trim()"
            class="tp-spinner-sm"
            style="width: 0.875rem; height: 0.875rem"
          />
          <template v-else>Install</template>
        </button>
      </div>

      <!-- Update-all banner -->
      <div
        v-if="outdatedCount > 0"
        class="flex items-center gap-3 px-3.5 py-2.5 mb-4 rounded-lg bg-warning-light text-warning"
      >
        <svg
          class="w-4 h-4 shrink-0"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          stroke-width="2"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M5 10l7-7m0 0l7 7m-7-7v18"
          />
        </svg>
        <span class="flex-1 text-sm">
          {{ outdatedCount }} package{{ outdatedCount > 1 ? 's' : '' }} can be
          updated.
        </span>
        <button
          class="tp-btn tp-btn-sm tp-btn-primary shrink-0"
          :disabled="busy"
          @click="updateAllPackages"
        >
          <div
            v-if="busy && busyAction === 'update-all'"
            class="tp-spinner-sm"
            style="width: 0.75rem; height: 0.75rem"
          />
          <template v-else>Update all</template>
        </button>
      </div>

      <div
        v-if="loading"
        class="flex items-center justify-center gap-3 py-8"
      >
        <div class="tp-spinner" />
        <span class="text-sm text-base-soft">Loading packages…</span>
      </div>

      <div
        v-else-if="visibleGroups.length === 0"
        class="flex flex-col items-center py-8 text-center"
      >
        <svg
          class="w-10 h-10 text-base-muted mb-3"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          stroke-width="1.5"
        >
          <path
            stroke-linecap="round"
            stroke-linejoin="round"
            d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"
          />
        </svg>
        <p class="text-sm text-base-soft">No external packages found.</p>
        <button
          class="tp-btn tp-btn-sm tp-btn-outline mt-3"
          @click="tab = 'browse'"
        >
          Browse packages
        </button>
      </div>

      <template v-else>
        <div
          v-for="group in visibleGroups"
          :key="group.key"
          class="mb-6 last:mb-0"
        >
          <h3
            class="text-xs font-semibold uppercase tracking-wider text-base-soft mb-3"
          >
            {{ group.label }}
          </h3>
          <div class="space-y-2">
            <div
              v-for="pkg in packages[group.key]"
              :key="pkg.name"
              class="flex items-center gap-3 py-2.5 px-3.5 rounded-lg border border-base-border hover:border-base-soft/30 transition-colors"
            >
              <div
                class="w-8 h-8 rounded-lg bg-secondary-light flex items-center justify-center shrink-0"
              >
                <svg
                  class="w-4 h-4 text-secondary-color"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  stroke-width="2"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    :d="group.icon"
                  />
                </svg>
              </div>
              <div class="flex-1 min-w-0">
                <div
                  class="text-sm font-medium font-mono text-base-content truncate"
                >
                  {{ pkg.name }}
                </div>
                <div class="text-xs text-base-soft">
                  {{ pkg.source === 'npm' ? `npm · v${pkg.version}` : 'local' }}
                  <span
                    v-if="pkg.runtime === 'server'"
                    class="ml-1.5 px-1.5 py-0.5 rounded text-[0.6875rem] font-medium bg-warning-light text-warning"
                    :title="SERVER_RUNTIME_HINT"
                  >
                    Requires server
                  </span>
                </div>
              </div>
              <UpdateBadge
                v-if="pkg.source === 'npm'"
                :update="getUpdate(pkg.name)"
                :checking="updatesLoading"
              />
              <div
                v-if="pkg.source === 'npm'"
                class="flex items-center gap-1.5 shrink-0"
              >
                <button
                  v-if="getUpdate(pkg.name)?.hasUpdate"
                  class="tp-btn tp-btn-sm tp-btn-outline"
                  :disabled="busy"
                  aria-label="Update package"
                  @click="updatePackage(pkg.name)"
                >
                  <div
                    v-if="
                      busy && busyPackage === pkg.name && busyAction === 'update'
                    "
                    class="tp-spinner-sm"
                    style="width: 0.75rem; height: 0.75rem"
                  />
                  <svg
                    v-else
                    class="w-3.5 h-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M5 10l7-7m0 0l7 7m-7-7v18"
                    />
                  </svg>
                </button>
                <button
                  class="tp-btn tp-btn-sm tp-btn-danger"
                  :disabled="busy"
                  aria-label="Uninstall package"
                  @click="uninstallPackage(pkg.name)"
                >
                  <div
                    v-if="
                      busy &&
                      busyPackage === pkg.name &&
                      busyAction === 'uninstall'
                    "
                    class="tp-spinner-sm"
                    style="width: 0.75rem; height: 0.75rem"
                  />
                  <svg
                    v-else
                    class="w-3.5 h-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    stroke-width="2"
                  >
                    <path
                      stroke-linecap="round"
                      stroke-linejoin="round"
                      d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"
                    />
                  </svg>
                </button>
              </div>
            </div>
          </div>
        </div>

      </template>
    </template>

    <PackageHub
      v-else
      :busy="busy"
      :busy-package="busyPackage"
      :busy-action="busyAction"
      :revision="revision"
      @install="installPackage"
      @update="updatePackage($event.name)"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { apiFetch } from '../composables/useApi.js'
import UpdateBadge from './UpdateBadge.vue'
import PackageHub from './PackageHub.vue'
import { PACKAGE_TYPE_ICONS, SERVER_RUNTIME_HINT } from './packageIcons.js'

const TABS = [
  { key: 'installed', label: 'Installed' },
  { key: 'browse', label: 'Browse' }
]

const EMPTY_PACKAGES = { panels: [], modules: [], plugins: [] }

const PACKAGE_GROUPS = [
  { key: 'panels', label: 'Panels', icon: PACKAGE_TYPE_ICONS.panel },
  { key: 'modules', label: 'Modules', icon: PACKAGE_TYPE_ICONS.module },
  { key: 'plugins', label: 'Plugins', icon: PACKAGE_TYPE_ICONS.plugin }
]

const tab = ref('installed')
const revision = ref(0)
const packages = ref({ ...EMPTY_PACKAGES })
const updates = ref([])
const loading = ref(true)
const updatesLoading = ref(true)

const busy = ref(false)
const busyPackage = ref(null)
const busyAction = ref(null)
const statusMessage = ref('')
const statusError = ref(false)
const installName = ref('')

function getUpdate(name) {
  return updates.value.find((u) => u.name === name) || null
}

const visibleGroups = computed(() =>
  PACKAGE_GROUPS.filter((group) => packages.value[group.key]?.length > 0)
)

const outdatedCount = computed(
  () => updates.value.filter((u) => u.hasUpdate).length
)

function showStatus(message, isError = false) {
  statusMessage.value = message
  statusError.value = isError
  setTimeout(() => {
    statusMessage.value = ''
  }, 5000)
}

async function refreshPackages() {
  revision.value++

  try {
    const res = await apiFetch('/api/packages')
    packages.value = { ...EMPTY_PACKAGES, ...(await res.json()) }
  } catch {
    packages.value = { ...EMPTY_PACKAGES }
  }

  updatesLoading.value = true
  try {
    const res = await apiFetch('/api/packages/outdated')
    updates.value = await res.json()
  } catch {
    updates.value = []
  }
  updatesLoading.value = false
}

/**
 * Install a package, either typed by name or picked from a registry.
 *
 * @param {object|null} pkg - A registry package, or null for the name field
 */
async function installPackage(pkg = null) {
  const name = pkg ? pkg.name : installName.value.trim()
  if (!name || busy.value) return

  if (!confirmInstall(name, pkg)) return

  busy.value = true
  busyPackage.value = name
  busyAction.value = 'install'
  statusMessage.value = ''

  try {
    const res = await apiFetch('/api/packages/install', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    })
    const data = await res.json()
    if (!data.ok) throw new Error(data.error)
    showStatus(data.message)
    if (!pkg) installName.value = ''
    await refreshPackages()
  } catch (err) {
    showStatus(err.message, true)
  } finally {
    busy.value = false
    busyPackage.value = null
    busyAction.value = null
  }
}

/**
 * Packages from the official registry install without asking. Anything else
 * comes from a source the user should trust first.
 */
function confirmInstall(name, pkg) {
  if (pkg?.runtime === 'server') {
    const proceed = confirm(
      [
        `"${name}" needs a TaxonPages server (taxonpages serve).`,
        '',
        'It does not work if the site is published as static files,',
        'for example on GitHub Pages.',
        '',
        'Do you want to continue?'
      ].join('\n')
    )
    if (!proceed) return false
  }

  if (pkg?.registry.official) return true

  const message = pkg
    ? [
        `"${name}" comes from the registry "${pkg.registry.name}":`,
        pkg.registry.url,
        ...(pkg.author ? ['', `Author: ${pkg.author.name}`] : []),
        '',
        'It is not part of the official TaxonPages registry.',
        'Make sure you trust this registry and the package author before installing.',
        '',
        'Do you want to continue?'
      ]
    : name.startsWith('@sfgrp/')
      ? null
      : [
          `"${name}" is a community package.`,
          '',
          'This package was not published by the SpeciesFileGroup (@sfgrp).',
          'Make sure you trust the author before installing.',
          '',
          'Do you want to continue?'
        ]

  return !message || confirm(message.join('\n'))
}

async function uninstallPackage(name) {
  if (busy.value) return
  if (
    !confirm(
      `Uninstall ${name}? This will remove the package and its configuration.`
    )
  )
    return

  busy.value = true
  busyPackage.value = name
  busyAction.value = 'uninstall'
  statusMessage.value = ''

  try {
    const res = await apiFetch('/api/packages/uninstall', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    })
    const data = await res.json()
    if (!data.ok) throw new Error(data.error)
    showStatus(data.message)
    await refreshPackages()
  } catch (err) {
    showStatus(err.message, true)
  } finally {
    busy.value = false
    busyPackage.value = null
    busyAction.value = null
  }
}

async function updatePackage(name) {
  if (busy.value) return

  busy.value = true
  busyPackage.value = name
  busyAction.value = 'update'
  statusMessage.value = ''

  try {
    const res = await apiFetch('/api/packages/update', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name })
    })
    const data = await res.json()
    if (!data.ok) throw new Error(data.error)
    showStatus(data.message)
    await refreshPackages()
  } catch (err) {
    showStatus(err.message, true)
  } finally {
    busy.value = false
    busyPackage.value = null
    busyAction.value = null
  }
}

async function updateAllPackages() {
  if (busy.value) return
  const targets = updates.value.filter((u) => u.hasUpdate).map((u) => u.name)
  if (targets.length === 0) return

  busy.value = true
  busyAction.value = 'update-all'
  statusMessage.value = ''

  let succeeded = 0
  let failed = 0
  let lastError = ''

  for (const name of targets) {
    busyPackage.value = name
    try {
      const res = await apiFetch('/api/packages/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name })
      })
      const data = await res.json()
      if (!data.ok) throw new Error(data.error)
      succeeded++
    } catch (err) {
      failed++
      lastError = err.message
    }
  }

  if (failed === 0) {
    showStatus(`Updated ${succeeded} package${succeeded > 1 ? 's' : ''}.`)
  } else {
    showStatus(
      `Updated ${succeeded} of ${targets.length}. ${failed} failed: ${lastError}`,
      true
    )
  }

  await refreshPackages()

  busy.value = false
  busyPackage.value = null
  busyAction.value = null
}

onMounted(async () => {
  await refreshPackages()
  loading.value = false
})
</script>
