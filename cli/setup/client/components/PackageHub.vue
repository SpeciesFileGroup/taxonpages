<template>
  <div>
    <!-- Filters -->
    <div class="flex flex-wrap gap-2 mb-4">
      <input
        v-model="query"
        type="search"
        placeholder="Search packages"
        class="tp-input flex-1 min-w-48"
      />
      <select
        v-model="typeFilter"
        class="tp-select w-auto!"
        aria-label="Filter by type"
      >
        <option value="">All types</option>
        <option value="panel">Panels</option>
        <option value="module">Modules</option>
        <option value="plugin">Plugins</option>
      </select>
      <select
        v-if="loadedRegistries.length > 1"
        v-model="registryFilter"
        class="tp-select w-auto!"
        aria-label="Filter by registry"
      >
        <option value="">All registries</option>
        <option
          v-for="registry in loadedRegistries"
          :key="registry.url"
          :value="registry.url"
        >
          {{ registry.name }}
        </option>
      </select>
      <label
        class="flex items-center gap-1.5 text-sm text-base-lighter shrink-0"
        :title="STATIC_FILTER_HINT"
      >
        <input
          v-model="staticOnly"
          type="checkbox"
          class="tp-checkbox"
        />
        Works on static hosting
      </label>
      <button
        class="tp-btn tp-btn-outline shrink-0"
        :disabled="loading"
        title="Fetch the registries again"
        @click="load(true)"
      >
        Refresh
      </button>
    </div>

    <!-- Registries that failed -->
    <div
      v-for="registry in failedRegistries"
      :key="registry.url"
      class="flex items-start gap-2 text-sm px-3 py-2 rounded-lg mb-3 bg-warning-light text-warning"
    >
      <span class="flex-1 min-w-0">
        Could not load
        <span class="font-mono break-all">{{ registry.url }}</span>:
        {{ registry.error }}
      </span>
    </div>

    <div
      v-if="loading"
      class="flex items-center justify-center gap-3 py-8"
    >
      <div class="tp-spinner" />
      <span class="text-sm text-base-soft">Loading registries…</span>
    </div>

    <p
      v-else-if="error"
      class="text-sm text-danger py-6 text-center"
    >
      {{ error }}
    </p>

    <p
      v-else-if="registries.length === 0"
      class="text-sm text-base-soft py-6 text-center"
    >
      No registries configured. Add one under <code>packages.registries</code> in <code>config/packages.yml</code>.
    </p>

    <p
      v-else-if="filtered.length === 0"
      class="text-sm text-base-soft py-6 text-center"
    >
      {{
        packages.length === 0
          ? 'The registries list no packages.'
          : 'No packages match the filters.'
      }}
    </p>

    <div
      v-else
      class="space-y-2"
    >
      <div
        v-for="pkg in filtered"
        :key="pkg.name"
        class="flex items-start gap-3 py-3 px-3.5 rounded-lg border border-base-border transition-colors"
        :class="
          pkg.compatible ? 'hover:border-base-soft/30' : 'opacity-60'
        "
      >
        <div
          class="w-8 h-8 rounded-lg bg-secondary-light flex items-center justify-center shrink-0"
          role="img"
          :title="TYPE_LABELS[pkg.type]"
          :aria-label="TYPE_LABELS[pkg.type]"
        >
          <svg
            aria-hidden="true"
            class="w-4 h-4 text-secondary-color"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            stroke-width="2"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              :d="TYPE_ICONS[pkg.type]"
            />
          </svg>
        </div>

        <div class="flex-1 min-w-0">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span class="text-sm font-medium text-base-content">
              {{ pkg.title || pkg.name }}
            </span>
            <span
              class="px-1.5 py-0.5 rounded text-[0.6875rem] font-medium"
              :class="
                pkg.registry.official
                  ? 'bg-secondary-light text-secondary-dark'
                  : 'bg-base-muted text-base-soft'
              "
              :title="pkg.registry.url"
            >
              {{ pkg.registry.official ? 'Official' : pkg.registry.name }}
            </span>
            <span
              v-if="pkg.runtime === 'server'"
              class="px-1.5 py-0.5 rounded text-[0.6875rem] font-medium bg-warning-light text-warning"
              :title="SERVER_RUNTIME_HINT"
            >
              Requires server
            </span>
          </div>
          <p
            v-if="pkg.description"
            class="text-sm text-base-lighter mt-0.5"
          >
            {{ pkg.description }}
          </p>
          <div
            class="flex flex-wrap items-center gap-x-3 gap-y-1 mt-1 text-xs text-base-soft"
          >
            <span
              v-if="pkg.title"
              class="font-mono"
            >{{ pkg.name }}</span>
            <span v-if="pkg.author">
              by
              <a
                v-if="pkg.author.url"
                :href="pkg.author.url"
                target="_blank"
                rel="noopener noreferrer"
                class="hover:underline"
              >{{ pkg.author.name }}</a>
              <template v-else>{{ pkg.author.name }}</template>
            </span>
            <span>v{{ pkg.version }}</span>
            <span v-if="pkg.configurable">Configurable</span>
            <a
              v-if="pkg.readme || pkg.repository"
              :href="pkg.readme || pkg.repository"
              target="_blank"
              rel="noopener noreferrer"
              class="text-secondary-color hover:underline"
            >
              Documentation
            </a>
          </div>
          <p
            v-if="!pkg.compatible"
            class="text-xs text-warning mt-1"
          >
            {{ pkg.reason }}
          </p>
          <p
            v-else-if="pkg.disabled"
            class="text-xs text-warning mt-1"
          >
            Installed but disabled in config/packages.yml
          </p>
        </div>

        <div class="shrink-0">
          <button
            v-if="pkg.hasUpdate"
            class="tp-btn tp-btn-sm tp-btn-outline"
            :disabled="busy || !pkg.compatible"
            @click="emit('update', pkg)"
          >
            <div
              v-if="isBusy(pkg, 'update')"
              class="tp-spinner-sm"
              style="width: 0.75rem; height: 0.75rem"
            />
            <template v-else>
              Update to {{ pkg.version }}
            </template>
          </button>
          <span
            v-else-if="pkg.installed"
            class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-success-light text-success"
          >
            Installed
          </span>
          <button
            v-else
            class="tp-btn tp-btn-sm tp-btn-primary"
            :disabled="busy || !pkg.compatible"
            :title="pkg.compatible ? '' : pkg.reason"
            @click="emit('install', pkg)"
          >
            <div
              v-if="isBusy(pkg, 'install')"
              class="tp-spinner-sm"
              style="width: 0.75rem; height: 0.75rem"
            />
            <template v-else>Install</template>
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import { apiFetch } from '../composables/useApi.js'
import {
  PACKAGE_TYPE_ICONS as TYPE_ICONS,
  SERVER_RUNTIME_HINT,
  STATIC_FILTER_HINT
} from './packageIcons.js'

const TYPE_LABELS = { panel: 'Panel', module: 'Module', plugin: 'Plugin' }

const props = defineProps({
  busy: { type: Boolean, default: false },
  busyPackage: { type: String, default: null },
  busyAction: { type: String, default: null },
  // Bumped by the parent after an install/update/uninstall
  revision: { type: Number, default: 0 }
})

const emit = defineEmits(['install', 'update'])

const registries = ref([])
const packages = ref([])
const loading = ref(true)
const error = ref('')

const query = ref('')
const typeFilter = ref('')
const registryFilter = ref('')
const staticOnly = ref(false)

const loadedRegistries = computed(() => registries.value.filter((r) => r.ok))
const failedRegistries = computed(() => registries.value.filter((r) => !r.ok))

const filtered = computed(() => {
  const terms = query.value.trim().toLowerCase().split(/\s+/).filter(Boolean)

  return packages.value.filter((pkg) => {
    if (typeFilter.value && pkg.type !== typeFilter.value) return false
    if (registryFilter.value && pkg.registry.url !== registryFilter.value) return false
    if (staticOnly.value && pkg.runtime === 'server') return false
    if (!terms.length) return true

    const haystack = [pkg.name, pkg.title, pkg.description, pkg.author?.name, ...pkg.keywords]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()

    return terms.every((term) => haystack.includes(term))
  })
})

function isBusy(pkg, action) {
  return props.busy && props.busyPackage === pkg.name && props.busyAction === action
}

async function load(refresh = false) {
  loading.value = true
  error.value = ''

  try {
    const res = await apiFetch(`/api/packages/hub${refresh ? '?refresh=1' : ''}`)
    if (!res.ok) throw new Error(`Server returned ${res.status}`)
    const data = await res.json()
    registries.value = data.registries
    packages.value = data.packages
  } catch (err) {
    error.value = `Could not load the registries: ${err.message}`
  } finally {
    loading.value = false
  }
}

watch(() => props.revision, () => load())

onMounted(() => load())
</script>
