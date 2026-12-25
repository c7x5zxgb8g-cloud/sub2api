<template>
  <AppLayout>
    <div class="min-w-0 space-y-5">
      <SmartOpsPageHeader :title="t('channelConfig.title')" :description="t('channelConfig.description')">
        <template #badges>
          <NewFeatureBadge :notice-id="NEW_FEATURE_NOTICES.channelConfig" :user-id="auth.user?.id" />
        </template>
        <template #actions>
          <RouterLink
            class="btn btn-primary inline-flex items-center gap-2 whitespace-nowrap"
            data-testid="open-channel-pricing-workbench-link"
            :to="workbenchLink"
          >
            <Icon name="dollar" size="sm" />
            <span>{{ t('channelConfig.openWorkbench') }}</span>
          </RouterLink>
        </template>
      </SmartOpsPageHeader>

      <div class="rounded-xl border border-blue-200 bg-blue-50/80 px-4 py-3 text-sm text-blue-900 dark:border-blue-800/60 dark:bg-blue-950/30 dark:text-blue-200">
        {{ t('channelConfig.purposeHint') }}
      </div>

      <form class="card flex flex-wrap items-end gap-3 p-4" @submit.prevent="selectChannel(channelDraft)">
        <label class="min-w-[260px] flex-1 text-sm font-medium text-gray-700 dark:text-gray-200">
          {{ t('channelConfig.currentChannel') }}
          <select
            v-model.number="channelDraft"
            class="input mt-1 block w-full"
            data-testid="channel-scope-select"
          >
            <option v-for="opt in channelOptions" :key="opt.value" :value="opt.value">
              {{ opt.label }}
            </option>
          </select>
        </label>
        <button class="btn btn-secondary">{{ t('profitOps.apply') }}</button>
        <button type="button" class="btn btn-secondary" @click="selectChannel(0)">{{ t('profitOps.overview') }}</button>
        <span v-if="scope.account_id" class="text-sm text-gray-600 dark:text-gray-300">{{ t('profitOps.account') }} #{{ scope.account_id }}</span>
      </form>

      <p v-if="stale" role="status" class="rounded-lg bg-amber-50 p-3 text-sm text-amber-800 dark:bg-amber-950 dark:text-amber-200">{{ t('channelConfig.stale') }}</p>
      <UpstreamPools :user-id="auth.user?.id" />

      <div class="grid min-w-0 gap-5" data-testid="channel-config-panels">
        <section aria-labelledby="profit-heading" data-testid="config-panel-profit" class="card min-w-0 p-4">
          <ProfitAnalytics embedded heading-id="profit-heading" :scope="scope" @scope="acceptScope" @refreshed="stale = false" />
        </section>
        <section ref="channelPanel" aria-labelledby="channel-heading" class="card min-w-0 scroll-mt-4 space-y-4 p-4" data-testid="config-panel-channels">
          <h2 id="channel-heading" class="text-lg font-semibold">{{ t('channelConfig.channels') }}</h2>
          <AccountOpsView embedded :channel-id="scope.channel_id" :account-id="scope.account_id" />

          <details
            data-testid="channel-directory"
            class="group overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition-colors dark:border-dark-700 dark:bg-dark-900"
            @toggle="directoryOpen = ($event.target as HTMLDetailsElement).open"
          >
            <summary class="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-gray-50 dark:hover:bg-dark-800/70">
              <div class="min-w-0">
                <div class="font-semibold text-gray-900 dark:text-white">{{ t('channelConfig.directory') }}</div>
                <p class="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{{ t('channelConfig.directoryHint') }}</p>
              </div>
              <Icon
                name="chevronDown"
                size="sm"
                class="shrink-0 text-gray-400 transition-transform duration-200 group-open:rotate-180 dark:text-gray-500"
              />
            </summary>
            <div v-if="directoryOpen" class="space-y-4 border-t border-gray-100 p-4 dark:border-dark-700">
              <p class="text-sm text-gray-500 dark:text-gray-400">{{ t('channelConfig.identityHelp') }}</p>
              <UpstreamChannelManager expanded @changed="changed" @selected="selectChannel($event.id)" />
              <RouterLink class="btn btn-secondary inline-block" :to="workbenchLink">{{ t('channelConfig.openWorkbench') }}</RouterLink>
            </div>
          </details>

          <details
            class="group overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition-colors dark:border-dark-700 dark:bg-dark-900"
            @toggle="walletOpen = ($event.target as HTMLDetailsElement).open"
          >
            <summary class="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-gray-50 dark:hover:bg-dark-800/70">
              <div class="min-w-0">
                <div class="font-semibold text-gray-900 dark:text-white">{{ t('channelConfig.connections') }}</div>
                <p class="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{{ t('channelConfig.connectionsHint') }}</p>
              </div>
              <Icon
                name="chevronDown"
                size="sm"
                class="shrink-0 text-gray-400 transition-transform duration-200 group-open:rotate-180 dark:text-gray-500"
              />
            </summary>
            <div v-if="walletOpen" class="space-y-5 border-t border-gray-100 p-4 dark:border-dark-700">
              <MatureProvidersPanel passive @changed="changed" />
              <ProfitProviders @changed="changed" />
            </div>
          </details>

          <details
            class="group overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm transition-colors dark:border-dark-700 dark:bg-dark-900"
            @toggle="analyticsOpen = ($event.target as HTMLDetailsElement).open"
          >
            <summary class="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-gray-50 dark:hover:bg-dark-800/70">
              <div class="min-w-0">
                <div class="font-semibold text-gray-900 dark:text-white">{{ t('channelConfig.observations') }}</div>
                <p class="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{{ t('channelConfig.observationsHint') }}</p>
              </div>
              <Icon
                name="chevronDown"
                size="sm"
                class="shrink-0 text-gray-400 transition-transform duration-200 group-open:rotate-180 dark:text-gray-500"
              />
            </summary>
            <div v-if="analyticsOpen" class="border-t border-gray-100 p-4 dark:border-dark-700">
              <UpstreamAnalytics embedded />
            </div>
          </details>
        </section>
      </div>
    </div>
  </AppLayout>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import UpstreamPools from '@/components/admin/operations/UpstreamPools.vue'
import AppLayout from '@/components/layout/AppLayout.vue'
import SmartOpsPageHeader from '@/components/admin/operations/SmartOpsPageHeader.vue'
import NewFeatureBadge from '@/components/common/NewFeatureBadge.vue'
import Icon from '@/components/icons/Icon.vue'
import { NEW_FEATURE_NOTICES } from '@/constants/newFeatureNotices'
import { useAuthStore } from '@/stores/auth'
import { adminAPI } from '@/api/admin'
import type { OperationsQuery } from '@/api/admin/profitOperations'
import { profitScopeFromQuery } from './channelConfigScope'

const UpstreamChannelManager = defineAsyncComponent(() => import('@/components/admin/operations/UpstreamChannelManager.vue').then(module => module.default))
const ProfitProviders = defineAsyncComponent(() => import('@/components/admin/operations/ProfitProviders.vue').then(module => module.default))
const MatureProvidersPanel = defineAsyncComponent(() => import('@/components/admin/operations/MatureProvidersPanel.vue').then(module => module.default))
const UpstreamAnalytics = defineAsyncComponent(() => import('@/components/admin/operations/UpstreamAnalytics.vue').then(module => module.default))
const ProfitAnalytics = defineAsyncComponent(() => import('@/components/admin/operations/ProfitAnalytics.vue').then(module => module.default))
const AccountOpsView = defineAsyncComponent(() => import('./AccountOpsView.vue').then(module => module.default))

const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()

const channelPanel = ref<HTMLElement | null>(null)
const directoryOpen = ref(false)
const walletOpen = ref(false)
const analyticsOpen = ref(false)
const stale = ref(false)
const channelItems = ref<Array<{ id: number; name: string }>>([])

function locatePanel(panel: unknown) {
  if (panel === 'channels' || panel === 'accounts') {
    void nextTick(() => channelPanel.value?.scrollIntoView?.({ block: 'start' }))
  }
}

async function loadChannelOptions() {
  try {
    const res = await adminAPI.channels.list(1, 200)
    const items = Array.isArray(res?.items) ? res.items : []
    channelItems.value = items
      .filter(ch => typeof ch?.id === 'number' && ch.id > 0)
      .map(ch => ({ id: ch.id, name: ch.name || `#${ch.id}` }))
  } catch {
    channelItems.value = []
  }
}

onMounted(() => {
  locatePanel(route.query.panel)
  void loadChannelOptions()
})
watch(() => route.query.panel, locatePanel)

const scope = ref<Partial<OperationsQuery>>(profitScopeFromQuery(route.query))
const channelDraft = ref(scope.value.channel_id || 0)

const channelOptions = computed(() => {
  const options: Array<{ value: number; label: string }> = [
    { value: 0, label: t('channelConfig.allChannelsOption') },
    ...channelItems.value.map(ch => ({ value: ch.id, label: `#${ch.id} · ${ch.name}` })),
  ]
  const currentIds = new Set<number>()
  if (scope.value.channel_id && scope.value.channel_id > 0) currentIds.add(scope.value.channel_id)
  if (channelDraft.value > 0) currentIds.add(channelDraft.value)
  for (const id of currentIds) {
    if (!options.some(opt => opt.value === id)) {
      options.push({ value: id, label: `#${id}` })
    }
  }
  return options
})

const workbenchLink = computed(() => {
  const selectedId = scope.value.channel_id || 0
  if (selectedId > 0) {
    return { path: '/admin/channels/pricing', query: { workbench: String(selectedId) } }
  }
  return '/admin/channels/pricing'
})

function selectChannel(id: number) {
  if (!Number.isSafeInteger(id) || id < 0) return
  channelDraft.value = id
  acceptScope({ ...scope.value, channel_id: id, upstream: '', account_id: 0, dimension: id ? 'account' : 'upstream', page: 1 })
}

function acceptScope(value: Partial<OperationsQuery>) {
  if (JSON.stringify(scope.value) !== JSON.stringify(value)) scope.value = { ...value }
  channelDraft.value = value.channel_id || 0
  void router.replace({ query: { ...route.query, ...Object.fromEntries(Object.entries(value).map(([key, v]) => [key, String(v)])) }, hash: route.hash })
}

function changed() {
  stale.value = true
}

watch(() => route.query, query => {
  const next = profitScopeFromQuery(query)
  if (JSON.stringify(next) !== JSON.stringify(scope.value)) {
    scope.value = next
    channelDraft.value = next.channel_id || 0
  }
})
</script>
