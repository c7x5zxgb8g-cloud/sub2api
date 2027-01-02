<template>
  <BaseDialog
    :show="show"
    :title="t('admin.channels.bulkProfit.title')"
    width="full"
    :close-on-escape="!submitting"
    :close-on-click-outside="false"
    :show-close-button="!submitting"
    content-class="max-w-5xl w-[95vw] max-h-[88vh] flex flex-col"
    body-class="flex-1 overflow-y-auto px-5 py-4 space-y-4"
    @close="handleClose"
  >
    <div v-if="loading" class="py-12 text-center text-sm text-gray-500 dark:text-gray-400">
      {{ t('common.loading') }}
    </div>

    <template v-else>
      <!-- Parameter Controls -->
      <div class="space-y-3 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4 dark:border-emerald-800/50 dark:bg-emerald-950/20">
        <p class="text-xs leading-5 text-emerald-900 dark:text-emerald-200">
          {{ t('admin.channels.bulkProfit.description') }}
        </p>

        <div class="flex flex-wrap items-center gap-3 text-xs">
          <label class="inline-flex items-center gap-1.5 font-medium text-gray-700 dark:text-gray-200">
            <span>{{ t('admin.channels.workbench.profitModeLabel') }}</span>
            <select
              v-model="profitMode"
              data-testid="bulk-profit-mode"
              class="input h-8 w-auto py-0 pl-2 pr-7 text-xs"
            >
              <option value="target_margin">{{ t('admin.channels.workbench.profitModeTargetMargin') }}</option>
              <option value="cost_markup">{{ t('admin.channels.workbench.profitModeCostMarkup') }}</option>
            </select>
          </label>

          <label class="inline-flex items-center gap-1.5 font-medium text-gray-700 dark:text-gray-200">
            <span>{{ profitMode === 'target_margin' ? t('admin.channels.workbench.targetMarginLabel') : t('admin.channels.workbench.costMarkupLabel') }}</span>
            <input
              v-model="profitPercent"
              data-testid="bulk-profit-percent"
              type="number"
              step="1"
              min="0"
              :max="profitMode === 'target_margin' ? 99.9 : undefined"
              class="input h-8 w-20 px-2 font-mono text-xs"
              placeholder="10"
            />
            <span>%</span>
          </label>

          <div class="flex flex-wrap items-center gap-1">
            <button
              v-for="pct in QUICK_PROFIT_PERCENTS"
              :key="pct"
              type="button"
              class="rounded-md border px-2 py-1 text-xs font-medium transition-colors"
              :class="Number(profitPercent) === pct
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-gray-200 bg-white text-gray-600 hover:border-emerald-400 hover:text-emerald-600 dark:border-dark-600 dark:bg-dark-900 dark:text-gray-300'"
              @click="profitPercent = String(pct)"
            >
              {{ pct }}%
            </button>
          </div>
        </div>

        <p v-if="validationError" class="text-xs font-medium text-red-600 dark:text-red-400">
          {{ validationError }}
        </p>
        <p v-else-if="exampleText" class="text-xs text-gray-600 dark:text-gray-300">
          {{ exampleText }}
        </p>

        <!-- Family Filter Chips -->
        <div v-if="availableFamilies.length > 0" class="flex flex-wrap items-center gap-1.5 pt-1">
          <span class="text-xs font-medium text-gray-600 dark:text-gray-300">
            {{ t('admin.channels.bulkProfit.familyScope') }}:
          </span>
          <button
            type="button"
            class="rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors"
            :class="selectedFamily === 'ALL'
              ? 'bg-primary-600 text-white'
              : 'bg-white text-gray-600 hover:bg-gray-100 dark:bg-dark-800 dark:text-gray-300 dark:hover:bg-dark-700'"
            @click="selectedFamily = 'ALL'"
          >
            {{ t('admin.channels.workbench.allFamilies') }}
          </button>
          <button
            v-for="fam in availableFamilies"
            :key="fam"
            type="button"
            class="rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors"
            :class="selectedFamily === fam
              ? 'bg-primary-600 text-white'
              : 'bg-white text-gray-600 hover:bg-gray-100 dark:bg-dark-800 dark:text-gray-300 dark:hover:bg-dark-700'"
            @click="selectedFamily = fam"
          >
            {{ fam }}
          </button>
        </div>
      </div>

      <!-- Partial Failure Alert -->
      <div
        v-if="failedChannelIds.length > 0"
        class="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700 dark:border-red-800/60 dark:bg-red-950/30 dark:text-red-300"
      >
        <div class="font-medium">
          {{ t('admin.channels.bulkProfit.partialResult', { success: succeededChannelIds.length, failed: failedChannelIds.length }) }}
        </div>
        <ul class="mt-1 list-disc space-y-0.5 pl-4">
          <li v-for="cid in failedChannelIds" :key="cid">
            {{ channelNameById(cid) }}: {{ failureMessages[cid] }}
          </li>
        </ul>
      </div>

      <!-- Channel Preview Cards -->
      <div v-if="channelPlans.length === 0" class="py-10 text-center text-sm text-gray-400 dark:text-gray-500">
        {{ t('admin.channels.bulkProfit.noChannels') }}
      </div>

      <div v-else class="space-y-2.5">
        <div
          v-for="item in channelPlans"
          :key="item.channel.id"
          class="overflow-hidden rounded-xl border transition-colors"
          :class="selectedIds.includes(item.channel.id) && item.plan.updatedModels > 0
            ? 'border-emerald-300 bg-white dark:border-emerald-700/70 dark:bg-dark-900'
            : 'border-gray-200 bg-gray-50/50 dark:border-dark-700 dark:bg-dark-800/40'"
        >
          <div class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
            <label
              class="flex min-w-0 flex-1 items-center gap-2.5"
              :class="item.plan.updatedModels > 0 && !succeededChannelIds.includes(item.channel.id) ? 'cursor-pointer' : 'cursor-not-allowed opacity-70'"
            >
              <input
                type="checkbox"
                class="h-4 w-4 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                :checked="selectedIds.includes(item.channel.id)"
                :disabled="item.plan.updatedModels === 0 || submitting || succeededChannelIds.includes(item.channel.id)"
                @change="toggleChannel(item.channel.id)"
              />
              <span class="truncate text-sm font-semibold text-gray-900 dark:text-white">
                {{ item.channel.name }}
              </span>
              <span
                v-if="item.plan.updatedModels > 0"
                class="inline-flex shrink-0 items-center rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300"
              >
                {{ t('admin.channels.bulkProfit.updatableCount', { count: item.plan.updatedModels }) }}
              </span>
              <span
                v-else
                class="inline-flex shrink-0 items-center rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-300"
              >
                {{ t('admin.channels.bulkProfit.noCostBadge') }}
              </span>
              <span
                v-if="succeededChannelIds.includes(item.channel.id)"
                class="inline-flex shrink-0 items-center rounded-full bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
              >
                {{ t('admin.channels.bulkProfit.savedBadge') }}
              </span>
            </label>

            <button
              v-if="item.plan.samples.length > 0"
              type="button"
              class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-dark-700"
              @click="toggleExpand(item.channel.id)"
            >
              <span>{{ expandedIds.includes(item.channel.id) ? t('admin.channels.bulkProfit.hidePreview') : t('admin.channels.bulkProfit.showPreview') }}</span>
              <Icon
                name="chevronDown"
                size="xs"
                class="transition-transform"
                :class="expandedIds.includes(item.channel.id) ? 'rotate-180' : ''"
              />
            </button>
          </div>

          <div
            v-if="expandedIds.includes(item.channel.id) && item.plan.samples.length > 0"
            class="overflow-x-auto border-t border-gray-200 bg-white dark:border-dark-700 dark:bg-dark-900"
          >
            <table class="min-w-full divide-y divide-gray-100 text-xs dark:divide-dark-700/70">
              <thead class="bg-gray-50 dark:bg-dark-800">
                <tr>
                  <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">
                    {{ t('admin.channels.workbench.colModel') }}
                  </th>
                  <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">
                    {{ t('admin.channels.bulkProfit.colCost') }}
                  </th>
                  <th class="px-3 py-2 text-left font-medium text-gray-500 dark:text-gray-400">
                    {{ t('admin.channels.bulkProfit.colSellChange') }}
                  </th>
                  <th class="px-3 py-2 text-right font-medium text-gray-500 dark:text-gray-400">
                    {{ t('admin.channels.workbench.colMargin') }}
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-100 dark:divide-dark-700/50">
                <tr v-for="sample in item.plan.samples" :key="`${sample.platform}-${sample.model}`">
                  <td class="px-3 py-1.5 font-mono text-gray-900 dark:text-gray-100">
                    {{ sample.model }}
                  </td>
                  <td class="px-3 py-1.5 font-mono text-emerald-700 dark:text-emerald-300">
                    {{ formatPair(sample.costIn, sample.costOut) }}
                  </td>
                  <td class="px-3 py-1.5 font-mono text-gray-600 dark:text-gray-300">
                    <span class="text-gray-400">{{ formatPair(sample.oldSellIn, sample.oldSellOut) }}</span>
                    <span class="mx-1.5 text-gray-400">→</span>
                    <span class="font-semibold text-primary-700 dark:text-primary-300">
                      {{ formatPair(sample.newSellIn, sample.newSellOut) }}
                    </span>
                  </td>
                  <td class="px-3 py-1.5 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                    {{ sample.marginPercent !== null ? `+${sample.marginPercent}%` : '-' }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </template>

    <template #footer>
      <div class="flex w-full flex-wrap items-center justify-between gap-3">
        <span class="text-xs text-gray-500 dark:text-gray-400">
          {{ t('admin.channels.bulkProfit.summary', { channels: activeTargets.length, models: totalSelectedModels }) }}
        </span>
        <div class="flex items-center gap-2">
          <button type="button" class="btn btn-secondary" :disabled="submitting" @click="handleClose">
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            data-testid="confirm-bulk-profit-pricing"
            class="btn btn-primary"
            :disabled="loading || submitting || !!validationError || activeTargets.length === 0"
            @click="handleSubmit"
          >
            {{
              submitting
                ? t('common.saving')
                : failedChannelIds.length > 0
                  ? t('admin.channels.bulkProfit.retryFailed')
                  : t('admin.channels.bulkProfit.confirmButton', { channels: activeTargets.length, models: totalSelectedModels })
            }}
          </button>
        </div>
      </div>
    </template>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { adminAPI } from '@/api/admin'
import type { Channel } from '@/api/admin/channels'
import type { GroupPlatform } from '@/types'
import { listPlatformIds } from '@/constants/platformCatalog'
import { useAppStore } from '@/stores/app'
import { extractApiErrorMessage } from '@/utils/apiError'
import BaseDialog from '@/components/common/BaseDialog.vue'
import Icon from '@/components/icons/Icon.vue'
import {
  applyProfitMargin,
  buildChannelProfitRepricePlan,
  extractModelFamily,
  getChannelActivePlatforms,
  extractWorkbenchState,
  parseOptionalPrice,
  QUICK_PROFIT_PERCENTS,
  rowHasAnyCostPrice,
  type ModelFamily,
  type ProfitPricingMode
} from './pricingWorkbenchUtils'

const props = withDefaults(
  defineProps<{
    show: boolean
    channels: Channel[]
    loading?: boolean
  }>(),
  {
    loading: false
  }
)

const emit = defineEmits<{
  close: []
  updated: [updatedIds: number[]]
}>()

const { t } = useI18n()
const appStore = useAppStore()

const platformOrder = computed<GroupPlatform[]>(() => listPlatformIds())

const profitMode = ref<ProfitPricingMode>('target_margin')
const profitPercent = ref<string>('10')
const selectedFamily = ref<'ALL' | ModelFamily>('ALL')
const selectedIds = ref<number[]>([])
const expandedIds = ref<number[]>([])
const submitting = ref(false)
const succeededChannelIds = ref<number[]>([])
const failedChannelIds = ref<number[]>([])
const failureMessages = reactive<Record<number, string>>({})

const numericPercent = computed(() => parseOptionalPrice(profitPercent.value))

const validationError = computed(() => {
  if (numericPercent.value === null) return t('admin.channels.workbench.profitPercentInvalid')
  if (profitMode.value === 'target_margin' && numericPercent.value >= 100) {
    return t('admin.channels.workbench.profitMarginLimitError')
  }
  return ''
})

const exampleText = computed(() => {
  if (validationError.value || numericPercent.value === null) return ''
  const result = applyProfitMargin(1, numericPercent.value, profitMode.value)
  if (result === null) return ''
  const key = profitMode.value === 'target_margin'
    ? 'admin.channels.workbench.profitExampleMargin'
    : 'admin.channels.workbench.profitExampleMarkup'
  return t(key, { price: result.toFixed(4).replace(/\.?0+$/, ''), percent: numericPercent.value })
})

const availableFamilies = computed<ModelFamily[]>(() => {
  const families = new Set<ModelFamily>()
  for (const ch of props.channels) {
    for (const plat of getChannelActivePlatforms(ch, platformOrder.value)) {
      const state = extractWorkbenchState(ch, plat)
      for (const row of state.rows) {
        if (rowHasAnyCostPrice(row)) {
          families.add(extractModelFamily(row.model))
        }
      }
    }
  }
  return [...families]
})

const channelPlans = computed(() => {
  const pct = numericPercent.value !== null && !validationError.value ? numericPercent.value : 0
  return props.channels.map(channel => ({
    channel,
    plan: buildChannelProfitRepricePlan(channel, {
      percent: pct,
      mode: profitMode.value,
      family: selectedFamily.value,
      platformOrder: platformOrder.value
    })
  }))
})

const activeTargets = computed(() => {
  const succeeded = new Set(succeededChannelIds.value)
  return channelPlans.value.filter(
    item =>
      selectedIds.value.includes(item.channel.id) &&
      item.plan.updatedModels > 0 &&
      !succeeded.has(item.channel.id)
  )
})

const totalSelectedModels = computed(() =>
  activeTargets.value.reduce((sum, item) => sum + item.plan.updatedModels, 0)
)

function channelNameById(id: number): string {
  return props.channels.find(c => c.id === id)?.name || `#${id}`
}

function formatPrice(val: number | null): string {
  if (val === null || val === undefined) return '-'
  return `$${Number(val.toPrecision(6))}`
}

function formatPair(inputPrice: number | null, outputPrice: number | null): string {
  return `${formatPrice(inputPrice)} / ${formatPrice(outputPrice)}`
}

function toggleChannel(id: number) {
  if (selectedIds.value.includes(id)) {
    selectedIds.value = selectedIds.value.filter(x => x !== id)
  } else {
    selectedIds.value.push(id)
  }
}

function toggleExpand(id: number) {
  if (expandedIds.value.includes(id)) {
    expandedIds.value = expandedIds.value.filter(x => x !== id)
  } else {
    expandedIds.value.push(id)
  }
}

function resetState() {
  selectedFamily.value = 'ALL'
  succeededChannelIds.value = []
  failedChannelIds.value = []
  Object.keys(failureMessages).forEach(k => delete failureMessages[Number(k)])
  const withCost = channelPlans.value.filter(item => item.plan.updatedModels > 0).map(i => i.channel.id)
  selectedIds.value = withCost
  expandedIds.value = withCost.slice(0, 1)
}

watch(
  () => [props.show, props.channels] as const,
  ([isOpen]) => {
    if (isOpen) {
      resetState()
    }
  },
  { immediate: true }
)

watch(selectedFamily, () => {
  const succeeded = new Set(succeededChannelIds.value)
  selectedIds.value = channelPlans.value
    .filter(item => item.plan.updatedModels > 0 && !succeeded.has(item.channel.id))
    .map(item => item.channel.id)
})

function handleClose() {
  if (submitting.value) return
  if (succeededChannelIds.value.length > 0) {
    emit('updated', [...succeededChannelIds.value])
  }
  emit('close')
}

async function handleSubmit() {
  if (submitting.value || validationError.value || activeTargets.value.length === 0) return
  submitting.value = true
  failedChannelIds.value = []
  Object.keys(failureMessages).forEach(k => delete failureMessages[Number(k)])

  const targets = [...activeTargets.value]
  let updatedModelSum = 0

  for (const item of targets) {
    try {
      await adminAPI.channels.update(item.channel.id, item.plan.request)
      succeededChannelIds.value.push(item.channel.id)
      updatedModelSum += item.plan.updatedModels
    } catch (error: unknown) {
      failedChannelIds.value.push(item.channel.id)
      failureMessages[item.channel.id] = extractApiErrorMessage(
        error,
        t('admin.channels.updateError', 'Failed to update channel')
      )
    }
  }

  submitting.value = false

  if (failedChannelIds.value.length === 0) {
    appStore.showSuccess(
      t('admin.channels.bulkProfit.success', {
        channels: targets.length,
        models: updatedModelSum
      })
    )
    emit('updated', [...succeededChannelIds.value])
    emit('close')
  } else {
    appStore.showError(
      t('admin.channels.bulkProfit.partialResult', {
        success: succeededChannelIds.value.length,
        failed: failedChannelIds.value.length
      })
    )
  }
}
</script>
