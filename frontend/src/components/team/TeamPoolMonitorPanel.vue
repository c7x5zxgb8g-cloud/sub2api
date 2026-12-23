<template>
  <div class="space-y-5" data-testid="team-pool-monitor-panel">
    <!-- ==================== Top Toolbar ==================== -->
    <div class="surface-card flex flex-wrap items-center justify-between gap-3 p-4 sm:px-5">
      <div class="flex flex-wrap items-center gap-3">
        <!-- Platform Filter -->
        <div class="flex items-center gap-1" role="tablist" aria-label="监控平台筛选">
          <button
            v-for="item in platformOptions"
            :key="item.value"
            type="button"
            role="tab"
            :aria-selected="platformFilter === item.value"
            class="rounded-full border px-3 py-1 text-xs font-medium transition-colors"
            :class="platformFilter === item.value
              ? 'border-primary-500 bg-primary-50 text-primary-800 dark:bg-primary-900/30 dark:text-primary-200'
              : 'border-default bg-transparent text-muted hover:bg-muted/40 hover:text-highlighted'"
            :data-testid="`monitor-platform-${item.value}`"
            @click="setPlatformFilter(item.value)"
          >
            {{ item.label }}
          </button>
        </div>

        <!-- Time Range -->
        <div class="flex items-center gap-1 rounded-lg border border-default bg-muted/20 p-0.5">
          <button
            v-for="range in rangeOptions"
            :key="range.hours"
            type="button"
            class="rounded-md px-2.5 py-1 text-xs font-medium tabular-nums transition-colors"
            :class="selectedHours === range.hours
              ? 'bg-white text-highlighted shadow-sm dark:bg-dark-800'
              : 'text-muted hover:text-highlighted'"
            :data-testid="`monitor-range-${range.hours}h`"
            @click="setTimeRange(range.hours)"
          >
            {{ range.label }}
          </button>
        </div>
      </div>

      <div class="flex flex-wrap items-center gap-3">
        <div class="flex items-center gap-2 text-xs text-muted">
          <USwitch v-model="autoRefresh" label="自动刷新 (15s)" data-testid="monitor-autorefresh-switch" />
          <span v-if="autoRefresh && pageHidden" class="text-[11px] text-amber-600 dark:text-amber-300">
            后台暂停
          </span>
        </div>
        <span v-if="overview?.generated_at" class="text-[11px] tabular-nums text-muted">
          更新于 {{ formatTeamDateTime(overview.generated_at) }}
        </span>
        <UButton
          color="neutral"
          variant="outline"
          size="xs"
          icon="i-lucide-refresh-cw"
          label="立即刷新"
          :loading="refreshing"
          data-testid="monitor-refresh-btn"
          @click="refreshAll"
        />
      </div>
    </div>

    <UAlert
      v-if="loadError"
      color="error"
      variant="subtle"
      icon="i-lucide-circle-alert"
      title="加载实时监控数据失败"
      :description="loadError"
    >
      <template #actions>
        <UButton color="error" size="xs" label="重试" @click="refreshAll" />
      </template>
    </UAlert>

    <UAlert
      v-if="overview?.warnings?.length"
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      title="部分监控指标降级"
      :description="overview.warnings.join('；')"
    />

    <!-- ==================== Health & KPI Cards ==================== -->
    <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      <div class="surface-card p-4">
        <p class="text-xs text-muted">健康槽位</p>
        <div class="mt-1.5 flex items-baseline gap-1.5">
          <span class="text-xl font-semibold tabular-nums text-emerald-600 dark:text-emerald-400" data-testid="monitor-kpi-healthy">
            {{ summary.healthy_slots }}
          </span>
          <span class="text-xs tabular-nums text-muted">/ {{ summary.total_slots }} 总槽位</span>
        </div>
        <p class="mt-1 text-[11px] tabular-nums text-muted">
          在线 {{ summary.online_slots }} · 可调度 {{ summary.schedulable_slots }}
        </p>
      </div>

      <div class="surface-card p-4">
        <p class="text-xs text-muted">冷却 / 熔断槽位</p>
        <div class="mt-1.5 flex items-baseline gap-1.5">
          <span
            class="text-xl font-semibold tabular-nums"
            :class="(summary.cooling_slots + summary.circuit_open_slots) > 0 ? 'text-red-600 dark:text-red-400' : 'text-highlighted'"
            data-testid="monitor-kpi-unhealthy"
          >
            {{ summary.cooling_slots + summary.circuit_open_slots }}
          </span>
          <span class="text-xs tabular-nums text-muted">
            (冷却 {{ summary.cooling_slots }} / 熔断 {{ summary.circuit_open_slots }})
          </span>
        </div>
        <p class="mt-1 text-[11px] tabular-nums text-muted">
          受限 {{ summary.degraded_slots }} · 离线 {{ summary.offline_slots }}
        </p>
      </div>

      <div class="surface-card p-4">
        <p class="text-xs text-muted">高配额预警 (≥80%)</p>
        <div class="mt-1.5 flex items-baseline gap-1.5">
          <span
            class="text-xl font-semibold tabular-nums"
            :class="summary.high_quota_slots > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-highlighted'"
            data-testid="monitor-kpi-high-quota"
          >
            {{ summary.high_quota_slots }}
          </span>
          <span class="text-xs text-muted">个槽位</span>
        </div>
        <p class="mt-1 text-[11px] text-muted">
          5h 或 7d 配额使用率达到 80%
        </p>
      </div>

      <div class="surface-card p-4">
        <p class="text-xs text-muted">活跃会话 / 粘性绑定</p>
        <div class="mt-1.5 flex items-baseline gap-1.5">
          <span class="text-xl font-semibold tabular-nums text-highlighted" data-testid="monitor-kpi-sessions">
            {{ summary.active_sessions_count }}
          </span>
          <span class="text-xs text-muted">活跃会话</span>
        </div>
        <p class="mt-1 text-[11px] tabular-nums text-muted">
          粘性绑定 {{ summary.sticky_bindings_count }} 条
        </p>
      </div>

      <div class="surface-card col-span-2 p-4 sm:col-span-1">
        <p class="text-xs text-muted">请求数 / 成功率 / Token</p>
        <div class="mt-1.5 flex items-baseline gap-2">
          <span class="text-xl font-semibold tabular-nums text-highlighted" data-testid="monitor-kpi-requests">
            {{ formatCompactNumber(usage.total_requests) }}
          </span>
          <UBadge :color="successRateBadgeColor" variant="subtle" size="xs">
            {{ formatPercent(usage.success_rate) }}
          </UBadge>
        </div>
        <p class="mt-1 text-[11px] tabular-nums text-muted">
          Token {{ formatCompactNumber(usage.total_tokens) }} · 均耗时 {{ Math.round(usage.avg_latency_ms || 0) }}ms
        </p>
      </div>
    </div>

    <!-- ==================== Slot Health & Load Table ==================== -->
    <div class="surface-card overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default p-4 sm:px-5">
        <div>
          <h3 class="text-sm font-semibold text-highlighted">槽位健康与实时负载</h3>
          <p class="mt-0.5 text-xs text-muted">
            展示每个槽位的健康状态、5h / 7d 配额、24h 流量与错误，并支持快速暂停调度或一键自愈。
          </p>
        </div>
        <span class="text-xs tabular-nums text-muted">共 {{ monitorSlots.length }} 个槽位</span>
      </div>

      <div v-if="loading && !monitorSlots.length" class="p-8 text-center text-xs text-muted" role="status">
        正在加载槽位健康状态...
      </div>

      <div v-else-if="!monitorSlots.length" class="p-6 text-center text-xs text-muted">
        当前筛选条件下暂无槽位数据。
      </div>

      <div v-else class="overflow-x-auto">
        <table class="min-w-full divide-y divide-gray-100 text-left text-xs dark:divide-dark-700">
          <thead class="bg-muted/30 text-muted">
            <tr>
              <th class="px-4 py-2.5 font-medium sm:px-5">槽位 / 平台</th>
              <th class="px-4 py-2.5 font-medium">健康状态</th>
              <th class="px-4 py-2.5 font-medium">5h / 7d 配额</th>
              <th class="px-4 py-2.5 font-medium">24h 请求 / 错误 / Token</th>
              <th class="px-4 py-2.5 font-medium">活跃会话</th>
              <th class="px-4 py-2.5 text-right font-medium sm:px-5">快捷操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100 dark:divide-dark-700">
            <tr
              v-for="slot in monitorSlots"
              :key="slot.vm_id"
              :data-testid="`monitor-slot-row-${slot.vm_id}`"
            >
              <td class="px-4 py-3 sm:px-5">
                <div class="flex flex-col gap-0.5">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="font-medium text-highlighted">{{ slot.name || slot.label || slot.vm_id }}</span>
                    <UBadge :color="platformBadgeColor(slot.platform)" variant="subtle" size="xs">
                      {{ platformLabel(slot.platform) }}
                    </UBadge>
                    <UBadge v-if="slot.schedulable === false" color="warning" variant="outline" size="xs">
                      已暂停
                    </UBadge>
                  </div>
                  <span class="font-mono text-[11px] text-muted">
                    {{ slot.vm_id }}
                    <template v-if="slot.exit_ip"> · {{ slot.exit_ip }}</template>
                  </span>
                </div>
              </td>
              <td class="px-4 py-3">
                <div class="flex flex-col gap-1">
                  <UBadge :color="healthBadgeColor(slot.health_state)" variant="subtle" size="xs" class="w-fit">
                    {{ healthBadgeLabel(slot.health_state) }}
                  </UBadge>
                  <span v-if="slot.restriction_text || slot.restriction_reason" class="max-w-xs truncate text-[11px] text-amber-700 dark:text-amber-300" :title="slot.restriction_text || slot.restriction_reason || undefined">
                    {{ slot.restriction_text || slot.restriction_reason }}
                  </span>
                  <span v-if="slot.cooldown_until" class="text-[11px] tabular-nums text-muted">
                    冷却至 {{ formatTeamDateTime(slot.cooldown_until) }}
                  </span>
                </div>
              </td>
              <td class="px-4 py-3">
                <div class="w-40 space-y-1.5">
                  <div>
                    <div class="flex justify-between text-[11px] tabular-nums">
                      <span class="text-muted">5h</span>
                      <span class="font-medium text-highlighted">{{ formatQuotaCell(slot.quota_5h_percent) }}</span>
                    </div>
                    <div class="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                      <div
                        class="h-full rounded-full"
                        :class="quotaBarClass(slot.quota_5h_percent)"
                        :style="{ width: `${clampPercent(slot.quota_5h_percent)}%` }"
                      />
                    </div>
                  </div>
                  <div>
                    <div class="flex justify-between text-[11px] tabular-nums">
                      <span class="text-muted">7d</span>
                      <span class="font-medium text-highlighted">{{ formatQuotaCell(slot.quota_7d_percent) }}</span>
                    </div>
                    <div class="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-elevated">
                      <div
                        class="h-full rounded-full"
                        :class="quotaBarClass(slot.quota_7d_percent)"
                        :style="{ width: `${clampPercent(slot.quota_7d_percent)}%` }"
                      />
                    </div>
                  </div>
                </div>
              </td>
              <td class="px-4 py-3 tabular-nums">
                <div class="flex flex-col gap-0.5">
                  <span>
                    <strong class="text-highlighted">{{ formatCompactNumber(slot.requests_24h ?? 0) }}</strong> 请求
                    <span
                      class="ml-1"
                      :class="(slot.errors_24h ?? 0) > 0 ? 'text-red-600 dark:text-red-400' : 'text-muted'"
                    >
                      / {{ slot.errors_24h ?? 0 }} 错误
                    </span>
                  </span>
                  <span class="text-[11px] text-muted">
                    Token: {{ formatCompactNumber(slot.tokens_24h ?? 0) }}
                  </span>
                </div>
              </td>
              <td class="px-4 py-3 tabular-nums">
                <UBadge :color="(slot.active_sessions ?? 0) > 0 ? 'info' : 'neutral'" variant="subtle" size="xs">
                  {{ slot.active_sessions ?? 0 }}
                </UBadge>
              </td>
              <td class="px-4 py-3 text-right sm:px-5">
                <div class="flex flex-wrap items-center justify-end gap-1.5">
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="xs"
                    :icon="slot.schedulable === false ? 'i-lucide-circle-check' : 'i-lucide-circle-pause'"
                    :label="slot.schedulable === false ? '恢复调度' : '暂停调度'"
                    :loading="isActionBusy(slot.vm_id, 'schedulable')"
                    @click="handleToggleSchedulable(slot)"
                  />
                  <UButton
                    :color="isSlotNeedsRecovery(slot) ? 'warning' : 'neutral'"
                    :variant="isSlotNeedsRecovery(slot) ? 'solid' : 'outline'"
                    size="xs"
                    icon="i-lucide-rotate-ccw"
                    label="一键自愈"
                    :loading="isActionBusy(slot.vm_id, 'recover')"
                    @click="handleRecoverSlot(slot)"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- ==================== Hourly Trend Bar Chart ==================== -->
    <div class="surface-card overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default p-4 sm:px-5">
        <div>
          <h3 class="text-sm font-semibold text-highlighted">小时请求趋势</h3>
          <p class="mt-0.5 text-xs text-muted">
            最近 {{ selectedHours }} 小时每小时请求总量与错误分布（鼠标悬停柱体查看详情）。
          </p>
        </div>
        <div class="flex items-center gap-3 text-[11px] text-muted">
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-2.5 w-2.5 rounded-sm bg-primary" />
            成功请求
          </span>
          <span class="inline-flex items-center gap-1">
            <span class="inline-block h-2.5 w-2.5 rounded-sm bg-red-500" />
            错误请求
          </span>
          <span v-if="usage.rate_limited_429 > 0 || usage.server_error_5xx > 0" class="tabular-nums">
            429: {{ usage.rate_limited_429 }} · 5xx: {{ usage.server_error_5xx }}
          </span>
        </div>
      </div>

      <div v-if="!hourlyBuckets.length" class="p-6 text-center text-xs text-muted">
        所选时间范围内暂无小时统计数据。
      </div>

      <div v-else class="p-4 sm:px-5">
        <div class="flex h-40 items-end gap-1 overflow-x-auto pb-2 pt-4">
          <div
            v-for="(item, idx) in hourlyBuckets"
            :key="item.bucket || idx"
            class="group relative flex h-full min-w-[14px] flex-1 flex-col items-center justify-end"
            :title="formatBucketTooltip(item)"
          >
            <div class="flex w-full max-w-[28px] flex-col-reverse overflow-hidden rounded-t bg-muted/30" :style="{ height: `${bucketHeightPercent(item.requests)}%` }">
              <div
                class="w-full bg-primary transition-all group-hover:opacity-90"
                :style="{ height: `${bucketSuccessRatio(item)}%` }"
              />
              <div
                v-if="item.errors > 0"
                class="w-full bg-red-500 transition-all group-hover:opacity-90"
                :style="{ height: `${bucketErrorRatio(item)}%` }"
              />
            </div>
            <span class="mt-1.5 select-none truncate text-[10px] tabular-nums text-muted">
              {{ shouldShowBucketLabel(idx) ? formatBucketAxisLabel(item.bucket) : '' }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== Recent Request Logs ==================== -->
    <div class="surface-card overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default p-4 sm:px-5">
        <div>
          <h3 class="text-sm font-semibold text-highlighted">最近请求日志</h3>
          <p class="mt-0.5 text-xs text-muted">仅展示本团队专属号池的请求轨迹（严格租户隔离）。</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <Select
            v-model="logVmFilter"
            :options="logSlotFilterOptions"
            :searchable="false"
            class="w-44"
            @update:model-value="loadLogs"
          />
          <Select
            v-model="logStatusFilter"
            :options="logStatusFilterOptions"
            :searchable="false"
            class="w-32"
            @update:model-value="loadLogs"
          />
          <UButton
            color="neutral"
            variant="outline"
            size="xs"
            icon="i-lucide-refresh-cw"
            label="刷新日志"
            :loading="loadingLogs"
            @click="loadLogs"
          />
        </div>
      </div>

      <div v-if="loadingLogs && !logs.length" class="p-6 text-center text-xs text-muted" role="status">
        正在加载请求日志...
      </div>

      <div v-else-if="!logs.length" class="p-6 text-center text-xs text-muted">
        暂无匹配的请求日志。
      </div>

      <div v-else class="overflow-x-auto">
        <table class="min-w-full divide-y divide-gray-100 text-left text-xs dark:divide-dark-700">
          <thead class="bg-muted/30 text-muted">
            <tr>
              <th class="px-4 py-2.5 font-medium sm:px-5">时间</th>
              <th class="px-4 py-2.5 font-medium">模型</th>
              <th class="px-4 py-2.5 font-medium">槽位</th>
              <th class="px-4 py-2.5 font-medium">状态码</th>
              <th class="px-4 py-2.5 font-medium">耗时</th>
              <th class="px-4 py-2.5 font-medium">Tokens</th>
              <th class="px-4 py-2.5 font-medium sm:px-5">错误信息</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100 dark:divide-dark-700">
            <tr v-for="(log, idx) in logs" :key="log.id ?? idx">
              <td class="whitespace-nowrap px-4 py-2.5 tabular-nums text-muted sm:px-5">
                {{ formatTeamDateTime(log.timestamp || log.created_at) }}
              </td>
              <td class="px-4 py-2.5 font-mono text-highlighted">
                {{ log.model || '—' }}
              </td>
              <td class="px-4 py-2.5">
                <span class="text-highlighted">{{ log.slot_name || log.vm_name || log.vm_id || '—' }}</span>
              </td>
              <td class="px-4 py-2.5">
                <UBadge :color="logStatusColor(log)" variant="subtle" size="xs">
                  {{ logStatusText(log) }}
                </UBadge>
              </td>
              <td class="whitespace-nowrap px-4 py-2.5 tabular-nums text-muted">
                {{ formatLatency(log.latency_ms ?? log.duration_ms) }}
              </td>
              <td class="whitespace-nowrap px-4 py-2.5 tabular-nums text-muted">
                {{ formatLogTokens(log) }}
              </td>
              <td class="max-w-xs truncate px-4 py-2.5 text-error sm:px-5" :title="log.error_message || log.error || log.error_code || undefined">
                {{ log.error_message || log.error || log.error_code || '—' }}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- ==================== Scheduler Tools Sub-Section ==================== -->
    <div class="grid grid-cols-1 gap-5 xl:grid-cols-2">
      <!-- 1. Decision Simulation Sandbox (Explain) -->
      <section class="surface-card overflow-hidden">
        <div class="border-b border-default p-4 sm:px-5">
          <h3 class="text-sm font-semibold text-highlighted">决策模拟沙箱（Explain）</h3>
          <p class="mt-0.5 text-xs text-muted">
            无副作用 Dry-Run 演练路由选择，查看本团队号池选中的目标槽位、评分与排除原因。
          </p>
        </div>

        <form class="space-y-3 p-4 sm:px-5" @submit.prevent="handleRunExplain">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <UFormField label="平台" required>
              <Select
                v-model="explainForm.platform"
                :options="explainPlatformOptions"
                :searchable="false"
                data-testid="explain-platform-select"
              />
            </UFormField>
            <UFormField label="目标模型" required>
              <UInput
                v-model.trim="explainForm.model"
                class="font-mono text-xs"
                :placeholder="explainForm.platform === 'openai' ? 'gpt-5-codex' : 'claude-sonnet-4-5'"
                data-testid="explain-model-input"
              />
            </UFormField>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <UFormField label="Session ID（可选）">
              <UInput
                v-model.trim="explainForm.session_id"
                class="font-mono text-xs"
                placeholder="模拟会话粘性命中"
                data-testid="explain-session-input"
              />
            </UFormField>
            <UFormField label="Machine ID（可选）">
              <UInput
                v-model.trim="explainForm.machine_id"
                class="font-mono text-xs"
                placeholder="模拟机器粘性命中"
              />
            </UFormField>
          </div>

          <div class="flex justify-end">
            <UButton
              type="submit"
              color="primary"
              size="xs"
              icon="i-lucide-activity"
              label="运行决策模拟"
              :loading="runningExplain"
              :disabled="!explainForm.model.trim()"
              data-testid="explain-run-btn"
            />
          </div>

          <UAlert
            v-if="explainError"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :description="explainError"
          />

          <div v-if="explainResult" class="space-y-3 rounded-xl border border-default bg-muted/20 p-3.5 text-xs">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-1.5">
                <span class="font-semibold text-highlighted">选中槽位：</span>
                <UBadge :color="explainSelectedVmId ? 'success' : 'warning'" variant="subtle" size="xs">
                  {{ explainSelectedLabel }}
                </UBadge>
                <UBadge v-if="explainHasStickyHit" color="info" variant="subtle" size="xs">
                  命中粘性
                </UBadge>
                <UBadge v-if="explainResult.strategy" color="neutral" variant="outline" size="xs">
                  {{ explainResult.strategy }}
                </UBadge>
              </div>
              <code v-if="explainResult.resolved_pool_id || explainResult.pool_id" class="font-mono text-[11px] text-muted">
                池 {{ explainResult.resolved_pool_id || explainResult.pool_id }}
              </code>
            </div>

            <p v-if="explainResult.error" class="text-error">
              模拟异常：{{ explainResult.error }}
            </p>
            <p v-else-if="explainResult.reason || explainResult.decision" class="text-muted">
              决策说明：{{ explainResult.reason || explainResult.decision }}
            </p>

            <!-- Eligible / Scored Candidates -->
            <div v-if="explainEligibleCandidates.length" class="space-y-1">
              <p class="font-medium text-highlighted">候选槽位排序与评分（{{ explainEligibleCandidates.length }}）</p>
              <div class="divide-y divide-gray-100 rounded-lg border border-default bg-white/60 dark:divide-dark-700 dark:bg-dark-800/50">
                <div
                  v-for="(cand, idx) in explainEligibleCandidates"
                  :key="candidateId(cand) || idx"
                  class="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5"
                >
                  <div class="flex items-center gap-1.5">
                    <span class="font-medium text-highlighted">{{ candidateLabel(cand) }}</span>
                    <UBadge v-if="cand.selected || (explainSelectedVmId && candidateId(cand) === explainSelectedVmId)" color="success" variant="subtle" size="xs">
                      已选中
                    </UBadge>
                    <span v-if="(cand.tier ?? cand.weight_tier) != null" class="text-[11px] text-muted">T{{ cand.tier ?? cand.weight_tier }}</span>
                    <span v-if="(cand.weight ?? cand.sub_weight) != null" class="text-[11px] text-muted">W{{ cand.weight ?? cand.sub_weight }}</span>
                  </div>
                  <div class="flex items-center gap-2 text-[11px] text-muted">
                    <span v-if="cand.score != null" class="font-mono text-highlighted">得分 {{ cand.score }}</span>
                    <span v-if="cand.reason">{{ cand.reason }}</span>
                  </div>
                </div>
              </div>
            </div>

            <!-- Excluded Candidates -->
            <div v-if="explainExcludedCandidates.length" class="space-y-1">
              <p class="font-medium text-highlighted">排除候选（{{ explainExcludedCandidates.length }}）</p>
              <div class="divide-y divide-gray-100 rounded-lg border border-default bg-white/60 dark:divide-dark-700 dark:bg-dark-800/50">
                <div
                  v-for="(cand, idx) in explainExcludedCandidates"
                  :key="candidateId(cand) || idx"
                  class="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5"
                >
                  <span class="font-mono text-muted">{{ candidateLabel(cand) }}</span>
                  <span class="text-error">{{ cand.exclude_reason || cand.rejection_reason || cand.reason || '不符合调度条件' }}</span>
                </div>
              </div>
            </div>
          </div>
        </form>
      </section>

      <!-- 2. Sticky Bindings List -->
      <section class="surface-card overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default p-4 sm:px-5">
          <div>
            <h3 class="text-sm font-semibold text-highlighted">粘性绑定列表（{{ stickyBindings.length }}）</h3>
            <p class="mt-0.5 text-xs text-muted">查看并清理本团队号池当前的会话 / 机器粘性映射。</p>
          </div>
          <div class="flex flex-wrap items-center gap-1.5">
            <UButton
              color="neutral"
              variant="outline"
              size="xs"
              icon="i-lucide-refresh-cw"
              label="刷新"
              :loading="loadingSticky"
              @click="loadStickyBindings"
            />
            <UButton
              color="warning"
              variant="outline"
              size="xs"
              icon="i-lucide-rotate-ccw"
              label="清空机器粘性"
              :loading="resettingMachineSticky"
              data-testid="monitor-reset-machine-sticky-btn"
              @click="confirmResetMachineStickyOpen = true"
            />
          </div>
        </div>

        <div v-if="loadingSticky && !stickyBindings.length" class="p-6 text-center text-xs text-muted" role="status">
          正在加载粘性绑定...
        </div>

        <div v-else-if="!stickyBindings.length" class="p-6 text-center text-xs text-muted">
          当前暂无活跃的粘性绑定记录。
        </div>

        <div v-else class="max-h-80 overflow-auto">
          <table class="min-w-full divide-y divide-gray-100 text-left text-xs dark:divide-dark-700">
            <thead class="bg-muted/30 text-muted">
              <tr>
                <th class="px-4 py-2 font-medium">类型 / 平台</th>
                <th class="px-4 py-2 font-medium">会话 / 机器标识</th>
                <th class="px-4 py-2 font-medium">绑定槽位</th>
                <th class="px-4 py-2 font-medium">过期时间</th>
                <th class="px-4 py-2 text-right font-medium">操作</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100 dark:divide-dark-700">
              <tr v-for="(item, idx) in stickyBindings" :key="stickyRowKey(item, idx)">
                <td class="whitespace-nowrap px-4 py-2">
                  <div class="flex items-center gap-1">
                    <UBadge :color="platformBadgeColor(item.platform)" variant="subtle" size="xs">
                      {{ platformLabel(item.platform) }}
                    </UBadge>
                    <UBadge color="neutral" variant="outline" size="xs">
                      {{ stickyScopeLabel(item.scope_kind || item.scope) }}
                    </UBadge>
                  </div>
                </td>
                <td class="max-w-[160px] truncate px-4 py-2 font-mono text-[11px] text-default" :title="item.session_id || item.identity_id || item.machine_id">
                  {{ item.session_id || item.identity_id || item.machine_id || '—' }}
                </td>
                <td class="px-4 py-2 text-highlighted">
                  {{ item.slot_name || item.vm_name || item.vm_id || '—' }}
                </td>
                <td class="whitespace-nowrap px-4 py-2 tabular-nums text-muted">
                  {{ item.expires_at ? formatTeamDateTime(item.expires_at) : (item.ttl_seconds != null ? `${item.ttl_seconds}s` : '—') }}
                </td>
                <td class="px-4 py-2 text-right">
                  <UButton
                    color="error"
                    variant="ghost"
                    size="xs"
                    icon="i-lucide-trash-2"
                    label="清除"
                    :loading="deletingStickyKey === stickyRowKey(item, idx)"
                    @click="handleDeleteSticky(item, idx)"
                  />
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </div>

    <!-- ==================== 3. Realtime Scheduler Event Stream (SSE) ==================== -->
    <section class="surface-card overflow-hidden">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default p-4 sm:px-5">
        <div class="flex flex-wrap items-center gap-2">
          <h3 class="text-sm font-semibold text-highlighted">实时调度事件流（SSE）</h3>
          <UBadge :color="sseStatusBadgeColor" variant="subtle" size="xs" data-testid="monitor-sse-status">
            {{ sseStatusText }}
          </UBadge>
          <span class="text-xs text-muted">仅推送本团队号池的路由决策与调度状态轨迹。</span>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <Select
            v-model="ssePlatform"
            :options="ssePlatformOptions"
            :searchable="false"
            class="w-36"
            @update:model-value="handleSsePlatformChange"
          />
          <UButton
            v-if="sseState !== 'connected' && sseState !== 'connecting'"
            color="primary"
            size="xs"
            icon="i-lucide-activity"
            label="连接事件流"
            data-testid="monitor-sse-connect-btn"
            @click="connectSse"
          />
          <UButton
            v-else
            color="warning"
            variant="outline"
            size="xs"
            icon="i-lucide-circle-pause"
            label="暂停监听"
            data-testid="monitor-sse-disconnect-btn"
            @click="disconnectSse"
          />
          <UButton
            color="neutral"
            variant="ghost"
            size="xs"
            label="清空"
            :disabled="sseEvents.length === 0"
            @click="sseEvents = []"
          />
        </div>
      </div>

      <UAlert
        v-if="sseError"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        class="m-4 sm:mx-5"
        :description="sseError"
      />

      <div
        ref="sseListRef"
        class="max-h-72 divide-y divide-gray-100 overflow-auto font-mono text-xs dark:divide-dark-700"
      >
        <div v-if="!sseEvents.length" class="p-6 text-center font-sans text-xs text-muted">
          {{ sseState === 'connected' ? '已建立实时连接，等待新的调度事件...' : '点击右上角“连接事件流”开始实时监听本池调度决策轨迹。' }}
        </div>
        <div
          v-for="(ev, idx) in sseEvents"
          :key="`${ev.received_at}-${ev.id || idx}`"
          class="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-start sm:justify-between sm:px-5"
        >
          <div class="min-w-0 flex-1 space-y-0.5">
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="tabular-nums text-[11px] text-muted">{{ formatTeamDateTime(ev.received_at) }}</span>
              <UBadge color="info" variant="subtle" size="xs">{{ ev.event }}</UBadge>
              <span v-if="extractEventSlot(ev)" class="text-highlighted">{{ extractEventSlot(ev) }}</span>
              <span v-if="extractEventModel(ev)" class="text-muted">{{ extractEventModel(ev) }}</span>
            </div>
            <p class="break-all text-[11px] leading-5 text-default">{{ formatEventSummary(ev) }}</p>
          </div>
        </div>
      </div>
    </section>

    <ConfirmDialog
      :show="confirmResetMachineStickyOpen"
      title="一键清空机器粘性"
      :message="`确定清空当前所选平台（${platformFilter === 'all' ? 'Claude 与 Codex' : platformLabel(platformFilter)}）的全部机器粘性绑定吗？`"
      @confirm="handleResetMachineSticky"
      @cancel="confirmResetMachineStickyOpen = false"
    />
  </div>
</template>

<script setup lang="ts">
import { computed, onMounted, onUnmounted, reactive, ref, watch } from 'vue'
import UAlert from '@/components/teams/Alert.vue'
import UBadge from '@/components/teams/Badge.vue'
import UButton from '@/components/teams/Button.vue'
import UFormField from '@/components/teams/FormField.vue'
import UInput from '@/components/teams/Input.vue'
import USwitch from '@/components/teams/Switch.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import Select, { type SelectOption } from '@/components/common/Select.vue'
import { useAppStore } from '@/stores/app'
import { extractTeamErrorMessage, formatTeamDateTime } from '@/utils/teamFormat'
import {
  teamPoolAPI,
  type TeamPoolExplainCandidate,
  type TeamPoolExplainResult,
  type TeamPoolMonitorEvent,
  type TeamPoolMonitorHourlyBucket,
  type TeamPoolMonitorLogItem,
  type TeamPoolMonitorOverview,
  type TeamPoolMonitorSlotHealth,
  type TeamPoolMonitorSummary,
  type TeamPoolMonitorUsage,
  type TeamPoolPlatformId,
  type TeamPoolSSEHandle,
  type TeamPoolStickyBinding,
} from '@/api/teamPool'

const props = defineProps<{
  teamId: number
}>()

const emit = defineEmits<{
  (e: 'slot-mutated'): void
}>()

const appStore = useAppStore()

// ==================== Toolbar State ====================
const platformOptions: Array<{ value: 'all' | 'anthropic' | 'openai'; label: string }> = [
  { value: 'all', label: '全部' },
  { value: 'anthropic', label: 'Claude' },
  { value: 'openai', label: 'Codex' },
]

const rangeOptions: Array<{ hours: number; label: string }> = [
  { hours: 1, label: '1h' },
  { hours: 6, label: '6h' },
  { hours: 24, label: '24h' },
  { hours: 72, label: '72h' },
]

const explainPlatformOptions: SelectOption[] = [
  { value: 'anthropic', label: 'Claude (Anthropic)' },
  { value: 'openai', label: 'Codex (OpenAI)' },
]

const ssePlatformOptions: SelectOption[] = [
  { value: 'all', label: '全部平台' },
  { value: 'anthropic', label: 'Claude (Anthropic)' },
  { value: 'openai', label: 'Codex (OpenAI)' },
]

const logStatusFilterOptions: SelectOption[] = [
  { value: 'all', label: '全部状态' },
  { value: 'success', label: '仅成功 (2xx)' },
  { value: 'error', label: '仅错误 (4xx/5xx)' },
]

const platformFilter = ref<'all' | 'anthropic' | 'openai'>('all')
const selectedHours = ref<number>(24)
const autoRefresh = ref(true)
const pageHidden = ref(typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false)

const loading = ref(false)
const refreshing = ref(false)
const loadError = ref('')

const overview = ref<TeamPoolMonitorOverview | null>(null)
const logs = ref<TeamPoolMonitorLogItem[]>([])
const loadingLogs = ref(false)
const logVmFilter = ref<string>('all')
const logStatusFilter = ref<string>('all')

const stickyBindings = ref<TeamPoolStickyBinding[]>([])
const loadingSticky = ref(false)
const deletingStickyKey = ref('')
const resettingMachineSticky = ref(false)
const confirmResetMachineStickyOpen = ref(false)

const actionBusyMap = reactive<Record<string, Record<string, boolean>>>({})

function setActionBusy(vmId: string, action: string, busy: boolean): void {
  if (!actionBusyMap[vmId]) actionBusyMap[vmId] = {}
  actionBusyMap[vmId][action] = busy
}

function isActionBusy(vmId: string, action: string): boolean {
  return Boolean(actionBusyMap[vmId]?.[action])
}

// ==================== Computed Overview Projections ====================
const emptySummary: TeamPoolMonitorSummary = {
  total_slots: 0,
  online_slots: 0,
  schedulable_slots: 0,
  healthy_slots: 0,
  degraded_slots: 0,
  cooling_slots: 0,
  circuit_open_slots: 0,
  offline_slots: 0,
  high_quota_slots: 0,
  active_sessions_count: 0,
  sticky_bindings_count: 0,
}

const emptyUsage: TeamPoolMonitorUsage = {
  total_requests: 0,
  success_requests: 0,
  error_requests: 0,
  rate_limited_429: 0,
  server_error_5xx: 0,
  success_rate: 0,
  input_tokens: 0,
  output_tokens: 0,
  total_tokens: 0,
  avg_latency_ms: 0,
}

const summary = computed<TeamPoolMonitorSummary>(() => overview.value?.summary ?? emptySummary)
const usage = computed<TeamPoolMonitorUsage>(() => overview.value?.usage ?? emptyUsage)
const monitorSlots = computed<TeamPoolMonitorSlotHealth[]>(() => overview.value?.slots ?? [])
const hourlyBuckets = computed<TeamPoolMonitorHourlyBucket[]>(() => overview.value?.hourly ?? [])

const maxHourlyRequests = computed(() => {
  let max = 0
  for (const b of hourlyBuckets.value) {
    if (b.requests > max) max = b.requests
  }
  return max
})

const successRateBadgeColor = computed(() => {
  if (usage.value.total_requests === 0) return 'neutral'
  const pct = normalizeRatePercent(usage.value.success_rate)
  if (pct >= 98) return 'success'
  if (pct >= 90) return 'warning'
  return 'error'
})

const logSlotFilterOptions = computed<SelectOption[]>(() => {
  const opts: SelectOption[] = [{ value: 'all', label: '全部槽位' }]
  for (const s of monitorSlots.value) {
    opts.push({
      value: s.vm_id,
      label: s.name || s.label || s.vm_id,
    })
  }
  return opts
})

// ==================== Formatting Helpers ====================
function platformLabel(platform?: TeamPoolPlatformId | string): string {
  const p = String(platform || '').toLowerCase()
  if (p === 'openai' || p === 'codex') return 'Codex'
  if (p === 'gemini' || p === 'google') return 'Gemini'
  return 'Claude'
}

function platformBadgeColor(platform?: TeamPoolPlatformId | string): string {
  const p = String(platform || '').toLowerCase()
  if (p === 'openai' || p === 'codex') return 'success'
  if (p === 'gemini' || p === 'google') return 'info'
  return 'primary'
}

function healthBadgeColor(state?: string): string {
  switch (String(state || '').toLowerCase()) {
    case 'healthy':
      return 'success'
    case 'cooling':
    case 'degraded':
      return 'warning'
    case 'circuit_open':
      return 'error'
    case 'offline':
    default:
      return 'neutral'
  }
}

function healthBadgeLabel(state?: string): string {
  switch (String(state || '').toLowerCase()) {
    case 'healthy':
      return '健康'
    case 'cooling':
      return '冷却中'
    case 'circuit_open':
      return '熔断'
    case 'degraded':
      return '受限'
    case 'offline':
      return '离线'
    default:
      return state || '未知'
  }
}

function isSlotNeedsRecovery(slot: TeamPoolMonitorSlotHealth): boolean {
  const s = String(slot.health_state || '').toLowerCase()
  return s === 'cooling' || s === 'circuit_open' || s === 'degraded' || Boolean(slot.circuit_open) || Boolean(slot.cooldown_until)
}

function clampPercent(val: number | null | undefined): number {
  if (val == null || !Number.isFinite(val)) return 0
  return Math.max(0, Math.min(100, val))
}

function formatQuotaCell(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return '—'
  return `${Math.round(clampPercent(val))}%`
}

function quotaBarClass(val: number | null | undefined): string {
  if (val == null || !Number.isFinite(val)) return 'bg-gray-300 dark:bg-dark-600'
  if (val >= 90) return 'bg-red-500'
  if (val >= 80) return 'bg-amber-500'
  return 'bg-primary'
}

function normalizeRatePercent(rate: number | null | undefined): number {
  if (rate == null || !Number.isFinite(rate)) return 0
  return Math.max(0, Math.min(100, rate))
}

function formatPercent(rate: number | null | undefined): string {
  if (usage.value.total_requests === 0) return '—'
  return `${normalizeRatePercent(rate).toFixed(1)}%`
}

function formatCompactNumber(val: number | null | undefined): string {
  const num = Number(val ?? 0)
  if (!Number.isFinite(num)) return '0'
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(2)}M`
  if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`
  return String(Math.round(num))
}

function bucketHeightPercent(requests: number): number {
  if (requests <= 0 || maxHourlyRequests.value <= 0) return 4
  return Math.max(8, Math.round((requests / maxHourlyRequests.value) * 100))
}

function bucketErrorRatio(item: TeamPoolMonitorHourlyBucket): number {
  if (item.requests <= 0 || item.errors <= 0) return 0
  return Math.min(100, Math.max(8, Math.round((item.errors / item.requests) * 100)))
}

function bucketSuccessRatio(item: TeamPoolMonitorHourlyBucket): number {
  return Math.max(0, 100 - bucketErrorRatio(item))
}

function shouldShowBucketLabel(idx: number): boolean {
  const len = hourlyBuckets.value.length
  if (len <= 12) return true
  const step = Math.ceil(len / 8)
  return idx % step === 0 || idx === len - 1
}

function formatBucketAxisLabel(bucket: string): string {
  if (!bucket) return ''
  const d = new Date(bucket)
  if (!Number.isNaN(d.getTime())) {
    return `${String(d.getHours()).padStart(2, '0')}:00`
  }
  return bucket.slice(-5)
}

function formatBucketTooltip(item: TeamPoolMonitorHourlyBucket): string {
  return `${item.bucket} | 请求 ${item.requests} | 错误 ${item.errors} | Token ${formatCompactNumber(item.tokens)}`
}

function logStatusColor(log: TeamPoolMonitorLogItem): string {
  const code = Number(log.status_code ?? log.http_status ?? 0)
  if (code >= 200 && code < 300) return 'success'
  if (code === 429 || (code >= 400 && code < 500)) return 'warning'
  if (code >= 500) return 'error'
  const st = String(log.status || '').toLowerCase()
  if (st === 'ok' || st === 'success') return 'success'
  if (st === 'error' || st === 'failed') return 'error'
  return 'neutral'
}

function logStatusText(log: TeamPoolMonitorLogItem): string {
  const code = log.status_code ?? log.http_status
  if (code != null && code !== 0) return String(code)
  return String(log.status || '—')
}

function formatLatency(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return '—'
  if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`
  return `${Math.round(ms)}ms`
}

function formatLogTokens(log: TeamPoolMonitorLogItem): string {
  const total = log.total_tokens ?? ((log.input_tokens ?? 0) + (log.output_tokens ?? 0))
  if (!total) return '—'
  return formatCompactNumber(total)
}

function stickyScopeLabel(scope?: string): string {
  const s = String(scope || '').toLowerCase()
  if (s === 'session') return '会话'
  if (s === 'machine' || s === 'identity') return '机器'
  return scope || '粘性'
}

function stickyRowKey(item: TeamPoolStickyBinding, idx: number): string {
  return item.id || `${item.platform || ''}-${item.scope_kind || item.scope || ''}-${item.session_id || item.identity_id || idx}`
}

// ==================== Data Loading ====================
let overviewSeq = 0
let isUnmounted = false

async function loadOverview(): Promise<void> {
  if (!props.teamId) return
  const seq = ++overviewSeq
  try {
    const res = await teamPoolAPI.getMonitorOverview(props.teamId, {
      hours: selectedHours.value,
      platform: platformFilter.value,
    })
    if (isUnmounted || seq !== overviewSeq) return
    overview.value = res
    loadError.value = ''
  } catch (err) {
    if (isUnmounted || seq !== overviewSeq) return
    loadError.value = extractTeamErrorMessage(err, '获取监控概览失败')
  }
}

async function loadLogs(): Promise<void> {
  if (!props.teamId) return
  loadingLogs.value = true
  try {
    const res = await teamPoolAPI.getMonitorLogs(props.teamId, {
      platform: platformFilter.value,
      vm_id: logVmFilter.value !== 'all' ? logVmFilter.value : undefined,
      status: logStatusFilter.value !== 'all' ? logStatusFilter.value : undefined,
      limit: 50,
    })
    if (isUnmounted) return
    logs.value = res.items
  } catch {
    // Keep existing logs on transient failure
  } finally {
    loadingLogs.value = false
  }
}

async function loadStickyBindings(): Promise<void> {
  if (!props.teamId) return
  loadingSticky.value = true
  try {
    const res = await teamPoolAPI.getMonitorSticky(props.teamId, {
      platform: platformFilter.value,
    })
    if (isUnmounted) return
    stickyBindings.value = res.items
  } catch {
    // Keep existing bindings on transient failure
  } finally {
    loadingSticky.value = false
  }
}

async function refreshAll(): Promise<void> {
  if (!props.teamId) return
  const initial = !overview.value
  if (initial) loading.value = true
  else refreshing.value = true
  try {
    await Promise.allSettled([loadOverview(), loadLogs(), loadStickyBindings()])
  } finally {
    loading.value = false
    refreshing.value = false
  }
}

function setPlatformFilter(val: 'all' | 'anthropic' | 'openai'): void {
  if (platformFilter.value === val) return
  platformFilter.value = val
  logVmFilter.value = 'all'
  if (val !== 'all') {
    explainForm.platform = val
  }
  void refreshAll()
}

function setTimeRange(hours: number): void {
  if (selectedHours.value === hours) return
  selectedHours.value = hours
  void loadOverview()
}

// ==================== Inline Slot Actions ====================
async function handleToggleSchedulable(slot: TeamPoolMonitorSlotHealth): Promise<void> {
  const next = slot.schedulable === false
  setActionBusy(slot.vm_id, 'schedulable', true)
  try {
    await teamPoolAPI.setSlotSchedulable(props.teamId, slot.vm_id, next)
    appStore.showSuccess(next ? `已恢复槽位 ${slot.name || slot.vm_id} 调度` : `已暂停槽位 ${slot.name || slot.vm_id} 调度`)
    emit('slot-mutated')
    await loadOverview()
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, next ? '恢复调度失败' : '暂停调度失败'))
  } finally {
    setActionBusy(slot.vm_id, 'schedulable', false)
  }
}

async function handleRecoverSlot(slot: TeamPoolMonitorSlotHealth): Promise<void> {
  setActionBusy(slot.vm_id, 'recover', true)
  try {
    const res = await teamPoolAPI.recoverSlot(props.teamId, slot.vm_id, { action: 'all' })
    appStore.showSuccess(res?.message || `已对槽位 ${slot.name || slot.vm_id} 执行一键自愈`)
    emit('slot-mutated')
    await loadOverview()
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, '执行一键自愈失败'))
  } finally {
    setActionBusy(slot.vm_id, 'recover', false)
  }
}

// ==================== Explain Sandbox ====================
const explainForm = reactive<{
  platform: 'anthropic' | 'openai'
  model: string
  session_id: string
  machine_id: string
}>({
  platform: 'anthropic',
  model: 'claude-sonnet-4-5',
  session_id: '',
  machine_id: '',
})
const runningExplain = ref(false)
const explainError = ref('')
const explainResult = ref<TeamPoolExplainResult | null>(null)

watch(
  () => explainForm.platform,
  (plat) => {
    if (plat === 'openai' && explainForm.model === 'claude-sonnet-4-5') {
      explainForm.model = 'gpt-5-codex'
    } else if (plat === 'anthropic' && explainForm.model === 'gpt-5-codex') {
      explainForm.model = 'claude-sonnet-4-5'
    }
  },
)

function parseNodeKeyId(nodeKey?: string): string {
  const raw = String(nodeKey || '').trim()
  if (!raw) return ''
  const idx = raw.indexOf(':')
  return idx >= 0 ? raw.slice(idx + 1).trim() : raw
}

function candidateId(cand: TeamPoolExplainCandidate | null | undefined): string {
  if (!cand) return ''
  return String(cand.vm_id || cand.node_id || cand.slot_id || parseNodeKeyId(cand.node_key) || '')
}

function candidateLabel(cand: TeamPoolExplainCandidate | null | undefined): string {
  if (!cand) return '—'
  const id = candidateId(cand)
  const slotMatch = monitorSlots.value.find((s) => s.vm_id === id)
  return String(cand.name || cand.vm_name || slotMatch?.name || slotMatch?.label || id || cand.node_key || '—')
}

const explainSelectedNode = computed<TeamPoolExplainCandidate | null>(() => {
  const r = explainResult.value
  if (!r) return null
  return r.selected_node ?? r.selected ?? null
})

const explainSelectedVmId = computed(() => {
  const r = explainResult.value
  if (!r) return ''
  return String(r.selected_vm_id || candidateId(explainSelectedNode.value) || '')
})

const explainSelectedLabel = computed(() => {
  const r = explainResult.value
  if (!r) return '未选中'
  if (r.selected_vm_name) return r.selected_vm_name
  if (explainSelectedNode.value) return candidateLabel(explainSelectedNode.value)
  return explainSelectedVmId.value || '无可用槽位'
})

const explainHasStickyHit = computed(() => {
  const r = explainResult.value
  if (!r) return false
  if (r.sticky_hit) return true
  if (r.affinity && typeof r.affinity === 'object') {
    const aff = r.affinity as Record<string, unknown>
    return Boolean(aff.hit || aff.matched || aff.node_key || aff.vm_id)
  }
  return false
})

const explainEligibleCandidates = computed<TeamPoolExplainCandidate[]>(() => {
  const r = explainResult.value
  if (!r) return []
  const list = Array.isArray(r.order) && r.order.length > 0
    ? r.order
    : Array.isArray(r.candidates)
      ? r.candidates
      : []
  return list.filter((c) => c.eligible !== false && !c.exclude_reason && !c.rejection_reason)
})

const explainExcludedCandidates = computed<TeamPoolExplainCandidate[]>(() => {
  const r = explainResult.value
  if (!r) return []
  const explicit = [
    ...(Array.isArray(r.excluded) ? r.excluded : []),
    ...(Array.isArray(r.rejected) ? r.rejected : []),
  ]
  if (explicit.length > 0) return explicit
  if (!Array.isArray(r.candidates)) return []
  return r.candidates.filter((c) => c.eligible === false || Boolean(c.exclude_reason || c.rejection_reason))
})

async function handleRunExplain(): Promise<void> {
  if (runningExplain.value || !explainForm.model.trim()) return
  runningExplain.value = true
  explainError.value = ''
  try {
    explainResult.value = await teamPoolAPI.explainScheduler(props.teamId, {
      platform: explainForm.platform,
      model: explainForm.model.trim(),
      session_id: explainForm.session_id.trim() || undefined,
      machine_id: explainForm.machine_id.trim() || undefined,
    })
  } catch (err) {
    explainError.value = extractTeamErrorMessage(err, '决策模拟执行失败')
  } finally {
    runningExplain.value = false
  }
}

// ==================== Sticky Actions ====================
async function handleDeleteSticky(item: TeamPoolStickyBinding, idx: number): Promise<void> {
  const key = stickyRowKey(item, idx)
  deletingStickyKey.value = key
  try {
    await teamPoolAPI.deleteMonitorSticky(props.teamId, {
      platform: item.platform || (platformFilter.value !== 'all' ? platformFilter.value : 'anthropic'),
      scope_kind: item.scope_kind || item.scope,
      model_family: item.model_family,
      session_id: item.session_id,
      identity_id: item.identity_id || item.machine_id,
    })
    appStore.showSuccess('已清除粘性绑定')
    await Promise.allSettled([loadStickyBindings(), loadOverview()])
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, '清除粘性绑定失败'))
  } finally {
    deletingStickyKey.value = ''
  }
}

async function handleResetMachineSticky(): Promise<void> {
  confirmResetMachineStickyOpen.value = false
  if (resettingMachineSticky.value) return
  resettingMachineSticky.value = true
  try {
    const targets: Array<'anthropic' | 'openai'> =
      platformFilter.value === 'all' ? ['anthropic', 'openai'] : [platformFilter.value]
    const results = await Promise.allSettled(
      targets.map((plat) => teamPoolAPI.resetPoolSticky(props.teamId, plat)),
    )
    const okCount = results.filter((r) => r.status === 'fulfilled').length
    if (okCount > 0) {
      appStore.showSuccess('已清空机器粘性绑定')
    } else {
      const firstErr = results.find((r): r is PromiseRejectedResult => r.status === 'rejected')
      appStore.showError(extractTeamErrorMessage(firstErr?.reason, '清空机器粘性失败'))
    }
    await Promise.allSettled([loadStickyBindings(), loadOverview()])
  } finally {
    resettingMachineSticky.value = false
  }
}

// ==================== Realtime SSE Stream ====================
const ssePlatform = ref<'all' | 'anthropic' | 'openai'>('anthropic')
const sseState = ref<'idle' | 'connecting' | 'connected' | 'error'>('idle')
const sseError = ref('')
const sseEvents = ref<TeamPoolMonitorEvent[]>([])
const sseListRef = ref<HTMLElement | null>(null)
let sseHandle: TeamPoolSSEHandle | null = null

const sseStatusBadgeColor = computed(() => {
  if (sseState.value === 'connected') return 'success'
  if (sseState.value === 'connecting') return 'warning'
  if (sseState.value === 'error') return 'error'
  return 'neutral'
})

const sseStatusText = computed(() => {
  switch (sseState.value) {
    case 'connected':
      return '监听中'
    case 'connecting':
      return '连接中...'
    case 'error':
      return '连接异常'
    default:
      return '已暂停'
  }
})

function disconnectSse(): void {
  if (sseHandle) {
    const handle = sseHandle
    sseHandle = null
    handle.close()
  }
  if (sseState.value !== 'error') {
    sseState.value = 'idle'
  }
}

function connectSse(): void {
  if (!props.teamId) return
  disconnectSse()
  sseError.value = ''
  sseState.value = 'connecting'
  sseHandle = teamPoolAPI.streamMonitorEvents(props.teamId, {
    platform: ssePlatform.value,
    onOpen: () => {
      sseState.value = 'connected'
    },
    onEvent: (event) => {
      sseEvents.value = [event, ...sseEvents.value].slice(0, 120)
    },
    onError: (err) => {
      sseState.value = 'error'
      sseError.value = err.message || '实时事件流中断'
    },
    onClose: () => {
      if (sseState.value !== 'error') {
        sseState.value = 'idle'
      }
      sseHandle = null
    },
  })
}

function handleSsePlatformChange(): void {
  if (sseState.value === 'connected' || sseState.value === 'connecting') {
    connectSse()
  }
}

function extractEventSlot(ev: TeamPoolMonitorEvent): string {
  if (ev.data && typeof ev.data === 'object') {
    const obj = ev.data as Record<string, unknown>
    return String(obj.vm_name || obj.slot_name || obj.selected_vm_id || obj.vm_id || '')
  }
  return ''
}

function extractEventModel(ev: TeamPoolMonitorEvent): string {
  if (ev.data && typeof ev.data === 'object') {
    const obj = ev.data as Record<string, unknown>
    return String(obj.model || '')
  }
  return ''
}

function formatEventSummary(ev: TeamPoolMonitorEvent): string {
  if (typeof ev.data === 'string') return ev.data
  try {
    return JSON.stringify(ev.data)
  } catch {
    return ev.raw
  }
}

// ==================== Auto-Refresh Timer (15s, pauses when tab hidden) ====================
let refreshTimer: ReturnType<typeof setInterval> | null = null

function stopAutoRefreshTimer(): void {
  if (refreshTimer) {
    clearInterval(refreshTimer)
    refreshTimer = null
  }
}

function startAutoRefreshTimer(): void {
  stopAutoRefreshTimer()
  if (!autoRefresh.value) return
  refreshTimer = setInterval(() => {
    if (pageHidden.value || !autoRefresh.value || isUnmounted) return
    void refreshAll()
  }, 15000)
}

function handleVisibilityChange(): void {
  pageHidden.value = typeof document !== 'undefined' ? document.visibilityState === 'hidden' : false
  if (!pageHidden.value && autoRefresh.value) {
    void refreshAll()
  }
}

watch(autoRefresh, (enabled) => {
  if (enabled) startAutoRefreshTimer()
  else stopAutoRefreshTimer()
})

watch(
  () => props.teamId,
  () => {
    disconnectSse()
    overview.value = null
    logs.value = []
    stickyBindings.value = []
    explainResult.value = null
    sseEvents.value = []
    void refreshAll()
  },
  { immediate: true },
)

onMounted(() => {
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityChange)
  }
  startAutoRefreshTimer()
})

onUnmounted(() => {
  isUnmounted = true
  stopAutoRefreshTimer()
  disconnectSse()
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  }
})
</script>
