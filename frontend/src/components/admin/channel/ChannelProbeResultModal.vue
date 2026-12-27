<template>
  <BaseDialog
    :show="show"
    :title="t('admin.channels.health.probeModalTitle', { name: channelName || `#${channelId}` })"
    width="wide"
    :close-on-escape="!probing"
    :show-close-button="!probing"
    @close="handleClose"
  >
    <div class="space-y-4">
      <!-- Probe Options Bar -->
      <div class="rounded-xl border border-gray-200 bg-gray-50/80 p-3.5 dark:border-dark-700 dark:bg-dark-800/70">
        <div class="flex flex-wrap items-end gap-3">
          <label class="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-gray-700 dark:text-gray-200">
            <input
              v-model="includeE2E"
              type="checkbox"
              :disabled="probing"
              class="h-4 w-4 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
            />
            <span>{{ t('admin.channels.health.includeE2E') }}</span>
          </label>

          <div v-if="kind === 'team_exclusive'" class="flex items-center gap-1.5">
            <span class="text-xs text-gray-500 dark:text-gray-400">{{ t('admin.channels.health.probePlatform') }}</span>
            <select v-model="platform" class="input h-8 w-auto py-0 pl-2 pr-7 text-xs" :disabled="probing">
              <option value="all">{{ t('admin.channels.health.platformAll') }}</option>
              <option value="anthropic">Claude</option>
              <option value="openai">Codex</option>
              <option value="gemini">Gemini</option>
            </select>
          </div>

          <div v-if="includeE2E" class="flex-1 min-w-[180px]">
            <input
              v-model.trim="model"
              type="text"
              class="input h-8 text-xs"
              :disabled="probing"
              :placeholder="t('admin.channels.health.probeModelPlaceholder')"
            />
          </div>

          <button
            type="button"
            class="btn btn-primary ml-auto h-8 px-3 text-xs"
            :disabled="probing || !channelId"
            @click="runProbe"
          >
            <Icon name="refresh" size="xs" class="mr-1.5" :class="probing ? 'animate-spin' : ''" />
            {{ probing ? t('admin.channels.health.probing') : t('admin.channels.health.runProbeNow') }}
          </button>
        </div>
        <p class="mt-2 text-[11px] text-gray-500 dark:text-gray-400">
          {{ t('admin.channels.health.probeHint') }}
        </p>
      </div>

      <p
        v-if="errorMsg"
        role="alert"
        class="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-900/20 dark:text-red-300"
      >
        {{ errorMsg }}
      </p>

      <!-- Result Overview -->
      <div v-if="result" class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-gray-200 px-3.5 py-2.5 dark:border-dark-700">
          <div class="flex items-center gap-2">
            <span
              class="inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold"
              :class="resultMeta.badgeClass"
            >
              <span class="h-1.5 w-1.5 rounded-full" :class="resultMeta.dotClass" />
              {{ resultMeta.label }}
            </span>
            <span class="text-xs text-gray-500 dark:text-gray-400">
              {{ result.kind === 'team_exclusive' ? t('admin.channels.health.kindTeam') : t('admin.channels.health.kindPublic') }}
            </span>
          </div>
          <span class="text-xs tabular-nums text-gray-400 dark:text-gray-500">
            {{ result.probed_at }}
          </span>
        </div>

        <!-- Issues -->
        <div
          v-if="sanitizedIssues.length > 0"
          class="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <div class="font-semibold mb-1">{{ t('admin.channels.health.issuesTitle') }}</div>
          <ul class="list-disc pl-4 space-y-0.5">
            <li v-for="(issue, idx) in sanitizedIssues" :key="idx">{{ issue }}</li>
          </ul>
        </div>

        <!-- Control Plane Results (Slots / Proxies) -->
        <div
          v-if="slotResults.length > 0 || proxyResults.length > 0"
          class="space-y-3"
        >
          <div v-if="slotResults.length > 0" class="space-y-1.5">
            <h4 class="text-xs font-semibold text-gray-700 dark:text-gray-200">
              {{ t('admin.channels.health.controlPlaneSlots', { count: slotResults.length }) }}
            </h4>
            <div class="overflow-x-auto rounded-lg border border-gray-200 dark:border-dark-700">
              <table class="min-w-full divide-y divide-gray-200 text-xs dark:divide-dark-700">
                <thead class="bg-gray-50 dark:bg-dark-800">
                  <tr>
                    <th class="px-3 py-2 text-left font-medium text-gray-500">{{ t('admin.channels.health.colSlot') }}</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500">{{ t('admin.channels.health.colPlatform') }}</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500">{{ t('admin.channels.health.colStatus') }}</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500">{{ t('admin.channels.health.colMessage') }}</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-100 bg-white dark:divide-dark-700 dark:bg-dark-900">
                  <tr v-for="s in slotResults" :key="s.vm_id">
                    <td class="px-3 py-2 font-mono text-gray-800 dark:text-gray-200">{{ s.name || s.vm_id }}</td>
                    <td class="px-3 py-2 text-gray-600 dark:text-gray-300">{{ formatPlatformDisplayName(s.platform) }}</td>
                    <td class="px-3 py-2">
                      <span
                        class="inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium"
                        :class="s.ok ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300'"
                      >
                        {{ s.ok ? t('admin.channels.health.probeOk') : t('admin.channels.health.probeFailed') }}
                      </span>
                    </td>
                    <td class="px-3 py-2 text-gray-500 dark:text-gray-400">
                      {{ sanitizeHealthText(s.error) || '—' }}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div v-if="proxyResults.length > 0" class="space-y-1.5">
            <h4 class="text-xs font-semibold text-gray-700 dark:text-gray-200">
              {{ t('admin.channels.health.controlPlaneProxies', { count: proxyResults.length }) }}
            </h4>
            <div class="flex flex-wrap gap-2">
              <span
                v-for="p in proxyResults"
                :key="p.proxy_id"
                class="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs"
                :class="p.ok
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-300'
                  : 'border-red-200 bg-red-50/70 text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300'"
                :title="sanitizeHealthText(p.error)"
              >
                <span class="font-mono">{{ p.proxy_id }}</span>
                <span>{{ p.ok ? t('admin.channels.health.probeOk') : sanitizeHealthText(p.error) || t('admin.channels.health.probeFailed') }}</span>
              </span>
            </div>
          </div>
        </div>

        <!-- E2E Model Probe Results -->
        <div v-if="e2eResults.length > 0" class="space-y-1.5">
          <h4 class="text-xs font-semibold text-gray-700 dark:text-gray-200">
            {{ t('admin.channels.health.e2eResultsTitle', { count: e2eResults.length }) }}
          </h4>
          <div class="overflow-x-auto rounded-lg border border-gray-200 dark:border-dark-700">
            <table class="min-w-full divide-y divide-gray-200 text-xs dark:divide-dark-700">
              <thead class="bg-gray-50 dark:bg-dark-800">
                <tr>
                  <th class="px-3 py-2 text-left font-medium text-gray-500">{{ t('admin.channels.health.colGroup') }}</th>
                  <th class="px-3 py-2 text-left font-medium text-gray-500">{{ t('admin.channels.health.colPlatform') }}</th>
                  <th class="px-3 py-2 text-left font-medium text-gray-500">{{ t('admin.channels.health.colModel') }}</th>
                  <th class="px-3 py-2 text-left font-medium text-gray-500">{{ t('admin.channels.health.colStatus') }}</th>
                  <th class="px-3 py-2 text-right font-medium text-gray-500">{{ t('admin.channels.health.colLatency') }}</th>
                  <th class="px-3 py-2 text-left font-medium text-gray-500">{{ t('admin.channels.health.colMessage') }}</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-100 bg-white dark:divide-dark-700 dark:bg-dark-900">
                <tr v-for="(item, idx) in e2eResults" :key="`${item.group_id}-${idx}`">
                  <td class="px-3 py-2 font-medium text-gray-800 dark:text-gray-200">{{ item.group_name || `#${item.group_id}` }}</td>
                  <td class="px-3 py-2 text-gray-600 dark:text-gray-300">{{ formatPlatformDisplayName(item.platform) }}</td>
                  <td class="px-3 py-2 font-mono text-gray-700 dark:text-gray-300">{{ item.model || '—' }}</td>
                  <td class="px-3 py-2">
                    <span
                      class="inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium"
                      :class="e2eStatusClass(item.status)"
                    >
                      {{ e2eStatusLabel(item.status) }}
                    </span>
                  </td>
                  <td class="px-3 py-2 text-right font-mono tabular-nums text-gray-600 dark:text-gray-300">
                    {{ typeof item.latency_ms === 'number' && item.latency_ms > 0 ? `${item.latency_ms}ms` : '—' }}
                  </td>
                  <td class="px-3 py-2 text-gray-500 dark:text-gray-400">
                    {{ sanitizeHealthText(item.message) || '—' }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <!-- Previous Cached E2E Snapshot (before clicking run) -->
      <div
        v-else-if="initialHealth?.last_e2e_probe?.results?.length"
        class="space-y-1.5"
      >
        <div class="flex items-center justify-between text-xs text-gray-500 dark:text-gray-400">
          <span>{{ t('admin.channels.health.lastCachedProbe') }}</span>
          <span class="tabular-nums">{{ initialHealth.last_e2e_probe.probed_at }}</span>
        </div>
        <div class="overflow-x-auto rounded-lg border border-gray-200 dark:border-dark-700">
          <table class="min-w-full divide-y divide-gray-200 text-xs dark:divide-dark-700">
            <tbody class="divide-y divide-gray-100 bg-white dark:divide-dark-700 dark:bg-dark-900">
              <tr v-for="(item, idx) in initialHealth.last_e2e_probe.results" :key="idx">
                <td class="px-3 py-2 font-medium text-gray-800 dark:text-gray-200">{{ item.group_name || `#${item.group_id}` }}</td>
                <td class="px-3 py-2 font-mono text-gray-600 dark:text-gray-300">{{ item.model || '—' }}</td>
                <td class="px-3 py-2">
                  <span class="inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium" :class="e2eStatusClass(item.status)">
                    {{ e2eStatusLabel(item.status) }}
                  </span>
                </td>
                <td class="px-3 py-2 text-gray-500 dark:text-gray-400">{{ sanitizeHealthText(item.message) || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end">
        <button type="button" class="btn btn-secondary" :disabled="probing" @click="handleClose">
          {{ t('common.close') }}
        </button>
      </div>
    </template>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseDialog from '@/components/common/BaseDialog.vue'
import Icon from '@/components/icons/Icon.vue'
import { extractApiErrorMessage } from '@/utils/apiError'
import {
  probeChannel,
  type ChannelHealthEntry,
  type ChannelKind,
  type ChannelProbeResponse
} from '@/api/admin/channelHealth'
import {
  formatPlatformDisplayName,
  getHealthStatusMeta,
  sanitizeHealthIssues,
  sanitizeHealthText
} from './channelHealthUtils'

const props = withDefaults(
  defineProps<{
    show: boolean
    channelId: number | null
    channelName?: string
    kind?: ChannelKind
    initialHealth?: ChannelHealthEntry | null
  }>(),
  {
    channelName: '',
    kind: 'public',
    initialHealth: null
  }
)

const emit = defineEmits<{
  close: []
  probed: [result: ChannelProbeResponse]
}>()

const { t } = useI18n()

const includeE2E = ref(false)
const platform = ref<'all' | 'anthropic' | 'openai' | 'gemini'>('all')
const model = ref('')
const probing = ref(false)
const errorMsg = ref('')
const result = ref<ChannelProbeResponse | null>(null)

watch(
  () => [props.show, props.channelId] as const,
  ([isOpen]) => {
    if (isOpen) {
      result.value = null
      errorMsg.value = ''
      platform.value = 'all'
      model.value = ''
    }
  }
)

const resultMeta = computed(() => getHealthStatusMeta(result.value?.health_status))
const sanitizedIssues = computed(() => sanitizeHealthIssues(result.value?.issues))
const slotResults = computed(() => result.value?.control_plane?.slot_results || [])
const proxyResults = computed(() => result.value?.control_plane?.proxy_results || [])
const e2eResults = computed(() => result.value?.e2e_results || [])

function e2eStatusClass(status: string): string {
  const s = String(status || '').toLowerCase()
  if (s === 'success' || s === 'ok' || s === 'pass' || s === 'passed' || s === 'healthy') {
    return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
  }
  if (s === 'skipped') {
    return 'bg-gray-100 text-gray-600 dark:bg-dark-700 dark:text-gray-300'
  }
  return 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300'
}

function e2eStatusLabel(status: string): string {
  const s = String(status || '').toLowerCase()
  if (s === 'success' || s === 'ok' || s === 'pass' || s === 'passed' || s === 'healthy') {
    return t('admin.channels.health.probeOk')
  }
  if (s === 'skipped') return t('admin.channels.health.probeSkipped')
  return t('admin.channels.health.probeFailed')
}

async function runProbe() {
  if (!props.channelId || probing.value) return
  probing.value = true
  errorMsg.value = ''
  try {
    const res = await probeChannel(props.channelId, {
      include_e2e: includeE2E.value,
      platform: platform.value,
      model: model.value || undefined
    })
    result.value = res
    emit('probed', res)
  } catch (err: unknown) {
    errorMsg.value = sanitizeHealthText(
      extractApiErrorMessage(err, t('admin.channels.health.probeError'))
    )
  } finally {
    probing.value = false
  }
}

function handleClose() {
  if (probing.value) return
  emit('close')
}
</script>
