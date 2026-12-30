<template>
  <section class="space-y-5" data-testid="team-panel-pool">
    <!-- ==================== Pool Header & Status Card ==================== -->
    <div class="surface-card overflow-hidden">
      <div class="flex flex-wrap items-start justify-between gap-4 border-b border-default p-4 sm:px-5">
        <div class="min-w-0 space-y-1.5">
          <div class="flex flex-wrap items-center gap-2">
            <h2 class="text-base font-semibold text-highlighted">
              {{ teamName ? `${teamName} · 专属号池` : '团队专属号池' }}
            </h2>
            <UBadge :color="poolStatusColor(pool?.status)" variant="subtle" size="sm" data-testid="pool-status-badge">
              {{ poolStatusLabel(pool?.status) }}
            </UBadge>
          </div>
          <p class="text-xs text-muted">
            管理团队专属账号与独立代理，仅供本团队成员使用。
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-shield"
            label="调度策略与权重"
            data-testid="pool-policy-modal-btn"
            @click="policyModalOpen = true"
          />
          <UButton
            color="neutral"
            variant="outline"
            size="sm"
            icon="i-lucide-refresh-cw"
            :disabled="loading || refreshing"
            :loading="refreshing"
            label="刷新"
            data-testid="pool-refresh-btn"
            @click="refreshAll"
          />
          <UButton
            color="primary"
            size="sm"
            icon="i-lucide-plus"
            label="新增账号"
            data-testid="pool-add-slot-btn"
            @click="openCreateWizard"
          />
        </div>
      </div>

      <!-- View Switcher: Accounts & Proxies | Realtime Monitor -->
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default bg-muted/20 px-4 py-2 sm:px-5">
        <div class="flex items-center gap-1.5" role="tablist" aria-label="专属号池视图切换">
          <button
            type="button"
            role="tab"
            :aria-selected="activeView === 'manage'"
            class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
            :class="activeView === 'manage'
              ? 'bg-white text-highlighted shadow-sm ring-1 ring-gray-200 dark:bg-dark-800 dark:ring-dark-600'
              : 'text-muted hover:text-highlighted'"
            data-testid="pool-view-manage"
            @click="activeView = 'manage'"
          >
            <UIcon name="i-lucide-layers" class="h-3.5 w-3.5" />
            <span>账号与代理</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeView === 'monitor'"
            class="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors"
            :class="activeView === 'monitor'
              ? 'bg-white text-highlighted shadow-sm ring-1 ring-gray-200 dark:bg-dark-800 dark:ring-dark-600'
              : 'text-muted hover:text-highlighted'"
            data-testid="pool-view-monitor"
            @click="activeView = 'monitor'"
          >
            <UIcon name="i-lucide-activity" class="h-3.5 w-3.5" />
            <span>实时监控</span>
          </button>
        </div>
        <span class="text-[11px] text-muted">
          {{ activeView === 'monitor' ? '查看团队账号健康状态、调用量与额度趋势' : '管理多平台专属账号与独立代理' }}
        </span>
      </div>

      <UAlert
        v-if="loadError"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        class="m-4 sm:mx-5"
        title="加载专属号池失败"
        :description="loadError"
      >
        <template #actions>
          <UButton color="error" size="xs" label="重试" @click="refreshAll" />
        </template>
      </UAlert>

      <UAlert
        v-else-if="pool?.status === 'error' && pool.last_error"
        color="error"
        variant="subtle"
        icon="i-lucide-triangle-alert"
        class="m-4 sm:mx-5"
        title="号池初始化异常"
        :description="pool.last_error"
      />

      <UAlert
        v-else-if="pool?.status === 'pending'"
        color="warning"
        variant="subtle"
        icon="i-lucide-circle-pause"
        class="m-4 sm:mx-5"
        title="专属号池正在准备中"
        description="系统正在为您初始化团队专属号池，请稍后刷新查看状态。"
      />

      <div class="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 sm:px-5">
        <div class="rounded-xl border border-default bg-muted/30 px-3.5 py-3">
          <p class="text-xs text-muted">在线账号</p>
          <p class="mt-1 text-lg font-semibold tabular-nums text-highlighted" data-testid="pool-online-count">
            {{ onlineSlotsCount }}
          </p>
        </div>
        <div class="rounded-xl border border-default bg-muted/30 px-3.5 py-3">
          <p class="text-xs text-muted">账号总数</p>
          <p class="mt-1 text-lg font-semibold tabular-nums text-highlighted" data-testid="pool-total-count">
            {{ totalSlotsCount }}
          </p>
        </div>
        <div class="rounded-xl border border-default bg-muted/30 px-3.5 py-3">
          <p class="text-xs text-muted">可用代理</p>
          <p class="mt-1 text-lg font-semibold tabular-nums text-highlighted" data-testid="pool-free-proxy-count">
            {{ freeProxyCount }}
          </p>
        </div>
        <div class="rounded-xl border border-default bg-muted/30 px-3.5 py-3">
          <p class="text-xs text-muted">代理总数</p>
          <p class="mt-1 text-lg font-semibold tabular-nums text-highlighted">
            {{ totalProxyCount }}
          </p>
        </div>
      </div>

      <!-- Platform Sub-pools Strip + Enhanced Seat Capacity -->
      <div
        v-if="pool?.pools?.length || capabilities"
        class="flex flex-wrap items-center justify-between gap-2 border-t border-default bg-muted/20 px-4 py-2.5 sm:px-5"
      >
        <div v-if="pool?.pools?.length" class="flex flex-wrap items-center gap-2">
          <div
            v-for="sub in pool.pools"
            :key="sub.platform"
            class="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-default bg-white/70 px-2.5 py-1 text-xs dark:bg-dark-800/70"
          >
            <span class="font-medium text-highlighted">{{ platformShortLabel(sub.platform) }}</span>
            <UBadge :color="poolStatusColor(sub.status)" variant="subtle" size="xs">
              {{ poolStatusLabel(sub.status) }}
            </UBadge>
            <span class="tabular-nums text-muted">
              {{ sub.online_slot_count ?? countSlotsByPlatform(sub.platform, true) }}/{{ sub.slot_count ?? countSlotsByPlatform(sub.platform, false) }} 在线
            </span>
          </div>
        </div>

        <div v-if="capabilities" class="flex flex-wrap items-center gap-2" data-testid="pool-seat-capacity-strip">
          <div
            class="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-default bg-white/70 px-2.5 py-1 text-xs dark:bg-dark-800/70"
            :title="claudeSeatInfo.reason || claudeSeatInfo.detail || undefined"
            data-testid="pool-seat-claude-crag"
          >
            <span class="font-medium text-highlighted">Claude 增强席位</span>
            <UBadge :color="claudeSeatInfo.color" variant="subtle" size="xs">
              {{ claudeSeatInfo.text }}
            </UBadge>
            <span v-if="claudeSeatInfo.detail" class="tabular-nums text-[11px] text-muted">
              {{ claudeSeatInfo.detail }}
            </span>
          </div>
          <div
            v-if="showGeminiSeatChip"
            class="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-default bg-white/70 px-2.5 py-1 text-xs dark:bg-dark-800/70"
            :title="geminiSeatInfo.reason || geminiSeatInfo.detail || undefined"
            data-testid="pool-seat-gemini-crag"
          >
            <span class="font-medium text-highlighted">Gemini 席位</span>
            <UBadge :color="geminiSeatInfo.color" variant="subtle" size="xs">
              {{ geminiSeatInfo.text }}
            </UBadge>
            <span v-if="geminiSeatInfo.detail" class="tabular-nums text-[11px] text-muted">
              {{ geminiSeatInfo.detail }}
            </span>
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== Realtime Monitor & Scheduler View ==================== -->
    <TeamPoolMonitorPanel
      v-if="activeView === 'monitor'"
      :team-id="teamId"
      @slot-mutated="refreshAll"
    />

    <template v-else>
    <!-- ==================== Platform Filter Pills + Slot List ==================== -->
    <div class="surface-card overflow-hidden" data-testid="pool-slots-card">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default p-4 sm:px-5">
        <div class="space-y-2">
          <div>
            <h3 class="text-sm font-semibold text-highlighted">专属账号</h3>
            <p class="mt-0.5 text-xs text-muted">
              管理本团队的 Claude / Codex / Gemini 账号、代理绑定与额度状态。
            </p>
          </div>
          <!-- Platform Filter Pills -->
          <div class="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="按平台筛选账号">
            <button
              v-for="pill in platformFilterPills"
              :key="pill.id"
              type="button"
              role="tab"
              :aria-selected="platformFilter === pill.id"
              :title="pill.reason || undefined"
              class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors"
              :class="platformFilter === pill.id
                ? 'border-primary-500 bg-primary-50 text-primary-800 dark:bg-primary-900/30 dark:text-primary-200'
                : pill.ready
                  ? 'border-default bg-transparent text-muted hover:bg-muted/40 hover:text-highlighted'
                  : 'border-dashed border-default bg-muted/20 text-muted opacity-80'"
              :data-testid="`pool-filter-${pill.id}`"
              @click="platformFilter = pill.id"
            >
              <span>{{ pill.label }}</span>
              <span
                class="rounded-full px-1.5 py-0.5 text-[10px] tabular-nums"
                :class="platformFilter === pill.id
                  ? 'bg-primary-100 text-primary-800 dark:bg-primary-800/50 dark:text-primary-100'
                  : 'bg-elevated text-muted'"
              >
                {{ pill.count }}
              </span>
              <UBadge v-if="!pill.ready" color="neutral" variant="outline" size="xs">
                未就绪
              </UBadge>
            </button>
          </div>
        </div>

        <UButton
          color="primary"
          variant="outline"
          size="sm"
          icon="i-lucide-plus"
          label="新增账号"
          @click="openCreateWizard"
        />
      </div>

      <UAlert
        v-if="platformFilter === 'gemini' && geminiCapability && !geminiCapability.ready"
        color="warning"
        variant="subtle"
        icon="i-lucide-circle-alert"
        class="m-4 sm:mx-5"
        title="Gemini 平台暂未就绪"
        :description="geminiCapability.reason || '当前宿主未配置 Gemini 所需运行时或授权组件。'"
      />

      <div v-if="loading && !slots.length" class="p-8 text-center text-sm text-muted" role="status">
        正在加载账号列表...
      </div>

      <div v-else-if="!filteredSlots.length" class="p-6">
        <EmptyState :title="platformFilter === 'all' ? '尚未添加专属账号' : `暂无 ${platformShortLabel(platformFilter)} 账号`">
          <template #icon><UIcon name="i-lucide-layers" class="h-9 w-9" /></template>
          <p class="mt-1 text-xs text-muted">先准备空闲代理，再点击“新增账号”完成添加与授权。</p>
          <UButton
            v-if="platformFilter !== 'gemini' || geminiCapability?.ready"
            class="mt-3"
            color="primary"
            size="sm"
            icon="i-lucide-plus"
            label="新增账号"
            @click="openCreateWizard"
          />
        </EmptyState>
      </div>

      <div v-else class="space-y-4 p-4 sm:p-5">
        <!-- Group: Healthy / Normal -->
        <div v-if="normalSlots.length">
          <button
            type="button"
            class="mb-3 flex items-center gap-2 text-xs font-semibold text-gray-800 transition-colors hover:text-gray-950 dark:text-gray-200 dark:hover:text-white"
            @click="normalGroupExpanded = !normalGroupExpanded"
          >
            <UIcon
              name="i-lucide-chevron-down"
              class="h-3.5 w-3.5 text-gray-400 transition-transform"
              :class="normalGroupExpanded ? '' : '-rotate-90'"
            />
            <span class="h-2 w-2 rounded-full bg-teal-500" />
            <span>正常</span>
            <span class="tabular-nums text-gray-500 dark:text-gray-400">{{ normalSlots.length }}</span>
          </button>

          <div
            v-show="normalGroupExpanded"
            class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            data-testid="pool-slots-grid-normal"
          >
            <TeamPoolSlotCard
              v-for="slot in normalSlots"
              :key="slotId(slot)"
              :slot="slot"
              :proxy-label="slotProxyLabel(slot)"
              :show-kernel-switch="slotPlatform(slot) === 'anthropic' && (Boolean(capabilities?.crag?.ready) || isSlotCrag(slot))"
              :needs-recover="isSlotRestrictedOrUnhealthy(slot)"
              :busy-actions="slotBusyMap[slotId(slot)]"
              @action="handleSlotCardAction"
            />
          </div>
        </div>

        <!-- Group: Restricted / Unavailable -->
        <div v-if="unavailableSlots.length">
          <button
            type="button"
            class="mb-3 flex items-center gap-2 text-xs font-semibold text-gray-800 transition-colors hover:text-gray-950 dark:text-gray-200 dark:hover:text-white"
            @click="unavailableGroupExpanded = !unavailableGroupExpanded"
          >
            <UIcon
              name="i-lucide-chevron-down"
              class="h-3.5 w-3.5 text-gray-400 transition-transform"
              :class="unavailableGroupExpanded ? '' : '-rotate-90'"
            />
            <span class="h-2 w-2 rounded-full bg-rose-500" />
            <span>不可用 / 已暂停</span>
            <span class="tabular-nums text-gray-500 dark:text-gray-400">{{ unavailableSlots.length }}</span>
          </button>

          <div
            v-show="unavailableGroupExpanded"
            class="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
            data-testid="pool-slots-grid-unavailable"
          >
            <TeamPoolSlotCard
              v-for="slot in unavailableSlots"
              :key="slotId(slot)"
              :slot="slot"
              :proxy-label="slotProxyLabel(slot)"
              :show-kernel-switch="slotPlatform(slot) === 'anthropic' && (Boolean(capabilities?.crag?.ready) || isSlotCrag(slot))"
              :needs-recover="isSlotRestrictedOrUnhealthy(slot)"
              :busy-actions="slotBusyMap[slotId(slot)]"
              @action="handleSlotCardAction"
            />
          </div>
        </div>
      </div>
    </div>

    <!-- ==================== Proxy Pool Section ==================== -->
    <div class="surface-card overflow-hidden" data-testid="pool-proxies-card">
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-default p-4 sm:px-5">
        <div>
          <h3 class="text-sm font-semibold text-highlighted">团队 SOCKS5 代理池</h3>
          <p class="mt-0.5 text-xs text-muted">
            导入的代理自动绑定归属本团队；每条代理支持按平台独立名额复用（如 Gemini 最多 1 个、Codex 最多 3 个、Claude 最多 3 个），可自由分配给不同平台账号。
          </p>
        </div>
        <UButton
          color="neutral"
          variant="outline"
          size="xs"
          :icon="importFormOpen ? 'i-lucide-circle-slash' : 'i-lucide-plus'"
          :label="importFormOpen ? '收起导入' : '批量导入代理'"
          data-testid="pool-toggle-import-proxy-btn"
          @click="importFormOpen = !importFormOpen"
        />
      </div>

      <form
        v-if="importFormOpen"
        class="space-y-3 border-b border-default bg-muted/25 p-4 sm:px-5"
        @submit.prevent="handleImportProxies"
      >
        <UFormField
          label="SOCKS5 代理列表（每行一条）"
          hint="支持格式：socks5://user:pass@host:port 或 socks5://host:port"
          required
        >
          <UTextarea
            v-model="proxyImportText"
            :rows="4"
            placeholder="socks5://user:pass@1.2.3.4:1080&#10;socks5://user:pass@5.6.7.8:1080"
            class="font-mono text-xs"
            data-testid="pool-proxy-import-textarea"
          />
        </UFormField>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs text-muted">当前待导入：{{ parsedImportProxies.length }} 条</span>
          <div class="flex items-center gap-2">
            <UButton color="neutral" variant="ghost" size="xs" label="清空" @click="proxyImportText = ''" />
            <UButton
              type="submit"
              color="primary"
              size="xs"
              icon="i-lucide-arrow-down-to-line"
              label="确认导入"
              :loading="importingProxies"
              :disabled="parsedImportProxies.length === 0"
              data-testid="pool-proxy-import-submit"
            />
          </div>
        </div>
      </form>

      <div v-if="!proxies.length" class="p-6 text-center text-xs text-muted">
        暂无团队代理。点击右上角“批量导入代理”添加 SOCKS5 代理，或在新增账号时直接导入单条代理。
      </div>

      <div v-else class="overflow-x-auto">
        <table class="min-w-full divide-y divide-gray-100 text-left text-xs dark:divide-dark-700">
          <thead class="bg-muted/30 text-muted">
            <tr>
              <th class="px-4 py-2.5 font-medium sm:px-5">代理 ID / 节点</th>
              <th class="px-4 py-2.5 font-medium">出口 IP / 状态</th>
              <th class="px-4 py-2.5 font-medium">平台名额与绑定</th>
              <th class="px-4 py-2.5 text-right font-medium sm:px-5">操作</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-100 dark:divide-dark-700">
            <tr v-for="proxy in proxies" :key="proxy.id" :data-testid="`pool-proxy-row-${proxy.id}`">
              <td class="px-4 py-3 sm:px-5">
                <div class="flex flex-col gap-0.5">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <span class="font-mono text-highlighted">{{ maskProxyUrl(proxy) }}</span>
                    <UBadge :color="proxy.is_public ? 'neutral' : 'success'" variant="subtle" size="xs">
                      {{ proxy.is_public ? '公共共享' : '团队专属' }}
                    </UBadge>
                  </div>
                  <span class="text-[11px] text-muted">
                    ID: {{ proxy.id }}
                    <template v-if="proxy.label || proxy.name"> · {{ proxy.label || proxy.name }}</template>
                  </span>
                </div>
              </td>
              <td class="px-4 py-3">
                <div class="flex flex-wrap items-center gap-1.5">
                  <UBadge :color="proxyHealthColor(proxy)" variant="subtle" size="xs">
                    {{ proxy.status || proxy.health || '未知' }}
                  </UBadge>
                  <span v-if="proxy.exit_ip" class="font-mono text-default">{{ proxy.exit_ip }}</span>
                  <span v-if="proxy.latency_ms != null" class="tabular-nums text-muted">{{ proxy.latency_ms }}ms</span>
                </div>
              </td>
              <td class="px-4 py-3">
                <div class="flex flex-col gap-1.5">
                  <div class="flex flex-wrap items-center gap-1.5">
                    <UBadge
                      :color="proxyUsageColor(proxy, 'anthropic')"
                      variant="subtle"
                      size="xs"
                    >
                      Claude {{ proxyUsageText(proxy, 'anthropic') }}
                    </UBadge>
                    <UBadge
                      :color="proxyUsageColor(proxy, 'openai')"
                      variant="subtle"
                      size="xs"
                    >
                      Codex {{ proxyUsageText(proxy, 'openai') }}
                    </UBadge>
                    <UBadge
                      :color="proxyUsageColor(proxy, 'gemini')"
                      variant="subtle"
                      size="xs"
                    >
                      Gemini {{ proxyUsageText(proxy, 'gemini') }}
                    </UBadge>
                  </div>
                  <div v-if="proxyBoundEntries(proxy).length" class="flex flex-wrap items-center gap-1">
                    <span
                      v-for="entry in proxyBoundEntries(proxy)"
                      :key="entry.id"
                      class="inline-flex items-center gap-1 rounded bg-muted/50 px-1.5 py-0.5 text-[11px] text-default"
                    >
                      <span class="font-medium">{{ platformShortLabel(entry.platform) }}:</span>
                      <span class="font-mono">{{ entry.name }}</span>
                    </span>
                  </div>
                  <p
                    v-if="proxy.is_public && proxyTotalBoundCount(proxy) > proxyBoundEntries(proxy).length"
                    class="text-[11px] text-muted"
                  >
                    含其他团队/平台已占名额
                  </p>
                </div>
              </td>
              <td class="px-4 py-3 text-right sm:px-5">
                <div class="flex flex-wrap items-center justify-end gap-1">
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="xs"
                    icon="i-lucide-activity"
                    label="探测"
                    :loading="probingProxyId === proxy.id"
                    :data-testid="`pool-proxy-probe-${proxy.id}`"
                    @click="handleProbeProxy(proxy)"
                  />
                  <template v-if="proxyUnbindableEntries(proxy).length === 1">
                    <UButton
                      color="warning"
                      variant="ghost"
                      size="xs"
                      icon="i-lucide-circle-slash"
                      label="解绑"
                      :loading="unbindingProxyId === proxy.id"
                      :data-testid="`pool-proxy-unbind-${proxy.id}`"
                      @click="handleUnbindProxyRow(proxy, proxyUnbindableEntries(proxy)[0].id)"
                    />
                  </template>
                  <template v-else-if="proxyUnbindableEntries(proxy).length > 1">
                    <UButton
                      v-for="entry in proxyUnbindableEntries(proxy)"
                      :key="entry.id"
                      color="warning"
                      variant="ghost"
                      size="xs"
                      icon="i-lucide-circle-slash"
                      :label="`解绑 ${entry.name}`"
                      :loading="unbindingProxyId === `${proxy.id}:${entry.id}`"
                      :data-testid="`pool-proxy-unbind-${proxy.id}-${entry.id}`"
                      @click="handleUnbindProxyRow(proxy, entry.id)"
                    />
                  </template>
                  <UButton
                    v-if="!proxy.is_public && proxyTotalBoundCount(proxy) === 0"
                    color="error"
                    variant="ghost"
                    size="xs"
                    icon="i-lucide-trash-2"
                    label="删除"
                    :loading="deletingProxyId === proxy.id"
                    @click="confirmDeleteProxyTarget = proxy"
                  />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>
    </template>

    <!-- ==================== Add / Onboard Account Wizard ==================== -->
    <BaseDialog
      content-class="team-dialog"
      :show="wizardOpen"
      :title="wizardTitle"
      width="extra-wide"
      placement="right"
      :close-on-click-outside="false"
      @close="closeWizard"
    >
      <div class="space-y-5">
        <!-- Stepper -->
        <ol class="grid grid-cols-3 gap-2">
          <li
            v-for="step in wizardSteps"
            :key="step.index"
            class="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs transition-colors"
            :class="wizardStep === step.index
              ? 'border-primary-500 bg-primary-50/70 text-primary-800 dark:bg-primary-900/30 dark:text-primary-200'
              : wizardStep > step.index
                ? 'border-emerald-300 bg-emerald-50/60 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
                : 'border-default bg-muted/25 text-muted'"
          >
            <span
              class="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold"
              :class="wizardStep === step.index
                ? 'bg-primary text-white'
                : wizardStep > step.index
                  ? 'bg-emerald-600 text-white'
                  : 'bg-elevated text-muted'"
            >
              {{ step.index }}
            </span>
            <span class="truncate font-medium">{{ step.label }}</span>
          </li>
        </ol>

        <!-- Step 1: Dynamic Platform + Kernel + Runtime + Memory + 1:1 Proxy -->
        <form v-if="wizardStep === 1" id="pool-create-slot-form" class="space-y-4" @submit.prevent="handleCreateSlot">
          <UAlert
            color="info"
            variant="subtle"
            icon="i-lucide-shield"
            title="代理归属与多平台名额说明"
            description="新导入的代理归属本团队专属；公共共享代理可供所有团队共用并共享平台名额（如 Gemini 最多 1 个、Codex 最多 3 个、Claude 最多 3 个）。"
          />

          <!-- Platform Selector (ready platforms only) -->
          <UFormField label="目标平台" required>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                v-for="plat in visibleCreatePlatforms"
                :key="plat.id"
                type="button"
                :disabled="!plat.ready"
                class="rounded-xl border p-3 text-left text-xs transition-colors"
                :class="!plat.ready
                  ? 'cursor-not-allowed border-dashed border-default bg-muted/25 text-muted opacity-70'
                  : createForm.platform === plat.id
                    ? 'border-primary-500 bg-primary-50/60 text-highlighted dark:bg-primary-900/25'
                    : 'border-default bg-transparent text-muted hover:bg-muted/40'"
                :data-testid="`wizard-platform-${plat.id}`"
                @click="selectCreatePlatform(plat.id)"
              >
                <div class="flex flex-wrap items-center justify-between gap-1.5">
                  <p class="font-semibold text-highlighted">{{ platformShortLabel(plat.id) }}</p>
                  <UBadge
                    v-if="plat.id === 'gemini' && plat.ready"
                    :color="geminiSeatInfo.color"
                    variant="subtle"
                    size="xs"
                  >
                    {{ geminiSeatInfo.text }}
                  </UBadge>
                  <UBadge v-else :color="plat.ready ? 'success' : 'neutral'" variant="subtle" size="xs">
                    {{ plat.ready ? '已就绪' : '暂未开放' }}
                  </UBadge>
                </div>
                <p class="mt-1 leading-5 text-muted">
                  <template v-if="plat.id === 'gemini'">
                    {{ geminiSeatInfo.detail || (plat.ready ? '可立即添加并完成授权' : '当前暂不可用') }}
                  </template>
                  <template v-else-if="plat.id === 'anthropic'">
                    标准可用 · 增强{{ claudeSeatInfo.text }}
                  </template>
                  <template v-else>
                    {{ plat.ready ? '轻量直连 / 容器 / KVM' : '当前暂不可用' }}
                  </template>
                </p>
              </button>
            </div>
          </UFormField>

          <!-- Gemini Seat Full Alert -->
          <UAlert
            v-if="createForm.platform === 'gemini' && !geminiSeatInfo.canAllocate"
            color="warning"
            variant="subtle"
            icon="i-lucide-triangle-alert"
            title="Gemini 席位已满或暂不可用"
            :description="geminiSeatInfo.reason"
            data-testid="wizard-gemini-seat-alert"
          />

          <!-- Claude Run Mode Selector (always visible with real-time seat bottleneck) -->
          <UFormField v-if="createForm.platform === 'anthropic'" label="运行模式" required>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                v-for="choice in anthropicKernelChoices"
                :key="choice.id"
                type="button"
                :disabled="choice.disabled"
                class="rounded-xl border p-3 text-left text-xs transition-colors"
                :class="choice.disabled
                  ? 'cursor-not-allowed border-dashed border-default bg-muted/25 text-muted opacity-75'
                  : createForm.dataplane === choice.dataplane
                    ? 'border-primary-500 bg-primary-50/60 text-highlighted dark:bg-primary-900/25'
                    : 'border-default bg-transparent text-muted hover:bg-muted/40'"
                :data-testid="`wizard-kernel-${choice.dataplane}`"
                @click="selectCreateDataplane(choice.dataplane)"
              >
                <div class="flex flex-wrap items-center justify-between gap-1.5">
                  <p class="font-semibold text-highlighted">{{ choice.title }}</p>
                  <UBadge :color="choice.badgeColor" variant="subtle" size="xs">
                    {{ choice.badgeText }}
                  </UBadge>
                </div>
                <p class="mt-1 leading-5 text-muted">{{ choice.desc }}</p>
              </button>
            </div>
            <p
              v-if="claudeSeatInfo.reason"
              class="mt-1.5 text-[11px] text-amber-700 dark:text-amber-300"
              data-testid="wizard-claude-seat-hint"
            >
              {{ claudeSeatInfo.reason }}
            </p>
            <p
              v-else-if="claudeSeatInfo.detail"
              class="mt-1.5 text-[11px] text-muted"
            >
              增强席位详情：{{ claudeSeatInfo.detail }}
            </p>
          </UFormField>

          <!-- Runtime Environment Selector (Claude & Codex) -->
          <UFormField v-if="createForm.platform !== 'gemini' && createRuntimeChoices.length > 0" label="运行形态" required>
            <div
              class="grid grid-cols-1 gap-2"
              :class="createRuntimeChoices.length >= 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'"
            >
              <button
                v-for="rt in createRuntimeChoices"
                :key="rt.value"
                type="button"
                class="rounded-xl border p-3 text-left text-xs transition-colors"
                :class="createForm.runtimeType === rt.value
                  ? 'border-primary-500 bg-primary-50/60 text-highlighted dark:bg-primary-900/25'
                  : 'border-default bg-transparent text-muted hover:bg-muted/40'"
                :data-testid="`wizard-runtime-${rt.value}`"
                @click="selectCreateRuntime(rt.value)"
              >
                <div class="flex items-center justify-between gap-1.5">
                  <p class="font-semibold text-highlighted">{{ rt.label }}</p>
                  <UBadge v-if="rt.recommended" color="success" variant="subtle" size="xs">推荐</UBadge>
                </div>
                <p class="mt-1 leading-5 text-muted">{{ rt.desc }}</p>
              </button>
            </div>
          </UFormField>

          <UFormField label="账号备注名称（可选）" hint="留空时由系统自动生成">
            <UInput
              v-model.trim="createForm.name"
              :placeholder="createForm.platform === 'openai' ? '例如：codex-team-slot-1' : createForm.platform === 'gemini' ? '例如：gemini-team-slot-1' : '例如：claude-team-slot-1'"
              maxlength="64"
              data-testid="wizard-slot-name-input"
            />
          </UFormField>

          <!-- Gemini Optional One-Step Credential Input -->
          <UFormField
            v-if="createForm.platform === 'gemini' && geminiSeatInfo.canAllocate"
            label="直接粘贴凭证一步上号（可选）"
            hint="粘贴 Refresh Token (1//...) 或账号 JSON 可跳过授权步骤；留空则创建后进入授权流程"
          >
            <UTextarea
              v-model.trim="createForm.credential"
              :rows="3"
              class="font-mono text-xs"
              placeholder="1//... 或 [{&quot;email&quot;:&quot;user@gmail.com&quot;,&quot;refresh_token&quot;:&quot;1//...&quot;}]"
              data-testid="wizard-gemini-inline-credential"
            />
          </UFormField>

          <!-- Collapsible Advanced Runtime Options (Claude & Codex) -->
          <div v-if="createForm.platform !== 'gemini'" class="overflow-hidden rounded-xl border border-default">
            <button
              type="button"
              class="flex w-full items-center justify-between gap-2 bg-muted/20 px-3.5 py-2.5 text-left text-xs transition-colors hover:bg-muted/35"
              :aria-expanded="advancedOptionsOpen"
              data-testid="wizard-advanced-toggle"
              @click="advancedOptionsOpen = !advancedOptionsOpen"
            >
              <div class="flex min-w-0 items-center gap-2">
                <UIcon
                  name="i-lucide-chevron-down"
                  class="h-3.5 w-3.5 shrink-0 text-muted transition-transform"
                  :class="advancedOptionsOpen ? '' : '-rotate-90'"
                />
                <span class="font-semibold text-highlighted">高级运行配置</span>
                <span class="truncate text-[11px] text-muted">{{ createConfigSummary }}</span>
              </div>
              <span class="shrink-0 text-[11px] text-muted">{{ advancedOptionsOpen ? '收起' : '展开' }}</span>
            </button>

            <div v-show="advancedOptionsOpen" class="grid grid-cols-1 gap-3 border-t border-default p-3.5 sm:grid-cols-2">
              <UFormField v-if="createForm.runtimeType !== 'host'" label="内存规格">
                <Select
                  v-model="createForm.memory"
                  :options="memorySelectOptions"
                  placeholder="选择内存规格"
                />
              </UFormField>

              <UFormField v-if="createForm.runtimeType !== 'host'" label="系统镜像">
                <Select
                  v-model="createForm.kernel"
                  :options="osImageSelectOptions"
                  placeholder="选择系统镜像"
                />
              </UFormField>

              <UFormField
                v-if="createForm.runtimeType === 'kvm'"
                :label="`vCPU 核心数 (${vcpuBounds.min}–${vcpuBounds.max})`"
              >
                <UInput
                  v-model.number="createForm.vcpus"
                  type="number"
                  :min="vcpuBounds.min"
                  :max="vcpuBounds.max"
                  step="1"
                />
              </UFormField>

              <UFormField
                v-if="createForm.runtimeType === 'kvm'"
                :label="`磁盘大小 GB (${diskBounds.min}–${diskBounds.max})`"
              >
                <UInput
                  v-model.number="createForm.diskGb"
                  type="number"
                  :min="diskBounds.min"
                  :max="diskBounds.max"
                  step="1"
                />
              </UFormField>

              <UFormField v-if="createForm.platform === 'anthropic'" label="模拟设备环境">
                <Select
                  v-model="createForm.computerOs"
                  :options="computerOSSelectOptions"
                  placeholder="选择模拟设备环境"
                />
              </UFormField>

              <UFormField label="区域偏好">
                <Select
                  v-model="createForm.region"
                  :options="regionSelectOptions"
                  placeholder="选择区域偏好"
                />
              </UFormField>

              <UFormField label="语言环境">
                <Select
                  v-model="createForm.locale"
                  :options="localeSelectOptions"
                  placeholder="选择语言环境"
                />
              </UFormField>

              <div class="flex items-center justify-between rounded-lg border border-default bg-muted/15 px-3 py-2 sm:col-span-2">
                <div class="min-w-0 pr-3">
                  <p class="text-xs font-medium text-highlighted">创建后立即启动</p>
                  <p class="text-[11px] text-muted">关闭则先创建为已停止状态，稍后手动启动。</p>
                </div>
                <USwitch v-model="createForm.autoStart" />
              </div>
            </div>
          </div>

          <UFormField label="代理分配方式" required>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <button
                v-for="mode in proxyModeChoices"
                :key="mode.value"
                type="button"
                class="rounded-xl border p-3 text-left text-xs transition-colors"
                :class="createForm.mode === mode.value
                  ? 'border-primary-500 bg-primary-50/60 text-highlighted dark:bg-primary-900/25'
                  : 'border-default bg-transparent text-muted hover:bg-muted/40'"
                @click="selectProxyMode(mode.value)"
              >
                <p class="font-semibold text-highlighted">{{ mode.title }}</p>
                <p class="mt-1 leading-5 text-muted">{{ mode.desc }}</p>
              </button>
            </div>
          </UFormField>

          <div v-if="createForm.mode === 'auto'">
            <UAlert
              v-if="availableCreateProxies.length > 0"
              color="success"
              variant="subtle"
              icon="i-lucide-circle-check"
              :title="`当前代理池有 ${availableCreateProxies.length} 条可用代理可供自动分配`"
            />
            <UAlert
              v-else
              color="warning"
              variant="subtle"
              icon="i-lucide-triangle-alert"
              title="代理池暂无可用代理"
              description="请切换到“新导入 SOCKS5 代理”或先在外部批量导入代理后再创建槽位。"
            />
          </div>

          <UFormField v-else-if="createForm.mode === 'specific'" label="选择可用代理" required>
            <Select
              v-model="createForm.proxyId"
              :options="availableCreateProxyOptions"
              searchable
              placeholder="请选择一条可用 SOCKS5 代理"
              empty-text="暂无可用代理"
              @update:model-value="wizardError = ''"
            />
          </UFormField>

          <UFormField
            v-else
            label="SOCKS5 代理地址"
            hint="格式：socks5://user:pass@host:port"
            required
          >
            <UInput
              v-model.trim="createForm.proxyUrl"
              placeholder="socks5://user:pass@1.2.3.4:1080"
              class="font-mono text-xs"
              data-testid="wizard-proxy-url-input"
            />
          </UFormField>

          <div class="rounded-lg border border-default bg-muted/20 px-3 py-2 text-[11px] text-muted" data-testid="wizard-config-summary">
            <span class="font-medium text-highlighted">即将创建：</span>
            <span>{{ platformShortLabel(createForm.platform) }} · {{ createConfigSummary }}</span>
          </div>

          <UAlert v-if="wizardError" color="error" variant="subtle" icon="i-lucide-circle-alert" :description="wizardError" />
        </form>

        <!-- Step 2: Account Onboarding -->
        <div v-else-if="wizardStep === 2 && activeSlot" class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-default bg-muted/25 px-4 py-3">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <p class="text-sm font-semibold text-highlighted">
                  当前账号：{{ slotDisplayName(activeSlot) }}
                </p>
                <UBadge :color="platformBadgeColor(activeSlotPlatform)" variant="subtle" size="xs">
                  {{ platformShortLabel(activeSlotPlatform) }}
                </UBadge>
                <UBadge v-if="isSlotCrag(activeSlot)" color="primary" variant="outline" size="xs">
                  增强模式
                </UBadge>
              </div>
              <p class="mt-0.5 text-xs text-muted">代理：{{ slotProxyLabel(activeSlot) }}</p>
            </div>
            <div v-if="activeSlotDesktopSupported" class="flex items-center gap-3">
              <USwitch
                :model-value="desktopState.enabled"
                :disabled="desktopToggling"
                label="浏览器桌面"
                data-testid="wizard-desktop-toggle"
                @update:model-value="handleWizardDesktopToggle"
              />
              <UBadge :color="desktopState.enabled ? 'warning' : 'neutral'" variant="subtle" size="xs">
                {{ desktopToggling ? '切换中...' : desktopState.enabled ? '已开启' : '已关闭' }}
              </UBadge>
            </div>
          </div>

          <UAlert
            v-if="!activeSlotDesktopSupported"
            color="info"
            variant="subtle"
            icon="i-lucide-circle-alert"
            title="当前账号不支持内置浏览器桌面"
            description="请使用下方授权链接或凭证导入方式完成授权登录。"
          />

          <!-- Embedded Desktop Panel -->
          <div v-if="activeSlotDesktopSupported && desktopState.enabled" class="space-y-2 rounded-xl border border-amber-300 bg-amber-50/40 p-3 dark:border-amber-800 dark:bg-amber-950/20">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <div class="flex flex-wrap items-center gap-2 text-xs">
                <UBadge :color="desktopWsBadgeColor" variant="subtle" size="xs">
                  {{ desktopWsStatusText }}
                </UBadge>
                <span v-if="desktopRfbBanner" class="font-mono text-muted">{{ desktopRfbBanner }}</span>
                <span v-if="desktopBytesReceived > 0" class="tabular-nums text-muted">
                  已接收 {{ formatBytes(desktopBytesReceived) }}
                </span>
              </div>
              <div class="flex flex-wrap items-center gap-1.5">
                <UButton
                  color="neutral"
                  variant="outline"
                  size="xs"
                  icon="i-lucide-refresh-cw"
                  label="重连"
                  @click="connectDesktopWs"
                />
                <UButton
                  color="neutral"
                  variant="outline"
                  size="xs"
                  icon="i-lucide-copy"
                  label="复制 WS 地址"
                  @click="copyDesktopWsUrl"
                />
                <UButton
                  v-if="desktopExternalUrl"
                  color="primary"
                  variant="outline"
                  size="xs"
                  icon="i-lucide-arrow-up-right"
                  label="新窗口打开桌面"
                  @click="openExternalUrl(desktopExternalUrl)"
                />
                <UButton
                  color="warning"
                  size="xs"
                  label="关闭桌面释放内存"
                  :loading="desktopToggling"
                  @click="handleWizardDesktopToggle(false)"
                />
              </div>
            </div>

            <iframe
              v-if="desktopExternalUrl"
              :src="desktopExternalUrl"
              class="h-80 w-full rounded-lg border border-default bg-black"
              title="内置浏览器桌面"
              allow="clipboard-read; clipboard-write"
            />
            <div v-else class="relative overflow-hidden rounded-lg border border-default bg-slate-950">
              <canvas
                ref="desktopCanvasRef"
                class="block h-64 w-full object-contain"
                width="1024"
                height="576"
              />
              <div
                v-if="desktopWsState !== 'connected' || !desktopHasImageFrame"
                class="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/85 p-4 text-center text-xs text-slate-200"
              >
                <UIcon name="i-lucide-square-terminal" class="h-7 w-7 text-amber-300" />
                <p class="font-medium">
                  <template v-if="desktopWsState === 'connected'">
                    内置浏览器桌面已连接，正在加载画面...
                  </template>
                  <template v-else-if="desktopWsState === 'connecting'">
                    正在连接内置浏览器桌面...
                  </template>
                  <template v-else-if="desktopWsState === 'error'">
                    桌面连接异常，请点击“重连”重试。
                  </template>
                  <template v-else>
                    桌面通道未连接，可点击“重连”恢复。
                  </template>
                </p>
              </div>
            </div>

            <p class="text-xs font-medium text-amber-800 dark:text-amber-200">
              提示：完成登录后请及时关闭桌面以释放资源（初始化完成后也会自动关闭）。
            </p>
          </div>

          <!-- Platform-aware Auth Mode Tabs -->
          <div class="overflow-hidden rounded-xl border border-default">
            <div class="flex flex-wrap border-b border-default bg-muted/30" role="tablist">
              <button
                v-for="tab in authModeTabs"
                :key="tab.key"
                type="button"
                role="tab"
                :aria-selected="authMode === tab.key"
                class="border-b-2 px-4 py-2.5 text-xs font-medium transition-colors"
                :class="authMode === tab.key
                  ? 'border-primary-500 bg-white text-primary-700 dark:bg-dark-800 dark:text-primary-300'
                  : 'border-transparent text-muted hover:text-highlighted'"
                @click="switchAuthMode(tab.key)"
              >
                {{ tab.label }}
              </button>
            </div>

            <div class="p-4">
              <!-- Mode 1: OAuth / PKCE Link -->
              <div v-if="authMode === 'pkce'" class="space-y-4">
                <p class="text-xs leading-5 text-muted">
                  <template v-if="activeSlotPlatform === 'openai'">
                    生成 Codex (OpenAI) OAuth 授权链接，在浏览器完成授权后，将回调 URL 或 <code class="font-mono">code</code> 粘贴回下方提交。
                  </template>
                  <template v-else>
                    生成原生 Claude OAuth (PKCE) 授权链接，在本地或上方浏览器桌面完成授权后，将回调 URL 或 <code class="font-mono">code#state</code> 粘贴回下方提交。
                  </template>
                </p>
                <div class="flex flex-wrap items-center gap-2">
                  <UButton
                    color="primary"
                    size="sm"
                    icon="i-lucide-link"
                    label="生成授权链接"
                    :loading="generatingOAuth"
                    @click="handleGenerateOAuthURL"
                  />
                  <UButton
                    v-if="oauthUrl"
                    color="neutral"
                    variant="outline"
                    size="xs"
                    icon="i-lucide-copy"
                    label="复制链接"
                    @click="copyToClipboard(oauthUrl, '已复制授权链接')"
                  />
                  <UButton
                    v-if="oauthUrl"
                    color="neutral"
                    variant="outline"
                    size="xs"
                    icon="i-lucide-arrow-up-right"
                    label="新窗口打开"
                    @click="openExternalUrl(oauthUrl)"
                  />
                </div>

                <div v-if="oauthUrl" class="rounded-lg border border-default bg-muted/40 p-3">
                  <code class="block break-all font-mono text-xs text-default">{{ oauthUrl }}</code>
                </div>

                <UFormField :label="activeSlotPlatform === 'openai' ? '回调 URL 或授权码' : '回调 URL 或 code#state'" required>
                  <UTextarea
                    v-model.trim="oauthCallbackInput"
                    :rows="3"
                    class="font-mono text-xs"
                    :placeholder="activeSlotPlatform === 'openai' ? '粘贴完整的回调 URL 或 code 字符串' : '粘贴完整的回调 URL 或 code#state 字符串'"
                    data-testid="wizard-oauth-code-input"
                  />
                </UFormField>

                <div class="flex justify-end">
                  <UButton
                    color="primary"
                    size="sm"
                    icon="i-lucide-check"
                    label="提交授权码"
                    :loading="exchangingOAuth"
                    :disabled="!oauthCallbackInput"
                    data-testid="wizard-oauth-exchange-btn"
                    @click="handleExchangeOAuthCode"
                  />
                </div>
              </div>

              <!-- Mode 2: Claude Code Interactive Shell (Anthropic only) -->
              <div v-else-if="authMode === 'shell'" class="space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-2">
                  <div class="flex items-center gap-2 text-xs">
                    <UBadge :color="shellWsBadgeColor" variant="subtle" size="xs">
                      {{ shellWsStatusText }}
                    </UBadge>
                    <span class="text-muted">{{ activeSlotPlatform === 'gemini' ? '连接交互式终端完成 Google OAuth 授权登录。' : '连接槽位内交互式终端执行 Claude Code 登录，并在下方粘贴授权码。' }}</span>
                  </div>
                  <div class="flex flex-wrap items-center gap-1.5">
                    <UButton
                      v-if="shellWsState !== 'connected'"
                      color="primary"
                      size="xs"
                      icon="i-lucide-square-terminal"
                      label="连接终端"
                      @click="connectShellWs"
                    />
                    <UButton
                      v-else
                      color="warning"
                      variant="outline"
                      size="xs"
                      label="断开终端"
                      @click="disconnectShellWs"
                    />
                    <UButton
                      v-if="shellWsState === 'connected'"
                      color="neutral"
                      variant="outline"
                      size="xs"
                      label="发送 Ctrl+C"
                      @click="sendShellRaw('\x03')"
                    />
                    <UButton
                      color="neutral"
                      variant="ghost"
                      size="xs"
                      label="清屏"
                      @click="shellOutput = ''"
                    />
                  </div>
                </div>

                <pre
                  ref="shellOutputRef"
                  class="h-64 overflow-auto whitespace-pre-wrap break-all rounded-lg border border-default bg-slate-950 p-3 font-mono text-xs leading-5 text-emerald-100"
                >{{ shellOutput || '点击“连接终端”建立 WebSocket 会话...' }}</pre>

                <form class="flex flex-col gap-2 sm:flex-row" @submit.prevent="handleSendShellLine">
                  <UInput
                    v-model="shellInput"
                    class="flex-1 font-mono text-xs"
                    placeholder="输入命令或粘贴 code#state 后回车发送"
                    :disabled="shellWsState !== 'connected'"
                    data-testid="wizard-shell-input"
                  />
                  <UButton
                    type="submit"
                    color="primary"
                    size="sm"
                    label="发送"
                    :disabled="shellWsState !== 'connected'"
                  />
                </form>
              </div>

              <!-- Mode 3: Credential Import (Platform-aware) -->
              <div v-else class="space-y-4">
                <p class="text-xs leading-5 text-muted">
                  <template v-if="activeSlotPlatform === 'openai'">
                    直接粘贴 Codex <code class="font-mono">auth.json</code> 内容、Refresh Token 或 OpenAI API Key（<code class="font-mono">sk-...</code>）。
                  </template>
                  <template v-else-if="activeSlotPlatform === 'gemini'">
                    直接粘贴 Google OAuth Refresh Token（<code class="font-mono">1//...</code>）或包含 <code class="font-mono">refresh_token</code> 的账号 JSON。
                  </template>
                  <template v-else>
                    直接粘贴 Claude Session Cookie（<code class="font-mono">sk-ant-sid...</code>）、Setup Token（<code class="font-mono">sk-ant-oat01-...</code>）或 Console API Key（<code class="font-mono">sk-ant-api...</code>）。
                  </template>
                </p>

                <UFormField label="凭证内容" required>
                  <UTextarea
                    v-model.trim="credentialInput"
                    :rows="5"
                    class="font-mono text-xs"
                    :placeholder="activeSlotPlatform === 'openai' ? '粘贴 auth.json JSON 内容、refresh_token 或 sk-...' : activeSlotPlatform === 'gemini' ? '粘贴 1//... 或 [{&quot;email&quot;:&quot;user@gmail.com&quot;,&quot;refresh_token&quot;:&quot;1//...&quot;}]' : 'sk-ant-sid01-... / sk-ant-oat01-... / sk-ant-api03-...'"
                    data-testid="wizard-credential-input"
                  />
                </UFormField>

                <div v-if="detectedCredentialLabel" class="flex items-center gap-2 text-xs">
                  <span class="text-muted">识别类型：</span>
                  <UBadge color="info" variant="subtle" size="xs">{{ detectedCredentialLabel }}</UBadge>
                </div>

                <UFormField label="备注 / 邮箱（可选）">
                  <UInput v-model.trim="credentialNote" placeholder="例如：team-account-01@example.com" />
                </UFormField>

                <div class="flex justify-end">
                  <UButton
                    color="primary"
                    size="sm"
                    icon="i-lucide-arrow-up-from-line"
                    label="导入凭证"
                    :loading="importingCredential"
                    :disabled="!credentialInput"
                    data-testid="wizard-credential-submit"
                    @click="handleImportCredential"
                  />
                </div>
              </div>
            </div>
          </div>

          <div class="rounded-lg border border-default bg-muted/20 px-3 py-2 text-[11px] text-muted" data-testid="wizard-config-summary">
            <span class="font-medium text-highlighted">即将创建：</span>
            <span>{{ platformShortLabel(createForm.platform) }} · {{ createConfigSummary }}</span>
          </div>

          <UAlert v-if="wizardError" color="error" variant="subtle" icon="i-lucide-circle-alert" :description="wizardError" />
          <UAlert v-if="wizardSuccess" color="success" variant="subtle" icon="i-lucide-check-circle-2" :description="wizardSuccess" />
        </div>

        <!-- Step 3: Bootstrap Initialization -->
        <div v-else-if="wizardStep === 3 && activeSlot" class="space-y-4">
          <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-default bg-muted/25 px-4 py-3">
            <div class="space-y-1">
              <div class="flex flex-wrap items-center gap-2">
                <p class="text-sm font-semibold text-highlighted">上线初始化：{{ slotDisplayName(activeSlot) }}</p>
                <UBadge :color="bootstrapStatusColor" variant="subtle" size="xs">
                  {{ bootstrapStatusLabel }}
                </UBadge>
              </div>
              <p class="text-xs text-muted">
                初始化完成后将自动加入团队专属号池，并自动关闭浏览器桌面以节省内存。
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-2">
              <UButton
                color="neutral"
                variant="outline"
                size="xs"
                icon="i-lucide-refresh-cw"
                label="立即查询"
                :loading="pollingBootstrap"
                @click="fetchBootstrapStatus(true)"
              />
              <UButton
                color="primary"
                size="xs"
                icon="i-lucide-rotate-ccw"
                :label="activeSlotPlatform === 'openai' ? '探测并刷新状态' : '触发初始化'"
                :loading="triggeringBootstrap"
                data-testid="wizard-trigger-bootstrap-btn"
                @click="handleTriggerBootstrap"
              />
            </div>
          </div>

          <div v-if="bootstrapStatus?.progress != null" class="space-y-1">
            <div class="flex justify-between text-xs tabular-nums text-muted">
              <span>初始化进度</span>
              <span>{{ Math.round(bootstrapStatus.progress) }}%</span>
            </div>
            <div class="h-2 w-full overflow-hidden rounded-full bg-elevated">
              <div
                class="h-full rounded-full bg-primary transition-[width]"
                :style="{ width: `${clampPercent(bootstrapStatus.progress)}%` }"
              />
            </div>
          </div>

          <div v-if="bootstrapStatus?.steps?.length" class="divide-y divide-gray-100 rounded-xl border border-default dark:divide-dark-700">
            <div
              v-for="(step, idx) in bootstrapStatus.steps"
              :key="step.key || step.name || idx"
              class="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
            >
              <div class="min-w-0">
                <p class="font-medium text-highlighted">{{ step.label || step.name || step.key }}</p>
                <p v-if="step.error || step.message" class="mt-0.5 text-muted">{{ step.error || step.message }}</p>
              </div>
              <UBadge :color="slotStatusColor(step.status)" variant="subtle" size="xs">
                {{ step.status || 'pending' }}
              </UBadge>
            </div>
          </div>

          <UAlert
            v-if="isBootstrapReady"
            color="success"
            variant="subtle"
            icon="i-lucide-check-circle-2"
            title="上线初始化已完成"
            description="该账号已就绪并加入本团队专属号池；浏览器桌面已自动关闭以节省内存。"
          />
          <UAlert
            v-else-if="bootstrapErrorText"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            title="初始化失败"
            :description="bootstrapErrorText"
          />
          <UAlert
            v-else
            color="info"
            variant="subtle"
            icon="i-lucide-circle-pause"
            title="正在等待初始化完成"
            :description="bootstrapStatus?.message || '页面每 3 秒自动轮询初始化状态，也可以点击“触发初始化”手动启动。'"
          />
        </div>
      </div>

      <template #footer>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <UButton
              v-if="wizardStep === 3 && activeSlot"
              color="neutral"
              variant="ghost"
              size="sm"
              label="返回授权步骤"
              @click="goToWizardStep(2)"
            />
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <UButton color="neutral" variant="outline" size="sm" label="关闭" @click="closeWizard" />
            <UButton
              v-if="wizardStep === 1"
              type="submit"
              form="pool-create-slot-form"
              color="primary"
              size="sm"
              :label="createForm.platform === 'openai' ? '创建 Codex 账号并继续' : createForm.platform === 'gemini' ? '创建 Gemini 账号并继续' : '创建 Claude 账号并继续'"
              :loading="creatingSlot"
              :disabled="!canSubmitCreateSlot"
              data-testid="wizard-create-slot-submit"
            />
            <UButton
              v-else-if="wizardStep === 2"
              color="primary"
              size="sm"
              icon="i-lucide-arrow-right"
              label="前往上线初始化"
              @click="goToWizardStep(3)"
            />
            <UButton
              v-else
              color="primary"
              size="sm"
              icon="i-lucide-check"
              label="完成"
              @click="closeWizard"
            />
          </div>
        </div>
      </template>
    </BaseDialog>

    <!-- ==================== Mode Switch Dialog (Anthropic hot switch) ==================== -->
    <BaseDialog
      content-class="team-dialog"
      :show="Boolean(kernelSwitchTarget)"
      :title="kernelSwitchTarget ? `切换运行模式 · ${slotDisplayName(kernelSwitchTarget)}` : '切换运行模式'"
      width="normal"
      @close="closeKernelSwitchDialog"
    >
      <div v-if="kernelSwitchTarget" class="space-y-4">
        <p class="text-xs text-muted">
          当前模式：
          <UBadge :color="isSlotCrag(kernelSwitchTarget) ? 'primary' : 'neutral'" variant="subtle" size="xs">
            {{ isSlotCrag(kernelSwitchTarget) ? '增强模式' : '标准模式' }}
          </UBadge>
        </p>

        <div class="grid grid-cols-1 gap-2">
          <button
            v-for="choice in switchKernelChoices"
            :key="choice.dataplane"
            type="button"
            :disabled="choice.disabled"
            class="rounded-xl border p-3 text-left text-xs transition-colors"
            :class="choice.disabled
              ? 'cursor-not-allowed border-dashed border-default bg-muted/25 text-muted opacity-75'
              : kernelSwitchChoice === choice.dataplane
                ? 'border-primary-500 bg-primary-50/60 text-highlighted dark:bg-primary-900/25'
                : 'border-default bg-transparent text-muted hover:bg-muted/40'"
            @click="kernelSwitchChoice = choice.dataplane"
          >
            <div class="flex flex-wrap items-center justify-between gap-1.5">
              <p class="font-semibold text-highlighted">{{ choice.title }}</p>
              <UBadge :color="choice.badgeColor" variant="subtle" size="xs">
                {{ choice.badgeText }}
              </UBadge>
            </div>
            <p class="mt-1 leading-5 text-muted">{{ choice.desc }}</p>
          </button>
        </div>

        <UAlert
          v-if="cragUnavailableReason && kernelSwitchChoice === 'crag'"
          color="warning"
          variant="subtle"
          icon="i-lucide-triangle-alert"
          :description="cragUnavailableReason"
        />
        <UAlert
          v-if="kernelSwitchError"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :description="kernelSwitchError"
        />
      </div>

      <template #footer>
        <div class="flex justify-end gap-2">
          <UButton color="neutral" variant="outline" size="sm" label="取消" @click="closeKernelSwitchDialog" />
          <UButton
            color="primary"
            size="sm"
            label="确认切换"
            :loading="switchingKernel"
            :disabled="!canConfirmKernelSwitch"
            data-testid="pool-kernel-switch-confirm"
            @click="handleConfirmKernelSwitch"
          />
        </div>
      </template>
    </BaseDialog>

    <!-- ==================== Diagnose & Test Chat Dialog ==================== -->
    <BaseDialog
      content-class="team-dialog"
      :show="Boolean(diagnoseTarget)"
      :title="diagnoseTarget ? `连通检测与测试对话 · ${slotDisplayName(diagnoseTarget)}` : '连通检测与测试对话'"
      width="wide"
      @close="closeDiagnoseDialog"
    >
      <div v-if="diagnoseTarget" class="space-y-5" data-testid="pool-diagnose-dialog">
        <!-- Section 1: Diagnose -->
        <div class="space-y-3 rounded-xl border border-default bg-muted/15 p-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 class="text-sm font-semibold text-highlighted">连通检测</h4>
              <p class="mt-0.5 text-xs text-muted">检查账号网络连通性、代理出口与授权状态。</p>
            </div>
            <UButton
              color="primary"
              size="xs"
              icon="i-lucide-activity"
              label="运行诊断"
              :loading="runningDiagnose"
              data-testid="diagnose-run-btn"
              @click="handleRunDiagnose"
            />
          </div>

          <UAlert
            v-if="diagnoseError"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :description="diagnoseError"
          />

          <div v-if="diagnoseResult" class="space-y-2.5 text-xs">
            <div class="flex flex-wrap items-center gap-2">
              <UBadge
                :color="diagnoseResult.ok === false || diagnoseResult.healthy === false ? 'error' : 'success'"
                variant="subtle"
                size="xs"
              >
                {{ diagnoseResult.status || (diagnoseResult.ok === false || diagnoseResult.healthy === false ? '存在异常' : '诊断通过') }}
              </UBadge>
              <span v-if="diagnoseResult.summary || diagnoseResult.message" class="text-highlighted">
                {{ diagnoseResult.summary || diagnoseResult.message }}
              </span>
            </div>

            <div
              v-if="diagnoseResult.checks?.length"
              class="divide-y divide-gray-100 rounded-lg border border-default bg-white/70 dark:divide-dark-700 dark:bg-dark-800/70"
            >
              <div
                v-for="(chk, idx) in diagnoseResult.checks"
                :key="chk.key || chk.name || idx"
                class="flex flex-wrap items-center justify-between gap-2 px-3 py-2"
              >
                <div class="min-w-0">
                  <p class="font-medium text-highlighted">{{ chk.label || chk.name || chk.key }}</p>
                  <p v-if="chk.error || chk.message || chk.detail" class="text-[11px] text-muted">
                    {{ chk.error || chk.message || chk.detail }}
                  </p>
                </div>
                <div class="flex items-center gap-1.5">
                  <span v-if="chk.latency_ms != null" class="tabular-nums text-[11px] text-muted">{{ chk.latency_ms }}ms</span>
                  <UBadge :color="chk.ok === false || chk.status === 'error' || chk.status === 'failed' ? 'error' : 'success'" variant="subtle" size="xs">
                    {{ chk.status || (chk.ok === false ? '异常' : '正常') }}
                  </UBadge>
                </div>
              </div>
            </div>

            <ul v-if="diagnoseResult.issues?.length" class="list-disc space-y-1 pl-4 text-error">
              <li v-for="(issue, idx) in diagnoseResult.issues" :key="idx">{{ issue }}</li>
            </ul>

            <pre
              v-if="!diagnoseResult.checks?.length && !diagnoseResult.summary && !diagnoseResult.message"
              class="max-h-48 overflow-auto rounded-lg border border-default bg-slate-950 p-3 font-mono text-[11px] text-slate-100"
            >{{ formatJsonPretty(diagnoseResult) }}</pre>
          </div>
        </div>

        <!-- Section 2: Test Chat -->
        <form class="space-y-3 rounded-xl border border-default bg-muted/15 p-4" @submit.prevent="handleRunTestChat">
          <div>
            <h4 class="text-sm font-semibold text-highlighted">上游测试对话（Test Chat）</h4>
            <p class="mt-0.5 text-xs text-muted">直接通过该槽位向上游发起一次轻量对话验证（最长等待 60 秒）。</p>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <UFormField label="模型（可选）" hint="留空使用平台默认测试模型">
              <UInput
                v-model.trim="testChatForm.model"
                class="font-mono text-xs"
                :placeholder="slotPlatform(diagnoseTarget) === 'openai' ? 'gpt-5-codex' : slotPlatform(diagnoseTarget) === 'gemini' ? 'gemini-4-neon' : 'claude-sonnet-4-5'"
              />
            </UFormField>
            <UFormField label="测试提示词（可选）">
              <UInput
                v-model.trim="testChatForm.prompt"
                class="text-xs"
                placeholder="例如：Reply with pong"
              />
            </UFormField>
          </div>

          <div class="flex justify-end">
            <UButton
              type="submit"
              color="primary"
              size="xs"
              icon="i-lucide-square-terminal"
              label="发送测试对话"
              :loading="runningTestChat"
              data-testid="test-chat-run-btn"
            />
          </div>

          <UAlert
            v-if="testChatError"
            color="error"
            variant="subtle"
            icon="i-lucide-circle-alert"
            :description="testChatError"
          />

          <div v-if="testChatResult" class="space-y-2 rounded-lg border border-default bg-white/70 p-3 text-xs dark:bg-dark-800/70">
            <div class="flex flex-wrap items-center gap-2">
              <UBadge :color="testChatResult.ok === false || testChatResult.error ? 'error' : 'success'" variant="subtle" size="xs">
                {{ testChatResult.ok === false || testChatResult.error ? '测试失败' : '响应正常' }}
              </UBadge>
              <span v-if="testChatResult.model" class="font-mono text-muted">{{ testChatResult.model }}</span>
              <span v-if="(testChatResult.duration_ms ?? testChatResult.latency_ms) != null" class="tabular-nums text-muted">
                耗时 {{ testChatResult.duration_ms ?? testChatResult.latency_ms }}ms
              </span>
              <span v-if="testChatResult.status_code != null" class="tabular-nums text-muted">HTTP {{ testChatResult.status_code }}</span>
            </div>
            <p v-if="testChatResult.error" class="break-words text-error">{{ testChatResult.error }}</p>
            <pre
              v-else
              class="max-h-48 overflow-auto whitespace-pre-wrap break-words rounded bg-muted/30 p-2.5 font-mono text-[11px] text-highlighted"
            >{{ testChatReplyText }}</pre>
          </div>
        </form>
      </div>

      <template #footer>
        <div class="flex justify-end">
          <UButton color="neutral" variant="outline" size="sm" label="关闭" @click="closeDiagnoseDialog" />
        </div>
      </template>
    </BaseDialog>

    <!-- ==================== Rebind / Unbind Proxy Dialog ==================== -->
    <BaseDialog
      content-class="team-dialog"
      :show="Boolean(rebindProxyTarget)"
      :title="rebindProxyTarget ? `换绑 / 解绑代理 · ${slotDisplayName(rebindProxyTarget)}` : '换绑 / 解绑代理'"
      width="normal"
      @close="closeRebindProxyDialog"
    >
      <div v-if="rebindProxyTarget" class="space-y-4" data-testid="pool-rebind-proxy-dialog">
        <div class="rounded-xl border border-default bg-muted/20 p-3 text-xs">
          <p class="text-muted">当前绑定代理</p>
          <p class="mt-1 font-mono font-medium text-highlighted">
            {{ slotProxyLabel(rebindProxyTarget) }}
          </p>
          <p v-if="rebindProxyTarget.exit_ip" class="mt-0.5 font-mono text-[11px] text-muted">
            当前出口 IP：{{ rebindProxyTarget.exit_ip }}
          </p>
        </div>

        <UFormField label="选择可用 SOCKS5 代理进行换绑（按当前账号平台名额过滤）">
          <Select
            v-model="rebindProxyId"
            :options="rebindProxyOptions"
            searchable
            placeholder="请选择一条有余量的代理"
            empty-text="暂无可用代理，可先在代理池批量导入"
          />
        </UFormField>

        <UAlert
          v-if="rebindProxyError"
          color="error"
          variant="subtle"
          icon="i-lucide-circle-alert"
          :description="rebindProxyError"
        />
      </div>

      <template #footer>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <UButton
            v-if="rebindProxyTarget && slotBoundProxyId(rebindProxyTarget)"
            color="warning"
            variant="outline"
            size="sm"
            icon="i-lucide-circle-slash"
            label="解除当前代理"
            :loading="rebindingProxy"
            @click="handleUnbindSlotProxy"
          />
          <div class="ml-auto flex items-center gap-2">
            <UButton color="neutral" variant="outline" size="sm" label="取消" @click="closeRebindProxyDialog" />
            <UButton
              color="primary"
              size="sm"
              icon="i-lucide-check"
              label="确认换绑"
              :loading="rebindingProxy"
              :disabled="!rebindProxyId"
              data-testid="pool-rebind-proxy-confirm"
              @click="handleConfirmRebindProxy"
            />
          </div>
        </div>
      </template>
    </BaseDialog>

    <!-- ==================== Policy & Members Modal ==================== -->
    <TeamPoolPolicyModal
      :show="policyModalOpen"
      :team-id="teamId"
      :slots="slots"
      :initial-platform="platformFilter === 'openai' ? 'openai' : platformFilter === 'gemini' ? 'gemini' : 'anthropic'"
      @close="policyModalOpen = false"
      @updated="refreshAll"
    />

    <!-- Confirm Delete Slot -->
    <ConfirmDialog
      :show="Boolean(confirmDeleteSlotTarget)"
      title="删除账号槽位"
      :message="confirmDeleteSlotTarget ? `确定删除槽位「${slotDisplayName(confirmDeleteSlotTarget)}」吗？对应的容器将被销毁，绑定的代理将释放回代理池。` : ''"
      :danger="true"
      @confirm="handleConfirmDeleteSlot"
      @cancel="confirmDeleteSlotTarget = null"
    />

    <!-- Confirm Delete Proxy -->
    <ConfirmDialog
      :show="Boolean(confirmDeleteProxyTarget)"
      title="删除代理"
      :message="confirmDeleteProxyTarget ? `确定删除代理「${maskProxyUrl(confirmDeleteProxyTarget)}」吗？` : ''"
      :danger="true"
      @confirm="handleConfirmDeleteProxy"
      @cancel="confirmDeleteProxyTarget = null"
    />
  </section>
</template>

<script setup lang="ts">
import { computed, nextTick, onUnmounted, reactive, ref, watch } from 'vue'
import UAlert from '@/components/teams/Alert.vue'
import UBadge from '@/components/teams/Badge.vue'
import UButton from '@/components/teams/Button.vue'
import UFormField from '@/components/teams/FormField.vue'
import UIcon from '@/components/teams/Icon.vue'
import UInput from '@/components/teams/Input.vue'
import USwitch from '@/components/teams/Switch.vue'
import UTextarea from '@/components/teams/Textarea.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import EmptyState from '@/components/common/EmptyState.vue'
import Select, { type SelectOption } from '@/components/common/Select.vue'
import TeamPoolMonitorPanel from './TeamPoolMonitorPanel.vue'
import TeamPoolPolicyModal from './TeamPoolPolicyModal.vue'
import TeamPoolSlotCard from './TeamPoolSlotCard.vue'
import {
  formatProxyCapacityOptionLabel,
  getProxyBoundSlotIds,
  getProxyPlatformUsage,
  getProxyTotalBound,
  hasAnyProxyCapacity,
  hasProxyCapacityForPlatform,
  sortProxiesForPlatform,
  type ProxyBoundSlotEntry,
} from './teamPoolProxyUtils'
import {
  DEFAULT_COMPUTER_OS_OPTIONS,
  DEFAULT_LOCALE_OPTIONS,
  DEFAULT_OS_IMAGES,
  DEFAULT_REGION_OPTIONS,
  formatAdvancedSummary,
  formatClaudeSeatBadge,
  formatGeminiSeatBadge,
  formatRuntimeDescription,
  formatRuntimeLabel,
  resolveCreateFormDefaults,
} from './teamPoolOnboardingUtils'
import { useAppStore } from '@/stores/app'
import { useClipboard } from '@/composables/useClipboard'
import { extractTeamErrorMessage } from '@/utils/teamFormat'
import {
  teamPoolAPI,
  type CreateTeamPoolSlotRequest,
  type TeamPoolBootstrapStatus,
  type TeamPoolCapabilities,
  type TeamPoolDataplane,
  type TeamPoolDesktopState,
  type TeamPoolDiagnoseResult,
  type TeamPoolInfo,
  type TeamPoolPlatformCapability,
  type TeamPoolPlatformId,
  type TeamPoolProxy,
  type TeamPoolRuntimeType,
  type TeamPoolSlot,
  type TeamPoolTestChatResult,
} from '@/api/teamPool'

const props = defineProps<{
  teamId: number
  teamName?: string
}>()

const emit = defineEmits<{
  (e: 'pool-updated'): void
}>()

const appStore = useAppStore()
const { copyToClipboard } = useClipboard()

// ==================== Core State ====================
const activeView = ref<'manage' | 'monitor'>('manage')
const policyModalOpen = ref(false)
const loading = ref(false)
const refreshing = ref(false)
const loadError = ref('')
const capabilities = ref<TeamPoolCapabilities | null>(null)
const pool = ref<TeamPoolInfo | null>(null)
const proxies = ref<TeamPoolProxy[]>([])
const slots = ref<TeamPoolSlot[]>([])
const platformFilter = ref<'all' | TeamPoolPlatformId>('all')

let loadSeq = 0
let isUnmounted = false

const slotBusyMap = reactive<Record<string, Record<string, boolean>>>({})

function setSlotBusy(vmId: string, action: string, busy: boolean): void {
  if (!slotBusyMap[vmId]) slotBusyMap[vmId] = {}
  slotBusyMap[vmId][action] = busy
}

// ==================== Capabilities & Derived Helpers ====================
const cragCap = computed(() => capabilities.value?.crag ?? null)

const claudeSeatInfo = computed(() => formatClaudeSeatBadge(cragCap.value))

const geminiCap = computed(() => capabilities.value?.gemini_crag ?? null)

const geminiSeatInfo = computed(() =>
  formatGeminiSeatBadge(Boolean(geminiCapability.value?.ready), geminiCap.value),
)

const showGeminiSeatChip = computed(() =>
  Boolean(geminiCapability.value?.ready || geminiCap.value?.configured),
)

const cragCanAllocate = computed(() => claudeSeatInfo.value.canAllocate)

const cragUnavailableReason = computed(() => claudeSeatInfo.value.reason)

const platformChoices = computed<TeamPoolPlatformCapability[]>(() => {
  if (capabilities.value?.platforms?.length) {
    return capabilities.value.platforms
  }
  return [
    {
      id: 'anthropic',
      label: 'Claude (Anthropic)',
      ready: true,
      runtimes: ['docker'],
      kernels: ['wrap'],
    },
    {
      id: 'openai',
      label: 'Codex (OpenAI)',
      ready: true,
      runtimes: ['docker'],
      kernels: [],
    },
  ]
})

const visibleCreatePlatforms = computed<TeamPoolPlatformCapability[]>(() =>
  platformChoices.value.filter((p) => p.ready),
)

const geminiCapability = computed(() =>
  platformChoices.value.find((p) => p.id === 'gemini') ?? null,
)

function slotPlatform(slot: TeamPoolSlot): TeamPoolPlatformId {
  const raw = String(slot.platform || '').toLowerCase()
  if (raw === 'openai' || raw === 'codex') return 'openai'
  if (raw === 'gemini' || raw === 'google') return 'gemini'
  return 'anthropic'
}

function platformShortLabel(platform: string): string {
  const raw = String(platform || '').toLowerCase()
  if (raw === 'all') return '全部'
  if (raw === 'openai' || raw === 'codex') return 'Codex'
  if (raw === 'gemini' || raw === 'google') return 'Gemini'
  return 'Claude'
}

function platformBadgeColor(platform: string): string {
  const raw = String(platform || '').toLowerCase()
  if (raw === 'openai' || raw === 'codex') return 'success'
  if (raw === 'gemini' || raw === 'google') return 'info'
  return 'primary'
}

function slotId(slot: TeamPoolSlot): string {
  return String(slot.vm_id || slot.id || '')
}

function slotDisplayName(slot: TeamPoolSlot): string {
  return slot.name || slot.label || slotId(slot)
}

function slotStatus(slot: TeamPoolSlot): string {
  return String(slot.status || slot.state || slot.phase || 'unknown').toLowerCase()
}

function isSlotRunning(slot: TeamPoolSlot): boolean {
  const s = slotStatus(slot)
  return s === 'running' || s === 'active' || s === 'online' || s === 'ready'
}

function isSlotCrag(slot: TeamPoolSlot): boolean {
  const k = String(slot.resolved_dataplane || slot.dataplane || slot.kernel || '').toLowerCase()
  return k.includes('crag')
}

function countSlotsByPlatform(platform: string, onlineOnly: boolean): number {
  const target = String(platform || '').toLowerCase()
  return slots.value.filter((s) => {
    if (slotPlatform(s) !== target) return false
    return onlineOnly ? isSlotRunning(s) : true
  }).length
}

const platformFilterPills = computed(() => {
  const list: Array<{ id: 'all' | TeamPoolPlatformId; label: string; count: number; ready: boolean; reason?: string | null }> = [
    { id: 'all', label: '全部', count: slots.value.length, ready: true },
  ]
  for (const plat of platformChoices.value) {
    const count = countSlotsByPlatform(plat.id, false)
    if (plat.id === 'gemini' && !plat.ready && count === 0) continue
    list.push({
      id: plat.id,
      label: platformShortLabel(plat.id),
      count,
      ready: plat.ready,
      reason: plat.reason,
    })
  }
  return list
})

const filteredSlots = computed(() => {
  if (platformFilter.value === 'all') return slots.value
  return slots.value.filter((s) => slotPlatform(s) === platformFilter.value)
})

const normalGroupExpanded = ref(true)
const unavailableGroupExpanded = ref(true)

function isSlotHealthyForGroup(slot: TeamPoolSlot): boolean {
  return isSlotRunning(slot) && slot.schedulable !== false && !slot.circuit_open
}

const normalSlots = computed(() => filteredSlots.value.filter(isSlotHealthyForGroup))
const unavailableSlots = computed(() => filteredSlots.value.filter((s) => !isSlotHealthyForGroup(s)))

function handleSlotCardAction(
  action:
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
    | 'delete',
  slot: TeamPoolSlot,
): void {
  switch (action) {
    case 'start':
      void handleStartSlot(slot)
      break
    case 'stop':
      void handleStopSlot(slot)
      break
    case 'toggle-schedulable':
      void handleToggleSlotSchedulable(slot)
      break
    case 'recover':
      void handleRecoverSlot(slot)
      break
    case 'refresh':
      void handleRefreshSlot(slot)
      break
    case 'probe':
      void handleProbeSlot(slot)
      break
    case 'diagnose':
      openDiagnoseDialog(slot)
      break
    case 'rebind':
      openRebindProxyDialog(slot)
      break
    case 'kernel':
      openKernelSwitchDialog(slot)
      break
    case 'desktop':
      void handleToggleSlotDesktop(slot)
      break
    case 'resume':
      void openResumeWizard(slot)
      break
    case 'delete':
      confirmDeleteSlotTarget.value = slot
      break
  }
}

const onlineSlotsCount = computed(() => {
  if (slots.value.length > 0) return slots.value.filter(isSlotRunning).length
  if (typeof pool.value?.online_slot_count === 'number') return pool.value.online_slot_count
  return typeof pool.value?.online_slots === 'number' ? pool.value.online_slots : 0
})

const totalSlotsCount = computed(() => {
  if (slots.value.length > 0) return slots.value.length
  if (typeof pool.value?.slot_count === 'number') return pool.value.slot_count
  return typeof pool.value?.total_slots === 'number' ? pool.value.total_slots : 0
})

const freeProxyCount = computed(() => {
  if (proxies.value.length > 0) return freeProxies.value.length
  if (typeof pool.value?.free_proxy_count === 'number') return pool.value.free_proxy_count
  return typeof pool.value?.free_proxies === 'number' ? pool.value.free_proxies : 0
})

const totalProxyCount = computed(() => {
  if (proxies.value.length > 0) return proxies.value.length
  if (typeof pool.value?.proxy_count === 'number') return pool.value.proxy_count
  return typeof pool.value?.total_proxies === 'number' ? pool.value.total_proxies : 0
})

function proxyBoundVmId(proxy: TeamPoolProxy): string {
  return String(proxy.bound_vm_id || proxy.vm_id || '').trim()
}

function proxyBoundEntries(proxy: TeamPoolProxy): ProxyBoundSlotEntry[] {
  return getProxyBoundSlotIds(proxy, slots.value)
}

function proxyUnbindableEntries(proxy: TeamPoolProxy): ProxyBoundSlotEntry[] {
  return proxyBoundEntries(proxy).filter((e) => e.canUnbind)
}

function proxyTotalBoundCount(proxy: TeamPoolProxy): number {
  return getProxyTotalBound(proxy, slots.value)
}

function proxyUsageText(proxy: TeamPoolProxy, platform: TeamPoolPlatformId): string {
  const usage = getProxyPlatformUsage(proxy, platform, slots.value)
  return `${usage.used}/${usage.limit}`
}

function proxyUsageColor(proxy: TeamPoolProxy, platform: TeamPoolPlatformId): string {
  const usage = getProxyPlatformUsage(proxy, platform, slots.value)
  if (usage.full) return 'warning'
  if (usage.used > 0) return 'info'
  return 'success'
}

const freeProxies = computed(() => proxies.value.filter((p) => hasAnyProxyCapacity(p, slots.value)))

const availableCreateProxies = computed(() => {
  const eligible = proxies.value.filter((p) =>
    hasProxyCapacityForPlatform(p, createForm.platform, slots.value),
  )
  return sortProxiesForPlatform(eligible, createForm.platform, slots.value)
})

const availableCreateProxyOptions = computed<SelectOption[]>(() =>
  availableCreateProxies.value.map((p) => ({
    value: p.id,
    label: formatProxyCapacityOptionLabel(p, maskProxyUrl(p), createForm.platform, slots.value),
  })),
)

const rebindProxyOptions = computed<SelectOption[]>(() => {
  const target = rebindProxyTarget.value
  const plat: TeamPoolPlatformId = target ? slotPlatform(target) : 'anthropic'
  const currentId = target ? slotBoundProxyId(target) : ''
  const eligible = sortProxiesForPlatform(
    proxies.value.filter((p) => p.id !== currentId && hasProxyCapacityForPlatform(p, plat, slots.value)),
    plat,
    slots.value,
  )
  return eligible.map((p) => ({
    value: p.id,
    label: formatProxyCapacityOptionLabel(p, maskProxyUrl(p), plat, slots.value),
  }))
})

function maskProxyUrl(proxy: TeamPoolProxy): string {
  const raw = proxy.url || proxy.proxy_url || ''
  if (raw) {
    try {
      const parsed = new URL(raw)
      const auth = parsed.username ? '***@' : ''
      return `${parsed.protocol}//${auth}${parsed.host}`
    } catch {
      return raw.replace(/\/\/[^@/]+@/, '//***@')
    }
  }
  if (proxy.host) {
    const scheme = proxy.scheme || proxy.protocol || 'socks5'
    return `${scheme}://${proxy.host}${proxy.port ? `:${proxy.port}` : ''}`
  }
  return proxy.label || proxy.name || proxy.id
}

function slotProxyLabel(slot: TeamPoolSlot): string {
  if (slot.proxy_label) return slot.proxy_label
  if (slot.proxy_url) {
    return slot.proxy_url.replace(/\/\/[^@/]+@/, '//***@')
  }
  if (slot.proxy_id) {
    const found = proxies.value.find((p) => p.id === slot.proxy_id)
    return found ? maskProxyUrl(found) : `代理 #${slot.proxy_id}`
  }
  return '未绑定'
}

function clampPercent(value: number | null): number {
  if (value == null || !Number.isFinite(value)) return 0
  return Math.max(0, Math.min(100, value))
}

function poolStatusColor(status?: string): string {
  switch (String(status || '').toLowerCase()) {
    case 'active':
      return 'success'
    case 'pending':
      return 'warning'
    case 'error':
      return 'error'
    default:
      return 'neutral'
  }
}

function poolStatusLabel(status?: string): string {
  switch (String(status || '').toLowerCase()) {
    case 'active':
      return '已就绪'
    case 'pending':
      return '初始化中'
    case 'error':
      return '异常'
    default:
      return status || '未知'
  }
}

function slotStatusColor(status: string | undefined): string {
  switch (String(status || '').toLowerCase()) {
    case 'running':
    case 'active':
    case 'online':
    case 'ready':
    case 'completed':
      return 'success'
    case 'starting':
    case 'provisioning':
    case 'pending':
    case 'stopping':
      return 'warning'
    case 'error':
    case 'failed':
      return 'error'
    default:
      return 'neutral'
  }
}

function proxyHealthColor(proxy: TeamPoolProxy): string {
  const s = String(proxy.status || proxy.health || '').toLowerCase()
  if (s === 'healthy' || s === 'ok' || s === 'online' || s === 'active' || s === 'free') return 'success'
  if (s === 'error' || s === 'unhealthy' || s === 'failed' || s === 'dead') return 'error'
  return 'neutral'
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function openExternalUrl(url: string): void {
  if (!url) return
  window.open(url, '_blank', 'noopener,noreferrer')
}

// ==================== Load Data ====================
async function refreshAll(): Promise<void> {
  if (!props.teamId) return
  const seq = ++loadSeq
  const isInitial = !pool.value && !slots.value.length && !proxies.value.length
  if (isInitial) loading.value = true
  else refreshing.value = true
  loadError.value = ''

  try {
    const [capRes, poolRes, proxiesRes, slotsRes] = await Promise.allSettled([
      teamPoolAPI.getCapabilities(props.teamId),
      teamPoolAPI.getPool(props.teamId),
      teamPoolAPI.listProxies(props.teamId),
      teamPoolAPI.listSlots(props.teamId),
    ])
    if (isUnmounted || seq !== loadSeq) return

    if (capRes.status === 'fulfilled') {
      capabilities.value = capRes.value
    }
    if (poolRes.status === 'fulfilled') {
      pool.value = poolRes.value
    }
    if (proxiesRes.status === 'fulfilled') {
      proxies.value = proxiesRes.value
    }
    if (slotsRes.status === 'fulfilled') {
      slots.value = slotsRes.value
      if (activeSlot.value) {
        const currentId = slotId(activeSlot.value)
        const updated = slots.value.find((s) => slotId(s) === currentId)
        if (updated) activeSlot.value = updated
      }
    }

    const errors = [poolRes, proxiesRes, slotsRes]
      .filter((r): r is PromiseRejectedResult => r.status === 'rejected')
      .map((r) => extractTeamErrorMessage(r.reason, '请求失败'))

    if (errors.length === 3) {
      loadError.value = errors[0]
    } else if (errors.length > 0 && poolRes.status === 'rejected') {
      loadError.value = errors[0]
    }
  } finally {
    if (seq === loadSeq) {
      loading.value = false
      refreshing.value = false
    }
  }
}

async function refreshSlotAndPool(vmId: string): Promise<void> {
  try {
    const updated = await teamPoolAPI.getSlot(props.teamId, vmId)
    const idx = slots.value.findIndex((s) => slotId(s) === vmId)
    if (idx >= 0) slots.value[idx] = updated
    if (activeSlot.value && slotId(activeSlot.value) === vmId) {
      activeSlot.value = updated
    }
  } catch {
    await refreshAll()
  }
}

// ==================== Proxy Pool Actions ====================
const importFormOpen = ref(false)
const proxyImportText = ref('')
const importingProxies = ref(false)
const confirmDeleteProxyTarget = ref<TeamPoolProxy | null>(null)
const deletingProxyId = ref('')
const probingProxyId = ref('')
const unbindingProxyId = ref('')

const parsedImportProxies = computed(() =>
  proxyImportText.value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !line.startsWith('#')),
)

async function handleImportProxies(): Promise<void> {
  if (importingProxies.value || parsedImportProxies.value.length === 0) return
  importingProxies.value = true
  try {
    const res = await teamPoolAPI.importProxies(props.teamId, parsedImportProxies.value)
    const importedCount = res?.imported ?? res?.items?.length ?? res?.proxies?.length ?? parsedImportProxies.value.length
    const failedCount = res?.failed ?? res?.errors?.length ?? 0
    if (failedCount > 0) {
      appStore.showWarning(`已导入 ${importedCount} 条代理，${failedCount} 条失败`)
    } else {
      appStore.showSuccess(`已导入 ${importedCount} 条 SOCKS5 代理`)
    }
    proxyImportText.value = ''
    importFormOpen.value = false
    await refreshAll()
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, '批量导入代理失败'))
  } finally {
    importingProxies.value = false
  }
}

async function handleConfirmDeleteProxy(): Promise<void> {
  const target = confirmDeleteProxyTarget.value
  if (!target) return
  confirmDeleteProxyTarget.value = null
  deletingProxyId.value = target.id
  try {
    await teamPoolAPI.deleteProxy(props.teamId, target.id)
    appStore.showSuccess('已删除代理')
    proxies.value = proxies.value.filter((p) => p.id !== target.id)
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, '删除代理失败'))
  } finally {
    deletingProxyId.value = ''
  }
}

async function handleProbeProxy(proxy: TeamPoolProxy): Promise<void> {
  if (probingProxyId.value) return
  probingProxyId.value = proxy.id
  try {
    const res = await teamPoolAPI.probeProxy(props.teamId, proxy.id)
    if (res?.proxy) {
      const idx = proxies.value.findIndex((p) => p.id === proxy.id)
      if (idx >= 0) proxies.value[idx] = res.proxy
    } else {
      await refreshAll()
    }
    const latencyVal = res?.latency_ms ?? res?.proxy?.latency_ms
    const latency = latencyVal != null ? `（${latencyVal}ms）` : ''
    const exitIp = res?.exit_ip || res?.proxy?.exit_ip
    const exit = exitIp ? ` · 出口 ${exitIp}` : ''
    appStore.showSuccess(res?.message || `代理探测完成${exit}${latency}`)
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, '代理探测失败'))
  } finally {
    probingProxyId.value = ''
  }
}

async function handleUnbindProxyRow(proxy: TeamPoolProxy, explicitVmId?: string): Promise<void> {
  const vmId = String(explicitVmId || proxyBoundVmId(proxy)).trim()
  if (!vmId || unbindingProxyId.value) return
  const busyKey = proxyUnbindableEntries(proxy).length > 1 ? `${proxy.id}:${vmId}` : proxy.id
  unbindingProxyId.value = busyKey
  try {
    await teamPoolAPI.unbindProxy(props.teamId, proxy.id, vmId)
    appStore.showSuccess(`已解除代理 ${maskProxyUrl(proxy)} 与 ${vmId} 的绑定`)
    await refreshAll()
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, '解绑代理失败'))
  } finally {
    unbindingProxyId.value = ''
  }
}

// ==================== Slot Row Actions ====================
const confirmDeleteSlotTarget = ref<TeamPoolSlot | null>(null)

function isSlotRestrictedOrUnhealthy(slot: TeamPoolSlot): boolean {
  const hs = String(slot.health_state || '').toLowerCase()
  return (
    slot.schedulable === false ||
    Boolean(slot.unschedulable_reason) ||
    Boolean(slot.restriction_reason) ||
    Boolean(slot.circuit_open) ||
    Boolean(slot.cooldown_until) ||
    hs === 'cooling' ||
    hs === 'circuit_open' ||
    hs === 'degraded'
  )
}

async function handleToggleSlotSchedulable(slot: TeamPoolSlot): Promise<void> {
  const vmId = slotId(slot)
  const next = slot.schedulable === false
  setSlotBusy(vmId, 'schedulable', true)
  try {
    const res = await teamPoolAPI.setSlotSchedulable(props.teamId, vmId, next)
    if (res?.slot) {
      const idx = slots.value.findIndex((s) => slotId(s) === vmId)
      if (idx >= 0) slots.value[idx] = res.slot
    } else {
      await refreshSlotAndPool(vmId)
    }
    appStore.showSuccess(res?.message || (next ? `已恢复 ${slotDisplayName(slot)} 调度` : `已暂停 ${slotDisplayName(slot)} 调度`))
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, next ? '恢复调度失败' : '暂停调度失败'))
  } finally {
    setSlotBusy(vmId, 'schedulable', false)
  }
}

async function handleRecoverSlot(slot: TeamPoolSlot): Promise<void> {
  const vmId = slotId(slot)
  setSlotBusy(vmId, 'recover', true)
  try {
    const res = await teamPoolAPI.recoverSlot(props.teamId, vmId, { action: 'all' })
    if (res?.slot) {
      const idx = slots.value.findIndex((s) => slotId(s) === vmId)
      if (idx >= 0) slots.value[idx] = res.slot
    } else {
      await refreshSlotAndPool(vmId)
    }
    appStore.showSuccess(res?.message || `已对 ${slotDisplayName(slot)} 执行一键自愈`)
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, '一键自愈失败'))
  } finally {
    setSlotBusy(vmId, 'recover', false)
  }
}

async function handleRefreshSlot(slot: TeamPoolSlot): Promise<void> {
  const vmId = slotId(slot)
  setSlotBusy(vmId, 'refresh', true)
  try {
    const res = await teamPoolAPI.refreshSlot(props.teamId, vmId)
    if (res?.slot) {
      const idx = slots.value.findIndex((s) => slotId(s) === vmId)
      if (idx >= 0) slots.value[idx] = res.slot
    } else {
      await refreshSlotAndPool(vmId)
    }
    appStore.showSuccess(res?.message || `已刷新 ${slotDisplayName(slot)} 的凭证与配额`)
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, '刷新凭证/配额失败'))
  } finally {
    setSlotBusy(vmId, 'refresh', false)
  }
}

// ==================== Diagnose & Test Chat Dialog ====================
const diagnoseTarget = ref<TeamPoolSlot | null>(null)
const runningDiagnose = ref(false)
const diagnoseResult = ref<TeamPoolDiagnoseResult | null>(null)
const diagnoseError = ref('')

const testChatForm = reactive({
  model: '',
  prompt: 'Reply with pong',
})
const runningTestChat = ref(false)
const testChatResult = ref<TeamPoolTestChatResult | null>(null)
const testChatError = ref('')

const testChatReplyText = computed(() => {
  const r = testChatResult.value
  if (!r) return ''
  return String(r.reply || r.response || r.text || r.content || r.output || r.message || formatJsonPretty(r))
})

function formatJsonPretty(val: unknown): string {
  try {
    return JSON.stringify(val, null, 2)
  } catch {
    return String(val)
  }
}

function openDiagnoseDialog(slot: TeamPoolSlot): void {
  diagnoseTarget.value = slot
  diagnoseResult.value = null
  diagnoseError.value = ''
  testChatResult.value = null
  testChatError.value = ''
  testChatForm.model = ''
  testChatForm.prompt = 'Reply with pong'
}

function closeDiagnoseDialog(): void {
  if (runningDiagnose.value || runningTestChat.value) return
  diagnoseTarget.value = null
}

async function handleRunDiagnose(): Promise<void> {
  const target = diagnoseTarget.value
  if (!target || runningDiagnose.value) return
  runningDiagnose.value = true
  diagnoseError.value = ''
  try {
    diagnoseResult.value = await teamPoolAPI.diagnoseSlot(props.teamId, slotId(target))
  } catch (err) {
    diagnoseError.value = extractTeamErrorMessage(err, '槽位诊断失败')
  } finally {
    runningDiagnose.value = false
  }
}

async function handleRunTestChat(): Promise<void> {
  const target = diagnoseTarget.value
  if (!target || runningTestChat.value) return
  runningTestChat.value = true
  testChatError.value = ''
  try {
    testChatResult.value = await teamPoolAPI.testChatSlot(props.teamId, slotId(target), {
      model: testChatForm.model.trim() || undefined,
      prompt: testChatForm.prompt.trim() || undefined,
    })
  } catch (err) {
    testChatError.value = extractTeamErrorMessage(err, '测试对话请求失败')
  } finally {
    runningTestChat.value = false
  }
}

// ==================== Rebind / Unbind Proxy Dialog ====================
const rebindProxyTarget = ref<TeamPoolSlot | null>(null)
const rebindProxyId = ref<string | null>(null)
const rebindingProxy = ref(false)
const rebindProxyError = ref('')

function slotBoundProxyId(slot: TeamPoolSlot): string {
  if (slot.proxy_id) return String(slot.proxy_id)
  const vmId = slotId(slot)
  const found = proxies.value.find((p) => proxyBoundVmId(p) === vmId)
  return found?.id || ''
}

function openRebindProxyDialog(slot: TeamPoolSlot): void {
  rebindProxyTarget.value = slot
  const plat = slotPlatform(slot)
  const currentId = slotBoundProxyId(slot)
  const candidates = sortProxiesForPlatform(
    proxies.value.filter((p) => p.id !== currentId && hasProxyCapacityForPlatform(p, plat, slots.value)),
    plat,
    slots.value,
  )
  rebindProxyId.value = candidates[0]?.id ?? null
  rebindProxyError.value = ''
}

function closeRebindProxyDialog(): void {
  if (rebindingProxy.value) return
  rebindProxyTarget.value = null
  rebindProxyError.value = ''
}

async function handleConfirmRebindProxy(): Promise<void> {
  const target = rebindProxyTarget.value
  const newProxyId = rebindProxyId.value
  if (!target || !newProxyId || rebindingProxy.value) return
  rebindingProxy.value = true
  rebindProxyError.value = ''
  const vmId = slotId(target)
  const currentProxyId = slotBoundProxyId(target)
  try {
    if (currentProxyId && currentProxyId !== newProxyId) {
      await teamPoolAPI.unbindProxy(props.teamId, currentProxyId, vmId)
    }
    await teamPoolAPI.bindProxy(props.teamId, newProxyId, vmId)
    appStore.showSuccess(`已为 ${slotDisplayName(target)} 换绑代理`)
    rebindProxyTarget.value = null
    await refreshAll()
  } catch (err) {
    rebindProxyError.value = extractTeamErrorMessage(err, '换绑代理失败')
  } finally {
    rebindingProxy.value = false
  }
}

async function handleUnbindSlotProxy(): Promise<void> {
  const target = rebindProxyTarget.value
  if (!target || rebindingProxy.value) return
  const currentProxyId = slotBoundProxyId(target)
  if (!currentProxyId) return
  rebindingProxy.value = true
  rebindProxyError.value = ''
  try {
    await teamPoolAPI.unbindProxy(props.teamId, currentProxyId, slotId(target))
    appStore.showSuccess(`已解除 ${slotDisplayName(target)} 的代理绑定`)
    rebindProxyTarget.value = null
    await refreshAll()
  } catch (err) {
    rebindProxyError.value = extractTeamErrorMessage(err, '解绑代理失败')
  } finally {
    rebindingProxy.value = false
  }
}

async function handleStartSlot(slot: TeamPoolSlot): Promise<void> {
  const vmId = slotId(slot)
  setSlotBusy(vmId, 'power', true)
  try {
    await teamPoolAPI.startSlot(props.teamId, vmId)
    appStore.showSuccess(`已发起启动槽位 ${slotDisplayName(slot)}`)
    await refreshSlotAndPool(vmId)
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, '启动槽位失败'))
  } finally {
    setSlotBusy(vmId, 'power', false)
  }
}

async function handleStopSlot(slot: TeamPoolSlot): Promise<void> {
  const vmId = slotId(slot)
  setSlotBusy(vmId, 'power', true)
  try {
    await teamPoolAPI.stopSlot(props.teamId, vmId)
    appStore.showSuccess(`已停止槽位 ${slotDisplayName(slot)}`)
    await refreshSlotAndPool(vmId)
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, '停止槽位失败'))
  } finally {
    setSlotBusy(vmId, 'power', false)
  }
}

async function handleProbeSlot(slot: TeamPoolSlot): Promise<void> {
  const vmId = slotId(slot)
  setSlotBusy(vmId, 'probe', true)
  try {
    const res = await teamPoolAPI.probeSlot(props.teamId, vmId)
    if (res?.slot) {
      const idx = slots.value.findIndex((s) => slotId(s) === vmId)
      if (idx >= 0) slots.value[idx] = res.slot
    } else {
      await refreshSlotAndPool(vmId)
    }
    appStore.showSuccess(res?.message || `已完成 ${slotDisplayName(slot)} 的 5h/7d 探测`)
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, '探测槽位失败'))
  } finally {
    setSlotBusy(vmId, 'probe', false)
  }
}

async function handleToggleSlotDesktop(slot: TeamPoolSlot): Promise<void> {
  const vmId = slotId(slot)
  const next = !slot.desktop_enabled
  setSlotBusy(vmId, 'desktop', true)
  try {
    const res = await teamPoolAPI.setDesktop(props.teamId, vmId, next)
    slot.desktop_enabled = Boolean(res?.enabled ?? next)
    slot.desktop_url = res?.novnc_url || res?.url || null
    if (slot.desktop_enabled) {
      appStore.showSuccess('浏览器桌面已开启，请在完成后及时关闭以释放内存')
      openResumeWizard(slot)
    } else {
      appStore.showSuccess('浏览器桌面已关闭')
      if (activeSlot.value && slotId(activeSlot.value) === vmId) {
        desktopState.enabled = false
        disconnectDesktopWs()
      }
    }
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, next ? '开启浏览器桌面失败' : '关闭浏览器桌面失败'))
  } finally {
    setSlotBusy(vmId, 'desktop', false)
  }
}

async function handleConfirmDeleteSlot(): Promise<void> {
  const target = confirmDeleteSlotTarget.value
  if (!target) return
  confirmDeleteSlotTarget.value = null
  const vmId = slotId(target)
  setSlotBusy(vmId, 'delete', true)
  try {
    await teamPoolAPI.deleteSlot(props.teamId, vmId)
    appStore.showSuccess(`已删除槽位 ${slotDisplayName(target)}`)
    if (activeSlot.value && slotId(activeSlot.value) === vmId) {
      closeWizard()
    }
    await refreshAll()
    emit('pool-updated')
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, '删除槽位失败'))
  } finally {
    setSlotBusy(vmId, 'delete', false)
  }
}

// ==================== Kernel Hot Switch Dialog ====================
const kernelSwitchTarget = ref<TeamPoolSlot | null>(null)
const kernelSwitchChoice = ref<TeamPoolDataplane>('wrap')
const switchingKernel = ref(false)
const kernelSwitchError = ref('')

interface KernelChoiceItem {
  id: string
  dataplane: TeamPoolDataplane
  title: string
  desc: string
  badgeText: string
  badgeColor: string
  disabled: boolean
}

function buildKernelChoices(currentDataplane?: TeamPoolDataplane | null): KernelChoiceItem[] {
  const seat = claudeSeatInfo.value
  const cragIsCurrent = currentDataplane === 'crag'
  const cragDisabled = !cragIsCurrent && !seat.canAllocate

  const cragBadge = cragIsCurrent && !seat.canAllocate ? '当前使用中' : seat.text
  const cragColor = cragIsCurrent && !seat.canAllocate ? 'primary' : seat.color

  return [
    {
      id: 'wrap',
      dataplane: 'wrap',
      title: '标准模式',
      desc: '默认推荐，无额外席位限制，满足日常调用需求。',
      badgeText: '默认',
      badgeColor: 'success',
      disabled: false,
    },
    {
      id: 'crag',
      dataplane: 'crag',
      title: '增强模式',
      desc: seat.detail ? `高级运行模式（${seat.detail}）。` : '可选高级运行模式，占用 1 个增强席位。',
      badgeText: cragBadge,
      badgeColor: cragColor,
      disabled: cragDisabled,
    },
  ]
}

const anthropicKernelChoices = computed(() => buildKernelChoices(null))

const switchKernelChoices = computed(() =>
  buildKernelChoices(kernelSwitchTarget.value && isSlotCrag(kernelSwitchTarget.value) ? 'crag' : 'wrap'),
)

const canConfirmKernelSwitch = computed(() => {
  const target = kernelSwitchTarget.value
  if (!target || switchingKernel.value) return false
  const current: TeamPoolDataplane = isSlotCrag(target) ? 'crag' : 'wrap'
  if (kernelSwitchChoice.value === current) return false
  if (kernelSwitchChoice.value === 'crag' && !cragCanAllocate.value) return false
  return true
})

function openKernelSwitchDialog(slot: TeamPoolSlot): void {
  kernelSwitchError.value = ''
  kernelSwitchTarget.value = slot
  const current: TeamPoolDataplane = isSlotCrag(slot) ? 'crag' : 'wrap'
  kernelSwitchChoice.value = current === 'crag' ? 'wrap' : (cragCanAllocate.value ? 'crag' : 'wrap')
}

function closeKernelSwitchDialog(): void {
  if (switchingKernel.value) return
  kernelSwitchTarget.value = null
  kernelSwitchError.value = ''
}

async function handleConfirmKernelSwitch(): Promise<void> {
  const target = kernelSwitchTarget.value
  if (!target || !canConfirmKernelSwitch.value) return
  const vmId = slotId(target)
  switchingKernel.value = true
  kernelSwitchError.value = ''
  setSlotBusy(vmId, 'kernel', true)
  try {
    const res = await teamPoolAPI.switchSlotKernel(props.teamId, vmId, kernelSwitchChoice.value)
    appStore.showSuccess(res?.message || `已将 ${slotDisplayName(target)} 切换至${kernelSwitchChoice.value === 'crag' ? '增强模式' : '标准模式'}`)
    kernelSwitchTarget.value = null
    await refreshAll()
    emit('pool-updated')
  } catch (err) {
    kernelSwitchError.value = extractTeamErrorMessage(err, '切换运行模式失败')
  } finally {
    switchingKernel.value = false
    setSlotBusy(vmId, 'kernel', false)
  }
}

// ==================== Add / Onboard Wizard ====================
type ProxyModeChoice = 'auto' | 'specific' | 'import'
type AuthMode = 'pkce' | 'shell' | 'credential'

const wizardOpen = ref(false)
const wizardStep = ref<1 | 2 | 3>(1)
const wizardError = ref('')
const wizardSuccess = ref('')
const activeSlot = ref<TeamPoolSlot | null>(null)
const activeVmId = computed(() => (activeSlot.value ? slotId(activeSlot.value) : ''))
const activeSlotPlatform = computed<TeamPoolPlatformId>(() =>
  activeSlot.value ? slotPlatform(activeSlot.value) : 'anthropic',
)
const activeSlotDesktopSupported = computed(() =>
  activeSlot.value ? activeSlot.value.desktop_supported !== false : true,
)

const wizardSteps = [
  { index: 1 as const, label: '配置与代理' },
  { index: 2 as const, label: '原生授权上号' },
  { index: 3 as const, label: '上线初始化' },
]

const wizardTitle = computed(() => {
  if (wizardStep.value === 1) return '新增专属号池账号'
  if (activeSlot.value) return `账号授权上号 · ${slotDisplayName(activeSlot.value)}`
  return '账号授权上号'
})

const proxyModeChoices: Array<{ value: ProxyModeChoice; title: string; desc: string }> = [
  { value: 'auto', title: '从可用代理池自动分配', desc: '自动挑选当前平台负载最低且有余量的代理。' },
  { value: 'specific', title: '指定可用代理', desc: '手动选择一条当前平台名额未满的 SOCKS5 代理。' },
  { value: 'import', title: '新导入 SOCKS5 代理', desc: '创建前导入并探测新代理（归属本团队）。' },
]

const authModeTabs = computed<Array<{ key: AuthMode; label: string }>>(() => {
  if (activeSlotPlatform.value === 'openai') {
    return [
      { key: 'pkce', label: '授权链接 (OAuth)' },
      { key: 'credential', label: 'Token · auth.json · API Key' },
    ]
  }
  if (activeSlotPlatform.value === 'gemini') {
    return [
      { key: 'credential', label: 'Refresh Token · 账号 JSON' },
      { key: 'shell', label: 'Google OAuth 终端授权' },
    ]
  }
  return [
    { key: 'pkce', label: '授权链接 (PKCE)' },
    { key: 'shell', label: 'Claude Code 授权' },
    { key: 'credential', label: 'Cookie · Setup Token · Console Key' },
  ]
})

const advancedOptionsOpen = ref(false)

const createForm = reactive<{
  platform: TeamPoolPlatformId
  dataplane: TeamPoolDataplane
  runtimeType: TeamPoolRuntimeType
  memory: string
  vcpus: number
  diskGb: number
  kernel: string
  computerOs: string
  region: string
  locale: string
  autoStart: boolean
  credential: string
  name: string
  mode: ProxyModeChoice
  proxyId: string | null
  proxyUrl: string
}>({
  platform: 'anthropic',
  dataplane: 'wrap',
  runtimeType: 'docker',
  memory: '1g',
  vcpus: 2,
  diskGb: 1,
  kernel: 'ubuntu-24.04',
  computerOs: 'macos',
  region: 'auto',
  locale: 'en_US.UTF-8',
  autoStart: true,
  credential: '',
  name: '',
  mode: 'auto',
  proxyId: null,
  proxyUrl: '',
})
const creatingSlot = ref(false)

function applyPlatformDefaults(id: TeamPoolPlatformId): void {
  const defs = resolveCreateFormDefaults(id, capabilities.value)
  createForm.runtimeType = defs.runtimeType
  createForm.memory = defs.memory
  createForm.vcpus = defs.vcpus
  createForm.diskGb = defs.diskGb
  createForm.kernel = defs.kernel
  createForm.computerOs = defs.computerOs
  createForm.region = defs.region
  createForm.locale = defs.locale
  createForm.autoStart = defs.autoStart
}

function selectProxyMode(mode: ProxyModeChoice): void {
  createForm.mode = mode
  wizardError.value = ''
  if (mode === 'specific') {
    const eligible = availableCreateProxies.value
    if (!createForm.proxyId || !eligible.some((p) => p.id === createForm.proxyId)) {
      createForm.proxyId = eligible[0]?.id ?? null
    }
  }
}

function selectCreatePlatform(id: TeamPoolPlatformId): void {
  createForm.platform = id
  wizardError.value = ''
  createForm.credential = ''
  if (id !== 'anthropic') {
    createForm.dataplane = 'wrap'
  }
  applyPlatformDefaults(id)
  const eligible = availableCreateProxies.value
  if (createForm.mode === 'specific') {
    if (!createForm.proxyId || !eligible.some((p) => p.id === createForm.proxyId)) {
      createForm.proxyId = eligible[0]?.id ?? null
    }
  } else if (createForm.mode === 'auto' && eligible.length === 0) {
    createForm.proxyId = null
  }
}

function selectCreateRuntime(runtime: TeamPoolRuntimeType): void {
  createForm.runtimeType = runtime
  wizardError.value = ''
  if (runtime !== 'kvm' && createForm.kernel === 'crag-debian13') {
    createForm.kernel = 'ubuntu-24.04'
  }
}

const selectedPlatformCap = computed(() =>
  platformChoices.value.find((p) => p.id === createForm.platform) ?? null,
)

const createRuntimeChoices = computed(() => {
  if (createForm.platform === 'gemini') return []
  const runtimes = selectedPlatformCap.value?.runtimes?.length
    ? selectedPlatformCap.value.runtimes
    : createForm.platform === 'openai'
      ? ['host', 'docker']
      : ['docker']
  const recommended = createForm.platform === 'openai' ? 'host' : runtimes[0]
  return runtimes.map((rt) => ({
    value: rt as TeamPoolRuntimeType,
    label: formatRuntimeLabel(rt),
    desc: formatRuntimeDescription(rt, createForm.platform),
    recommended: rt === recommended,
  }))
})

const memoryOptionsList = computed(() =>
  capabilities.value?.memory_options?.length
    ? capabilities.value.memory_options
    : ['512m', '1g', '2g', '3g', '4g'],
)

const memorySelectOptions = computed<SelectOption[]>(() =>
  memoryOptionsList.value.map((m) => ({ value: m, label: m.toUpperCase() })),
)

const vcpuBounds = computed(() => ({
  min: capabilities.value?.create_options?.vcpu_min ?? 1,
  max: capabilities.value?.create_options?.vcpu_max ?? 4,
}))

const diskBounds = computed(() => ({
  min: capabilities.value?.create_options?.disk_gb_min ?? 1,
  max: capabilities.value?.create_options?.disk_gb_max ?? 20,
}))

const osImageSelectOptions = computed<SelectOption[]>(() => {
  const source = capabilities.value?.create_options?.os_images?.length
    ? capabilities.value.create_options.os_images
    : DEFAULT_OS_IMAGES
  const allowCragDebian13 =
    createForm.platform === 'anthropic' &&
    createForm.dataplane === 'crag' &&
    createForm.runtimeType === 'kvm' &&
    Boolean(capabilities.value?.create_options?.crag_debian13_kvm_ready)
  return source
    .filter((item) => !item.crag_only || allowCragDebian13)
    .map((item) => ({ value: item.id, label: item.label }))
})

const computerOSSelectOptions = computed<SelectOption[]>(() => {
  const source = capabilities.value?.create_options?.computer_os_options?.length
    ? capabilities.value.create_options.computer_os_options
    : DEFAULT_COMPUTER_OS_OPTIONS
  return source.map((item) => ({ value: item.id, label: item.label }))
})

const regionSelectOptions = computed<SelectOption[]>(() => {
  const source = capabilities.value?.create_options?.region_options?.length
    ? capabilities.value.create_options.region_options
    : DEFAULT_REGION_OPTIONS
  return source.map((item) => ({ value: item.id, label: item.label }))
})

const localeSelectOptions = computed<SelectOption[]>(() => {
  const source = capabilities.value?.create_options?.locale_options?.length
    ? capabilities.value.create_options.locale_options
    : DEFAULT_LOCALE_OPTIONS
  return source.map((item) => ({ value: item.id, label: item.label }))
})

const createConfigSummary = computed(() =>
  formatAdvancedSummary({
    platform: createForm.platform,
    dataplane: createForm.dataplane,
    runtimeType: createForm.runtimeType,
    memory: createForm.memory,
    vcpus: createForm.vcpus,
    diskGb: createForm.diskGb,
    kernel: createForm.kernel,
    computerOs: createForm.computerOs,
    region: createForm.region,
    locale: createForm.locale,
    autoStart: createForm.autoStart,
  }),
)

function selectCreateDataplane(dataplane: TeamPoolDataplane): void {
  if (dataplane === 'crag' && !cragCanAllocate.value) return
  createForm.dataplane = dataplane
  if (dataplane !== 'crag' && createForm.kernel === 'crag-debian13') {
    createForm.kernel = 'ubuntu-24.04'
  }
  if (dataplane === 'crag' && createForm.memory === '1g' && memoryOptionsList.value.includes('2g')) {
    createForm.memory = '2g'
  }
}

const canSubmitCreateSlot = computed(() => {
  if (selectedPlatformCap.value && !selectedPlatformCap.value.ready) return false
  if (createForm.platform === 'gemini' && !geminiSeatInfo.value.canAllocate) return false
  if (createForm.platform === 'anthropic' && createForm.dataplane === 'crag' && !cragCanAllocate.value) {
    return false
  }
  if (createForm.mode === 'auto') return availableCreateProxies.value.length > 0
  if (createForm.mode === 'specific') return Boolean(createForm.proxyId)
  return createForm.proxyUrl.trim().length > 0
})

function resetWizardTransientState(): void {
  wizardError.value = ''
  wizardSuccess.value = ''
  oauthUrl.value = ''
  oauthSessionId.value = ''
  oauthFlavor.value = ''
  oauthCallbackInput.value = ''
  credentialInput.value = ''
  credentialNote.value = ''
  shellOutput.value = ''
  shellInput.value = ''
  bootstrapStatus.value = null
  desktopState.enabled = false
  desktopState.url = null
  desktopState.novnc_url = null
}

function openCreateWizard(): void {
  stopBootstrapPolling()
  disconnectDesktopWs()
  disconnectShellWs()
  resetWizardTransientState()
  activeSlot.value = null
  wizardStep.value = 1
  const defaultPlat: TeamPoolPlatformId =
    platformFilter.value === 'openai' && platformChoices.value.some((p) => p.id === 'openai' && p.ready)
      ? 'openai'
      : platformFilter.value === 'gemini' && platformChoices.value.some((p) => p.id === 'gemini' && p.ready)
        ? 'gemini'
        : 'anthropic'
  createForm.platform = defaultPlat
  createForm.dataplane = 'wrap'
  createForm.credential = ''
  advancedOptionsOpen.value = false
  applyPlatformDefaults(defaultPlat)
  createForm.name = ''
  createForm.mode = availableCreateProxies.value.length > 0 ? 'auto' : 'import'
  createForm.proxyId = availableCreateProxies.value[0]?.id ?? null
  createForm.proxyUrl = ''
  wizardOpen.value = true
}

async function openResumeWizard(slot: TeamPoolSlot): Promise<void> {
  stopBootstrapPolling()
  disconnectDesktopWs()
  disconnectShellWs()
  resetWizardTransientState()
  activeSlot.value = slot
  authMode.value = slotPlatform(slot) === 'gemini' ? 'credential' : 'pkce'
  wizardStep.value = 2
  wizardOpen.value = true
  if (slot.desktop_supported !== false) {
    await syncDesktopState(slotId(slot))
  }
}

function closeWizard(): void {
  stopBootstrapPolling()
  disconnectDesktopWs()
  disconnectShellWs()
  wizardOpen.value = false
  wizardError.value = ''
  wizardSuccess.value = ''
}

function goToWizardStep(step: 1 | 2 | 3): void {
  wizardError.value = ''
  wizardSuccess.value = ''
  wizardStep.value = step
  if (step === 3 && activeVmId.value) {
    disconnectShellWs()
    startBootstrapPolling()
  } else {
    stopBootstrapPolling()
  }
}

async function handleCreateSlot(): Promise<void> {
  if (creatingSlot.value || !canSubmitCreateSlot.value) return
  wizardError.value = ''
  creatingSlot.value = true

  const inlineGeminiCred = createForm.platform === 'gemini' ? createForm.credential.trim() : ''
  const req: CreateTeamPoolSlotRequest = {
    platform: createForm.platform,
    proxy_mode: createForm.mode === 'import' ? 'import' : 'pool',
  }
  if (createForm.platform === 'gemini') {
    if (inlineGeminiCred) {
      req.credential = inlineGeminiCred
    }
  } else {
    req.runtime_type = createForm.runtimeType
    if (createForm.runtimeType !== 'host') {
      req.memory = createForm.memory
      if (createForm.kernel) req.kernel = createForm.kernel
    }
    if (createForm.runtimeType === 'kvm') {
      req.vcpus = Math.max(vcpuBounds.value.min, Math.min(vcpuBounds.value.max, Math.round(Number(createForm.vcpus) || 2)))
      req.disk_gb = Math.max(diskBounds.value.min, Math.min(diskBounds.value.max, Math.round(Number(createForm.diskGb) || 1)))
    }
    if (createForm.platform === 'anthropic') {
      req.dataplane = createForm.dataplane
      if (createForm.computerOs) req.computer_os = createForm.computerOs
    }
    if (createForm.region) req.region = createForm.region
    if (createForm.locale) req.locale = createForm.locale
    req.auto_start = createForm.autoStart
  }
  if (createForm.name.trim()) req.name = createForm.name.trim()
  if (createForm.mode === 'specific' && createForm.proxyId) {
    req.proxy_id = createForm.proxyId
  } else if (createForm.mode === 'import') {
    req.proxy_url = createForm.proxyUrl.trim()
  }

  try {
    const created = await teamPoolAPI.createSlot(props.teamId, req)
    activeSlot.value = created
    createForm.credential = ''
    appStore.showSuccess(
      inlineGeminiCred
        ? `已创建并导入凭证：${slotDisplayName(created)}`
        : `已创建槽位 ${slotDisplayName(created)}`,
    )
    await refreshAll()
    emit('pool-updated')
    if (inlineGeminiCred) {
      goToWizardStep(3)
      return
    }
    wizardStep.value = 2
    authMode.value = slotPlatform(created) === 'gemini' ? 'credential' : 'pkce'
    if (slotId(created) && created.desktop_supported !== false) {
      await syncDesktopState(slotId(created))
    }
  } catch (err) {
    wizardError.value = extractTeamErrorMessage(err, '创建槽位失败')
  } finally {
    creatingSlot.value = false
  }
}

// ==================== Step 2: Desktop Viewer ====================
const desktopState = reactive<TeamPoolDesktopState>({
  enabled: false,
  url: null,
  novnc_url: null,
})
const desktopToggling = ref(false)
const desktopCanvasRef = ref<HTMLCanvasElement | null>(null)
const desktopWsState = ref<'idle' | 'connecting' | 'connected' | 'closed' | 'error'>('idle')
const desktopRfbBanner = ref('')
const desktopBytesReceived = ref(0)
const desktopHasImageFrame = ref(false)
let desktopWs: WebSocket | null = null

const desktopExternalUrl = computed(() => desktopState.novnc_url || desktopState.url || '')

const desktopWsBadgeColor = computed(() => {
  if (desktopWsState.value === 'connected') return 'success'
  if (desktopWsState.value === 'connecting') return 'warning'
  if (desktopWsState.value === 'error') return 'error'
  return 'neutral'
})

const desktopWsStatusText = computed(() => {
  switch (desktopWsState.value) {
    case 'connected':
      return '桌面已连接'
    case 'connecting':
      return '连接中...'
    case 'error':
      return '连接异常'
    case 'closed':
      return '已断开'
    default:
      return '未连接'
  }
})

async function syncDesktopState(vmId: string): Promise<void> {
  if (!activeSlotDesktopSupported.value) return
  try {
    const state = await teamPoolAPI.getDesktop(props.teamId, vmId)
    desktopState.enabled = Boolean(state?.enabled)
    desktopState.url = state?.url || null
    desktopState.novnc_url = state?.novnc_url || null
    if (desktopState.enabled && !desktopExternalUrl.value) {
      connectDesktopWs()
    }
  } catch {
    desktopState.enabled = Boolean(activeSlot.value?.desktop_enabled)
    desktopState.url = activeSlot.value?.desktop_url || null
    if (desktopState.enabled && !desktopExternalUrl.value) {
      connectDesktopWs()
    }
  }
}

async function handleWizardDesktopToggle(enabled: boolean): Promise<void> {
  const vmId = activeVmId.value
  if (!vmId || desktopToggling.value || !activeSlotDesktopSupported.value) return
  desktopToggling.value = true
  wizardError.value = ''
  try {
    const state = await teamPoolAPI.setDesktop(props.teamId, vmId, enabled)
    desktopState.enabled = Boolean(state?.enabled ?? enabled)
    desktopState.url = state?.url || null
    desktopState.novnc_url = state?.novnc_url || null
    if (activeSlot.value) {
      activeSlot.value.desktop_enabled = desktopState.enabled
      activeSlot.value.desktop_url = desktopExternalUrl.value || null
    }
    if (desktopState.enabled) {
      if (!desktopExternalUrl.value) {
        await nextTick()
        connectDesktopWs()
      }
      appStore.showSuccess('浏览器桌面已开启，登录后请记得关闭以节省内存')
    } else {
      disconnectDesktopWs()
      appStore.showSuccess('浏览器桌面已关闭')
    }
  } catch (err) {
    wizardError.value = extractTeamErrorMessage(err, enabled ? '开启浏览器桌面失败' : '关闭浏览器桌面失败')
  } finally {
    desktopToggling.value = false
  }
}

function disconnectDesktopWs(): void {
  if (desktopWs) {
    try {
      desktopWs.onopen = null
      desktopWs.onmessage = null
      desktopWs.onerror = null
      desktopWs.onclose = null
      desktopWs.close()
    } catch {
      // ignore close errors
    }
    desktopWs = null
  }
  desktopWsState.value = 'idle'
  desktopRfbBanner.value = ''
  desktopBytesReceived.value = 0
  desktopHasImageFrame.value = false
}

function connectDesktopWs(): void {
  const vmId = activeVmId.value
  if (!vmId || !activeSlotDesktopSupported.value || typeof WebSocket === 'undefined') return
  disconnectDesktopWs()
  desktopWsState.value = 'connecting'

  const url = teamPoolAPI.desktopWsUrl(props.teamId, vmId)
  let socket: WebSocket
  try {
    socket = new WebSocket(url)
    socket.binaryType = 'arraybuffer'
  } catch {
    desktopWsState.value = 'error'
    return
  }
  desktopWs = socket
  let handshakeSent = false
  const decoder = new TextDecoder()

  socket.onopen = () => {
    if (desktopWs !== socket) return
    desktopWsState.value = 'connected'
  }

  socket.onmessage = (event) => {
    if (desktopWs !== socket) return
    if (event.data instanceof ArrayBuffer) {
      desktopBytesReceived.value += event.data.byteLength
      const bytes = new Uint8Array(event.data)

      if (!handshakeSent && bytes.length >= 12) {
        const prefix = decoder.decode(bytes.subarray(0, 12))
        if (prefix.startsWith('RFB ')) {
          desktopRfbBanner.value = prefix.trim()
          handshakeSent = true
          try {
            socket.send(new TextEncoder().encode('RFB 003.008\n'))
          } catch {
            // ignore
          }
          return
        }
      }

      const isPng = bytes.length > 4 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
      const isJpeg = bytes.length > 2 && bytes[0] === 0xff && bytes[1] === 0xd8
      if ((isPng || isJpeg) && desktopCanvasRef.value) {
        const blob = new Blob([bytes], { type: isPng ? 'image/png' : 'image/jpeg' })
        const img = new Image()
        const objectUrl = URL.createObjectURL(blob)
        img.onload = () => {
          const canvas = desktopCanvasRef.value
          if (canvas) {
            const ctx = canvas.getContext('2d')
            if (ctx) {
              canvas.width = img.width
              canvas.height = img.height
              ctx.drawImage(img, 0, 0)
              desktopHasImageFrame.value = true
            }
          }
          URL.revokeObjectURL(objectUrl)
        }
        img.onerror = () => URL.revokeObjectURL(objectUrl)
        img.src = objectUrl
      }
    }
  }

  socket.onerror = () => {
    if (desktopWs !== socket) return
    desktopWsState.value = 'error'
  }

  socket.onclose = () => {
    if (desktopWs !== socket) return
    desktopWs = null
    if (desktopWsState.value !== 'error') {
      desktopWsState.value = 'closed'
    }
  }
}

async function copyDesktopWsUrl(): Promise<void> {
  if (!activeVmId.value) return
  await copyToClipboard(teamPoolAPI.desktopWsUrl(props.teamId, activeVmId.value), '已复制桌面 WebSocket 地址')
}

// ==================== Step 2: Auth Modes ====================
const authMode = ref<AuthMode>('pkce')

function switchAuthMode(next: AuthMode): void {
  authMode.value = next
  wizardError.value = ''
  wizardSuccess.value = ''
  if (next !== 'shell') {
    disconnectShellWs()
  }
}

// Mode 1: PKCE / OAuth
const generatingOAuth = ref(false)
const exchangingOAuth = ref(false)
const oauthUrl = ref('')
const oauthSessionId = ref('')
const oauthFlavor = ref('')
const oauthCallbackInput = ref('')

async function handleGenerateOAuthURL(): Promise<void> {
  const vmId = activeVmId.value
  if (!vmId || generatingOAuth.value) return
  generatingOAuth.value = true
  wizardError.value = ''
  wizardSuccess.value = ''
  try {
    const flavor = activeSlotPlatform.value === 'openai' ? 'codex' : undefined
    const res = await teamPoolAPI.generateOAuthURL(props.teamId, vmId, flavor)
    oauthUrl.value = res?.url || res?.auth_url || res?.authorize_url || ''
    oauthSessionId.value = res?.session_id || ''
    oauthFlavor.value = res?.flavor || flavor || ''
    if (!oauthUrl.value) {
      wizardError.value = '接口未返回有效的授权链接'
    }
  } catch (err) {
    wizardError.value = extractTeamErrorMessage(err, '生成授权链接失败')
  } finally {
    generatingOAuth.value = false
  }
}

async function handleExchangeOAuthCode(): Promise<void> {
  const vmId = activeVmId.value
  const code = oauthCallbackInput.value.trim()
  if (!vmId || !code || exchangingOAuth.value) return
  exchangingOAuth.value = true
  wizardError.value = ''
  wizardSuccess.value = ''
  try {
    const fallbackFlavor = activeSlotPlatform.value === 'openai' ? 'codex' : undefined
    const res = await teamPoolAPI.exchangeOAuthCode(props.teamId, vmId, code, {
      session_id: oauthSessionId.value || undefined,
      flavor: oauthFlavor.value || fallbackFlavor,
    })
    oauthSessionId.value = ''
    wizardSuccess.value = res?.message || '授权码校验成功，正在进入上线初始化'
    appStore.showSuccess('授权成功')
    emit('pool-updated')
    goToWizardStep(3)
  } catch (err) {
    wizardError.value = extractTeamErrorMessage(err, '提交授权码失败')
  } finally {
    exchangingOAuth.value = false
  }
}

// Mode 2: Interactive Shell
const shellOutputRef = ref<HTMLElement | null>(null)
const shellOutput = ref('')
const shellInput = ref('')
const shellWsState = ref<'idle' | 'connecting' | 'connected' | 'closed' | 'error'>('idle')
let shellWs: WebSocket | null = null

const shellWsBadgeColor = computed(() => {
  if (shellWsState.value === 'connected') return 'success'
  if (shellWsState.value === 'connecting') return 'warning'
  if (shellWsState.value === 'error') return 'error'
  return 'neutral'
})

const shellWsStatusText = computed(() => {
  switch (shellWsState.value) {
    case 'connected':
      return '终端已连接'
    case 'connecting':
      return '连接中...'
    case 'error':
      return '连接异常'
    case 'closed':
      return '已断开'
    default:
      return '未连接'
  }
})

function appendShellText(text: string): void {
  const maxLen = 24000
  const combined = shellOutput.value + text
  shellOutput.value = combined.length > maxLen ? combined.slice(combined.length - maxLen) : combined
  void nextTick(() => {
    if (shellOutputRef.value) {
      shellOutputRef.value.scrollTop = shellOutputRef.value.scrollHeight
    }
  })
}

function disconnectShellWs(): void {
  if (shellWs) {
    try {
      shellWs.onopen = null
      shellWs.onmessage = null
      shellWs.onerror = null
      shellWs.onclose = null
      shellWs.close()
    } catch {
      // ignore close errors
    }
    shellWs = null
  }
  shellWsState.value = 'idle'
}

function connectShellWs(): void {
  const vmId = activeVmId.value
  if (!vmId || typeof WebSocket === 'undefined') return
  disconnectShellWs()
  shellWsState.value = 'connecting'
  const url = teamPoolAPI.shellWsUrl(props.teamId, vmId)
  let socket: WebSocket
  try {
    socket = new WebSocket(url)
    socket.binaryType = 'arraybuffer'
  } catch {
    shellWsState.value = 'error'
    appendShellText('\n[错误] 无法创建 WebSocket 连接\n')
    return
  }
  shellWs = socket
  const decoder = new TextDecoder()

  socket.onopen = () => {
    if (shellWs !== socket) return
    shellWsState.value = 'connected'
    appendShellText('[已连接交互终端]\n')
  }

  socket.onmessage = (event) => {
    if (shellWs !== socket) return
    if (typeof event.data === 'string') {
      appendShellText(event.data)
    } else if (event.data instanceof ArrayBuffer) {
      appendShellText(decoder.decode(new Uint8Array(event.data), { stream: true }))
    }
  }

  socket.onerror = () => {
    if (shellWs !== socket) return
    shellWsState.value = 'error'
    appendShellText('\n[错误] 终端连接异常\n')
  }

  socket.onclose = () => {
    if (shellWs !== socket) return
    shellWs = null
    if (shellWsState.value !== 'error') {
      shellWsState.value = 'closed'
      appendShellText('\n[终端连接已断开]\n')
    }
  }
}

function sendShellRaw(data: string): void {
  if (!shellWs || shellWs.readyState !== WebSocket.OPEN) return
  shellWs.send(data)
}

function handleSendShellLine(): void {
  if (!shellWs || shellWs.readyState !== WebSocket.OPEN) return
  const line = shellInput.value
  shellInput.value = ''
  shellWs.send(`${line}\n`)
}

// Mode 3: Credential Import
const credentialInput = ref('')
const credentialNote = ref('')
const importingCredential = ref(false)

type DetectedCredKind =
  | 'setup_token'
  | 'session_key'
  | 'console_api_key'
  | 'auth_json'
  | 'api_key'
  | 'refresh_token'
  | 'cookie'

const detectedCredentialType = computed<DetectedCredKind>(() => {
  const val = credentialInput.value.trim()
  if (activeSlotPlatform.value === 'openai') {
    if (val.startsWith('{')) return 'auth_json'
    if (val.startsWith('sk-')) return 'api_key'
    return 'refresh_token'
  }
  if (activeSlotPlatform.value === 'gemini') {
    if (val.startsWith('{') || val.startsWith('[')) return 'auth_json'
    return 'refresh_token'
  }
  if (val.startsWith('sk-ant-oat')) return 'setup_token'
  if (val.startsWith('sk-ant-sid')) return 'session_key'
  if (val.startsWith('sk-ant-api')) return 'console_api_key'
  return 'cookie'
})

const detectedCredentialLabel = computed(() => {
  const val = credentialInput.value.trim()
  if (!val) return ''
  if (activeSlotPlatform.value === 'gemini') {
    return detectedCredentialType.value === 'auth_json' ? 'Gemini 账号 JSON' : 'Google Refresh Token (1//...)'
  }
  const labels: Record<DetectedCredKind, string> = {
    setup_token: 'Setup Token (sk-ant-oat...)',
    session_key: 'Session Cookie (sk-ant-sid...)',
    console_api_key: 'Console API Key (sk-ant-api...)',
    auth_json: 'Codex auth.json',
    api_key: 'OpenAI API Key (sk-...)',
    refresh_token: 'Refresh Token / 自定义 Token',
    cookie: '自定义 Cookie / Token',
  }
  return labels[detectedCredentialType.value]
})

async function handleImportCredential(): Promise<void> {
  const vmId = activeVmId.value
  const value = credentialInput.value.trim()
  if (!vmId || !value || importingCredential.value) return
  importingCredential.value = true
  wizardError.value = ''
  wizardSuccess.value = ''
  const kind = detectedCredentialType.value
  try {
    const payload = {
      credential: value,
      type: kind,
      credential_type: kind,
      ...(kind === 'session_key' ? { session_key: value, cookie: value } : {}),
      ...(kind === 'setup_token' ? { setup_token: value, token: value } : {}),
      ...(kind === 'console_api_key' || kind === 'api_key' ? { api_key: value } : {}),
      ...(kind === 'refresh_token' ? { refresh_token: value, token: value } : {}),
      ...(kind === 'auth_json' ? { auth_json: value } : {}),
      ...(credentialNote.value ? { note: credentialNote.value } : {}),
    }
    const res = await teamPoolAPI.importCredential(props.teamId, vmId, payload)
    wizardSuccess.value = res?.message || '凭证导入成功，正在进入上线初始化'
    appStore.showSuccess('凭证已导入')
    credentialInput.value = ''
    emit('pool-updated')
    goToWizardStep(3)
  } catch (err) {
    wizardError.value = extractTeamErrorMessage(err, '导入凭证失败')
  } finally {
    importingCredential.value = false
  }
}

// ==================== Step 3: Bootstrap Polling ====================
const bootstrapStatus = ref<TeamPoolBootstrapStatus | null>(null)
const pollingBootstrap = ref(false)
const triggeringBootstrap = ref(false)
let bootstrapPollTimer: ReturnType<typeof setInterval> | null = null

function extractBootstrapState(bs: TeamPoolBootstrapStatus | null): string {
  if (!bs) return ''
  const rawStatus = bs.status as unknown
  if (rawStatus && typeof rawStatus === 'object') {
    const nested = rawStatus as Record<string, unknown>
    return String(nested.status || nested.state || '').trim().toLowerCase()
  }
  return String(rawStatus || bs.state || '').trim().toLowerCase()
}

function extractBootstrapError(bs: TeamPoolBootstrapStatus | null): string {
  if (!bs) return ''
  const direct = bs.error || bs.last_error
  if (direct) return String(direct)
  const rawStatus = bs.status as unknown
  if (rawStatus && typeof rawStatus === 'object') {
    const nested = rawStatus as Record<string, unknown>
    const nestedErr = nested.error || nested.last_error || nested.telemetry_error
    if (nestedErr) return String(nestedErr)
  }
  return bs.message ? String(bs.message) : ''
}

const isBootstrapReady = computed(() => {
  const bs = bootstrapStatus.value
  if (!bs) return false
  const s = extractBootstrapState(bs)
  return Boolean(
    bs.ready ||
    bs.completed ||
    s === 'ready' ||
    s === 'completed' ||
    s === 'active' ||
    s === 'ok' ||
    s === 'done' ||
    s === 'succeeded' ||
    s === 'success',
  )
})

const bootstrapErrorText = computed(() => {
  const bs = bootstrapStatus.value
  if (!bs) return ''
  const s = extractBootstrapState(bs)
  if (s === 'error' || s === 'failed') {
    return extractBootstrapError(bs) || '初始化流程返回失败状态'
  }
  return ''
})

const bootstrapStatusColor = computed(() => {
  if (isBootstrapReady.value) return 'success'
  if (bootstrapErrorText.value) return 'error'
  return 'warning'
})

const bootstrapStatusLabel = computed(() => {
  if (isBootstrapReady.value) return '已完成'
  if (bootstrapErrorText.value) return '失败'
  const raw = extractBootstrapState(bootstrapStatus.value)
  if (raw === 'running') return '初始化中'
  if (raw === 'queued') return '排队中'
  if (raw === 'pending') return '待完成'
  return '待完成'
})

function stopBootstrapPolling(): void {
  if (bootstrapPollTimer) {
    clearInterval(bootstrapPollTimer)
    bootstrapPollTimer = null
  }
}

function startBootstrapPolling(): void {
  stopBootstrapPolling()
  void fetchBootstrapStatus(false)
  bootstrapPollTimer = setInterval(() => {
    if (!wizardOpen.value || wizardStep.value !== 3 || !activeVmId.value) {
      stopBootstrapPolling()
      return
    }
    void fetchBootstrapStatus(false)
  }, 3000)
}

async function fetchBootstrapStatus(manual: boolean): Promise<void> {
  const vmId = activeVmId.value
  if (!vmId || (pollingBootstrap.value && !manual)) return
  pollingBootstrap.value = true
  try {
    const res = await teamPoolAPI.getBootstrap(props.teamId, vmId)
    if (isUnmounted) return
    bootstrapStatus.value = res
    if (isBootstrapReady.value) {
      stopBootstrapPolling()
      if (desktopState.enabled) {
        desktopState.enabled = false
        disconnectDesktopWs()
      }
      if (activeSlot.value) {
        activeSlot.value.desktop_enabled = false
      }
      await refreshAll()
      emit('pool-updated')
    } else if (bootstrapErrorText.value) {
      stopBootstrapPolling()
    }
  } catch (err) {
    if (manual) {
      appStore.showError(extractTeamErrorMessage(err, '查询初始化状态失败'))
    }
  } finally {
    pollingBootstrap.value = false
  }
}

async function handleTriggerBootstrap(): Promise<void> {
  const vmId = activeVmId.value
  if (!vmId || triggeringBootstrap.value) return
  triggeringBootstrap.value = true
  try {
    const res = await teamPoolAPI.triggerBootstrap(props.teamId, vmId)
    bootstrapStatus.value = res
    appStore.showSuccess('已触发上线初始化')
    if (!isBootstrapReady.value) {
      startBootstrapPolling()
    } else {
      desktopState.enabled = false
      disconnectDesktopWs()
      await refreshAll()
      emit('pool-updated')
    }
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, '触发初始化失败'))
  } finally {
    triggeringBootstrap.value = false
  }
}

// ==================== Lifecycle ====================
watch(
  () => props.teamId,
  () => {
    closeWizard()
    kernelSwitchTarget.value = null
    diagnoseTarget.value = null
    rebindProxyTarget.value = null
    policyModalOpen.value = false
    capabilities.value = null
    pool.value = null
    proxies.value = []
    slots.value = []
    platformFilter.value = 'all'
    void refreshAll()
  },
  { immediate: true },
)

onUnmounted(() => {
  isUnmounted = true
  stopBootstrapPolling()
  disconnectDesktopWs()
  disconnectShellWs()
})
</script>
