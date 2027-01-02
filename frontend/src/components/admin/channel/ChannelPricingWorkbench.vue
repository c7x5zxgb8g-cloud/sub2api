<template>
  <BaseDialog
    :show="show"
    :title="t('admin.channels.workbench.title')"
    width="full"
    :close-on-escape="!saving && !advancedModalOpen"
    :close-on-click-outside="false"
    :show-close-button="!saving"
    content-class="max-w-7xl w-[95vw] max-h-[90vh] flex flex-col"
    body-class="flex-1 overflow-hidden flex flex-col p-0"
    @close="handleClose"
  >
    <div v-if="workingChannel" class="flex h-full min-h-0 flex-col">
      <!-- Top Info Bar -->
      <div class="flex flex-wrap items-start justify-between gap-3 border-b border-gray-200 bg-gray-50/80 px-5 py-3 dark:border-dark-700 dark:bg-dark-800/80">
        <div class="min-w-0 flex-1 space-y-1.5">
          <div class="flex flex-wrap items-center gap-2">
            <span class="text-base font-semibold text-gray-900 dark:text-white">
              {{ workingChannel.name }}
            </span>
            <span
              class="inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium"
              :class="workingChannel.status === 'active'
                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                : 'bg-gray-200 text-gray-600 dark:bg-dark-600 dark:text-gray-300'"
            >
              {{ workingChannel.status === 'active' ? t('common.active') : t('common.disabled') }}
            </span>
            <span
              v-for="group in boundGroups"
              :key="group.id"
              class="inline-flex items-center rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700 ring-1 ring-inset ring-blue-200 dark:bg-blue-900/20 dark:text-blue-300 dark:ring-blue-800"
            >
              {{ group.name }}
            </span>
            <span
              v-if="boundGroups.length === 0"
              class="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-700 dark:bg-amber-900/20 dark:text-amber-300"
            >
              {{ t('admin.channels.workbench.noBoundGroups') }}
            </span>
          </div>
          <p class="text-xs text-gray-500 dark:text-gray-400">
            {{ t('admin.channels.workbench.planAHint') }}
          </p>
        </div>

        <!-- Platform Switcher (only active platforms + dropdown for empty platforms) -->
        <div class="flex flex-wrap items-center gap-2">
          <div class="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 dark:border-dark-600 dark:bg-dark-900">
            <button
              v-for="plat in visiblePlatforms"
              :key="plat"
              type="button"
              class="inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
              :class="activePlatform === plat
                ? 'bg-primary-600 text-white shadow-sm'
                : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-dark-700'"
              @click="switchPlatform(plat)"
            >
              <PlatformIcon :platform="plat" size="xs" />
              <span>{{ t('admin.groups.platforms.' + plat, catalogPlatformLabel(plat)) }}</span>
              <span
                v-if="platformRowCount(plat) > 0"
                class="rounded-full px-1.5 text-[10px]"
                :class="activePlatform === plat ? 'bg-white/20 text-white' : 'bg-gray-100 text-gray-500 dark:bg-dark-700 dark:text-gray-400'"
              >
                {{ platformRowCount(plat) }}
              </span>
            </button>
          </div>

          <select
            v-if="inactivePlatforms.length > 0"
            class="input h-8 w-auto py-0 pl-2 pr-7 text-xs"
            value=""
            :aria-label="t('admin.channels.workbench.switchPlatform')"
            @change="handleAddPlatformSelect($event)"
          >
            <option value="" disabled>+ {{ t('admin.channels.workbench.switchPlatform') }}</option>
            <option v-for="plat in inactivePlatforms" :key="plat" :value="plat">
              {{ t('admin.groups.platforms.' + plat, catalogPlatformLabel(plat)) }}
            </option>
          </select>
        </div>
      </div>

      <!-- Filter + Batch Controls -->
      <div class="space-y-2.5 border-b border-gray-200 bg-white px-5 py-3 dark:border-dark-700 dark:bg-dark-900">
        <!-- Row 1: Search, Family Chips, Add Model, Fetch Official Ref Prices -->
        <div class="flex flex-wrap items-center justify-between gap-2.5">
          <div class="flex flex-wrap items-center gap-2">
            <div class="relative w-56">
              <Icon
                name="search"
                size="sm"
                class="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400"
              />
              <input
                v-model="searchText"
                type="text"
                class="input h-8 pl-8 text-xs"
                :placeholder="t('admin.channels.workbench.searchModelPlaceholder')"
              />
            </div>

            <div class="flex flex-wrap items-center gap-1">
              <button
                type="button"
                class="rounded-full px-2.5 py-1 text-xs font-medium transition-colors"
                :class="selectedFamily === 'ALL'
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-dark-700 dark:text-gray-300 dark:hover:bg-dark-600'"
                @click="selectedFamily = 'ALL'"
              >
                {{ t('admin.channels.workbench.allFamilies') }} ({{ rows.length }})
              </button>
              <button
                v-for="fam in availableFamilies"
                :key="fam.name"
                type="button"
                class="rounded-full px-2.5 py-1 text-xs font-medium transition-colors"
                :class="selectedFamily === fam.name
                  ? 'bg-primary-600 text-white'
                  : 'bg-gray-100 text-gray-600 hover:bg-gray-200 dark:bg-dark-700 dark:text-gray-300 dark:hover:bg-dark-600'"
                @click="selectedFamily = fam.name"
              >
                {{ fam.name }} ({{ fam.count }})
              </button>
              <button
                v-if="abnormalRowCount > 0 || onlyAbnormalRows"
                type="button"
                data-testid="workbench-filter-abnormal"
                class="rounded-full px-2.5 py-1 text-xs font-medium transition-colors"
                :class="onlyAbnormalRows
                  ? 'bg-red-600 text-white'
                  : 'bg-red-50 text-red-700 hover:bg-red-100 dark:bg-red-900/30 dark:text-red-300 dark:hover:bg-red-900/50'"
                @click="onlyAbnormalRows = !onlyAbnormalRows"
              >
                {{ t('admin.channels.workbench.onlyAbnormalChip', { count: abnormalRowCount }) }}
              </button>
            </div>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            <div class="flex items-center gap-1">
              <input
                v-model="newModelName"
                type="text"
                class="input h-8 w-44 text-xs"
                :placeholder="t('admin.channels.workbench.newModelPlaceholder')"
                @keydown.enter.prevent="addNewModelRow"
              />
              <button
                type="button"
                class="btn btn-secondary h-8 px-2.5 text-xs"
                @click="addNewModelRow"
              >
                + {{ t('admin.channels.workbench.addModel') }}
              </button>
            </div>

            <button
              type="button"
              class="btn btn-secondary h-8 px-3 text-xs"
              :disabled="fetchingRefPrices || rows.length === 0"
              @click="fetchOfficialRefPrices(false)"
            >
              <Icon
                name="refresh"
                size="xs"
                class="mr-1.5"
                :class="fetchingRefPrices ? 'animate-spin' : ''"
              />
              <span v-if="fetchingRefPrices">
                {{ t('admin.channels.workbench.fetchingRefProgress', { done: refFetchDone, total: refFetchTotal }) }}
              </span>
              <span v-else>{{ t('admin.channels.workbench.fetchOfficialRef') }}</span>
            </button>
          </div>
        </div>

        <!-- Row 2: Quick Pricing Bar (By Cost + Profit / By Discount Ratio) -->
        <div class="flex flex-wrap items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs dark:bg-dark-800">
          <!-- Mode Switcher -->
          <div class="inline-flex rounded-md border border-gray-200 bg-white p-0.5 dark:border-dark-600 dark:bg-dark-900">
            <button
              type="button"
              data-testid="workbench-mode-profit"
              class="rounded px-2 py-1 text-xs font-medium transition-colors"
              :class="batchMode === 'profit'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-dark-700'"
              @click="batchMode = 'profit'"
            >
              {{ t('admin.channels.workbench.modeProfit') }}
            </button>
            <button
              type="button"
              data-testid="workbench-mode-discount"
              class="rounded px-2 py-1 text-xs font-medium transition-colors"
              :class="batchMode === 'discount'
                ? 'bg-primary-600 text-white shadow-sm'
                : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-dark-700'"
              @click="batchMode = 'discount'"
            >
              {{ t('admin.channels.workbench.modeDiscount') }}
            </button>
          </div>

          <!-- Profit Mode Controls -->
          <template v-if="batchMode === 'profit'">
            <select
              v-model="profitMode"
              data-testid="workbench-profit-mode"
              class="input h-7 w-auto py-0 pl-2 pr-7 text-xs"
              :aria-label="t('admin.channels.workbench.profitModeLabel')"
            >
              <option value="target_margin">{{ t('admin.channels.workbench.profitModeTargetMargin') }}</option>
              <option value="cost_markup">{{ t('admin.channels.workbench.profitModeCostMarkup') }}</option>
            </select>

            <label class="inline-flex items-center gap-1 text-gray-600 dark:text-gray-300">
              <span>{{ profitMode === 'target_margin' ? t('admin.channels.workbench.targetMarginLabel') : t('admin.channels.workbench.costMarkupLabel') }}</span>
              <input
                v-model="profitPercent"
                data-testid="workbench-profit-percent"
                type="number"
                step="1"
                min="0"
                :max="profitMode === 'target_margin' ? 99.9 : undefined"
                class="input h-7 w-16 px-2 text-xs font-mono"
                placeholder="10"
              />
              <span>%</span>
            </label>

            <div class="flex flex-wrap items-center gap-1">
              <button
                v-for="pct in QUICK_PROFIT_PERCENTS"
                :key="pct"
                type="button"
                class="rounded border px-1.5 py-0.5 text-[11px] font-medium transition-colors"
                :class="Number(profitPercent) === pct
                  ? 'border-emerald-500 bg-emerald-50 text-emerald-700 dark:border-emerald-500 dark:bg-emerald-900/30 dark:text-emerald-300'
                  : 'border-gray-200 bg-white text-gray-600 hover:border-emerald-400 hover:text-emerald-600 dark:border-dark-600 dark:bg-dark-900 dark:text-gray-300'"
                @click="profitPercent = String(pct)"
              >
                {{ pct }}%
              </button>
            </div>

            <label class="inline-flex cursor-pointer items-center gap-1 rounded border border-blue-200 bg-blue-50/70 px-2 py-1 text-xs text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/30 dark:text-blue-200">
              <input
                v-model="capEnabled"
                data-testid="workbench-cap-enabled"
                type="checkbox"
                class="h-3.5 w-3.5 rounded border-blue-300 text-blue-600 focus:ring-blue-500"
              />
              <span>{{ t('admin.channels.workbench.capToRefLabel') }}</span>
              <input
                v-model="capPercent"
                data-testid="workbench-cap-percent"
                type="number"
                step="1"
                min="1"
                class="input h-5 w-14 bg-white px-1 py-0 font-mono text-[11px] dark:bg-dark-900"
                :disabled="!capEnabled"
              />
              <span>%</span>
            </label>

            <span v-if="profitExampleText" class="text-[11px] text-gray-500 dark:text-gray-400">
              {{ profitExampleText }}
            </span>

            <button
              type="button"
              data-testid="apply-profit-pricing"
              class="btn btn-primary ml-auto h-7 px-3 text-xs"
              :disabled="filteredRows.length === 0"
              @click="applyProfitPricing"
            >
              {{ t('admin.channels.workbench.applyProfitBatch', { count: filteredRows.length }) }}
            </button>
          </template>

          <!-- Discount Mode Controls -->
          <template v-else>
            <select
              v-model="batchBasis"
              class="input h-7 w-auto py-0 pl-2 pr-7 text-xs"
              :aria-label="t('admin.channels.workbench.batchBasis')"
            >
              <option value="ref">{{ t('admin.channels.workbench.basisRef') }}</option>
              <option value="sell">{{ t('admin.channels.workbench.basisSell') }}</option>
            </select>

            <label class="inline-flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
              <span>{{ t('admin.channels.workbench.costDiscount') }}</span>
              <input
                v-model="batchCostRate"
                type="number"
                step="0.05"
                min="0"
                class="input h-7 w-20 px-2 text-xs"
                placeholder="0.2"
                @focus="batchChipTarget = 'cost'"
              />
            </label>

            <label class="inline-flex items-center gap-1.5 text-gray-600 dark:text-gray-300">
              <span>{{ t('admin.channels.workbench.sellDiscount') }}</span>
              <input
                v-model="batchSellRate"
                type="number"
                step="0.05"
                min="0"
                class="input h-7 w-20 px-2 text-xs"
                placeholder="0.3"
                @focus="batchChipTarget = 'sell'"
              />
            </label>

            <div class="flex flex-wrap items-center gap-1">
              <span class="text-[11px] text-gray-400 dark:text-gray-500">
                {{ batchChipTarget === 'cost' ? t('admin.channels.workbench.quickFillCost') : t('admin.channels.workbench.quickFillSell') }}:
              </span>
              <button
                v-for="chip in QUICK_DISCOUNT_CHIPS"
                :key="chip"
                type="button"
                class="rounded border border-gray-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-gray-600 transition-colors hover:border-primary-400 hover:text-primary-600 dark:border-dark-600 dark:bg-dark-900 dark:text-gray-300 dark:hover:border-primary-500 dark:hover:text-primary-400"
                @click="applyQuickChip(chip)"
              >
                {{ chip }}
              </button>
            </div>

            <button
              type="button"
              class="btn btn-primary ml-auto h-7 px-3 text-xs"
              :disabled="filteredRows.length === 0 || (!batchCostRate && !batchSellRate)"
              @click="applyBatchDiscount"
            >
              {{ t('admin.channels.workbench.applyBatch', { count: filteredRows.length }) }}
            </button>
          </template>
        </div>

        <p
          v-if="boundGroups.length === 0 && configuredCostCount > 0"
          class="rounded-md bg-amber-50 px-3 py-1.5 text-xs text-amber-700 dark:bg-amber-900/20 dark:text-amber-300"
        >
          {{ t('admin.channels.workbench.noGroupCostWarning') }}
        </p>
      </div>

      <!-- Scrollable Main Body: Flat Pricing Table + Collapsible Account Overrides -->
      <div class="min-h-0 flex-1 overflow-y-auto px-5 py-3 space-y-4">
        <!-- Main Flat Table -->
        <div class="overflow-x-auto rounded-lg border border-gray-200 dark:border-dark-700">
          <table class="min-w-full divide-y divide-gray-200 text-xs dark:divide-dark-700">
            <thead class="sticky top-0 z-10 bg-gray-50 dark:bg-dark-800">
              <tr>
                <th class="px-3 py-2.5 text-left font-semibold text-gray-600 dark:text-gray-300 min-w-[200px]">
                  {{ t('admin.channels.workbench.colModel') }}
                </th>
                <th class="px-3 py-2.5 text-left font-semibold text-gray-600 dark:text-gray-300 min-w-[165px]">
                  {{ t('admin.channels.workbench.colRefPrice') }}
                </th>
                <th class="px-3 py-2.5 text-left font-semibold text-emerald-700 dark:text-emerald-300 min-w-[240px]">
                  {{ t('admin.channels.workbench.colCostPrice') }}
                </th>
                <th class="px-3 py-2.5 text-left font-semibold text-primary-700 dark:text-primary-300 min-w-[240px]">
                  {{ t('admin.channels.workbench.colSellPrice') }}
                </th>
                <th class="px-3 py-2.5 text-left font-semibold text-gray-600 dark:text-gray-300 w-[148px]">
                  {{ t('admin.channels.workbench.colProfitStatus') }}
                </th>
                <th class="px-3 py-2.5 text-right font-semibold text-gray-600 dark:text-gray-300 w-[115px]">
                  {{ t('admin.channels.workbench.colActions') }}
                </th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100 bg-white dark:divide-dark-700/70 dark:bg-dark-900">
              <tr v-if="filteredRows.length === 0">
                <td colspan="6" class="px-4 py-10 text-center text-sm text-gray-400 dark:text-gray-500">
                  {{ rows.length === 0 ? t('admin.channels.workbench.emptyModels') : t('admin.channels.workbench.emptyFiltered') }}
                </td>
              </tr>

              <tr
                v-for="row in filteredRows"
                :key="row.id"
                class="transition-colors hover:bg-gray-50/70 dark:hover:bg-dark-800/50"
              >
                <!-- Model Name -->
                <td class="px-3 py-2 align-top">
                  <div class="space-y-1">
                    <div class="font-mono text-xs font-medium text-gray-900 dark:text-white break-all">
                      {{ row.model }}
                    </div>
                    <div class="flex flex-wrap items-center gap-1">
                      <span class="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] text-gray-500 dark:bg-dark-700 dark:text-gray-400">
                        {{ extractModelFamily(row.model) }}
                      </span>
                      <span
                        v-if="hasAdvancedPricingFields(row.sell_entry)"
                        class="rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 dark:bg-indigo-900/30 dark:text-indigo-300"
                      >
                        {{ t('admin.channels.workbench.hasAdvancedBadge') }}
                      </span>
                    </div>
                  </div>
                </td>

                <!-- Reference Price ($/M, manual fallback supported) -->
                <td class="px-3 py-2 align-top">
                  <div class="grid grid-cols-2 gap-1.5">
                    <div>
                      <span class="block text-[10px] text-gray-400">{{ t('admin.channels.workbench.shortInput') }}</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        class="input h-7 px-1.5 font-mono text-xs"
                        :value="getRefPrice(row.model).input_price ?? ''"
                        placeholder="-"
                        @input="setRefPriceField(row.model, 'input_price', ($event.target as HTMLInputElement).value)"
                      />
                    </div>
                    <div>
                      <span class="block text-[10px] text-gray-400">{{ t('admin.channels.workbench.shortOutput') }}</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        class="input h-7 px-1.5 font-mono text-xs"
                        :value="getRefPrice(row.model).output_price ?? ''"
                        placeholder="-"
                        @input="setRefPriceField(row.model, 'output_price', ($event.target as HTMLInputElement).value)"
                      />
                    </div>
                  </div>
                </td>

                <!-- Cost Price ($/M: Input / Output / Cache Read + Discount Ratio) -->
                <td class="px-3 py-2 align-top">
                  <div class="grid grid-cols-3 gap-1.5">
                    <div>
                      <span class="block text-[10px] text-gray-400">{{ t('admin.channels.workbench.shortInput') }}</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        class="input h-7 px-1.5 font-mono text-xs"
                        :value="row.cost_input ?? ''"
                        placeholder="-"
                        @input="row.cost_input = parseOptionalPrice(($event.target as HTMLInputElement).value)"
                      />
                    </div>
                    <div>
                      <span class="block text-[10px] text-gray-400">{{ t('admin.channels.workbench.shortOutput') }}</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        class="input h-7 px-1.5 font-mono text-xs"
                        :value="row.cost_output ?? ''"
                        placeholder="-"
                        @input="row.cost_output = parseOptionalPrice(($event.target as HTMLInputElement).value)"
                      />
                    </div>
                    <div>
                      <span class="block text-[10px] text-gray-400">{{ t('admin.channels.workbench.shortCacheRead') }}</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        class="input h-7 px-1.5 font-mono text-xs"
                        :value="row.cost_cache_read ?? ''"
                        placeholder="-"
                        @input="row.cost_cache_read = parseOptionalPrice(($event.target as HTMLInputElement).value)"
                      />
                    </div>
                  </div>
                  <div v-if="rowDiscountText(row.model, row.cost_input, row.cost_output)" class="mt-1 text-[10px] text-emerald-600 dark:text-emerald-400">
                    {{ rowDiscountText(row.model, row.cost_input, row.cost_output) }}
                  </div>
                </td>

                <!-- Sell Price ($/M: Input / Output / Cache Read + Discount Ratio) -->
                <td class="px-3 py-2 align-top">
                  <div class="grid grid-cols-3 gap-1.5">
                    <div>
                      <span class="block text-[10px] text-gray-400">{{ t('admin.channels.workbench.shortInput') }}</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        class="input h-7 px-1.5 font-mono text-xs"
                        :value="row.sell_input ?? ''"
                        placeholder="-"
                        @input="onSellPriceManualInput(row, 'sell_input', ($event.target as HTMLInputElement).value)"
                      />
                    </div>
                    <div>
                      <span class="block text-[10px] text-gray-400">{{ t('admin.channels.workbench.shortOutput') }}</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        class="input h-7 px-1.5 font-mono text-xs"
                        :value="row.sell_output ?? ''"
                        placeholder="-"
                        @input="onSellPriceManualInput(row, 'sell_output', ($event.target as HTMLInputElement).value)"
                      />
                    </div>
                    <div>
                      <span class="block text-[10px] text-gray-400">{{ t('admin.channels.workbench.shortCacheRead') }}</span>
                      <input
                        type="number"
                        step="any"
                        min="0"
                        class="input h-7 px-1.5 font-mono text-xs"
                        :value="row.sell_cache_read ?? ''"
                        placeholder="-"
                        @input="onSellPriceManualInput(row, 'sell_cache_read', ($event.target as HTMLInputElement).value)"
                      />
                    </div>
                  </div>
                  <div v-if="rowDiscountText(row.model, row.sell_input, row.sell_output)" class="mt-1 text-[10px] text-primary-600 dark:text-primary-400">
                    {{ rowDiscountText(row.model, row.sell_input, row.sell_output) }}
                  </div>
                </td>

                <!-- Per-Model Profit % & Status -->
                <td class="px-3 py-2 align-top">
                  <div v-if="!rowHasAnyCostPrice(row)" class="pt-1">
                    <span class="inline-flex items-center rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-300">
                      {{ t('admin.channels.workbench.marginMissingCost') }}
                    </span>
                  </div>
                  <div v-else class="space-y-1">
                    <div class="flex items-center gap-1">
                      <input
                        data-testid="row-profit-input"
                        type="number"
                        step="1"
                        min="0"
                        :max="profitMode === 'target_margin' ? 99.9 : undefined"
                        class="input h-7 w-20 px-1.5 font-mono text-xs"
                        :value="rowProfitInputValue(row)"
                        :placeholder="profitPercent || '10'"
                        @focus="onRowProfitFocus(row)"
                        @input="onRowProfitInput(row, ($event.target as HTMLInputElement).value)"
                        @blur="onRowProfitBlur(row.id)"
                      />
                      <span class="text-[11px] text-gray-400">%</span>
                    </div>
                    <div class="flex flex-wrap items-center gap-1">
                      <span
                        v-if="rowMargin(row).isInverted"
                        class="inline-flex items-center rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700 dark:bg-red-900/30 dark:text-red-300"
                      >
                        {{ t('admin.channels.workbench.marginInverted') }}
                        <template v-if="rowMargin(row).percent !== null"> {{ rowMargin(row).percent }}%</template>
                      </span>
                      <span
                        v-else-if="rowExceedsRef(row).exceeds"
                        class="inline-flex items-center rounded-full bg-red-50 px-1.5 py-0.5 text-[10px] font-semibold text-red-700 dark:bg-red-900/30 dark:text-red-300"
                      >
                        {{ t('admin.channels.workbench.exceedsRefBadge', { ratio: rowExceedsRef(row).ratio }) }}
                      </span>
                      <span
                        v-if="cappedRowIds.has(row.id)"
                        class="inline-flex items-center rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-medium text-blue-700 dark:bg-blue-900/30 dark:text-blue-300"
                      >
                        {{ t('admin.channels.workbench.cappedBadge') }}
                      </span>
                      <span
                        v-if="!rowMargin(row).isInverted && rowMargin(row).percent !== null"
                        class="font-mono text-[10px] text-emerald-600 dark:text-emerald-400"
                      >
                        {{ t('admin.channels.workbench.shortMarginLabel', { percent: rowMargin(row).percent }) }}
                      </span>
                    </div>
                  </div>
                </td>

                <!-- Actions -->
                <td class="px-3 py-2 text-right align-middle">
                  <div class="inline-flex items-center gap-1">
                    <button
                      type="button"
                      class="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors"
                      :class="hasAdvancedPricingFields(row.sell_entry)
                        ? 'border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 dark:border-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300'
                        : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50 dark:border-dark-600 dark:bg-dark-800 dark:text-gray-300 dark:hover:bg-dark-700'"
                      @click="openAdvancedModal(row)"
                    >
                      {{ t('admin.channels.workbench.advanced') }}
                    </button>
                    <button
                      type="button"
                      class="rounded-md p-1 text-gray-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-900/20 dark:hover:text-red-400"
                      :title="t('common.delete')"
                      @click="removeRow(row.id)"
                    >
                      <Icon name="trash" size="sm" />
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <!-- Collapsible Section: Per-Account Cost Overrides -->
        <div class="rounded-lg border border-gray-200 bg-white dark:border-dark-700 dark:bg-dark-900">
          <button
            type="button"
            class="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-gray-50 dark:hover:bg-dark-800"
            @click="overridesExpanded = !overridesExpanded"
          >
            <div class="flex items-center gap-2">
              <Icon
                :name="overridesExpanded ? 'chevronDown' : 'chevronRight'"
                size="sm"
                class="text-gray-400"
              />
              <span class="text-sm font-medium text-gray-800 dark:text-gray-100">
                {{ t('admin.channels.workbench.accountOverridesTitle') }}
              </span>
              <span
                v-if="accountOverrideRules.length > 0"
                class="rounded-full bg-primary-100 px-2 py-0.5 text-xs font-medium text-primary-700 dark:bg-primary-900/30 dark:text-primary-300"
              >
                {{ accountOverrideRules.length }}
              </span>
            </div>
            <span class="text-xs text-gray-400 dark:text-gray-500">
              {{ t('admin.channels.workbench.accountOverridesSubtitle') }}
            </span>
          </button>

          <div
            v-if="overridesExpanded"
            class="space-y-3 border-t border-gray-200 px-4 py-3 dark:border-dark-700"
          >
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs text-gray-500 dark:text-gray-400">
                {{ t('admin.channels.workbench.accountOverridesRuleHint') }}
              </p>
              <button
                type="button"
                class="btn btn-secondary h-7 px-2.5 text-xs"
                @click="addOverrideRule"
              >
                + {{ t('admin.channels.workbench.addOverrideRule') }}
              </button>
            </div>

            <div
              v-if="accountOverrideRules.length === 0"
              class="rounded-lg border border-dashed border-gray-300 px-4 py-5 text-center text-xs text-gray-400 dark:border-dark-600 dark:text-gray-500"
            >
              {{ t('admin.channels.workbench.noOverrideRules') }}
            </div>

            <div
              v-for="rule in accountOverrideRules"
              :key="rule.id"
              class="space-y-3 rounded-lg border border-gray-200 bg-gray-50/70 p-3 dark:border-dark-600 dark:bg-dark-800/60"
            >
              <div class="flex flex-wrap items-center justify-between gap-2">
                <input
                  v-model="rule.name"
                  type="text"
                  class="input h-8 max-w-xs text-xs font-medium"
                  :placeholder="t('admin.channels.workbench.overrideRuleNamePlaceholder')"
                />
                <button
                  type="button"
                  class="text-xs text-red-500 hover:text-red-700"
                  @click="removeOverrideRule(rule.id)"
                >
                  {{ t('common.delete') }}
                </button>
              </div>

              <!-- Account Picker -->
              <div class="space-y-1.5">
                <label class="block text-xs font-medium text-gray-600 dark:text-gray-300">
                  {{ t('admin.channels.workbench.overrideAccountsLabel') }}
                </label>
                <div class="flex flex-wrap items-center gap-1.5">
                  <span
                    v-for="accId in rule.account_ids"
                    :key="accId"
                    class="inline-flex items-center gap-1 rounded-full bg-primary-100 px-2.5 py-0.5 text-xs font-medium text-primary-700 dark:bg-primary-900/30 dark:text-primary-300"
                  >
                    {{ accountNameCache[accId] ? `${accountNameCache[accId]} (#${accId})` : `#${accId}` }}
                    <button
                      type="button"
                      class="hover:text-red-500"
                      @click="removeOverrideAccount(rule, accId)"
                    >
                      ×
                    </button>
                  </span>
                </div>
                <div class="relative max-w-sm">
                  <input
                    type="text"
                    class="input h-8 text-xs"
                    :value="overrideSearchQuery[rule.id] || ''"
                    :placeholder="t('admin.channels.workbench.searchAccountPlaceholder')"
                    @input="handleOverrideAccountSearch(rule.id, ($event.target as HTMLInputElement).value)"
                    @focus="handleOverrideAccountSearch(rule.id, overrideSearchQuery[rule.id] || '')"
                  />
                  <div
                    v-if="overrideDropdownOpen[rule.id] && (overrideSearchResults[rule.id]?.length || overrideSearchLoading[rule.id])"
                    class="absolute z-20 mt-1 max-h-44 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg dark:border-dark-600 dark:bg-dark-800"
                  >
                    <div
                      v-if="overrideSearchLoading[rule.id]"
                      class="px-3 py-2 text-xs text-gray-400"
                    >
                      {{ t('common.loading') }}
                    </div>
                    <button
                      v-for="acc in overrideSearchResults[rule.id] || []"
                      :key="acc.id"
                      type="button"
                      class="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs hover:bg-gray-100 dark:hover:bg-dark-700"
                      @click="addOverrideAccount(rule, acc)"
                    >
                      <span class="truncate font-medium text-gray-800 dark:text-gray-200">{{ acc.name }}</span>
                      <span class="ml-2 flex-shrink-0 font-mono text-[11px] text-gray-400">#{{ acc.id }}</span>
                    </button>
                  </div>
                </div>
              </div>

              <!-- Per-model Override Pricing Table -->
              <div class="space-y-1.5">
                <div class="flex items-center justify-between">
                  <span class="text-xs font-medium text-gray-600 dark:text-gray-300">
                    {{ t('admin.channels.workbench.overrideModelsLabel') }}
                  </span>
                  <button
                    type="button"
                    class="text-xs font-medium text-primary-600 hover:text-primary-700 dark:text-primary-400"
                    @click="addOverrideItem(rule)"
                  >
                    + {{ t('admin.channels.workbench.addOverrideModel') }}
                  </button>
                </div>

                <div v-if="rule.items.length > 0" class="space-y-1.5">
                  <div
                    v-for="item in rule.items"
                    :key="item.id"
                    class="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center"
                  >
                    <div class="sm:col-span-4">
                      <input
                        v-model="item.model"
                        :list="`wb-models-${rule.id}`"
                        type="text"
                        class="input h-7 font-mono text-xs"
                        :placeholder="t('admin.channels.workbench.newModelPlaceholder')"
                      />
                    </div>
                    <div class="sm:col-span-2">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        class="input h-7 font-mono text-xs"
                        :value="item.input_price ?? ''"
                        :placeholder="t('admin.channels.workbench.shortInput')"
                        @input="item.input_price = parseOptionalPrice(($event.target as HTMLInputElement).value)"
                      />
                    </div>
                    <div class="sm:col-span-2">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        class="input h-7 font-mono text-xs"
                        :value="item.output_price ?? ''"
                        :placeholder="t('admin.channels.workbench.shortOutput')"
                        @input="item.output_price = parseOptionalPrice(($event.target as HTMLInputElement).value)"
                      />
                    </div>
                    <div class="sm:col-span-3">
                      <input
                        type="number"
                        step="any"
                        min="0"
                        class="input h-7 font-mono text-xs"
                        :value="item.cache_read_price ?? ''"
                        :placeholder="t('admin.channels.workbench.shortCacheRead')"
                        @input="item.cache_read_price = parseOptionalPrice(($event.target as HTMLInputElement).value)"
                      />
                    </div>
                    <div class="sm:col-span-1 text-right">
                      <button
                        type="button"
                        class="rounded p-1 text-gray-400 hover:text-red-500"
                        @click="removeOverrideItem(rule, item.id)"
                      >
                        <Icon name="trash" size="xs" />
                      </button>
                    </div>
                  </div>
                  <datalist :id="`wb-models-${rule.id}`">
                    <option v-for="r in rows" :key="r.id" :value="r.model" />
                  </datalist>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex w-full flex-wrap items-center justify-between gap-3">
        <div class="flex flex-wrap items-center gap-3 text-xs text-gray-600 dark:text-gray-300">
          <span>
            {{
              t('admin.channels.workbench.footerSummary', {
                total: rows.length,
                costCount: configuredCostCount,
                overrideCount: activeOverrideCount
              })
            }}
          </span>
          <span
            v-if="invertedCount > 0"
            class="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 font-medium text-red-700 dark:bg-red-900/30 dark:text-red-300"
          >
            {{ t('admin.channels.workbench.footerInvertedWarning', { count: invertedCount }) }}
          </span>
          <span
            v-if="exceedsRefCount > 0"
            class="inline-flex items-center rounded-full bg-red-50 px-2 py-0.5 font-medium text-red-700 dark:bg-red-900/30 dark:text-red-300"
          >
            {{ t('admin.channels.workbench.footerExceedsRefWarning', { count: exceedsRefCount }) }}
          </span>
        </div>

        <div class="flex items-center gap-2">
          <button
            type="button"
            class="btn btn-secondary"
            :disabled="saving"
            @click="handleClose"
          >
            {{ t('common.cancel') }}
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="saving || !workingChannel"
            @click="handleSave"
          >
            {{ saving ? t('common.saving') : t('admin.channels.workbench.saveAndApply') }}
          </button>
        </div>
      </div>
    </template>
  </BaseDialog>

  <!-- Advanced Pricing Sub-Modal -->
  <BaseDialog
    :show="advancedModalOpen"
    :title="t('admin.channels.workbench.advancedModalTitle', { model: advancedEditingModel })"
    width="extra-wide"
    :z-index="60"
    :close-on-escape="true"
    @close="closeAdvancedModal"
  >
    <div v-if="advancedDraft" class="space-y-3">
      <p class="text-xs text-gray-500 dark:text-gray-400">
        {{ t('admin.channels.workbench.advancedModalHint') }}
      </p>
      <PricingEntryCard
        :entry="advancedDraft"
        :platform="activePlatform"
        :notice-user-id="noticeUserId"
        enable-time-pricing
        enable-tier-multipliers
        initial-expanded
        @update="advancedDraft = $event"
        @remove="handleRemoveFromAdvanced"
      />
    </div>
    <template #footer>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn btn-secondary" @click="closeAdvancedModal">
          {{ t('common.cancel') }}
        </button>
        <button type="button" class="btn btn-primary" @click="applyAdvancedModal">
          {{ t('admin.channels.workbench.applyAdvanced') }}
        </button>
      </div>
    </template>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed, onUnmounted, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { adminAPI } from '@/api/admin'
import type { Channel } from '@/api/admin/channels'
import type { Account, AdminGroup, GroupPlatform } from '@/types'
import { useAppStore } from '@/stores/app'
import { extractApiErrorMessage } from '@/utils/apiError'
import { platformLabel as catalogPlatformLabel } from '@/utils/platformColors'
import { listPlatformIds } from '@/constants/platformCatalog'
import BaseDialog from '@/components/common/BaseDialog.vue'
import Icon from '@/components/icons/Icon.vue'
import PlatformIcon from '@/components/common/PlatformIcon.vue'
import PricingEntryCard from './PricingEntryCard.vue'
import { perTokenToMTok, type PricingFormEntry } from './types'
import {
  applyDiscount,
  applyProfitMargin,
  applyProfitPricingToRow,
  buildWorkbenchUpdateRequest,
  checkExceedsRefPrice,
  clonePricingFormEntry,
  computeDiscountRatio,
  computeMargin,
  computeProfitPercent,
  createEmptyPricingFormEntry,
  extractModelFamily,
  extractSavedRefPrices,
  extractWorkbenchState,
  formatDiscountLabel,
  getChannelActivePlatforms,
  hasAdvancedPricingFields,
  nextWorkbenchId,
  parseOptionalPrice,
  QUICK_PROFIT_PERCENTS,
  rowHasAnyCostPrice,
  type ModelFamily,
  type ProfitPricingMode,
  type RefPriceMTok,
  type WorkbenchAccountOverrideRule,
  type WorkbenchPricingRow
} from './pricingWorkbenchUtils'

const QUICK_DISCOUNT_CHIPS = [0.2, 0.3, 0.4, 0.5, 0.8, 1.0]

// Module-level cache for official reference prices ($/1M tokens)
const officialRefPriceCache = reactive<Record<string, RefPriceMTok>>({})

const props = withDefaults(
  defineProps<{
    show: boolean
    channel: Channel | null
    allGroups: AdminGroup[]
    noticeUserId?: number | null
  }>(),
  {
    noticeUserId: null
  }
)

const emit = defineEmits<{
  close: []
  saved: [channel: Channel]
}>()

const { t } = useI18n()
const appStore = useAppStore()

const platformOrder = computed<GroupPlatform[]>(() => listPlatformIds())

const workingChannel = ref<Channel | null>(null)
const activePlatform = ref<GroupPlatform>('openai')
const addedEmptyPlatforms = ref<GroupPlatform[]>([])
const rows = ref<WorkbenchPricingRow[]>([])
const accountOverrideRules = ref<WorkbenchAccountOverrideRule[]>([])

const searchText = ref('')
const selectedFamily = ref<'ALL' | ModelFamily>('ALL')
const newModelName = ref('')

// Batch mode & controls
const batchMode = ref<'profit' | 'discount'>('profit')
const profitMode = ref<ProfitPricingMode>('target_margin')
const profitPercent = ref<string>('10')
const capEnabled = ref(true)
const capPercent = ref<string>('100')
const onlyAbnormalRows = ref(false)
const cappedRowIds = reactive(new Set<string>())
const manualRefPrices = reactive<Record<string, RefPriceMTok>>({})
const focusedRowProfitId = ref<string | null>(null)
const rowProfitDrafts = reactive<Record<string, string>>({})
const batchBasis = ref<'ref' | 'sell'>('ref')
const batchCostRate = ref<string>('')
const batchSellRate = ref<string>('')
const batchChipTarget = ref<'cost' | 'sell'>('cost')

const profitExampleText = computed(() => {
  const pct = parseOptionalPrice(profitPercent.value)
  if (pct === null) return ''
  const result = applyProfitMargin(1, pct, profitMode.value)
  if (result === null) return ''
  const key = profitMode.value === 'target_margin'
    ? 'admin.channels.workbench.profitExampleMargin'
    : 'admin.channels.workbench.profitExampleMarkup'
  return t(key, { price: result.toFixed(4).replace(/\.?0+$/, ''), percent: pct })
})

// Reference price fetch state
const fetchingRefPrices = ref(false)
const refFetchDone = ref(0)
const refFetchTotal = ref(0)

// Account overrides UI state
const overridesExpanded = ref(false)
const accountNameCache = reactive<Record<number, string>>({})
const overrideSearchQuery = reactive<Record<string, string>>({})
const overrideSearchResults = reactive<Record<string, Account[]>>({})
const overrideSearchLoading = reactive<Record<string, boolean>>({})
const overrideDropdownOpen = reactive<Record<string, boolean>>({})
const overrideSearchTimers = new Map<string, ReturnType<typeof setTimeout>>()

// Advanced sub-modal state
const advancedModalOpen = ref(false)
const advancedRowId = ref<string | null>(null)
const advancedDraft = ref<PricingFormEntry | null>(null)

const saving = ref(false)

const groupById = computed(() => {
  const map = new Map<number, AdminGroup>()
  for (const g of props.allGroups) {
    map.set(g.id, g)
  }
  return map
})

const boundGroups = computed(() => {
  if (!workingChannel.value) return []
  return (workingChannel.value.group_ids || []).map(id => {
    const g = groupById.value.get(id)
    return { id, name: g?.name || `#${id}` }
  })
})

const visiblePlatforms = computed<GroupPlatform[]>(() => {
  if (!workingChannel.value) return ['openai']
  const base = getChannelActivePlatforms(workingChannel.value, platformOrder.value)
  const set = new Set<GroupPlatform>([...base, ...addedEmptyPlatforms.value, activePlatform.value])
  return platformOrder.value.filter(p => set.has(p))
})

const inactivePlatforms = computed<GroupPlatform[]>(() => {
  const visible = new Set(visiblePlatforms.value)
  return platformOrder.value.filter(p => !visible.has(p))
})

function platformRowCount(platform: GroupPlatform): number {
  if (platform === activePlatform.value) return rows.value.length
  if (!workingChannel.value) return 0
  const models = new Set<string>()
  for (const p of workingChannel.value.model_pricing || []) {
    if ((p.platform || 'anthropic') === platform) {
      for (const m of p.models || []) {
        if (m.trim()) models.add(m.trim())
      }
    }
  }
  return models.size
}

const availableFamilies = computed(() => {
  const counts = new Map<ModelFamily, number>()
  for (const row of rows.value) {
    const fam = extractModelFamily(row.model)
    counts.set(fam, (counts.get(fam) || 0) + 1)
  }
  return [...counts.entries()].map(([name, count]) => ({ name, count }))
})

const filteredRows = computed(() => {
  const q = searchText.value.trim().toLowerCase()
  return rows.value.filter(row => {
    if (onlyAbnormalRows.value) {
      const abnormal = rowMargin(row).isInverted || rowExceedsRef(row).exceeds
      if (!abnormal) return false
    }
    if (selectedFamily.value !== 'ALL' && extractModelFamily(row.model) !== selectedFamily.value) {
      return false
    }
    if (q && !row.model.toLowerCase().includes(q)) {
      return false
    }
    return true
  })
})

const configuredCostCount = computed(() =>
  rows.value.filter(r => rowHasAnyCostPrice(r)).length
)

const activeOverrideCount = computed(() =>
  accountOverrideRules.value.filter(r => r.account_ids.length > 0 && r.items.some(i => i.model.trim() !== '')).length
)

const invertedCount = computed(() =>
  rows.value.filter(r => computeMargin(r.sell_input, r.sell_output, r.cost_input, r.cost_output).isInverted).length
)

const exceedsRefCount = computed(() =>
  rows.value.filter(r => rowExceedsRef(r).exceeds).length
)

const abnormalRowCount = computed(() =>
  rows.value.filter(r => rowMargin(r).isInverted || rowExceedsRef(r).exceeds).length
)

function rowMargin(row: WorkbenchPricingRow) {
  return computeMargin(row.sell_input, row.sell_output, row.cost_input, row.cost_output)
}

function rowExceedsRef(row: WorkbenchPricingRow) {
  return checkExceedsRefPrice(row.sell_input, row.sell_output, officialRefPriceCache[row.model] ?? null)
}

function currentCapOptions() {
  const maxRef = parseOptionalPrice(capPercent.value)
  return {
    enabled: capEnabled.value && maxRef !== null && maxRef > 0,
    maxRefPercent: maxRef ?? 100,
    refPrices: officialRefPriceCache
  }
}

function rowProfitInputValue(row: WorkbenchPricingRow): string {
  if (focusedRowProfitId.value === row.id && row.id in rowProfitDrafts) {
    return rowProfitDrafts[row.id]
  }
  const pct = computeProfitPercent(row.sell_input, row.sell_output, row.cost_input, row.cost_output, profitMode.value)
  return pct !== null ? String(pct) : ''
}

function onRowProfitFocus(row: WorkbenchPricingRow) {
  focusedRowProfitId.value = row.id
  const pct = computeProfitPercent(row.sell_input, row.sell_output, row.cost_input, row.cost_output, profitMode.value)
  rowProfitDrafts[row.id] = pct !== null ? String(pct) : ''
}

function onRowProfitInput(row: WorkbenchPricingRow, raw: string) {
  rowProfitDrafts[row.id] = raw
  const pct = parseOptionalPrice(raw)
  if (pct === null) return
  if (profitMode.value === 'target_margin' && pct >= 100) return
  const res = applyProfitPricingToRow(
    row,
    pct,
    profitMode.value,
    officialRefPriceCache[row.model] ?? null,
    currentCapOptions()
  )
  if (res.capped) {
    cappedRowIds.add(row.id)
  } else {
    cappedRowIds.delete(row.id)
  }
}

function onRowProfitBlur(rowId: string) {
  if (focusedRowProfitId.value === rowId) {
    focusedRowProfitId.value = null
  }
  delete rowProfitDrafts[rowId]
}

function onSellPriceManualInput(
  row: WorkbenchPricingRow,
  field: 'sell_input' | 'sell_output' | 'sell_cache_read',
  raw: string
) {
  row[field] = parseOptionalPrice(raw)
  cappedRowIds.delete(row.id)
}

const advancedEditingModel = computed(() => {
  const found = rows.value.find(r => r.id === advancedRowId.value)
  return found?.model || ''
})

function initFromChannel(ch: Channel) {
  workingChannel.value = JSON.parse(JSON.stringify(ch)) as Channel
  addedEmptyPlatforms.value = []
  searchText.value = ''
  selectedFamily.value = 'ALL'
  onlyAbnormalRows.value = false
  cappedRowIds.clear()
  Object.keys(manualRefPrices).forEach(k => delete manualRefPrices[k])
  const savedRefs = extractSavedRefPrices(workingChannel.value)
  for (const [m, rp] of Object.entries(savedRefs)) {
    officialRefPriceCache[m] = rp
    manualRefPrices[m] = rp
  }
  newModelName.value = ''
  batchCostRate.value = ''
  batchSellRate.value = ''
  batchBasis.value = 'ref'

  const activeList = getChannelActivePlatforms(workingChannel.value, platformOrder.value)
  const preferred =
    activeList.find(p =>
      (workingChannel.value?.model_pricing || []).some(mp => (mp.platform || 'anthropic') === p)
    ) || activeList[0] || 'openai'

  activePlatform.value = preferred
  loadPlatformState(preferred)
  batchMode.value = configuredCostCount.value > 0 ? 'profit' : 'discount'
  void fetchOfficialRefPrices(true)
}

function loadPlatformState(platform: GroupPlatform) {
  if (!workingChannel.value) return
  const state = extractWorkbenchState(workingChannel.value, platform)
  rows.value = state.rows
  accountOverrideRules.value = state.accountOverrideRules
  overridesExpanded.value = state.accountOverrideRules.length > 0
  selectedFamily.value = 'ALL'
  void resolveOverrideAccountNames()
}

function commitActivePlatformToWorkingChannel() {
  if (!workingChannel.value) return
  const req = buildWorkbenchUpdateRequest(
    workingChannel.value,
    activePlatform.value,
    rows.value,
    accountOverrideRules.value
  )
  workingChannel.value = {
    ...workingChannel.value,
    model_pricing: req.model_pricing || [],
    account_stats_pricing_rules: req.account_stats_pricing_rules || []
  }
}

function switchPlatform(platform: GroupPlatform) {
  if (platform === activePlatform.value) return
  commitActivePlatformToWorkingChannel()
  activePlatform.value = platform
  loadPlatformState(platform)
}

function handleAddPlatformSelect(event: Event) {
  const select = event.target as HTMLSelectElement
  const plat = select.value as GroupPlatform
  if (!plat) return
  if (!addedEmptyPlatforms.value.includes(plat)) {
    addedEmptyPlatforms.value.push(plat)
  }
  switchPlatform(plat)
  select.value = ''
}

watch(
  () => [props.show, props.channel] as const,
  ([isOpen, ch]) => {
    if (isOpen && ch) {
      initFromChannel(ch)
    }
  },
  { immediate: true }
)

function getRefPrice(model: string): RefPriceMTok {
  return officialRefPriceCache[model] || { input_price: null, output_price: null, cache_read_price: null }
}

function setRefPriceField(model: string, field: 'input_price' | 'output_price', raw: string) {
  const existing = officialRefPriceCache[model] || {
    input_price: null,
    output_price: null,
    cache_read_price: null
  }
  const updated: RefPriceMTok = {
    ...existing,
    [field]: parseOptionalPrice(raw)
  }
  officialRefPriceCache[model] = updated
  manualRefPrices[model] = updated
}

function rowDiscountText(
  model: string,
  inputVal: number | null,
  outputVal: number | null
): string {
  const refPrice = officialRefPriceCache[model]
  if (!refPrice) return ''
  const outRatio = computeDiscountRatio(outputVal, refPrice.output_price)
  const inRatio = computeDiscountRatio(inputVal, refPrice.input_price)
  if (inRatio !== null && outRatio !== null) {
    if (Math.abs(inRatio - outRatio) < 0.015) {
      return formatDiscountLabel(outRatio)
    }
    return `${t('admin.channels.workbench.shortInput')} ${formatDiscountLabel(inRatio)} / ${t('admin.channels.workbench.shortOutput')} ${formatDiscountLabel(outRatio)}`
  }
  if (outRatio !== null) return formatDiscountLabel(outRatio)
  if (inRatio !== null) return formatDiscountLabel(inRatio)
  return ''
}

function addNewModelRow() {
  const model = newModelName.value.trim()
  if (!model) return
  if (rows.value.some(r => r.model.toLowerCase() === model.toLowerCase())) {
    appStore.showError(t('admin.channels.workbench.duplicateModelError', { model }))
    return
  }
  rows.value.unshift({
    id: nextWorkbenchId('row'),
    model,
    sell_input: null,
    sell_output: null,
    sell_cache_read: null,
    cost_input: null,
    cost_output: null,
    cost_cache_read: null,
    sell_entry: createEmptyPricingFormEntry(model),
    cost_entry: null
  })
  newModelName.value = ''
  if (!officialRefPriceCache[model]) {
    void fetchSingleRefPrice(model)
  }
}

function removeRow(rowId: string) {
  rows.value = rows.value.filter(r => r.id !== rowId)
}

async function fetchSingleRefPrice(model: string): Promise<boolean> {
  try {
    const res = await adminAPI.channels.getModelDefaultPricing(model)
    if (res.found) {
      officialRefPriceCache[model] = {
        input_price: perTokenToMTok(res.input_price ?? null),
        output_price: perTokenToMTok(res.output_price ?? null),
        cache_read_price: perTokenToMTok(res.cache_read_price ?? null),
        found: true
      }
      return true
    }
    if (!officialRefPriceCache[model]) {
      officialRefPriceCache[model] = {
        input_price: null,
        output_price: null,
        cache_read_price: null,
        found: false
      }
    }
    return false
  } catch {
    return false
  }
}

async function fetchOfficialRefPrices(silent = false) {
  const models = [...new Set(rows.value.map(r => r.model.trim()).filter(Boolean))]
  const toFetch = models.filter(m => !officialRefPriceCache[m]?.found)
  if (toFetch.length === 0) {
    if (!silent) {
      appStore.showSuccess(t('admin.channels.workbench.refPricesUpToDate'))
    }
    return
  }

  fetchingRefPrices.value = true
  refFetchDone.value = 0
  refFetchTotal.value = toFetch.length

  let foundCount = 0
  let cursor = 0
  const concurrency = Math.min(5, toFetch.length)

  async function worker() {
    while (cursor < toFetch.length) {
      const idx = cursor
      cursor += 1
      const ok = await fetchSingleRefPrice(toFetch[idx])
      if (ok) foundCount += 1
      refFetchDone.value += 1
    }
  }

  await Promise.all(Array.from({ length: concurrency }, () => worker()))
  fetchingRefPrices.value = false
  if (!silent) {
    appStore.showSuccess(
      t('admin.channels.workbench.fetchRefDone', { found: foundCount, total: toFetch.length })
    )
  }
}

function applyProfitPricing() {
  const pct = parseOptionalPrice(profitPercent.value)
  if (pct === null) {
    appStore.showError(t('admin.channels.workbench.profitPercentInvalid'))
    return
  }
  if (profitMode.value === 'target_margin' && pct >= 100) {
    appStore.showError(t('admin.channels.workbench.profitMarginLimitError'))
    return
  }
  const capOpts = currentCapOptions()
  let updated = 0
  let skipped = 0
  let capped = 0
  for (const row of filteredRows.value) {
    const res = applyProfitPricingToRow(
      row,
      pct,
      profitMode.value,
      officialRefPriceCache[row.model] ?? null,
      capOpts
    )
    if (res.updated) {
      updated += 1
      if (res.capped) {
        capped += 1
        cappedRowIds.add(row.id)
      } else {
        cappedRowIds.delete(row.id)
      }
    } else {
      skipped += 1
    }
  }
  if (updated > 0) {
    if (capped > 0) {
      appStore.showSuccess(
        t('admin.channels.workbench.profitAppliedWithCap', { updated, capped, skipped })
      )
    } else {
      appStore.showSuccess(
        skipped > 0
          ? t('admin.channels.workbench.profitAppliedWithSkip', { updated, skipped })
          : t('admin.channels.workbench.profitApplied', { updated })
      )
    }
  } else {
    appStore.showError(t('admin.channels.workbench.profitNoCostPrice'))
  }
}

function applyQuickChip(rate: number) {
  if (batchChipTarget.value === 'sell') {
    batchSellRate.value = String(rate)
  } else {
    batchCostRate.value = String(rate)
  }
}

function applyBatchDiscount() {
  const costRate = parseOptionalPrice(batchCostRate.value)
  const sellRate = parseOptionalPrice(batchSellRate.value)
  if (costRate === null && sellRate === null) return

  let updatedCount = 0
  let skippedNoBase = 0

  for (const row of filteredRows.value) {
    const baseIn = batchBasis.value === 'ref' ? getRefPrice(row.model).input_price : row.sell_input
    const baseOut = batchBasis.value === 'ref' ? getRefPrice(row.model).output_price : row.sell_output
    const baseCache =
      batchBasis.value === 'ref' ? getRefPrice(row.model).cache_read_price : row.sell_cache_read

    if (baseIn === null && baseOut === null && baseCache === null) {
      skippedNoBase += 1
      continue
    }

    if (costRate !== null) {
      if (baseIn !== null) row.cost_input = applyDiscount(baseIn, costRate)
      if (baseOut !== null) row.cost_output = applyDiscount(baseOut, costRate)
      if (baseCache !== null) row.cost_cache_read = applyDiscount(baseCache, costRate)
    }

    if (sellRate !== null) {
      if (baseIn !== null) row.sell_input = applyDiscount(baseIn, sellRate)
      if (baseOut !== null) row.sell_output = applyDiscount(baseOut, sellRate)
      if (baseCache !== null) row.sell_cache_read = applyDiscount(baseCache, sellRate)
    }

    updatedCount += 1
  }

  if (updatedCount > 0) {
    appStore.showSuccess(
      skippedNoBase > 0
        ? t('admin.channels.workbench.batchAppliedWithSkip', {
            updated: updatedCount,
            skipped: skippedNoBase
          })
        : t('admin.channels.workbench.batchApplied', { updated: updatedCount })
    )
  } else {
    appStore.showError(t('admin.channels.workbench.batchNoBasePrice'))
  }
}

// ── Advanced sub-modal ──
function openAdvancedModal(row: WorkbenchPricingRow) {
  advancedRowId.value = row.id
  const draft = clonePricingFormEntry(row.sell_entry, [row.model])
  draft.input_price = row.sell_input
  draft.output_price = row.sell_output
  draft.cache_read_price = row.sell_cache_read
  advancedDraft.value = draft
  advancedModalOpen.value = true
}

function closeAdvancedModal() {
  advancedModalOpen.value = false
  advancedRowId.value = null
  advancedDraft.value = null
}

function applyAdvancedModal() {
  if (!advancedRowId.value || !advancedDraft.value) {
    closeAdvancedModal()
    return
  }
  const row = rows.value.find(r => r.id === advancedRowId.value)
  if (row) {
    const updatedModel = advancedDraft.value.models[0]?.trim() || row.model
    row.model = updatedModel
    row.sell_input = parseOptionalPrice(advancedDraft.value.input_price)
    row.sell_output = parseOptionalPrice(advancedDraft.value.output_price)
    row.sell_cache_read = parseOptionalPrice(advancedDraft.value.cache_read_price)
    row.sell_entry = clonePricingFormEntry(advancedDraft.value, [updatedModel])
  }
  closeAdvancedModal()
}

function handleRemoveFromAdvanced() {
  if (advancedRowId.value) {
    removeRow(advancedRowId.value)
  }
  closeAdvancedModal()
}

// ── Account Override Rules ──
function addOverrideRule() {
  overridesExpanded.value = true
  accountOverrideRules.value.push({
    id: nextWorkbenchId('ov-rule'),
    name: '',
    account_ids: [],
    items: [
      {
        id: nextWorkbenchId('ov-item'),
        model: rows.value[0]?.model || '',
        input_price: null,
        output_price: null,
        cache_read_price: null,
        source_entry: null
      }
    ]
  })
}

function removeOverrideRule(ruleId: string) {
  accountOverrideRules.value = accountOverrideRules.value.filter(r => r.id !== ruleId)
}

function addOverrideItem(rule: WorkbenchAccountOverrideRule) {
  rule.items.push({
    id: nextWorkbenchId('ov-item'),
    model: '',
    input_price: null,
    output_price: null,
    cache_read_price: null,
    source_entry: null
  })
}

function removeOverrideItem(rule: WorkbenchAccountOverrideRule, itemId: string) {
  rule.items = rule.items.filter(i => i.id !== itemId)
}

function removeOverrideAccount(rule: WorkbenchAccountOverrideRule, accId: number) {
  rule.account_ids = rule.account_ids.filter(id => id !== accId)
}

function addOverrideAccount(rule: WorkbenchAccountOverrideRule, acc: Account) {
  if (!rule.account_ids.includes(acc.id)) {
    rule.account_ids.push(acc.id)
  }
  accountNameCache[acc.id] = acc.name
  overrideSearchQuery[rule.id] = ''
  overrideDropdownOpen[rule.id] = false
}

function handleOverrideAccountSearch(ruleId: string, query: string) {
  overrideSearchQuery[ruleId] = query
  overrideDropdownOpen[ruleId] = true

  const prev = overrideSearchTimers.get(ruleId)
  if (prev) clearTimeout(prev)

  const timer = setTimeout(async () => {
    overrideSearchLoading[ruleId] = true
    try {
      const res = await adminAPI.accounts.list(1, 20, { search: query.trim() || undefined })
      overrideSearchResults[ruleId] = res.items || []
    } catch {
      overrideSearchResults[ruleId] = []
    } finally {
      overrideSearchLoading[ruleId] = false
    }
  }, 220)
  overrideSearchTimers.set(ruleId, timer)
}

async function resolveOverrideAccountNames() {
  const missingIds = new Set<number>()
  for (const rule of accountOverrideRules.value) {
    for (const id of rule.account_ids) {
      if (!accountNameCache[id]) missingIds.add(id)
    }
  }
  if (missingIds.size === 0 || !adminAPI.accounts?.getById) return
  const ids = [...missingIds]
  const results = await Promise.allSettled(ids.map(id => adminAPI.accounts.getById(id)))
  results.forEach((res, idx) => {
    if (res.status === 'fulfilled' && res.value?.name) {
      accountNameCache[ids[idx]] = res.value.name
    }
  })
}

// ── Save & Close ──
function handleClose() {
  if (saving.value) return
  emit('close')
}

async function handleSave() {
  if (saving.value || !workingChannel.value) return
  saving.value = true
  try {
    const req = buildWorkbenchUpdateRequest(
      workingChannel.value,
      activePlatform.value,
      rows.value,
      accountOverrideRules.value,
      { savedRefPrices: { ...manualRefPrices } }
    )
    const updated = await adminAPI.channels.update(workingChannel.value.id, req)
    appStore.showSuccess(t('admin.channels.workbench.saveSuccess'))
    emit('saved', updated)
    emit('close')
  } catch (error: unknown) {
    appStore.showError(
      extractApiErrorMessage(error, t('admin.channels.updateError', 'Failed to update channel'))
    )
  } finally {
    saving.value = false
  }
}

onUnmounted(() => {
  for (const timer of overrideSearchTimers.values()) {
    clearTimeout(timer)
  }
  overrideSearchTimers.clear()
})
</script>
