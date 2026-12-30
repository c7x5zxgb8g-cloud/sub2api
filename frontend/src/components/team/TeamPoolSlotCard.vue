<template>
  <article
    class="group relative flex flex-col overflow-visible rounded-xl border border-gray-200 bg-white shadow-sm transition-shadow hover:shadow-md dark:border-dark-700 dark:bg-dark-800/95"
    :data-testid="`pool-slot-row-${slotIdValue}`"
  >
    <!-- Top 3px Status Accent Bar -->
    <div class="h-[3px] w-full rounded-t-[11px]" :class="accentBarClass" />

    <div class="flex flex-1 flex-col gap-2.5 p-3.5">
      <!-- Row 1: Status dot + Short code + Plan chip + Brand icon -->
      <div class="flex items-center justify-between gap-2">
        <div class="flex min-w-0 items-center gap-1.5">
          <span class="h-2 w-2 shrink-0 rounded-full" :class="statusDotClass" />
          <span
            class="truncate font-mono text-[13px] font-semibold text-gray-900 dark:text-white"
            :title="fullDisplayTitle"
          >
            {{ headerCode }}
          </span>
          <span
            v-if="shortPlan"
            class="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold leading-none"
            :class="planChipClass"
          >
            {{ shortPlan }}
          </span>
        </div>

        <div class="flex shrink-0 items-center gap-1.5">
          <span
            v-if="isCrag"
            class="rounded border border-primary-200 bg-primary-50 px-1 py-0.5 text-[10px] font-medium leading-none text-primary-700 dark:border-primary-800 dark:bg-primary-950/40 dark:text-primary-300"
            :data-testid="`pool-slot-kernel-${slotIdValue}`"
          >
            增强
          </span>
          <PlatformIcon :platform="platform" size="sm" :class="platformIconColorClass" />
        </div>
      </div>

      <!-- Row 2: Account Email / Display Name -->
      <p
        class="truncate text-[13px] font-medium text-gray-800 dark:text-gray-100"
        :title="primarySubtitle"
      >
        {{ primarySubtitle }}
      </p>

      <!-- Row 3: Status label + Clean platform tag + Exit IP -->
      <div class="flex items-center justify-between gap-2 text-xs">
        <div class="flex min-w-0 items-center gap-1.5">
          <span class="shrink-0 text-[13px] font-semibold" :class="statusTextClass">
            {{ statusWord }}
          </span>
          <span class="shrink-0 rounded border border-gray-200 bg-gray-50 px-1.5 py-0.5 text-[10px] font-medium leading-none text-gray-600 dark:border-dark-600 dark:bg-dark-700/70 dark:text-gray-300">
            {{ cleanModeTag }}
          </span>
          <span
            v-if="slot.desktop_enabled"
            class="shrink-0 rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium leading-none text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
          >
            桌面
          </span>
        </div>
        <span
          v-if="slot.exit_ip"
          class="truncate font-mono text-[10px] text-gray-400 dark:text-gray-500"
          :title="proxyTooltip"
        >
          {{ slot.exit_ip }}
        </span>
      </div>

      <!-- Row 4: Remaining Quota Bars -->
      <div class="min-h-[60px] space-y-1.5 pt-0.5">
        <!-- Gemini family buckets (Claude / Gemini / Banana remaining %) -->
        <template v-if="slot.quota_buckets?.length">
          <div
            v-for="bucket in slot.quota_buckets"
            :key="bucket.key"
            class="flex items-center gap-2 text-[11px] tabular-nums"
            :title="bucketTooltip(bucket)"
            :data-testid="`pool-slot-gemini-quotas-${slotIdValue}`"
          >
            <span class="w-11 shrink-0 text-gray-500 dark:text-gray-400">{{ bucket.label }}</span>
            <div class="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-gray-100 dark:bg-dark-700">
              <div
                class="h-full rounded-full transition-[width,background-color]"
                :class="remainingQuotaBarClass(bucket.remaining_percent)"
                :style="{ width: `${clampPct(bucket.remaining_percent)}%` }"
              />
            </div>
            <span
              class="w-9 shrink-0 text-right font-semibold"
              :class="remainingPctTextClass(bucket.remaining_percent)"
            >
              {{ formatPctInt(bucket.remaining_percent) }}
            </span>
            <span class="w-10 shrink-0 text-right text-[10px] text-gray-400 dark:text-gray-500">
              {{ formatQuotaResetCountdown(bucket.reset_at) || '—' }}
            </span>
          </div>
        </template>

        <!-- Codex / Claude 5H & 7D (remaining % + 7-segment 7D bar) -->
        <template v-else>
          <!-- 5H continuous bar -->
          <div
            class="flex items-center gap-2 text-[11px] tabular-nums"
            :title="windowTooltip('5h', remaining5h, used5h, reset5h)"
          >
            <span class="w-6 shrink-0 text-gray-500 dark:text-gray-400">5H</span>
            <div class="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-gray-100 dark:bg-dark-700">
              <div
                class="h-full rounded-full transition-[width,background-color]"
                :class="remainingQuotaBarClass(remaining5h)"
                :style="{ width: `${clampPct(remaining5h)}%` }"
              />
            </div>
            <span
              class="w-9 shrink-0 text-right font-semibold"
              :class="remainingPctTextClass(remaining5h)"
            >
              {{ formatPctInt(remaining5h) }}
            </span>
            <span class="w-10 shrink-0 text-right text-[10px] text-gray-400 dark:text-gray-500">
              {{ formatQuotaResetCountdown(reset5h) || '—' }}
            </span>
          </div>

          <!-- 7D 7-segment bar -->
          <div
            class="flex items-center gap-2 text-[11px] tabular-nums"
            :title="windowTooltip('7d', remaining7d, used7d, reset7d)"
          >
            <span class="w-6 shrink-0 text-gray-500 dark:text-gray-400">7D</span>
            <div class="grid h-1.5 min-w-0 flex-1 grid-cols-7 gap-0.5">
              <div
                v-for="(fill, idx) in sevenDaySegments"
                :key="idx"
                class="overflow-hidden rounded-[2px] bg-gray-100 dark:bg-dark-700"
              >
                <div
                  class="h-full rounded-[2px] transition-[width,background-color]"
                  :class="remainingQuotaBarClass(remaining7d)"
                  :style="{ width: `${fill}%` }"
                />
              </div>
            </div>
            <span
              class="w-9 shrink-0 text-right font-semibold"
              :class="remainingPctTextClass(remaining7d)"
            >
              {{ formatPctInt(remaining7d) }}
            </span>
            <span class="w-10 shrink-0 text-right text-[10px] text-gray-400 dark:text-gray-500">
              {{ formatQuotaResetCountdown(reset7d) || '—' }}
            </span>
          </div>
        </template>
      </div>

      <!-- Row 5: 24h Sparkline + Success Rate -->
      <div class="flex items-end gap-2 pt-0.5">
        <div class="flex h-6 flex-1 items-end gap-[2px]" aria-label="24小时请求活跃度">
          <div
            v-for="(bar, idx) in healthSummary.bars"
            :key="idx"
            class="flex-1 rounded-[1px] transition-all"
            :class="bar.total === 0
              ? 'bg-gray-200/80 dark:bg-dark-700'
              : bar.hasErr
                ? 'bg-red-400/90 dark:bg-red-500/80'
                : 'bg-teal-400/85 dark:bg-teal-500/75'"
            :style="{ height: `${bar.heightPct}%` }"
            :title="bar.total > 0 ? `成功 ${bar.ok} / 错误 ${bar.err}` : undefined"
          />
        </div>
        <span class="shrink-0 text-[11px] font-semibold tabular-nums text-gray-600 dark:text-gray-300">
          {{ healthSummary.successRate != null ? `${healthSummary.successRate}%` : '—' }}
        </span>
      </div>

      <!-- Row 6: Today Stats + Inflight / Sessions -->
      <div class="flex items-center justify-between gap-2 text-[11px] tabular-nums text-gray-500 dark:text-gray-400">
        <span class="truncate">
          <template v-if="hasTodayStats">
            今日 <strong class="font-semibold text-gray-900 dark:text-white">{{ slot.today_requests ?? 0 }}</strong> 次
            <template v-if="typeof slot.today_cost === 'number'">
              · <strong class="font-semibold text-gray-900 dark:text-white">${{ slot.today_cost.toFixed(2) }}</strong>
            </template>
          </template>
          <template v-else-if="slot.last_probed_at">
            探测 {{ formatTeamDateTime(slot.last_probed_at) }}
          </template>
          <template v-else>
            {{ proxyShortLabel }}
          </template>
        </span>

        <span class="shrink-0">
          <template v-if="platform === 'gemini' && slot.inflight != null && slot.max_concurrency != null">
            在途 <strong class="font-semibold text-gray-900 dark:text-white">{{ slot.inflight }}/{{ slot.max_concurrency }}</strong>
          </template>
          <template v-else-if="slot.active_sessions != null">
            会话 <strong class="font-semibold text-gray-900 dark:text-white">{{ slot.active_sessions }}/{{ sessionCapText }}</strong>
          </template>
          <template v-else-if="slot.inflight != null && slot.max_concurrency != null">
            在途 <strong class="font-semibold text-gray-900 dark:text-white">{{ slot.inflight }}/{{ slot.max_concurrency }}</strong>
          </template>
        </span>
      </div>

      <!-- Optional Error / Restriction Line -->
      <p
        v-if="errorBannerText"
        class="truncate rounded-md bg-amber-50 px-2 py-1 text-[10px] text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
        :title="errorBannerText"
      >
        {{ errorBannerText }}
      </p>

      <!-- Row 7: Footer Switch + Overflow Actions Menu -->
      <div class="mt-auto flex items-center justify-between border-t border-gray-100 pt-2.5 dark:border-dark-700">
        <button
          type="button"
          role="switch"
          :aria-checked="switchEnabled"
          :aria-label="switchEnabled ? '暂停调度' : isRunning ? '恢复调度' : '启动槽位'"
          :disabled="isSwitchBusy"
          class="relative inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-teal-500/40 disabled:cursor-not-allowed disabled:opacity-50"
          :class="switchEnabled ? 'bg-teal-600' : 'bg-gray-300 dark:bg-dark-600'"
          :data-testid="`pool-slot-schedulable-${slotIdValue}`"
          @click="handleSwitchClick"
        >
          <span
            class="pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform"
            :class="switchEnabled ? 'translate-x-4' : 'translate-x-0'"
          />
        </button>

        <div ref="menuRootRef" class="relative">
          <button
            type="button"
            class="inline-flex h-7 w-7 items-center justify-center rounded-lg text-gray-400 transition-colors hover:bg-gray-100 hover:text-gray-700 dark:hover:bg-dark-700 dark:hover:text-gray-200"
            aria-haspopup="menu"
            :aria-expanded="menuOpen"
            aria-label="更多操作"
            :data-testid="`pool-slot-menu-${slotIdValue}`"
            @click.stop="menuOpen = !menuOpen"
          >
            <span class="text-base leading-none tracking-widest">···</span>
          </button>

          <div
            v-if="menuOpen"
            role="menu"
            class="absolute bottom-8 right-0 z-40 w-40 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 text-xs shadow-lg dark:border-dark-600 dark:bg-dark-800"
          >
            <button
              type="button"
              role="menuitem"
              class="menu-item"
              :disabled="busy('probe')"
              @click="trigger('probe')"
            >
              <UIcon name="i-lucide-activity" class="h-3.5 w-3.5 text-gray-400" />
              <span>{{ platform === 'gemini' ? '探测额度' : '探测 5h/7d' }}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="menu-item"
              :disabled="busy('refresh')"
              :data-testid="`pool-slot-refresh-${slotIdValue}`"
              @click="trigger('refresh')"
            >
              <UIcon name="i-lucide-refresh-cw" class="h-3.5 w-3.5 text-gray-400" />
              <span>刷新凭证/配额</span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="menu-item"
              :class="needsRecover ? 'text-amber-700 dark:text-amber-300' : ''"
              :disabled="busy('recover')"
              :data-testid="`pool-slot-recover-${slotIdValue}`"
              @click="trigger('recover')"
            >
              <UIcon name="i-lucide-rotate-ccw" class="h-3.5 w-3.5" :class="needsRecover ? 'text-amber-500' : 'text-gray-400'" />
              <span>一键自愈</span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="menu-item"
              :data-testid="`pool-slot-diagnose-${slotIdValue}`"
              @click="trigger('diagnose')"
            >
              <UIcon name="i-lucide-file-text" class="h-3.5 w-3.5 text-gray-400" />
              <span>连通检测</span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="menu-item"
              :data-testid="`pool-slot-rebind-proxy-${slotIdValue}`"
              @click="trigger('rebind')"
            >
              <UIcon name="i-lucide-link-2" class="h-3.5 w-3.5 text-gray-400" />
              <span>切换代理</span>
            </button>
            <button
              v-if="showKernelSwitch"
              type="button"
              role="menuitem"
              class="menu-item"
              :disabled="busy('kernel')"
              :data-testid="`pool-switch-kernel-${slotIdValue}`"
              @click="trigger('kernel')"
            >
              <UIcon name="i-lucide-cpu" class="h-3.5 w-3.5 text-gray-400" />
              <span>切换模式</span>
            </button>
            <button
              v-if="slot.desktop_supported !== false"
              type="button"
              role="menuitem"
              class="menu-item"
              :disabled="busy('desktop')"
              @click="trigger('desktop')"
            >
              <UIcon name="i-lucide-square-terminal" class="h-3.5 w-3.5 text-gray-400" />
              <span>{{ slot.desktop_enabled ? '关闭桌面' : '打开桌面' }}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="menu-item"
              @click="trigger('resume')"
            >
              <UIcon name="i-lucide-key-round" class="h-3.5 w-3.5 text-gray-400" />
              <span>重新上号 / 换号</span>
            </button>
            <button
              type="button"
              role="menuitem"
              class="menu-item"
              :disabled="busy('power')"
              @click="trigger(isRunning ? 'stop' : 'start')"
            >
              <UIcon :name="isRunning ? 'i-lucide-circle-pause' : 'i-lucide-circle-check'" class="h-3.5 w-3.5 text-gray-400" />
              <span>{{ isRunning ? '停止槽位' : '启动槽位' }}</span>
            </button>
            <div class="my-1 border-t border-gray-100 dark:border-dark-700" />
            <button
              type="button"
              role="menuitem"
              class="menu-item text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/30"
              :disabled="busy('delete')"
              @click="trigger('delete')"
            >
              <UIcon name="i-lucide-trash-2" class="h-3.5 w-3.5" />
              <span>删除账号</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </article>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import PlatformIcon from '@/components/common/PlatformIcon.vue'
import UIcon from '@/components/teams/Icon.vue'
import { formatTeamDateTime } from '@/utils/teamFormat'
import type { TeamPoolPlatformId, TeamPoolQuotaBucket, TeamPoolQuotaWindow, TeamPoolSlot } from '@/api/teamPool'
import {
  computeRemainingPercent,
  computeSevenDaySegments,
  formatQuotaResetCountdown,
  formatShortPlanLabel,
  getSlotId,
  normalizeSlotPlatform,
  remainingQuotaBarClass,
  summarizeHealth24h,
} from './teamPoolProxyUtils'

type SlotCardAction =
  | 'start'
  | 'stop'
  | 'toggle-schedulable'
  | 'recover'
  | 'refresh'
  | 'probe'
  | 'diagnose'
  | 'rebind'
  | 'kernel'
  | 'desktop'
  | 'resume'
  | 'delete'

const props = defineProps<{
  slot: TeamPoolSlot
  proxyLabel: string
  showKernelSwitch?: boolean
  needsRecover?: boolean
  busyActions?: Record<string, boolean>
}>()

const emit = defineEmits<{
  (e: 'action', action: SlotCardAction, slot: TeamPoolSlot): void
}>()

const menuOpen = ref(false)
const menuRootRef = ref<HTMLElement | null>(null)

function onDocClick(ev: MouseEvent) {
  if (!menuOpen.value) return
  if (menuRootRef.value && !menuRootRef.value.contains(ev.target as Node)) {
    menuOpen.value = false
  }
}

function onDocKeydown(ev: KeyboardEvent) {
  if (ev.key === 'Escape' && menuOpen.value) {
    menuOpen.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', onDocClick)
  document.addEventListener('keydown', onDocKeydown)
})

onUnmounted(() => {
  document.removeEventListener('click', onDocClick)
  document.removeEventListener('keydown', onDocKeydown)
})

const slotIdValue = computed(() => getSlotId(props.slot))
const platform = computed<TeamPoolPlatformId>(() => normalizeSlotPlatform(props.slot))

const isRunning = computed(() => {
  const s = String(props.slot.status || props.slot.state || props.slot.phase || '').toLowerCase()
  return s === 'running' || s === 'active' || s === 'online' || s === 'ready'
})

const isCrag = computed(() => {
  const k = String(props.slot.resolved_dataplane || props.slot.dataplane || props.slot.kernel || '').toLowerCase()
  return k.includes('crag')
})

const switchEnabled = computed(() => isRunning.value && props.slot.schedulable !== false)
const isSwitchBusy = computed(() => busy('schedulable') || busy('power'))

function busy(key: string): boolean {
  return Boolean(props.busyActions?.[key])
}

function trigger(action: SlotCardAction) {
  menuOpen.value = false
  emit('action', action, props.slot)
}

function handleSwitchClick() {
  if (!isRunning.value) {
    emit('action', 'start', props.slot)
    return
  }
  emit('action', 'toggle-schedulable', props.slot)
}

const fullDisplayTitle = computed(() => props.slot.name || props.slot.label || slotIdValue.value)
const headerCode = computed(() => {
  const code = String(props.slot.slot_code || '').trim()
  if (code) return code
  const name = String(props.slot.name || props.slot.label || slotIdValue.value).trim()
  return name.length > 18 ? `${name.slice(0, 16)}…` : name
})

const shortPlan = computed(() => formatShortPlanLabel(props.slot.account_plan))

const planChipClass = computed(() => {
  const p = shortPlan.value.toLowerCase()
  if (p === 'pro' || p === 'ultra' || p === 'max') {
    return 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300'
  }
  return 'bg-gray-100 text-gray-600 dark:bg-dark-700 dark:text-gray-300'
})

const primarySubtitle = computed(() => {
  if (props.slot.account_email) return props.slot.account_email
  const name = String(props.slot.name || props.slot.label || '').trim()
  if (name && name !== headerCode.value) return name
  return '待授权上号'
})

const platformIconColorClass = computed(() => {
  if (platform.value === 'gemini') return 'text-blue-500'
  if (platform.value === 'openai') return 'text-gray-700 dark:text-gray-200'
  return 'text-amber-600 dark:text-amber-400'
})

const cleanModeTag = computed(() => {
  if (platform.value === 'openai') return 'Codex'
  if (platform.value === 'gemini') return isCrag.value ? 'Gemini 增强' : 'Gemini'
  return isCrag.value ? 'Claude 增强' : 'Claude'
})

const cardTone = computed<'ok' | 'warn' | 'error' | 'off'>(() => {
  if (props.slot.circuit_open) return 'error'
  const s = String(props.slot.status || props.slot.state || '').toLowerCase()
  if (s === 'error' || s === 'failed') return 'error'
  if (!isRunning.value || props.slot.schedulable === false) return 'off'
  if (props.slot.cooldown_until || props.slot.unschedulable_reason || props.slot.health_state === 'cooling' || props.slot.health_state === 'degraded') {
    return 'warn'
  }
  return 'ok'
})

const accentBarClass = computed(() => {
  if (cardTone.value === 'ok') return 'bg-teal-600 dark:bg-teal-500'
  if (cardTone.value === 'warn') return 'bg-amber-500'
  if (cardTone.value === 'error') return 'bg-red-500'
  return 'bg-gray-300 dark:bg-dark-600'
})

const statusDotClass = computed(() => {
  if (cardTone.value === 'ok') return 'bg-teal-500'
  if (cardTone.value === 'warn') return 'bg-amber-500'
  if (cardTone.value === 'error') return 'bg-red-500'
  return 'bg-gray-400'
})

const statusTextClass = computed(() => {
  if (cardTone.value === 'ok') return 'text-teal-700 dark:text-teal-400'
  if (cardTone.value === 'warn') return 'text-amber-600 dark:text-amber-400'
  if (cardTone.value === 'error') return 'text-red-600 dark:text-red-400'
  return 'text-gray-500 dark:text-gray-400'
})

const statusWord = computed(() => {
  if (props.slot.circuit_open) return '熔断'
  const s = String(props.slot.status || props.slot.state || '').toLowerCase()
  if (s === 'error' || s === 'failed') return '异常'
  if (s === 'stopped') return '已停止'
  if (s === 'starting' || s === 'provisioning' || s === 'pending') return '启动中'
  if (props.slot.schedulable === false) return '已暂停'
  if (props.slot.cooldown_until || props.slot.health_state === 'cooling') return '冷却中'
  if (props.slot.health_state === 'degraded') return '波动'
  return '正常'
})

function extractUsedPercent(win: TeamPoolQuotaWindow | number | null | undefined, fallback?: number | null): number | null {
  if (typeof fallback === 'number' && Number.isFinite(fallback)) return fallback
  if (typeof win === 'number' && Number.isFinite(win)) return win > 0 && win <= 1 ? win * 100 : win
  if (win && typeof win === 'object') {
    if (typeof win.used_percent === 'number' && Number.isFinite(win.used_percent)) return win.used_percent
    if (typeof win.percent === 'number' && Number.isFinite(win.percent)) return win.percent
    if (typeof win.utilization === 'number' && Number.isFinite(win.utilization)) {
      return win.utilization > 0 && win.utilization <= 1 ? win.utilization * 100 : win.utilization
    }
    if (typeof win.remaining_percent === 'number' && Number.isFinite(win.remaining_percent)) {
      return Math.max(0, 100 - win.remaining_percent)
    }
  }
  return null
}

function extractRemainingFromWindow(win: TeamPoolQuotaWindow | number | null | undefined): number | null {
  if (win && typeof win === 'object') {
    if (typeof win.remaining_percent === 'number' && Number.isFinite(win.remaining_percent)) {
      return win.remaining_percent
    }
    if (typeof win.remaining_fraction === 'number' && Number.isFinite(win.remaining_fraction)) {
      return win.remaining_fraction * 100
    }
  }
  return null
}

const used5h = computed(() => extractUsedPercent(props.slot.quota_5h ?? props.slot.utilization_5h, props.slot.quota_5h_percent))
const used7d = computed(() => extractUsedPercent(props.slot.quota_7d ?? props.slot.utilization_7d, props.slot.quota_7d_percent))
const remaining5h = computed(() => computeRemainingPercent(used5h.value, extractRemainingFromWindow(props.slot.quota_5h)))
const remaining7d = computed(() => computeRemainingPercent(used7d.value, extractRemainingFromWindow(props.slot.quota_7d)))

const reset5h = computed(() => {
  if (props.slot.reset_5h || props.slot.reset_5h_at) return props.slot.reset_5h || props.slot.reset_5h_at || null
  const w = props.slot.quota_5h
  return w && typeof w === 'object' ? (w.reset_at || w.resets_at || null) : null
})

const reset7d = computed(() => {
  if (props.slot.reset_7d || props.slot.reset_7d_at) return props.slot.reset_7d || props.slot.reset_7d_at || null
  const w = props.slot.quota_7d
  return w && typeof w === 'object' ? (w.reset_at || w.resets_at || null) : null
})

const sevenDaySegments = computed(() => computeSevenDaySegments(remaining7d.value))
const healthSummary = computed(() => summarizeHealth24h(props.slot.health_24h, 24))

const hasTodayStats = computed(() => props.slot.today_requests != null || typeof props.slot.today_cost === 'number')
const sessionCapText = computed(() => {
  const max = props.slot.max_sessions
  return typeof max === 'number' && max > 0 ? String(max) : '不限'
})

const proxyShortLabel = computed(() => props.proxyLabel || '未绑定代理')
const proxyTooltip = computed(() => {
  const parts = [`代理：${props.proxyLabel}`]
  if (props.slot.last_probed_at) parts.push(`探测于：${formatTeamDateTime(props.slot.last_probed_at)}`)
  return parts.join(' · ')
})

const errorBannerText = computed(() => {
  if (props.slot.last_error) return String(props.slot.last_error)
  if (props.slot.unschedulable_reason) return String(props.slot.unschedulable_reason)
  return ''
})

function clampPct(v: number | null | undefined): number {
  if (v == null || !Number.isFinite(v)) return 0
  return Math.max(0, Math.min(100, v))
}

function formatPctInt(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return '—'
  return `${Math.round(clampPct(v))}%`
}

function remainingPctTextClass(v: number | null | undefined): string {
  if (v == null || !Number.isFinite(v)) return 'text-gray-400'
  if (v <= 20) return 'text-orange-600 dark:text-orange-400'
  return 'text-gray-900 dark:text-white'
}

function bucketTooltip(b: TeamPoolQuotaBucket): string {
  const parts = [`${b.label} 剩余 ${formatPctInt(b.remaining_percent)}`]
  if (b.reset_at) parts.push(`重置时间：${formatTeamDateTime(b.reset_at)}`)
  return parts.join(' · ')
}

function windowTooltip(label: string, rem: number | null, used: number | null, resetAt: string | null): string {
  const parts = [`${label} 剩余 ${formatPctInt(rem)}`]
  if (used != null && Number.isFinite(used)) parts.push(`已用 ${formatPctInt(used)}`)
  if (resetAt) parts.push(`重置时间：${formatTeamDateTime(resetAt)}`)
  return parts.join(' · ')
}
</script>

<style scoped>
.menu-item {
  @apply flex w-full items-center gap-2 px-3 py-1.5 text-left text-gray-700 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 dark:text-gray-200 dark:hover:bg-dark-700;
}
</style>
