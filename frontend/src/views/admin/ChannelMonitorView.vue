<template>
  <AppLayout>
    <div class="w-full min-w-0 space-y-6 pb-8">
      <header
        class="page-header mb-0 rounded-3xl bg-white p-5 shadow-sm ring-1 ring-gray-900/5 dark:bg-dark-800 dark:ring-dark-700 sm:p-6"
      >
        <h1 class="page-title flex items-center gap-2 text-xl font-black text-gray-900 dark:text-white">
          <span class="inline-flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-500 dark:bg-blue-900/30 dark:text-blue-400">
            <Icon name="chart" size="sm" />
          </span>
          {{ t('admin.channelMonitor.title') }}
        </h1>
        <p class="page-description mt-1.5 text-xs text-gray-500 dark:text-gray-400">
          {{ t(`channelMonitorV3.admin.description.${siteMode}`) }}
        </p>
        <div class="mt-4 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl bg-gray-50 px-4 py-3 dark:bg-dark-900/50" data-testid="monitor-mode-switch">
          <span class="text-sm font-medium text-gray-700 dark:text-gray-200">{{ t('channelMonitorV3.admin.siteMode') }}</span>
          <div class="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 dark:border-dark-600 dark:bg-dark-800" role="radiogroup" :aria-label="t('channelMonitorV3.admin.siteMode')">
            <button
              v-for="mode in modes"
              :key="mode"
              type="button"
              role="radio"
              :aria-checked="siteMode === mode"
              class="rounded-md px-3 py-1 text-xs font-medium transition disabled:cursor-not-allowed"
              :class="siteMode === mode ? 'bg-primary-600 text-white shadow-sm' : 'text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white'"
              :disabled="switchingMode || siteMode === 'off'"
              :data-testid="`monitor-mode-${mode}`"
              @click="pendingMode = mode"
            >
              {{ t(`channelMonitorV3.modes.${mode}`) }}
            </button>
          </div>
          <span class="text-xs text-gray-500 dark:text-gray-400">
            {{ siteMode === 'off' ? t('channelMonitorV3.admin.siteModeOff') : t('channelMonitorV3.admin.siteModeHint') }}
            <router-link v-if="siteMode === 'off'" to="/admin/settings" class="ml-1 text-primary-600 hover:underline dark:text-primary-400">{{ t('admin.settings.tabs.features') }}</router-link>
          </span>
        </div>
        <div class="mt-4 border-t border-gray-100 pt-4 dark:border-dark-700">
          <div
            class="tabs inline-flex w-full max-w-2xl flex-wrap sm:w-auto"
            role="tablist"
            :aria-label="t('channelMonitorV2.admin.tabAria')"
          >
            <button
              type="button"
              role="tab"
              class="tab flex-1 sm:flex-none"
              :class="adminMonitorTab === 'v3' ? 'tab-active' : ''"
              :aria-selected="adminMonitorTab === 'v3'"
              data-testid="monitor-tab-v3"
              @click="adminMonitorTab = 'v3'"
            >
              {{ t('channelMonitorV3.admin.tab') }}
            </button>
            <button
              type="button"
              role="tab"
              class="tab flex-1 sm:flex-none"
              :class="adminMonitorTab === 'v2' ? 'tab-active' : ''"
              :aria-selected="adminMonitorTab === 'v2'"
              @click="adminMonitorTab = 'v2'"
            >
              {{ t('channelMonitorV2.admin.tabV2') }}
            </button>
            <button
              type="button"
              role="tab"
              class="tab flex-1 sm:flex-none"
              :class="adminMonitorTab === 'legacy' ? 'tab-active' : ''"
              :aria-selected="adminMonitorTab === 'legacy'"
              @click="adminMonitorTab = 'legacy'"
            >
              {{ isV1Mode ? t('channelMonitorV2.admin.tabV1Active') : t('channelMonitorV2.admin.tabV1History') }}
            </button>
          </div>
        </div>
      </header>

      <!-- Live Channels & Team Pools Overview Card -->
      <section
        class="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-gray-900/5 dark:bg-dark-800 dark:ring-dark-700 sm:p-6 space-y-4"
        data-testid="channels-live-health-overview"
      >
        <div class="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 class="text-base font-bold text-gray-900 dark:text-white">
              {{ t('admin.channels.health.overviewTitle') }}
            </h2>
            <p class="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {{ t('admin.channels.health.overviewDesc') }}
            </p>
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-gray-200 bg-gray-50 px-2.5 py-1.5 text-xs text-gray-700 dark:border-dark-600 dark:bg-dark-900 dark:text-gray-300">
              <input
                v-model="syncEnableV3Mode"
                type="checkbox"
                class="h-3.5 w-3.5 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
              />
              <span>{{ t('admin.channels.health.syncV3EnableMode') }}</span>
            </label>
            <button
              type="button"
              class="btn btn-primary h-8 px-3 text-xs"
              :disabled="syncingV3"
              data-testid="sync-channels-v3-btn"
              @click="handleSyncChannelsToV3"
            >
              <Icon name="sync" size="xs" class="mr-1.5" :class="syncingV3 ? 'animate-spin' : ''" />
              {{ syncingV3 ? t('admin.channels.health.syncingV3') : t('admin.channels.health.syncV3Button') }}
            </button>
            <button
              type="button"
              class="btn btn-secondary h-8 px-3 text-xs"
              :disabled="healthLoading"
              @click="loadLiveHealth(true)"
            >
              <Icon name="refresh" size="xs" class="mr-1.5" :class="healthLoading ? 'animate-spin' : ''" />
              {{ t('common.refresh') }}
            </button>
          </div>
        </div>

        <!-- Summary Counters -->
        <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div class="rounded-2xl border border-emerald-200/70 bg-emerald-50/50 px-3.5 py-2.5 dark:border-emerald-800/40 dark:bg-emerald-950/20">
            <div class="text-xs text-emerald-700 dark:text-emerald-300">{{ t('admin.channels.health.summaryHealthy') }}</div>
            <div class="mt-0.5 text-xl font-bold tabular-nums text-emerald-800 dark:text-emerald-200">
              {{ liveHealth?.summary?.healthy ?? 0 }}
            </div>
          </div>
          <div class="rounded-2xl border border-amber-200/70 bg-amber-50/50 px-3.5 py-2.5 dark:border-amber-800/40 dark:bg-amber-950/20">
            <div class="text-xs text-amber-700 dark:text-amber-300">{{ t('admin.channels.health.summaryDegraded') }}</div>
            <div class="mt-0.5 text-xl font-bold tabular-nums text-amber-800 dark:text-amber-200">
              {{ liveHealth?.summary?.degraded ?? 0 }}
            </div>
          </div>
          <div class="rounded-2xl border border-red-200/70 bg-red-50/50 px-3.5 py-2.5 dark:border-red-800/40 dark:bg-red-950/20">
            <div class="text-xs text-red-700 dark:text-red-300">{{ t('admin.channels.health.summaryDown') }}</div>
            <div class="mt-0.5 text-xl font-bold tabular-nums text-red-800 dark:text-red-200">
              {{ (liveHealth?.summary?.down ?? 0) + (liveHealth?.summary?.unreachable ?? 0) }}
            </div>
          </div>
          <div class="rounded-2xl border border-gray-200 bg-gray-50/70 px-3.5 py-2.5 dark:border-dark-600 dark:bg-dark-900/50">
            <div class="text-xs text-gray-600 dark:text-gray-400">{{ t('admin.channels.health.summaryEmpty') }}</div>
            <div class="mt-0.5 text-xl font-bold tabular-nums text-gray-800 dark:text-gray-200">
              {{ liveHealth?.summary?.empty ?? 0 }}
            </div>
          </div>
        </div>

        <p
          v-if="liveHealth && liveHealth.vm2api_reachable === false"
          class="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200"
        >
          {{ t('admin.channels.health.poolServiceUnreachable') }}
        </p>

        <!-- Sorted Channel Health Pills -->
        <div v-if="sortedLiveChannels.length > 0" class="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
          <div
            v-for="item in sortedLiveChannels"
            :key="item.channel_id"
            class="flex flex-col justify-between gap-2 rounded-2xl border border-gray-200 bg-gray-50/50 p-3 dark:border-dark-700 dark:bg-dark-900/50"
          >
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex items-center gap-1.5">
                  <span class="truncate text-sm font-semibold text-gray-900 dark:text-white">
                    {{ item.channel_name }}
                  </span>
                  <span
                    class="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-medium"
                    :class="item.kind === 'team_exclusive'
                      ? 'bg-violet-50 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300'
                      : 'bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-300'"
                  >
                    {{ item.kind === 'team_exclusive' ? t('admin.channels.health.kindTeamShort') : t('admin.channels.health.kindPublicShort') }}
                  </span>
                </div>
              </div>
              <div class="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  class="rounded-lg border border-gray-200 bg-white px-2 py-1 text-[11px] font-medium text-gray-600 hover:border-primary-400 hover:text-primary-600 dark:border-dark-600 dark:bg-dark-800 dark:text-gray-300"
                  @click="openLiveProbe(item)"
                >
                  {{ t('admin.channels.health.probeButton') }}
                </button>
                <button
                  v-if="item.kind === 'team_exclusive' && item.team_id"
                  type="button"
                  class="rounded-lg bg-violet-50 px-2 py-1 text-[11px] font-medium text-violet-700 hover:bg-violet-100 dark:bg-violet-900/30 dark:text-violet-300"
                  @click="openLiveTeamDrawer(item)"
                >
                  {{ t('admin.channels.health.managePoolButton') }}
                </button>
              </div>
            </div>
            <ChannelHealthBadge :entry="item" compact />
          </div>
        </div>
      </section>

      <V3SettingsPanel v-if="adminMonitorTab === 'v3'" />
      <MonitorSettingsPanel v-else-if="adminMonitorTab === 'v2'" />

      <TablePageLayout v-else>
      <template #filters>
        <MonitorFiltersBar
          v-model:search="searchQuery"
          v-model:provider="providerFilter"
          v-model:enabled="enabledFilter"
          :loading="loading"
          @reload="reload"
          @create="openCreateDialog"
          @manage-templates="showTemplateManager = true"
          @search-input="handleSearch"
        />
      </template>

      <template #table>
        <DataTable :columns="columns" :data="monitors" :loading="loading">
          <template #cell-name="{ row, value }">
            <div class="flex items-center gap-1.5">
              <span class="font-medium text-gray-900 dark:text-white">{{ value }}</span>
              <HelpTooltip v-if="row.api_key_decrypt_failed" :content="t('admin.channelMonitor.apiKeyDecryptFailed')">
                <Icon name="exclamationTriangle" size="sm" class="text-red-500" />
              </HelpTooltip>
            </div>
          </template>

          <template #cell-provider="{ row }">
            <span class="inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium" :class="providerBadgeClass(row.provider)">
              {{ providerLabel(row.provider) }}
            </span>
            <!-- 三种检测模式并列展示，quota 系配额数据源与纯探活一眼可分 -->
            <span class="ml-1 inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium" :class="checkModeBadgeClass(row.check_mode)">
              {{ checkModeLabel(row.check_mode) }}
            </span>
          </template>

          <template #cell-primary_model="{ row }">
            <MonitorPrimaryModelCell :row="row" />
          </template>

          <template #cell-availability_7d="{ row }">
            <span class="text-sm text-gray-900 dark:text-gray-100">{{ formatAvailability(row) }}</span>
          </template>

          <template #cell-latency="{ row }">
            <span class="text-sm text-gray-900 dark:text-gray-100">{{ formatLatency(row.primary_latency_ms) }}</span>
          </template>

          <template #cell-enabled="{ row }">
            <Toggle :modelValue="row.enabled" @update:modelValue="toggleEnabled(row)" />
          </template>

          <template #cell-actions="{ row }">
            <MonitorActionsCell
              :row="row"
              :running="runningId === row.id"
              :duplicating="duplicatingIds.has(row.id)"
              @run="handleRunNow"
              @duplicate="handleDuplicate"
              @edit="openEditDialog"
              @delete="handleDelete"
            />
          </template>

          <template #empty>
            <EmptyState
              :title="t('admin.channelMonitor.noMonitorsYet')"
              :description="t('admin.channelMonitor.createFirstMonitor')"
              :action-text="t('admin.channelMonitor.createButton')"
              @action="openCreateDialog"
            />
          </template>
        </DataTable>
      </template>

      <template #pagination>
        <Pagination
          v-if="pagination.total > 0"
          :page="pagination.page"
          :total="pagination.total"
          :page-size="pagination.page_size"
          @update:page="onPageChange"
          @update:pageSize="onPageSizeChange"
        />
      </template>
      </TablePageLayout>
    </div>

    <MonitorFormDialog
      :show="showDialog"
      :monitor="editing"
      @close="closeDialog"
      @saved="reload"
    />

    <MonitorTemplateManagerDialog
      :show="showTemplateManager"
      @close="showTemplateManager = false"
      @updated="reload"
    />

    <MonitorRunResultDialog
      :show="showRunResult"
      :results="runResults"
      @close="showRunResult = false"
    />

    <ConfirmDialog
      :show="pendingMode !== null"
      :title="t('channelMonitorV3.admin.switchTitle')"
      :message="pendingMode ? t('channelMonitorV3.admin.switchConfirm', { mode: t(`channelMonitorV3.modes.${pendingMode}`), effect: t(`channelMonitorV3.admin.switchEffect.${pendingMode}`) }) : ''"
      :confirm-text="t('channelMonitorV3.admin.switchAction')"
      :cancel-text="t('common.cancel')"
      @confirm="applyMode"
      @cancel="pendingMode = null"
    />

    <ConfirmDialog
      :show="showDeleteDialog"
      :title="t('common.delete')"
      :message="deleteConfirmMessage"
      :confirm-text="t('common.delete')"
      :cancel-text="t('common.cancel')"
      :danger="true"
      @confirm="confirmDelete"
      @cancel="showDeleteDialog = false"
    />

    <ChannelProbeResultModal
      :show="showLiveProbeModal"
      :channel-id="liveProbeTarget?.channel_id ?? null"
      :channel-name="liveProbeTarget?.channel_name ?? ''"
      :kind="liveProbeTarget?.kind ?? 'public'"
      :initial-health="liveProbeTarget"
      @close="showLiveProbeModal = false"
      @probed="loadLiveHealth(true)"
    />

    <AdminTeamPoolDrawer
      :show="showLiveTeamDrawer"
      :team-id="liveDrawerTarget?.team_id ?? null"
      :team-name="liveDrawerTarget?.team_name || liveDrawerTarget?.channel_name || ''"
      :channel-id="liveDrawerTarget?.channel_id ?? null"
      @close="showLiveTeamDrawer = false"
      @updated="loadLiveHealth(true)"
    />
  </AppLayout>
</template>

<script setup lang="ts">
import { ref, reactive, computed, onMounted, onUnmounted, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useAppStore } from '@/stores/app'
import { extractApiErrorMessage } from '@/utils/apiError'
import { adminAPI } from '@/api/admin'
import type {
  ChannelMonitor,
  CheckResult,
  ListParams,
  Provider,
} from '@/api/admin/channelMonitor'
import type { Column } from '@/components/common/types'
import AppLayout from '@/components/layout/AppLayout.vue'
import TablePageLayout from '@/components/layout/TablePageLayout.vue'
import DataTable from '@/components/common/DataTable.vue'
import Pagination from '@/components/common/Pagination.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import HelpTooltip from '@/components/common/HelpTooltip.vue'
import Icon from '@/components/icons/Icon.vue'
import Toggle from '@/components/common/Toggle.vue'
import MonitorFiltersBar from '@/components/admin/monitor/MonitorFiltersBar.vue'
import MonitorFormDialog from '@/components/admin/monitor/MonitorFormDialog.vue'
import MonitorTemplateManagerDialog from '@/components/admin/monitor/MonitorTemplateManagerDialog.vue'
import MonitorRunResultDialog from '@/components/admin/monitor/MonitorRunResultDialog.vue'
import MonitorPrimaryModelCell from '@/components/admin/monitor/MonitorPrimaryModelCell.vue'
import MonitorActionsCell from '@/components/admin/monitor/MonitorActionsCell.vue'
import { getPersistedPageSize } from '@/composables/usePersistedPageSize'
import { useChannelMonitorFormat } from '@/composables/useChannelMonitorFormat'
import MonitorSettingsPanel from '@/features/channel-monitor-v2/MonitorSettingsPanel.vue'
import V3SettingsPanel from '@/features/channel-monitor-v3/V3SettingsPanel.vue'
import ChannelHealthBadge from '@/components/admin/channel/ChannelHealthBadge.vue'
import ChannelProbeResultModal from '@/components/admin/channel/ChannelProbeResultModal.vue'
import AdminTeamPoolDrawer from '@/components/admin/channel/AdminTeamPoolDrawer.vue'
import { sortChannelHealthEntries, sanitizeHealthText } from '@/components/admin/channel/channelHealthUtils'
import {
  getChannelsHealth,
  syncChannelsToMonitorV3,
  type AdminChannelsHealthResponse,
  type ChannelHealthEntry
} from '@/api/admin/channelHealth'
import { setMonitorMode } from '@/api/channelMonitorV3'
import { getChannelMonitorMode, isChannelMonitorV1Mode, type ChannelMonitorMode } from '@/utils/featureFlags'

const { t } = useI18n()
const appStore = useAppStore()
const isV1Mode = computed(() => isChannelMonitorV1Mode())
const modes: ChannelMonitorMode[] = ['v1', 'v2', 'v3']
const siteMode = computed(() => (appStore.cachedPublicSettings?.channel_monitor_enabled === false ? 'off' : getChannelMonitorMode()))
const tabForMode = (mode: ChannelMonitorMode) => (mode === 'v1' ? 'legacy' : mode)
const adminMonitorTab = ref<'v3' | 'v2' | 'legacy'>(tabForMode(getChannelMonitorMode()))
const pendingMode = ref<ChannelMonitorMode | null>(null)
const switchingMode = ref(false)

// Live Channel & Team Pool Health Overview
const liveHealth = ref<AdminChannelsHealthResponse | null>(null)
const healthLoading = ref(false)
const syncEnableV3Mode = ref(false)
const syncingV3 = ref(false)
const showLiveProbeModal = ref(false)
const liveProbeTarget = ref<ChannelHealthEntry | null>(null)
const showLiveTeamDrawer = ref(false)
const liveDrawerTarget = ref<ChannelHealthEntry | null>(null)

const sortedLiveChannels = computed(() => {
  const map = liveHealth.value?.channels
  if (!map) return []
  return sortChannelHealthEntries(Object.values(map))
})

async function loadLiveHealth(refresh = false) {
  healthLoading.value = true
  try {
    const res = await getChannelsHealth(refresh)
    if (res && typeof res === 'object' && 'channels' in res) {
      liveHealth.value = res
    }
  } catch {
    // Graceful degradation when health endpoint or pool service is unavailable
  } finally {
    healthLoading.value = false
  }
}

function openLiveProbe(item: ChannelHealthEntry) {
  liveProbeTarget.value = item
  showLiveProbeModal.value = true
}

function openLiveTeamDrawer(item: ChannelHealthEntry) {
  if (!item.team_id) return
  liveDrawerTarget.value = item
  showLiveTeamDrawer.value = true
}

async function handleSyncChannelsToV3() {
  if (syncingV3.value) return
  syncingV3.value = true
  try {
    const res = await syncChannelsToMonitorV3({
      enable_v3_mode: syncEnableV3Mode.value,
      enable_idle_probe: false
    })
    if (syncEnableV3Mode.value) {
      await appStore.fetchPublicSettings(true)
      adminMonitorTab.value = 'v3'
    }
    appStore.showSuccess(
      t('admin.channels.health.syncV3Success', {
        categories: res.categories_created ?? 0,
        created: res.components_created ?? 0,
        existing: res.components_existing ?? 0
      })
    )
  } catch (err: unknown) {
    appStore.showError(
      sanitizeHealthText(extractApiErrorMessage(err, t('admin.channels.health.syncV3Error')))
    )
  } finally {
    syncingV3.value = false
  }
}

async function applyMode() {
  const mode = pendingMode.value
  pendingMode.value = null
  if (!mode || mode === siteMode.value) return
  switchingMode.value = true
  try {
    await setMonitorMode(mode)
    // Sidebar, the user page and the runners all follow the public settings.
    await appStore.fetchPublicSettings(true)
    adminMonitorTab.value = tabForMode(mode)
    appStore.showSuccess(t('channelMonitorV3.admin.switched', { mode: t(`channelMonitorV3.modes.${mode}`) }))
  } catch (err: unknown) {
    appStore.showError(extractApiErrorMessage(err, t('channelMonitorV3.admin.switchFailed')))
  } finally {
    switchingMode.value = false
  }
}
const {
  providerLabel,
  providerBadgeClass,
  checkModeLabel,
  checkModeBadgeClass,
  formatLatency,
  formatAvailability,
} = useChannelMonitorFormat()

const monitors = ref<ChannelMonitor[]>([])
const loading = ref(false)
const runningId = ref<number | null>(null)
const searchQuery = ref('')
const providerFilter = ref<Provider | ''>('')
const enabledFilter = ref<'' | 'true' | 'false'>('')
const pagination = reactive({ page: 1, page_size: getPersistedPageSize(), total: 0 })

const showDialog = ref(false)
const showTemplateManager = ref(false)
const editing = ref<ChannelMonitor | null>(null)
const showDeleteDialog = ref(false)
const deleting = ref<ChannelMonitor | null>(null)
const showRunResult = ref(false)
const runResults = ref<CheckResult[]>([])
const duplicatingIds = reactive(new Set<number>())

let abortController: AbortController | null = null
let searchTimeout: ReturnType<typeof setTimeout> | null = null

const columns = computed<Column[]>(() => [
  { key: 'name', label: t('admin.channelMonitor.columns.name'), sortable: false },
  { key: 'provider', label: t('admin.channelMonitor.columns.provider'), sortable: false },
  { key: 'primary_model', label: t('admin.channelMonitor.columns.primaryModel'), sortable: false },
  { key: 'availability_7d', label: t('admin.channelMonitor.columns.availability7d'), sortable: false },
  { key: 'latency', label: t('admin.channelMonitor.columns.latency'), sortable: false },
  { key: 'enabled', label: t('admin.channelMonitor.columns.enabled'), sortable: false },
  { key: 'actions', label: t('admin.channelMonitor.columns.actions'), sortable: false },
])

const deleteConfirmMessage = computed(() => {
  const name = deleting.value?.name || ''
  return t('admin.channelMonitor.deleteConfirm', { name })
})

async function reload() {
  if (abortController) abortController.abort()
  const ctrl = new AbortController()
  abortController = ctrl
  loading.value = true
  try {
    const params: ListParams = {
      page: pagination.page,
      page_size: pagination.page_size,
    }
    if (providerFilter.value) params.provider = providerFilter.value
    if (enabledFilter.value === 'true') params.enabled = true
    if (enabledFilter.value === 'false') params.enabled = false
    if (searchQuery.value.trim()) params.search = searchQuery.value.trim()

    const res = await adminAPI.channelMonitor.list(params, { signal: ctrl.signal })
    if (ctrl.signal.aborted || abortController !== ctrl) return
    monitors.value = res.items || []
    pagination.total = res.total
  } catch (err: unknown) {
    const e = err as { name?: string; code?: string }
    if (e?.name === 'AbortError' || e?.code === 'ERR_CANCELED') return
    appStore.showError(extractApiErrorMessage(err, t('admin.channelMonitor.loadError')))
  } finally {
    if (abortController === ctrl) {
      loading.value = false
      abortController = null
    }
  }
}

function handleSearch() {
  if (searchTimeout) clearTimeout(searchTimeout)
  searchTimeout = setTimeout(() => {
    pagination.page = 1
    reload()
  }, 300)
}

function onPageChange(page: number) {
  pagination.page = page
  reload()
}

function onPageSizeChange(size: number) {
  pagination.page_size = size
  pagination.page = 1
  reload()
}

function openCreateDialog() {
  editing.value = null
  showDialog.value = true
}

function openEditDialog(row: ChannelMonitor) {
  editing.value = row
  showDialog.value = true
}

function closeDialog() {
  showDialog.value = false
  editing.value = null
}

async function toggleEnabled(row: ChannelMonitor) {
  const next = !row.enabled
  try {
    await adminAPI.channelMonitor.update(row.id, { enabled: next })
    row.enabled = next
  } catch (err: unknown) {
    appStore.showError(extractApiErrorMessage(err, t('common.error')))
  }
}

async function handleRunNow(row: ChannelMonitor) {
  if (!isV1Mode.value) {
    appStore.showError(t('admin.channelMonitor.runFailed'))
    return
  }
  if (runningId.value != null) return
  runningId.value = row.id
  try {
    const res = await adminAPI.channelMonitor.runNow(row.id)
    runResults.value = res.results || []
    showRunResult.value = true
    appStore.showSuccess(t('admin.channelMonitor.runSuccess'))
    // Refresh row to get latest status from backend
    void reload()
  } catch (err: unknown) {
    appStore.showError(extractApiErrorMessage(err, t('admin.channelMonitor.runFailed')))
  } finally {
    runningId.value = null
  }
}

async function handleDuplicate(row: ChannelMonitor) {
  if (row.api_key_decrypt_failed) {
    appStore.showError(t('admin.channelMonitor.duplicateKeyUnavailable'))
    return
  }
  if (duplicatingIds.has(row.id)) return

  duplicatingIds.add(row.id)
  try {
    const duplicate = await adminAPI.channelMonitor.duplicate(row.id)
    appStore.showSuccess(t('admin.channelMonitor.duplicateSuccess', { name: duplicate.name }))
    await reload()
  } catch (err: unknown) {
    appStore.showError(extractApiErrorMessage(err, t('admin.channelMonitor.duplicateFailed')))
  } finally {
    duplicatingIds.delete(row.id)
  }
}

function handleDelete(row: ChannelMonitor) {
  deleting.value = row
  showDeleteDialog.value = true
}

async function confirmDelete() {
  if (!deleting.value) return
  try {
    await adminAPI.channelMonitor.del(deleting.value.id)
    appStore.showSuccess(t('admin.channelMonitor.deleteSuccess'))
    showDeleteDialog.value = false
    deleting.value = null
    reload()
  } catch (err: unknown) {
    appStore.showError(extractApiErrorMessage(err, t('common.error')))
  }
}

watch(adminMonitorTab, (tab) => {
  if (tab === 'legacy' && monitors.value.length === 0) void reload()
})
onMounted(() => {
  if (adminMonitorTab.value === 'legacy') void reload()
  void loadLiveHealth(false)
})
onUnmounted(() => {
  if (searchTimeout) clearTimeout(searchTimeout)
  abortController?.abort()
})
</script>
