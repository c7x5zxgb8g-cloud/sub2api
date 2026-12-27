<template>
  <div v-if="loading && !entry" class="inline-flex items-center gap-1.5">
    <span class="h-4 w-20 animate-pulse rounded-full bg-gray-200 dark:bg-dark-700" />
  </div>

  <span v-else-if="!entry" class="text-xs text-gray-400 dark:text-gray-500">—</span>

  <div v-else class="space-y-1" :title="containerTooltip">
    <!-- Team Exclusive Channel: Platform Chips -->
    <template v-if="entry.kind === 'team_exclusive'">
      <div v-if="platformChips.length > 0" class="flex flex-wrap items-center gap-1">
        <span
          v-for="chip in platformChips"
          :key="chip.platform"
          :title="chip.tooltip"
          class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap"
          :class="chip.pillClass"
        >
          <span class="h-1.5 w-1.5 rounded-full shrink-0" :class="chip.dotClass" />
          <span>{{ chip.text }}</span>
        </span>
      </div>
      <div v-else class="flex flex-wrap items-center gap-1">
        <span
          class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap"
          :class="overallMeta.badgeClass"
        >
          <span class="h-1.5 w-1.5 rounded-full shrink-0" :class="overallMeta.dotClass" />
          <span>{{ overallMeta.label }}</span>
        </span>
      </div>

      <!-- Subtle stats line (non-compact) -->
      <div
        v-if="!compact && teamStatsSummary"
        class="text-[11px] tabular-nums text-gray-500 dark:text-gray-400"
      >
        {{ teamStatsSummary }}
      </div>
    </template>

    <!-- Public Channel: Account Health Summary + Warning Pills -->
    <template v-else>
      <div class="flex flex-wrap items-center gap-1">
        <span
          class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium whitespace-nowrap"
          :class="publicDisplay.primaryClass"
        >
          <span class="h-1.5 w-1.5 rounded-full shrink-0" :class="publicDisplay.dotClass" />
          <span>{{ publicDisplay.primaryText }}</span>
        </span>
        <span
          v-for="warn in publicDisplay.warnings"
          :key="warn.key"
          class="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium whitespace-nowrap"
          :class="warn.className"
        >
          {{ warn.text }}
        </span>
      </div>
    </template>

    <!-- Sanitized Issue Preview (only when abnormal & non-compact) -->
    <p
      v-if="!compact && cleanIssues.length > 0"
      class="max-w-[260px] truncate text-[11px] text-amber-600 dark:text-amber-400"
      :title="cleanIssues.join('；')"
    >
      {{ cleanIssues[0] }}
    </p>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { ChannelHealthEntry } from '@/api/admin/channelHealth'
import {
  formatPublicHealthSummary,
  formatTeamPlatformChips,
  getHealthStatusMeta,
  sanitizeHealthIssues
} from './channelHealthUtils'

const props = withDefaults(
  defineProps<{
    entry?: ChannelHealthEntry | null
    compact?: boolean
    loading?: boolean
  }>(),
  {
    entry: null,
    compact: false,
    loading: false
  }
)

const overallMeta = computed(() => getHealthStatusMeta(props.entry?.health_status))
const platformChips = computed(() => formatTeamPlatformChips(props.entry?.team_pool))
const publicDisplay = computed(() =>
  formatPublicHealthSummary(props.entry?.public_stats, props.entry?.health_status)
)
const cleanIssues = computed(() => sanitizeHealthIssues(props.entry?.issues))

const teamStatsSummary = computed(() => {
  const pool = props.entry?.team_pool
  if (!pool) return ''
  const parts: string[] = []
  if (typeof pool.success_rate_24h === 'number' && Number.isFinite(pool.success_rate_24h)) {
    const pct = pool.success_rate_24h <= 1 ? pool.success_rate_24h * 100 : pool.success_rate_24h
    parts.push(`24h成功率 ${pct.toFixed(1)}%`)
  }
  if (typeof pool.today_requests === 'number' && pool.today_requests > 0) {
    parts.push(`今日 ${pool.today_requests} 次`)
  }
  if (typeof pool.today_cost === 'number' && pool.today_cost > 0) {
    parts.push(`$${pool.today_cost.toFixed(2)}`)
  }
  return parts.join(' · ')
})

const containerTooltip = computed(() => {
  if (!props.entry) return ''
  const lines: string[] = [`${props.entry.channel_name} · ${overallMeta.value.label}`]
  if (cleanIssues.value.length > 0) {
    lines.push(`异常说明：${cleanIssues.value.join('；')}`)
  }
  if (props.entry.last_e2e_probe) {
    lines.push(
      `最近端到端探活：${props.entry.last_e2e_probe.overall_ok ? '通过' : '存在异常'} (${props.entry.last_e2e_probe.probed_at})`
    )
  }
  return lines.join('\n')
})
</script>
