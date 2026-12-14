<template>
  <div>
    <span class="text-1xl">
      {{ rankLabel(store.taxon.rank, i18n) || $t('otus.combination') }}
    </span>
    <TaxaPageOutlet region="taxa_page:header:rank:after" />
    <div class="flex items-center flex-wrap gap-x-2">
      <h1 class="text-xl text-base-content">
        <span>
          <span
            :title="store.taxon.short_status"
            v-html="store.taxon.full_name_tag"
          />

          <IconWarning
            v-if="!store.taxon.is_valid"
            class="ml-1 text-danger w-4 h-4 inline"
          />

          <span
            v-if="store.taxon.descorator_status.length"
            class="text-base-soft text-base"
          >
            ({{ store.taxon.descorator_status.join('; ') }})
          </span>
        </span>
      </h1>
      <TaxaPageOutlet region="taxa_page:header:taxonname:after" />
    </div>
    <span class="text-1xl">
      <CommonNames />
    </span>
    <div
      v-if="!store.taxon.is_valid && store.taxon.valid_name"
      class="text-sm"
    >
      <Translation
        keypath="otus.invalid_name_notice"
        tag="i"
      >
        <template #name>
          <RouterLink
            v-if="store.taxon.valid_name.otu_id"
            :to="{
              name: 'otus-id',
              params: { id: store.taxon.valid_name.otu_id }
            }"
          >
            {{ store.taxon.valid_name.valid_full_name }}
          </RouterLink>
          <template v-else>
            {{ store.taxon.valid_name.valid_full_name }}
          </template>
        </template>
      </Translation>
    </div>
    <TaxaPageOutlet region="taxa_page:header:taxoninfo:end" />
  </div>
</template>

<script setup>
import { useI18n, Translation } from 'vue-i18n'
import { useOtuStore } from '../store/store'
import { rankLabel } from '@/i18n/vocabulary'
import CommonNames from './CommonNames.vue'
import TaxaPageOutlet from './TaxaPageOutlet.vue'

const store = useOtuStore()
const i18n = useI18n()
</script>
