<template>
  <BaseDialog
    :show="show"
    :title="t('admin.channels.health.drawerTitle', { name: teamName || `#${teamId}` })"
    width="full"
    :close-on-escape="!busyGlobal && !subModalOpen"
    :close-on-click-outside="false"
    :show-close-button="!busyGlobal"
    content-class="max-w-7xl w-[95vw] max-h-[90vh] flex flex-col"
    body-class="flex-1 overflow-hidden flex flex-col p-0"
    @close="handleClose"
  >
    <div v-if="teamId" class="flex h-full min-h-0 flex-col">
      <!-- Header Toolbar: Platform Filter + Summary + Actions -->
      <div class="flex flex-wrap items-center justify-between gap-3 border-b border-gray-200 bg-gray-50/80 px-5 py-3 dark:border-dark-700 dark:bg-dark-800/80">
        <div class="flex flex-wrap items-center gap-3">
          <!-- Platform Filter Pills -->
          <div class="inline-flex rounded-lg border border-gray-200 bg-white p-0.5 dark:border-dark-600 dark:bg-dark-900">
            <button
              v-for="tab in platformTabs"
              :key="tab.value"
              type="button"
              class="rounded-md px-2.5 py-1 text-xs font-medium transition-colors"
              :class="platformFilter === tab.value
                ? 'bg-primary-600 text-white shadow-sm'
                : 'text-gray-600 hover:bg-gray-100 dark:text-gray-300 dark:hover:bg-dark-700'"
              @click="platformFilter = tab.value"
            >
              {{ tab.label }} ({{ tab.count }})
            </button>
          </div>

          <!-- Summary Counters -->
          <div class="flex flex-wrap items-center gap-2 text-xs text-gray-600 dark:text-gray-300">
            <span class="rounded-md bg-white px-2.5 py-1 ring-1 ring-gray-200 dark:bg-dark-900 dark:ring-dark-600">
              在线槽位 <strong class="tabular-nums text-gray-900 dark:text-white">{{ onlineSlotsCount }}/{{ slots.length }}</strong>
            </span>
            <span class="rounded-md bg-white px-2.5 py-1 ring-1 ring-gray-200 dark:bg-dark-900 dark:ring-dark-600">
              代理正常 <strong class="tabular-nums text-gray-900 dark:text-white">{{ healthyProxiesCount }}/{{ proxies.length }}</strong>
            </span>
            <span
              v-if="todayRequestsTotal > 0 || todayCostTotal > 0"
              class="rounded-md bg-white px-2.5 py-1 ring-1 ring-gray-200 dark:bg-dark-900 dark:ring-dark-600"
            >
              今日 <strong class="tabular-nums text-gray-900 dark:text-white">{{ todayRequestsTotal }}</strong> 次 ·
              <strong class="tabular-nums text-gray-900 dark:text-white">${{ todayCostTotal.toFixed(2) }}</strong>
            </span>
          </div>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="btn btn-primary h-8 px-3 text-xs"
            :disabled="loading"
            data-testid="admin-drawer-create-slot-btn"
            @click="openCreateSlotModal"
          >
            + 分配空槽
          </button>
          <button
            type="button"
            class="btn btn-secondary h-8 px-3 text-xs"
            :disabled="loading"
            data-testid="admin-drawer-claim-slot-btn"
            @click="openClaimSlotModal"
          >
            划拨已有槽位
          </button>
          <button
            type="button"
            class="btn btn-secondary h-8 px-3 text-xs"
            :disabled="loading"
            data-testid="admin-drawer-batch-rt-btn"
            @click="batchRTModalOpen = true"
          >
            批量 RT 导入
          </button>
          <button
            type="button"
            class="btn btn-secondary h-8 px-3 text-xs"
            :disabled="loading || probingAll"
            @click="handleProbeAllSlots"
          >
            <Icon name="refresh" size="xs" class="mr-1.5" :class="probingAll ? 'animate-spin' : ''" />
            {{ probingAll ? t('admin.channels.health.probing') : t('admin.channels.health.oneClickProbe') }}
          </button>
          <button
            type="button"
            class="btn btn-secondary h-8 px-3 text-xs"
            :disabled="loading"
            @click="loadAll"
          >
            <Icon name="refresh" size="xs" class="mr-1.5" :class="loading ? 'animate-spin' : ''" />
            {{ t('common.refresh') }}
          </button>
        </div>
      </div>

      <!-- Scrollable Body -->
      <div class="min-h-0 flex-1 overflow-y-auto px-5 py-4 space-y-5">
        <p
          v-if="loadError"
          role="alert"
          class="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700 dark:border-red-800/60 dark:bg-red-900/20 dark:text-red-300"
        >
          {{ loadError }}
        </p>

        <div v-if="loading && slots.length === 0 && proxies.length === 0" class="py-12 text-center text-sm text-gray-400">
          {{ t('common.loading') }}
        </div>

        <!-- Slots Section: Grouped into Healthy & Unavailable/Paused -->
        <template v-else>
          <div v-if="filteredSlots.length === 0" class="rounded-xl border border-dashed border-gray-300 px-6 py-10 text-center text-sm text-gray-400 dark:border-dark-600 dark:text-gray-500">
            {{ t('admin.channels.health.drawerNoSlots') }}
          </div>

          <!-- Group 0: Pending Onboarding Empty Slots -->
          <details v-if="pendingSlots.length > 0" open class="space-y-3">
            <summary class="flex cursor-pointer select-none items-center gap-2 text-sm font-semibold text-amber-800 dark:text-amber-300">
              <span class="h-2.5 w-2.5 rounded-full bg-amber-500" />
              <span>待上号空槽 ({{ pendingSlots.length }})</span>
            </summary>
            <div class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <TeamPoolSlotCard
                v-for="slot in pendingSlots"
                :key="getSlotId(slot)"
                v-bind="{ slot }"
                :proxy-label="resolveProxyLabel(slot)"
                :show-kernel-switch="canSwitchKernel(slot)"
                :needs-recover="false"
                :busy-actions="slotBusyMap[getSlotId(slot)]"
                @action="handleSlotAction"
              />
            </div>
          </details>

          <!-- Group 1: Normal / Running & Schedulable -->
          <details v-if="healthySlots.length > 0" open class="space-y-3">
            <summary class="flex cursor-pointer select-none items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-100">
              <span class="h-2.5 w-2.5 rounded-full bg-teal-500" />
              <span>正常 ({{ healthySlots.length }})</span>
            </summary>
            <div class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <TeamPoolSlotCard
                v-for="slot in healthySlots"
                :key="getSlotId(slot)"
                v-bind="{ slot }"
                :proxy-label="resolveProxyLabel(slot)"
                :show-kernel-switch="canSwitchKernel(slot)"
                :needs-recover="slotNeedsRecover(slot)"
                :busy-actions="slotBusyMap[getSlotId(slot)]"
                @action="handleSlotAction"
              />
            </div>
          </details>

          <!-- Group 2: Unavailable / Paused / Cooling / Error -->
          <details v-if="abnormalSlots.length > 0" open class="space-y-3">
            <summary class="flex cursor-pointer select-none items-center gap-2 text-sm font-semibold text-gray-800 dark:text-gray-100">
              <span class="h-2.5 w-2.5 rounded-full bg-amber-500" />
              <span>不可用 / 已暂停 ({{ abnormalSlots.length }})</span>
            </summary>
            <div class="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
              <TeamPoolSlotCard
                v-for="slot in abnormalSlots"
                :key="getSlotId(slot)"
                v-bind="{ slot }"
                :proxy-label="resolveProxyLabel(slot)"
                :show-kernel-switch="canSwitchKernel(slot)"
                :needs-recover="slotNeedsRecover(slot)"
                :busy-actions="slotBusyMap[getSlotId(slot)]"
                @action="handleSlotAction"
              />
            </div>
          </details>
        </template>

        <!-- Collapsible Section: Proxy Pool Management -->
        <details class="rounded-xl border border-gray-200 bg-white dark:border-dark-700 dark:bg-dark-900">
          <summary class="flex cursor-pointer select-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-gray-800 hover:bg-gray-50 dark:text-gray-100 dark:hover:bg-dark-800">
            <div class="flex items-center gap-2">
              <span>代理池管理</span>
              <span class="rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600 dark:bg-dark-700 dark:text-gray-300">
                {{ proxies.length }}
              </span>
            </div>
            <span class="text-xs font-normal text-gray-400">
              正常 {{ healthyProxiesCount }} / 共 {{ proxies.length }}
            </span>
          </summary>

          <div class="space-y-3 border-t border-gray-200 px-4 py-3 dark:border-dark-700">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p class="text-xs text-gray-500 dark:text-gray-400">
                同一代理支持三平台复用容量（默认 Claude 3 / Codex 3 / Gemini 1）。
              </p>
              <button
                type="button"
                class="btn btn-secondary h-7 px-2.5 text-xs"
                @click="showImportProxies = !showImportProxies"
              >
                + 批量导入代理
              </button>
            </div>

            <!-- Inline Proxy Import Form -->
            <div v-if="showImportProxies" class="space-y-2 rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-dark-600 dark:bg-dark-800">
              <textarea
                v-model="importProxyText"
                rows="3"
                class="input font-mono text-xs"
                placeholder="每行一条代理地址，例如 socks5://user:pass@host:port 或 http://host:port"
              />
              <div class="flex justify-end gap-2">
                <button type="button" class="btn btn-secondary h-7 px-2.5 text-xs" @click="showImportProxies = false">
                  取消
                </button>
                <button
                  type="button"
                  class="btn btn-primary h-7 px-3 text-xs"
                  :disabled="importingProxies || !importProxyText.trim()"
                  @click="handleImportProxies"
                >
                  {{ importingProxies ? '导入中...' : '确认导入' }}
                </button>
              </div>
            </div>

            <div v-if="proxies.length === 0" class="py-4 text-center text-xs text-gray-400">
              暂无代理配置
            </div>

            <div v-else class="overflow-x-auto rounded-lg border border-gray-200 dark:border-dark-700">
              <table class="min-w-full divide-y divide-gray-200 text-xs dark:divide-dark-700">
                <thead class="bg-gray-50 dark:bg-dark-800">
                  <tr>
                    <th class="px-3 py-2 text-left font-medium text-gray-500">代理标识 / 出口 IP</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500">状态</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500">三平台容量</th>
                    <th class="px-3 py-2 text-left font-medium text-gray-500">已绑槽位</th>
                    <th class="px-3 py-2 text-right font-medium text-gray-500">操作</th>
                  </tr>
                </thead>
                <tbody class="divide-y divide-gray-100 bg-white dark:divide-dark-700 dark:bg-dark-900">
                  <tr v-for="proxy in proxies" :key="proxy.id">
                    <td class="px-3 py-2">
                      <div class="font-medium text-gray-800 dark:text-gray-200">
                        {{ proxy.label || proxy.name || proxy.id }}
                      </div>
                      <div class="font-mono text-[11px] text-gray-400">
                        {{ proxy.exit_ip || proxy.host || '—' }}
                        <template v-if="proxy.latency_ms != null"> · {{ proxy.latency_ms }}ms</template>
                      </div>
                    </td>
                    <td class="px-3 py-2">
                      <span
                        class="inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium"
                        :class="isProxyHealthyForBind(proxy)
                          ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
                          : 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300'"
                      >
                        {{ isProxyHealthyForBind(proxy) ? '正常' : '异常' }}
                      </span>
                    </td>
                    <td class="px-3 py-2">
                      <div class="flex flex-wrap gap-1">
                        <span
                          v-for="plat in (['anthropic', 'openai', 'gemini'] as const)"
                          :key="plat"
                          class="rounded px-1.5 py-0.5 font-mono text-[10px]"
                          :class="getProxyPlatformUsage(proxy, plat, slots).full
                            ? 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
                            : 'bg-gray-100 text-gray-600 dark:bg-dark-700 dark:text-gray-300'"
                        >
                          {{ formatPlatformDisplayName(plat) }}
                          {{ getProxyPlatformUsage(proxy, plat, slots).used }}/{{ getProxyPlatformUsage(proxy, plat, slots).limit }}
                        </span>
                      </div>
                    </td>
                    <td class="px-3 py-2">
                      <div v-if="getProxyBoundSlotIds(proxy, slots).length === 0" class="text-gray-400">空闲</div>
                      <div v-else class="flex flex-wrap gap-1">
                        <span
                          v-for="b in getProxyBoundSlotIds(proxy, slots)"
                          :key="b.id"
                          class="inline-flex items-center gap-1 rounded bg-gray-100 px-1.5 py-0.5 text-[11px] text-gray-700 dark:bg-dark-700 dark:text-gray-300"
                        >
                          <span>{{ b.name }}</span>
                          <button
                            v-if="b.canUnbind"
                            type="button"
                            class="text-gray-400 hover:text-red-500"
                            title="解绑此槽位"
                            :disabled="Boolean(proxyBusyMap[proxy.id])"
                            @click="handleUnbindProxy(proxy, b.id)"
                          >
                            ×
                          </button>
                        </span>
                      </div>
                    </td>
                    <td class="px-3 py-2 text-right">
                      <div class="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          class="rounded border border-gray-200 px-2 py-1 text-[11px] text-gray-600 hover:bg-gray-50 disabled:opacity-50 dark:border-dark-600 dark:text-gray-300 dark:hover:bg-dark-700"
                          :disabled="Boolean(proxyBusyMap[proxy.id])"
                          @click="handleProbeProxy(proxy)"
                        >
                          探测
                        </button>
                        <button
                          v-if="getProxyBoundSlotIds(proxy, slots).some((b) => b.canUnbind)"
                          type="button"
                          class="rounded border border-gray-200 px-2 py-1 text-[11px] text-gray-600 hover:bg-gray-50 disabled:opacity-50 dark:border-dark-600 dark:text-gray-300 dark:hover:bg-dark-700"
                          :disabled="Boolean(proxyBusyMap[proxy.id])"
                          @click="handleUnbindProxy(proxy)"
                        >
                          解绑
                        </button>
                        <button
                          type="button"
                          class="rounded border border-red-200 px-2 py-1 text-[11px] text-red-600 hover:bg-red-50 disabled:opacity-50 dark:border-red-800/60 dark:text-red-400 dark:hover:bg-red-900/20"
                          :disabled="Boolean(proxyBusyMap[proxy.id])"
                          @click="handleDeleteProxy(proxy)"
                        >
                          删除
                        </button>
                      </div>
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </details>

        <!-- Collapsible Section: Sub-Pool Routing Policy & Sticky Reset -->
        <details class="rounded-xl border border-gray-200 bg-white dark:border-dark-700 dark:bg-dark-900">
          <summary class="flex cursor-pointer select-none items-center justify-between gap-2 px-4 py-3 text-sm font-semibold text-gray-800 hover:bg-gray-50 dark:text-gray-100 dark:hover:bg-dark-800">
            <span>子池调度策略与粘性清理</span>
            <span class="text-xs font-normal text-gray-400">Claude / Codex / Gemini</span>
          </summary>

          <div class="grid grid-cols-1 gap-3 border-t border-gray-200 px-4 py-3 sm:grid-cols-3 dark:border-dark-700">
            <div
              v-for="plat in (['anthropic', 'openai', 'gemini'] as const)"
              :key="plat"
              class="flex flex-col justify-between gap-2.5 rounded-lg border border-gray-200 bg-gray-50/70 p-3 dark:border-dark-600 dark:bg-dark-800/60"
            >
              <div>
                <div class="flex items-center justify-between">
                  <span class="text-xs font-semibold text-gray-900 dark:text-white">
                    {{ formatPlatformDisplayName(plat) }} 子池
                  </span>
                  <span class="text-[11px] text-gray-500">
                    槽位 {{ slotsByPlatformCount(plat) }}
                  </span>
                </div>
                <p class="mt-1 text-[11px] text-gray-500 dark:text-gray-400">
                  清空该子池的会话/机器粘性绑定，使新请求按当前健康槽位重新路由。
                </p>
              </div>
              <button
                type="button"
                class="btn btn-secondary h-7 px-2.5 text-xs"
                :disabled="resettingStickyPlatform === plat"
                @click="handleResetSticky(plat)"
              >
                {{ resettingStickyPlatform === plat ? '清理中...' : '清空粘性绑定' }}
              </button>
            </div>
          </div>
        </details>
      </div>
    </div>

    <template #footer>
      <div class="flex justify-end">
        <button type="button" class="btn btn-secondary" :disabled="busyGlobal" @click="handleClose">
          {{ t('common.close') }}
        </button>
      </div>
    </template>
  </BaseDialog>

  <!-- Sub-Modal: Slot Diagnose & Test Chat -->
  <BaseDialog
    :show="Boolean(diagnoseSlotTarget)"
    :title="diagnoseSlotTarget ? `连通检测 · ${getSlotDisplayName(diagnoseSlotTarget)}` : '连通检测'"
    width="wide"
    :z-index="60"
    @close="diagnoseSlotTarget = null"
  >
    <div v-if="diagnoseSlotTarget" class="space-y-4 text-xs">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-gray-500 dark:text-gray-400">
          平台：{{ formatPlatformDisplayName(diagnoseSlotTarget.platform) }} · ID：{{ getSlotId(diagnoseSlotTarget) }}
        </span>
        <div class="flex items-center gap-2">
          <button
            type="button"
            class="btn btn-secondary h-7 px-2.5 text-xs"
            :disabled="diagnoseLoading"
            @click="runSlotDiagnose(diagnoseSlotTarget)"
          >
            {{ diagnoseLoading ? '检测中...' : '重新诊断' }}
          </button>
          <button
            type="button"
            class="btn btn-primary h-7 px-2.5 text-xs"
            :disabled="testChatLoading"
            @click="runSlotTestChat(diagnoseSlotTarget)"
          >
            {{ testChatLoading ? '对话测试中...' : '发送测试对话' }}
          </button>
        </div>
      </div>

      <div v-if="diagnoseLoading" class="py-6 text-center text-gray-400">正在诊断槽位状态...</div>
      <div v-else-if="diagnoseResult" class="space-y-2 rounded-lg border border-gray-200 bg-gray-50 p-3 dark:border-dark-600 dark:bg-dark-800">
        <div class="flex items-center gap-2 font-semibold">
          <span
            class="inline-flex rounded-full px-2 py-0.5 text-[11px]"
            :class="diagnoseResult.ok !== false && diagnoseResult.healthy !== false
              ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300'
              : 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'"
          >
            {{ diagnoseResult.ok !== false && diagnoseResult.healthy !== false ? '诊断通过' : '发现异常' }}
          </span>
          <span class="text-gray-700 dark:text-gray-200">
            {{ sanitizeHealthText(diagnoseResult.summary || diagnoseResult.message || diagnoseResult.error) || '已完成检查' }}
          </span>
        </div>
        <ul v-if="diagnoseResult.checks?.length" class="space-y-1 pt-1">
          <li
            v-for="(chk, idx) in diagnoseResult.checks"
            :key="idx"
            class="flex items-center justify-between gap-2 rounded bg-white px-2.5 py-1.5 dark:bg-dark-900"
          >
            <span class="font-medium text-gray-800 dark:text-gray-200">{{ sanitizeHealthText(chk.label || chk.name || chk.key) }}</span>
            <span :class="chk.ok ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'">
              {{ sanitizeHealthText(chk.message || chk.detail || chk.error || (chk.ok ? '正常' : '异常')) }}
            </span>
          </li>
        </ul>
      </div>

      <div v-if="testChatResult" class="space-y-1.5 rounded-lg border border-blue-200 bg-blue-50/70 p-3 dark:border-blue-800/60 dark:bg-blue-950/30">
        <div class="font-semibold text-blue-800 dark:text-blue-200">
          测试对话结果 · {{ testChatResult.ok !== false && !testChatResult.error ? '成功' : '失败' }}
          <span v-if="testChatResult.latency_ms || testChatResult.duration_ms" class="ml-1 font-mono font-normal">
            ({{ testChatResult.latency_ms || testChatResult.duration_ms }}ms)
          </span>
        </div>
        <p class="whitespace-pre-wrap break-words text-gray-700 dark:text-gray-200">
          {{ sanitizeHealthText(testChatResult.reply || testChatResult.response || testChatResult.text || testChatResult.content || testChatResult.error || testChatResult.message || '无返回文本') }}
        </p>
      </div>
    </div>
    <template #footer>
      <div class="flex justify-end">
        <button type="button" class="btn btn-secondary" @click="diagnoseSlotTarget = null">
          {{ t('common.close') }}
        </button>
      </div>
    </template>
  </BaseDialog>

  <!-- Sub-Modal: Switch Proxy (Pool / Custom) -->
  <BaseDialog
    :show="Boolean(rebindSlotTarget)"
    :title="rebindSlotTarget ? `切换出口代理 · ${getSlotDisplayName(rebindSlotTarget)}` : '切换出口代理'"
    width="normal"
    :z-index="60"
    @close="rebindSlotTarget = null"
  >
    <div v-if="rebindSlotTarget" class="space-y-3 text-xs">
      <p class="text-gray-500 dark:text-gray-400">
        当前代理：{{ resolveProxyLabel(rebindSlotTarget) }}
      </p>
      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          class="rounded-lg border px-3 py-2 text-left transition-colors"
          :class="rebindMode === 'pool'
            ? 'border-primary-500 bg-primary-50/70 text-primary-900 dark:bg-primary-900/30 dark:text-primary-200'
            : 'border-gray-200 text-gray-600 dark:border-dark-600 dark:text-gray-300'"
          @click="rebindMode = 'pool'"
        >
          <div class="font-semibold">默认代理池</div>
          <div class="text-[11px] opacity-80">自动或指定池内代理</div>
        </button>
        <button
          type="button"
          class="rounded-lg border px-3 py-2 text-left transition-colors"
          :class="rebindMode === 'custom'
            ? 'border-primary-500 bg-primary-50/70 text-primary-900 dark:bg-primary-900/30 dark:text-primary-200'
            : 'border-gray-200 text-gray-600 dark:border-dark-600 dark:text-gray-300'"
          @click="rebindMode = 'custom'"
        >
          <div class="font-semibold">自定义代理</div>
          <div class="text-[11px] opacity-80">检测连通后自动切换</div>
        </button>
      </div>
      <div v-if="rebindMode === 'pool'" class="space-y-1.5">
        <label class="block font-medium text-gray-700 dark:text-gray-200">选择目标代理（留空自动挑选）</label>
        <select v-model="selectedRebindProxyId" class="input text-xs">
          <option value="">自动使用默认代理池</option>
          <option
            v-for="p in proxies"
            :key="p.id"
            :value="p.id"
          >
            {{ p.label || p.name || p.id }} ({{ p.exit_ip || p.host || '未探测' }})
          </option>
        </select>
      </div>
      <div v-else class="space-y-1.5">
        <label class="block font-medium text-gray-700 dark:text-gray-200">自定义代理地址</label>
        <input
          v-model.trim="rebindCustomProxyUrl"
          type="text"
          class="input font-mono text-xs"
          placeholder="socks5://user:pass@host:port 或 host:port:user:pass"
        />
      </div>
    </div>
    <template #footer>
      <div class="flex items-center justify-between gap-2 w-full">
        <button
          v-if="rebindSlotTarget?.proxy_id && normalizeSlotPlatform(rebindSlotTarget) !== 'gemini'"
          type="button"
          class="btn btn-secondary text-xs"
          :disabled="rebindSaving"
          @click="submitUnbindCurrentSlot"
        >
          解绑当前代理
        </button>
        <div class="ml-auto flex gap-2">
          <button type="button" class="btn btn-secondary" :disabled="rebindSaving" @click="rebindSlotTarget = null">
            取消
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="rebindSaving || (rebindMode === 'custom' && !rebindCustomProxyUrl.trim())"
            @click="submitRebindProxy"
          >
            {{ rebindSaving ? '切换中...' : rebindMode === 'custom' ? '检测并切换' : '确认切换' }}
          </button>
        </div>
      </div>
    </template>
  </BaseDialog>

  <!-- Sub-Modal: Admin Pre-Provision Empty Slots -->
  <BaseDialog
    :show="createModalOpen"
    :title="`分配空槽 · ${teamName || `#${teamId}`}`"
    width="wide"
    :z-index="60"
    :close-on-click-outside="false"
    @close="createModalOpen = false"
  >
    <div class="space-y-4 text-xs">
      <!-- Real-time Seat Availability Strip -->
      <div v-if="capabilities" class="flex flex-wrap gap-2 rounded-lg border border-gray-200 bg-gray-50 p-2.5 dark:border-dark-600 dark:bg-dark-800">
        <span class="inline-flex items-center gap-1.5">
          <strong class="text-gray-700 dark:text-gray-200">Claude 增强席位:</strong>
          <span :class="claudeSeatInfo.canAllocate ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'">
            {{ claudeSeatInfo.text }}
          </span>
          <span v-if="claudeSeatInfo.detail" class="text-gray-500">({{ claudeSeatInfo.detail }})</span>
        </span>
        <span v-if="capabilities.gemini_crag?.configured" class="inline-flex items-center gap-1.5">
          <strong class="text-gray-700 dark:text-gray-200">Gemini 席位:</strong>
          <span :class="geminiSeatInfo.canAllocate ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'">
            {{ geminiSeatInfo.text }}
          </span>
          <span v-if="geminiSeatInfo.detail" class="text-gray-500">({{ geminiSeatInfo.detail }})</span>
        </span>
      </div>

      <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div class="space-y-1">
          <label class="block font-medium text-gray-700 dark:text-gray-200">平台</label>
          <select v-model="createDraft.platform" class="input text-xs" @change="onAdminCreatePlatformChange">
            <option value="anthropic">Claude (Anthropic)</option>
            <option value="openai">Codex (OpenAI)</option>
            <option v-if="adminGeminiReady" value="gemini">Gemini (Google)</option>
          </select>
        </div>

        <div class="space-y-1">
          <label class="block font-medium text-gray-700 dark:text-gray-200">
            预建数量 (1–{{ createDraft.proxyMode === 'local' ? 20 : 5 }})
          </label>
          <input
            v-model.number="createDraft.count"
            type="number"
            min="1"
            :max="createDraft.proxyMode === 'local' ? 20 : 5"
            step="1"
            class="input text-xs"
          />
        </div>

        <div v-if="createDraft.platform === 'anthropic'" class="space-y-1">
          <label class="block font-medium text-gray-700 dark:text-gray-200">运行模式</label>
          <select v-model="createDraft.dataplane" class="input text-xs">
            <option value="wrap">标准模式（默认）</option>
            <option value="crag" :disabled="!claudeSeatInfo.canAllocate">
              增强模式（{{ claudeSeatInfo.text }}）
            </option>
          </select>
        </div>

        <div v-if="createDraft.platform !== 'gemini'" class="space-y-1">
          <label class="block font-medium text-gray-700 dark:text-gray-200">运行形态</label>
          <select v-model="createDraft.runtimeType" class="input text-xs">
            <option v-for="rt in adminCreateRuntimeOptions" :key="rt.value" :value="rt.value">
              {{ rt.label }}
            </option>
          </select>
        </div>

        <div class="space-y-1">
          <label class="block font-medium text-gray-700 dark:text-gray-200">名称前缀（可选）</label>
          <input v-model.trim="createDraft.namePrefix" type="text" class="input text-xs" placeholder="留空自动生成" />
        </div>

        <div class="space-y-1">
          <label class="block font-medium text-gray-700 dark:text-gray-200">出口代理</label>
          <select v-model="createDraft.proxyMode" class="input text-xs">
            <option value="local">本地代理占位（无限建槽，上号时选代理 · 推荐）</option>
            <option value="public">自动使用本机代理池</option>
            <option value="specific">指定已有代理</option>
            <option value="import">导入新代理</option>
          </select>
        </div>
      </div>

      <p
        v-if="createDraft.proxyMode === 'local'"
        class="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-[11px] text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/30 dark:text-blue-200"
      >
        本地代理占位不占用任何代理名额，可批量预建空槽；团队成员点「立即上号」时自行绑定自定义代理或选择系统代理池后再启动/实例化。
      </p>
      <div v-else-if="createDraft.proxyMode === 'specific'" class="space-y-1">
        <label class="block font-medium text-gray-700 dark:text-gray-200">选择代理</label>
        <select v-model="createDraft.proxyId" class="input text-xs">
          <option value="">请选择代理...</option>
          <option v-for="p in proxies" :key="p.id" :value="p.id">
            {{ p.label || p.name || p.id }} ({{ p.exit_ip || p.host || '未探测' }})
          </option>
        </select>
      </div>
      <div v-else-if="createDraft.proxyMode === 'import'" class="space-y-1">
        <label class="block font-medium text-gray-700 dark:text-gray-200">新代理地址</label>
        <input v-model.trim="createDraft.proxyUrl" type="text" class="input font-mono text-xs" placeholder="socks5://user:pass@host:port 或 host:port:user:pass" />
      </div>

      <details v-if="createDraft.platform !== 'gemini'" class="rounded-lg border border-gray-200 dark:border-dark-600">
        <summary class="cursor-pointer select-none px-3 py-2 font-medium text-gray-700 dark:text-gray-200">
          高级运行配置（默认：{{ adminCreateSummary }}）
        </summary>
        <div class="grid grid-cols-1 gap-3 border-t border-gray-200 p-3 sm:grid-cols-2 dark:border-dark-600">
          <div v-if="createDraft.runtimeType !== 'host'" class="space-y-1">
            <label class="block text-gray-600 dark:text-gray-300">内存</label>
            <select v-model="createDraft.memory" class="input text-xs">
              <option v-for="m in (capabilities?.memory_options || ['512m', '1g', '2g', '3g', '4g'])" :key="m" :value="m">
                {{ m.toUpperCase() }}
              </option>
            </select>
          </div>
          <div v-if="createDraft.runtimeType !== 'host'" class="space-y-1">
            <label class="block text-gray-600 dark:text-gray-300">系统镜像</label>
            <select v-model="createDraft.kernel" class="input text-xs">
              <option v-for="img in (capabilities?.create_options?.os_images || DEFAULT_OS_IMAGES)" :key="img.id" :value="img.id">
                {{ img.label }}
              </option>
            </select>
          </div>
          <div v-if="createDraft.runtimeType === 'kvm'" class="space-y-1">
            <label class="block text-gray-600 dark:text-gray-300">vCPU (1–4)</label>
            <input v-model.number="createDraft.vcpus" type="number" min="1" max="4" class="input text-xs" />
          </div>
          <div v-if="createDraft.runtimeType === 'kvm'" class="space-y-1">
            <label class="block text-gray-600 dark:text-gray-300">磁盘 GB (1–20)</label>
            <input v-model.number="createDraft.diskGb" type="number" min="1" max="20" class="input text-xs" />
          </div>
          <div v-if="createDraft.platform === 'anthropic'" class="space-y-1">
            <label class="block text-gray-600 dark:text-gray-300">模拟设备环境</label>
            <select v-model="createDraft.computerOs" class="input text-xs">
              <option v-for="opt in (capabilities?.create_options?.computer_os_options || DEFAULT_COMPUTER_OS_OPTIONS)" :key="opt.id" :value="opt.id">
                {{ opt.label }}
              </option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="block text-gray-600 dark:text-gray-300">区域偏好</label>
            <select v-model="createDraft.region" class="input text-xs">
              <option v-for="opt in (capabilities?.create_options?.region_options || DEFAULT_REGION_OPTIONS)" :key="opt.id" :value="opt.id">
                {{ opt.label }}
              </option>
            </select>
          </div>
          <div class="space-y-1">
            <label class="block text-gray-600 dark:text-gray-300">语言环境</label>
            <select v-model="createDraft.locale" class="input text-xs">
              <option v-for="opt in (capabilities?.create_options?.locale_options || DEFAULT_LOCALE_OPTIONS)" :key="opt.id" :value="opt.id">
                {{ opt.label }}
              </option>
            </select>
          </div>
          <label class="flex items-center gap-2 sm:col-span-2">
            <input
              v-model="createDraft.autoStart"
              type="checkbox"
              :disabled="createDraft.proxyMode === 'local'"
            />
            <span>
              {{ createDraft.proxyMode === 'local'
                ? '本地占位模式不立即启动（上号绑定代理后自动启动）'
                : '创建后立即启动（空槽默认关闭以节省内存，用户点「立即上号」时会自动拉起）' }}
            </span>
          </label>
        </div>
      </details>

      <div
        v-if="createDraft.platform === 'gemini'"
        class="rounded-lg border border-blue-200 bg-blue-50/70 px-3 py-2 text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/30 dark:text-blue-200"
        data-testid="admin-drawer-gemini-empty-slot-note"
      >
        预建 Gemini 空槽不消耗内存，也不提前扣减 CRAG 付费席位；团队完成 Refresh Token 导入或 Google OAuth 授权后会自动激活占席。
      </div>

      <p
        v-if="geminiCountExceedsAvailable"
        role="alert"
        class="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-2 text-amber-800 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200"
        data-testid="admin-drawer-gemini-count-warning"
      >
        当前仅剩 {{ geminiSeatInfo.available }} 个可分配席位，请调小预建数量
      </p>

      <p v-if="createError" role="alert" class="rounded-lg bg-red-50 px-3 py-2 text-red-700 dark:bg-red-900/20 dark:text-red-300">
        {{ createError }}
      </p>
    </div>
    <template #footer>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn btn-secondary" :disabled="createSaving" @click="createModalOpen = false">取消</button>
        <button
          type="button"
          class="btn btn-primary"
          :disabled="createSaving || !canSubmitAdminCreate"
          data-testid="admin-drawer-create-slot-submit"
          @click="submitAdminCreateSlots"
        >
          {{ createSaving ? '创建中...' : `确认创建 ${createDraft.count} 个空槽` }}
        </button>
      </div>
    </template>
  </BaseDialog>

  <!-- Sub-Modal: Claim Existing Unassigned Slot -->
  <BaseDialog
    :show="claimModalOpen"
    :title="`划拨已有槽位 · ${teamName || `#${teamId}`}`"
    width="normal"
    :z-index="60"
    @close="claimModalOpen = false"
  >
    <div class="space-y-3 text-xs">
      <div v-if="claimLoading" class="py-8 text-center text-gray-400">正在加载无主槽位...</div>
      <div v-else-if="unassignedSlots.length === 0" class="rounded-lg border border-dashed border-gray-300 p-6 text-center text-gray-400 dark:border-dark-600">
        暂无可划拨的无主槽位。在宿主面板新建未绑定用户的槽位后，可在此一键划拨给该团队。
      </div>
      <div v-else class="divide-y divide-gray-100 rounded-lg border border-gray-200 dark:divide-dark-700 dark:border-dark-700">
        <div
          v-for="item in unassignedSlots"
          :key="getSlotId(item)"
          class="flex items-center justify-between gap-3 px-3 py-2.5"
        >
          <div class="min-w-0">
            <p class="truncate font-mono font-medium text-gray-900 dark:text-white">{{ getSlotDisplayName(item) }}</p>
            <p class="text-[11px] text-gray-500">
              {{ formatPlatformDisplayName(normalizeSlotPlatform(item)) }} · {{ item.runtime_type || '默认' }} · {{ item.status || 'unknown' }}
            </p>
          </div>
          <button
            type="button"
            class="btn btn-primary h-7 px-2.5 text-xs shrink-0"
            :disabled="Boolean(claimingSlotId)"
            @click="submitClaimSlot(getSlotId(item))"
          >
            {{ claimingSlotId === getSlotId(item) ? '划拨中...' : '划拨给此团队' }}
          </button>
        </div>
      </div>
    </div>
    <template #footer>
      <div class="flex justify-end">
        <button type="button" class="btn btn-secondary" @click="claimModalOpen = false">关闭</button>
      </div>
    </template>
  </BaseDialog>

  <!-- Sub-Modal: Single-Slot Onboarding (Gemini OAuth / RT) or RT / Credential Import -->
  <BaseDialog
    :show="Boolean(importRTTarget)"
    :title="importRTTarget
      ? (isImportTargetGemini ? `账号授权上号 · ${getSlotDisplayName(importRTTarget)}` : `导入 RT / 凭证 · ${getSlotDisplayName(importRTTarget)}`)
      : '导入 RT / 凭证'"
    :width="isImportTargetGemini ? 'wide' : 'normal'"
    :z-index="60"
    @close="closeImportRTModal"
  >
    <div v-if="importRTTarget" class="space-y-3 text-xs" data-testid="admin-drawer-import-rt-modal">
      <p class="text-gray-500 dark:text-gray-400">
        平台：{{ formatPlatformDisplayName(normalizeSlotPlatform(importRTTarget)) }} · 槽位 ID：{{ getSlotId(importRTTarget) }}
      </p>

      <div
        v-if="isSlotLocalPlaceholder(importRTTarget)"
        class="space-y-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200"
        data-testid="admin-drawer-import-rt-placeholder-guard"
      >
        <p class="font-semibold">该槽位当前为本地占位，尚未绑定出口代理</p>
        <p class="text-[11px] leading-5 opacity-90">
          请先绑定自定义代理或选择系统默认代理池，再继续授权上号或导入凭证。
        </p>
        <button
          type="button"
          class="btn btn-primary h-8 px-3 text-xs"
          data-testid="admin-drawer-import-rt-bind-proxy-btn"
          @click="openRebindFromImportModal"
        >
          先绑定出口代理
        </button>
      </div>

      <template v-else>
      <div
        v-if="isImportTargetGemini"
        class="flex border-b border-gray-200 dark:border-dark-600"
        role="tablist"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="adminOnboardTab === 'oauth'"
          class="border-b-2 px-3 py-2 text-xs font-medium transition-colors"
          :class="adminOnboardTab === 'oauth'
            ? 'border-primary-500 text-primary-700 dark:text-primary-300'
            : 'border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'"
          data-testid="admin-drawer-onboard-tab-oauth"
          @click="adminOnboardTab = 'oauth'"
        >
          Google 授权
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="adminOnboardTab === 'rt'"
          class="border-b-2 px-3 py-2 text-xs font-medium transition-colors"
          :class="adminOnboardTab === 'rt'
            ? 'border-primary-500 text-primary-700 dark:text-primary-300'
            : 'border-transparent text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200'"
          data-testid="admin-drawer-onboard-tab-rt"
          @click="adminOnboardTab = 'rt'"
        >
          RT / 凭证导入
        </button>
      </div>

      <TeamPoolOAuthTerminal
        v-if="isImportTargetGemini && teamId && adminOnboardTab === 'oauth'"
        :key="getSlotId(importRTTarget)"
        :team-id="teamId"
        :vm-id="getSlotId(importRTTarget)"
        provider="gemini"
        @login-success="handleAdminTerminalLoginSuccess"
      />

      <template v-else>
        <div class="flex justify-end">
          <input
            ref="adminSingleRTFileRef"
            type="file"
            class="hidden"
            accept=".json,.txt,application/json,text/plain"
            @change="handleAdminSingleRTFile"
          />
          <button
            type="button"
            class="btn btn-secondary h-7 px-2.5 text-[11px]"
            :disabled="importingSingleRT"
            @click="adminSingleRTFileRef?.click()"
          >
            上传 JSON / TXT
          </button>
        </div>
        <textarea
          v-model.trim="importRTInput"
          rows="5"
          spellcheck="false"
          class="input w-full font-mono text-xs"
          :placeholder="importRTPlaceholder"
          :disabled="importingSingleRT"
        />
        <p v-if="importRTDetection" class="text-[11px]" :class="importRTDetection.warning ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'">
          识别类型：{{ importRTDetection.label }}
          <template v-if="importRTDetection.warning"> — {{ importRTDetection.warning }}</template>
        </p>
        <p v-if="importRTError" role="alert" class="rounded-lg bg-red-50 px-3 py-2 text-red-700 dark:bg-red-900/20 dark:text-red-300">
          {{ importRTError }}
        </p>
      </template>
      </template>
    </div>
    <template #footer>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn btn-secondary" :disabled="importingSingleRT" @click="closeImportRTModal">
          {{ isSlotLocalPlaceholder(importRTTarget) || (isImportTargetGemini && adminOnboardTab === 'oauth') ? '关闭' : '取消' }}
        </button>
        <button
          v-if="!isSlotLocalPlaceholder(importRTTarget) && !(isImportTargetGemini && adminOnboardTab === 'oauth')"
          type="button"
          class="btn btn-primary"
          :disabled="importingSingleRT || !importRTInput.trim() || Boolean(importRTDetection?.warning)"
          data-testid="admin-drawer-import-rt-submit"
          @click="submitAdminImportRT"
        >
          {{ importingSingleRT ? '导入中...' : '确认导入' }}
        </button>
      </div>
    </template>
  </BaseDialog>

  <!-- Sub-Modal: Batch RT Import (Admin) -->
  <TeamPoolBatchRTModal
    v-if="teamId"
    :show="batchRTModalOpen"
    :team-id="teamId"
    :slots="slots"
    :initial-platform="platformFilter === 'openai' ? 'openai' : platformFilter === 'gemini' ? 'gemini' : 'anthropic'"
    :gemini-ready="adminGeminiReady"
    mode="admin"
    :z-index="60"
    @close="batchRTModalOpen = false"
    @imported="handleAdminBatchRTImported"
  />

  <!-- Confirm Delete Slot -->
  <ConfirmDialog
    :show="Boolean(deleteSlotTarget)"
    title="删除槽位"
    :message="deleteSlotTarget ? `确定删除槽位「${getSlotDisplayName(deleteSlotTarget)}」吗？该操作不可恢复。` : ''"
    confirm-text="删除"
    cancel-text="取消"
    :danger="true"
    @confirm="confirmDeleteSlot"
    @cancel="deleteSlotTarget = null"
  />
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseDialog from '@/components/common/BaseDialog.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import Icon from '@/components/icons/Icon.vue'
import TeamPoolBatchRTModal from '@/components/team/TeamPoolBatchRTModal.vue'
import TeamPoolOAuthTerminal from '@/components/team/TeamPoolOAuthTerminal.vue'
import TeamPoolSlotCard from '@/components/team/TeamPoolSlotCard.vue'
import { detectSingleCredentialKind } from '@/components/team/teamPoolRTUtils'
import { useAppStore } from '@/stores/app'
import { extractApiErrorMessage } from '@/utils/apiError'
import type {
  CreateTeamPoolSlotRequest,
  TeamPoolCapabilities,
  TeamPoolDataplane,
  TeamPoolDiagnoseResult,
  TeamPoolPlatformId,
  TeamPoolProxy,
  TeamPoolRuntimeType,
  TeamPoolSlot,
  TeamPoolTestChatResult
} from '@/api/teamPool'
import {
  DEFAULT_COMPUTER_OS_OPTIONS,
  DEFAULT_LOCALE_OPTIONS,
  DEFAULT_OS_IMAGES,
  DEFAULT_REGION_OPTIONS,
  formatAdvancedSummary,
  formatClaudeSeatBadge,
  formatGeminiSeatBadge,
  formatRuntimeLabel,
  isSlotLocalPlaceholder,
  isSlotPendingOnboarding,
  resolveCreateFormDefaults
} from '@/components/team/teamPoolOnboardingUtils'
import {
  getProxyBoundSlotIds,
  getProxyPlatformUsage,
  getSlotDisplayName,
  getSlotId,
  isProxyHealthyForBind,
  normalizeSlotPlatform
} from '@/components/team/teamPoolProxyUtils'
import {
  adminClaimTeamPoolSlot,
  adminCreateTeamPoolSlot,
  adminDeleteTeamProxy,
  adminDeleteTeamSlot,
  adminDiagnoseTeamSlot,
  adminGetTeamPoolCapabilities,
  adminImportTeamProxies,
  adminImportTeamSlotCredential,
  adminListTeamProxies,
  adminListTeamSlots,
  adminListUnassignedTeamPoolSlots,
  adminProbeTeamProxy,
  adminProbeTeamSlot,
  adminRecoverTeamSlot,
  adminRefreshTeamSlot,
  adminResetTeamPoolSticky,
  adminSetTeamSlotSchedulable,
  adminStartTeamSlot,
  adminStopTeamSlot,
  adminSwitchTeamPoolSlotProxy,
  adminSwitchTeamSlotKernel,
  adminTestChatTeamSlot,
  adminUnbindTeamProxy,
  probeChannel
} from '@/api/admin/channelHealth'
import { formatPlatformDisplayName, sanitizeHealthText } from './channelHealthUtils'

const props = withDefaults(
  defineProps<{
    show: boolean
    teamId: number | null
    teamName?: string
    channelId?: number | null
  }>(),
  {
    teamName: '',
    channelId: null
  }
)

const emit = defineEmits<{
  close: []
  updated: []
}>()

const { t } = useI18n()
const appStore = useAppStore()

const loading = ref(false)
const probingAll = ref(false)
const loadError = ref('')
const slots = ref<TeamPoolSlot[]>([])
const proxies = ref<TeamPoolProxy[]>([])
const capabilities = ref<TeamPoolCapabilities | null>(null)
const platformFilter = ref<'all' | TeamPoolPlatformId>('all')

const slotBusyMap = reactive<Record<string, Record<string, boolean>>>({})
const proxyBusyMap = reactive<Record<string, boolean>>({})

const showImportProxies = ref(false)
const importProxyText = ref('')
const importingProxies = ref(false)
const resettingStickyPlatform = ref<string | null>(null)

// Sub-modals
const diagnoseSlotTarget = ref<TeamPoolSlot | null>(null)
const diagnoseLoading = ref(false)
const diagnoseResult = ref<TeamPoolDiagnoseResult | null>(null)
const testChatLoading = ref(false)
const testChatResult = ref<TeamPoolTestChatResult | null>(null)

const rebindSlotTarget = ref<TeamPoolSlot | null>(null)
const rebindMode = ref<'pool' | 'custom'>('pool')
const selectedRebindProxyId = ref('')
const rebindCustomProxyUrl = ref('')
const rebindSaving = ref(false)

const createModalOpen = ref(false)
const createSaving = ref(false)
const createError = ref('')
const createDraft = reactive<{
  platform: TeamPoolPlatformId
  dataplane: TeamPoolDataplane
  runtimeType: TeamPoolRuntimeType
  count: number
  namePrefix: string
  proxyMode: 'local' | 'public' | 'specific' | 'import'
  proxyId: string
  proxyUrl: string
  memory: string
  vcpus: number
  diskGb: number
  kernel: string
  computerOs: string
  region: string
  locale: string
  autoStart: boolean
}>({
  platform: 'anthropic',
  dataplane: 'wrap',
  runtimeType: 'kvm',
  count: 1,
  namePrefix: '',
  proxyMode: 'local',
  proxyId: '',
  proxyUrl: '',
  memory: '512m',
  vcpus: 2,
  diskGb: 1,
  kernel: 'ubuntu-24.04',
  computerOs: 'macos',
  region: 'auto',
  locale: 'en_US.UTF-8',
  autoStart: false
})

const claimModalOpen = ref(false)
const claimLoading = ref(false)
const claimingSlotId = ref('')
const unassignedSlots = ref<TeamPoolSlot[]>([])

const deleteSlotTarget = ref<TeamPoolSlot | null>(null)
const batchRTModalOpen = ref(false)
const importRTTarget = ref<TeamPoolSlot | null>(null)
const adminOnboardTab = ref<'oauth' | 'rt'>('oauth')
const importRTInput = ref('')
const importRTError = ref('')
const importingSingleRT = ref(false)
const adminSingleRTFileRef = ref<HTMLInputElement | null>(null)

const isImportTargetGemini = computed(() =>
  Boolean(importRTTarget.value && normalizeSlotPlatform(importRTTarget.value) === 'gemini')
)

const importRTDetection = computed(() =>
  importRTTarget.value
    ? detectSingleCredentialKind(normalizeSlotPlatform(importRTTarget.value), importRTInput.value)
    : null
)

const importRTPlaceholder = computed(() => {
  const p = importRTTarget.value ? normalizeSlotPlatform(importRTTarget.value) : 'openai'
  if (p === 'openai') return 'rt_xxxx 或 email----rt_xxxx 或 auth.json'
  if (p === 'gemini') return '1//... 或 email----1//... 或账号 JSON'
  return 'OAuth JSON（含 access_token + refresh_token）/ sk-ant-sid01-... / sk-ant-oat01-...'
})

const subModalOpen = computed(() =>
  Boolean(
    diagnoseSlotTarget.value ||
      rebindSlotTarget.value ||
      deleteSlotTarget.value ||
      createModalOpen.value ||
      claimModalOpen.value ||
      batchRTModalOpen.value ||
      importRTTarget.value
  )
)
const busyGlobal = computed(() => loading.value || probingAll.value || rebindSaving.value || createSaving.value || importingSingleRT.value)

const claudeSeatInfo = computed(() => formatClaudeSeatBadge(capabilities.value?.crag ?? null))
const adminGeminiReady = computed(() =>
  Boolean(capabilities.value?.platforms?.some((p) => p.id === 'gemini' && p.ready))
)
const geminiSeatInfo = computed(() =>
  formatGeminiSeatBadge(adminGeminiReady.value, capabilities.value?.gemini_crag ?? null)
)

const adminCreateRuntimeOptions = computed(() => {
  const plat = capabilities.value?.platforms?.find((p) => p.id === createDraft.platform)
  const list = plat?.runtimes?.length
    ? plat.runtimes
    : createDraft.platform === 'openai'
      ? ['host', 'docker']
      : ['docker', 'kvm']
  return list.map((rt) => ({ value: rt as TeamPoolRuntimeType, label: formatRuntimeLabel(rt) }))
})

const adminCreateSummary = computed(() =>
  formatAdvancedSummary({
    platform: createDraft.platform,
    dataplane: createDraft.dataplane,
    runtimeType: createDraft.runtimeType,
    memory: createDraft.memory,
    vcpus: createDraft.vcpus,
    diskGb: createDraft.diskGb,
    kernel: createDraft.kernel,
    computerOs: createDraft.computerOs,
    region: createDraft.region,
    locale: createDraft.locale,
    autoStart: createDraft.autoStart
  })
)

const geminiCountExceedsAvailable = computed(() =>
  createDraft.platform === 'gemini' &&
  (capabilities.value?.gemini_crag?.slot_limit ?? 0) > 0 &&
  createDraft.count > geminiSeatInfo.value.available
)

const canSubmitAdminCreate = computed(() => {
  if (createDraft.platform === 'gemini' && !geminiSeatInfo.value.canAllocate) return false
  if (geminiCountExceedsAvailable.value) return false
  if (createDraft.platform === 'anthropic' && createDraft.dataplane === 'crag' && !claudeSeatInfo.value.canAllocate) return false
  if (createDraft.proxyMode === 'specific' && !createDraft.proxyId) return false
  if (createDraft.proxyMode === 'import' && !createDraft.proxyUrl.trim()) return false
  return true
})

function isSlotRunningAndSchedulable(slot: TeamPoolSlot): boolean {
  const s = String(slot.status || slot.state || slot.phase || '').toLowerCase()
  const running = s === 'running' || s === 'active' || s === 'online' || s === 'ready'
  return (
    running &&
    slot.schedulable !== false &&
    !slot.circuit_open &&
    !slot.cooldown_until &&
    slot.health_state !== 'cooling' &&
    slot.health_state !== 'degraded' &&
    slot.health_state !== 'circuit_open' &&
    slot.health_state !== 'offline'
  )
}

function slotNeedsRecover(slot: TeamPoolSlot): boolean {
  const s = String(slot.status || slot.state || '').toLowerCase()
  return Boolean(
    slot.circuit_open ||
      slot.cooldown_until ||
      slot.unschedulable_reason ||
      s === 'error' ||
      s === 'failed' ||
      slot.health_state === 'cooling' ||
      slot.health_state === 'circuit_open' ||
      slot.health_state === 'degraded'
  )
}

function canSwitchKernel(slot: TeamPoolSlot): boolean {
  const p = normalizeSlotPlatform(slot)
  return p === 'anthropic'
}

const platformTabs = computed(() => [
  { value: 'all' as const, label: '全部', count: slots.value.length },
  { value: 'anthropic' as const, label: 'Claude', count: slotsByPlatformCount('anthropic') },
  { value: 'openai' as const, label: 'Codex', count: slotsByPlatformCount('openai') },
  { value: 'gemini' as const, label: 'Gemini', count: slotsByPlatformCount('gemini') }
])

function slotsByPlatformCount(platform: TeamPoolPlatformId): number {
  return slots.value.filter((s) => normalizeSlotPlatform(s) === platform).length
}

const filteredSlots = computed(() => {
  if (platformFilter.value === 'all') return slots.value
  return slots.value.filter((s) => normalizeSlotPlatform(s) === platformFilter.value)
})

const pendingSlots = computed(() => filteredSlots.value.filter(isSlotPendingOnboarding))
const onboardedSlots = computed(() => filteredSlots.value.filter((s) => !isSlotPendingOnboarding(s)))
const healthySlots = computed(() => onboardedSlots.value.filter(isSlotRunningAndSchedulable))
const abnormalSlots = computed(() => onboardedSlots.value.filter((s) => !isSlotRunningAndSchedulable(s)))

const onlineSlotsCount = computed(() =>
  slots.value.filter((s) => {
    const st = String(s.status || s.state || s.phase || '').toLowerCase()
    return st === 'running' || st === 'active' || st === 'online' || st === 'ready'
  }).length
)

const healthyProxiesCount = computed(() => proxies.value.filter(isProxyHealthyForBind).length)
const todayRequestsTotal = computed(() =>
  slots.value.reduce((acc, s) => acc + (typeof s.today_requests === 'number' ? s.today_requests : 0), 0)
)
const todayCostTotal = computed(() =>
  slots.value.reduce((acc, s) => acc + (typeof s.today_cost === 'number' ? s.today_cost : 0), 0)
)

const proxyById = computed(() => {
  const m = new Map<string, TeamPoolProxy>()
  for (const p of proxies.value) m.set(p.id, p)
  return m
})

function resolveProxyLabel(slot: TeamPoolSlot): string {
  if (isSlotLocalPlaceholder(slot)) return '本地占位（待绑代理）'
  if (slot.proxy_label) return String(slot.proxy_label)
  if (slot.proxy_id) {
    const found = proxyById.value.get(String(slot.proxy_id))
    if (found) return found.label || found.name || found.exit_ip || found.id
    return String(slot.proxy_id)
  }
  return '未绑定代理'
}

function setSlotBusy(vmId: string, actionKey: string, val: boolean) {
  if (!slotBusyMap[vmId]) slotBusyMap[vmId] = {}
  slotBusyMap[vmId][actionKey] = val
}

async function loadAll() {
  if (!props.teamId) return
  loading.value = true
  loadError.value = ''
  try {
    const [slotList, proxyList, capRes] = await Promise.all([
      adminListTeamSlots(props.teamId),
      adminListTeamProxies(props.teamId),
      adminGetTeamPoolCapabilities(props.teamId).catch(() => null)
    ])
    slots.value = slotList
    proxies.value = proxyList
    if (capRes) capabilities.value = capRes
  } catch (err: unknown) {
    loadError.value = sanitizeHealthText(
      extractApiErrorMessage(err, '加载团队专属号池数据失败，请确认号池服务可达')
    )
  } finally {
    loading.value = false
  }
}

watch(
  () => [props.show, props.teamId] as const,
  ([isOpen, tid]) => {
    if (isOpen && tid) {
      platformFilter.value = 'all'
      showImportProxies.value = false
      void loadAll()
    }
  },
  { immediate: true }
)

async function handleProbeAllSlots() {
  if (!props.teamId || probingAll.value) return
  probingAll.value = true
  try {
    if (props.channelId) {
      await probeChannel(props.channelId, { include_e2e: false, platform: platformFilter.value })
    } else {
      await Promise.allSettled(
        filteredSlots.value.map((s) => adminProbeTeamSlot(props.teamId!, getSlotId(s)))
      )
    }
    appStore.showSuccess('已完成一键探活并刷新状态')
    await loadAll()
    emit('updated')
  } catch (err: unknown) {
    appStore.showError(sanitizeHealthText(extractApiErrorMessage(err, '一键探活失败')))
  } finally {
    probingAll.value = false
  }
}

async function handleSlotAction(action: string, slot: TeamPoolSlot) {
  if (!props.teamId) return
  const vmId = getSlotId(slot)
  if (!vmId) return

  if (action === 'desktop') {
    appStore.showSuccess('桌面连接请在团队工作台内操作')
    return
  }

  if (action === 'resume') {
    importRTTarget.value = slot
    importRTInput.value = ''
    importRTError.value = ''
    adminOnboardTab.value = normalizeSlotPlatform(slot) === 'gemini' ? 'oauth' : 'rt'
    return
  }

  if (action === 'diagnose') {
    diagnoseSlotTarget.value = slot
    diagnoseResult.value = null
    testChatResult.value = null
    void runSlotDiagnose(slot)
    return
  }

  if (action === 'rebind') {
    rebindSlotTarget.value = slot
    rebindMode.value = isSlotLocalPlaceholder(slot) ? 'custom' : 'pool'
    selectedRebindProxyId.value = String(slot.proxy_id || '')
    rebindCustomProxyUrl.value = ''
    return
  }

  if (action === 'delete') {
    deleteSlotTarget.value = slot
    return
  }

  const busyKey =
    action === 'toggle-schedulable'
      ? 'schedulable'
      : action === 'start' || action === 'stop'
        ? 'power'
        : action

  setSlotBusy(vmId, busyKey, true)
  try {
    if (action === 'toggle-schedulable') {
      const next = slot.schedulable === false
      await adminSetTeamSlotSchedulable(props.teamId, vmId, next)
      appStore.showSuccess(next ? '已恢复槽位调度' : '已暂停槽位调度')
    } else if (action === 'start') {
      await adminStartTeamSlot(props.teamId, vmId)
      appStore.showSuccess('已启动槽位')
    } else if (action === 'stop') {
      await adminStopTeamSlot(props.teamId, vmId)
      appStore.showSuccess('已停止槽位')
    } else if (action === 'probe') {
      await adminProbeTeamSlot(props.teamId, vmId)
      appStore.showSuccess('探测完成')
    } else if (action === 'refresh') {
      await adminRefreshTeamSlot(props.teamId, vmId)
      appStore.showSuccess('凭证与配额已刷新')
    } else if (action === 'recover') {
      await adminRecoverTeamSlot(props.teamId, vmId, { action: 'all' })
      appStore.showSuccess('已执行一键自愈')
    } else if (action === 'kernel') {
      const cur = String(slot.resolved_dataplane || slot.dataplane || slot.kernel || '').toLowerCase()
      const nextMode = cur.includes('crag') ? 'wrap' : 'crag'
      await adminSwitchTeamSlotKernel(props.teamId, vmId, nextMode)
      appStore.showSuccess(`已切换为${nextMode === 'crag' ? '增强' : '标准'}模式`)
    }
    await loadAll()
    emit('updated')
  } catch (err: unknown) {
    appStore.showError(sanitizeHealthText(extractApiErrorMessage(err, '槽位操作失败')))
  } finally {
    setSlotBusy(vmId, busyKey, false)
  }
}

async function runSlotDiagnose(slot: TeamPoolSlot) {
  if (!props.teamId) return
  diagnoseLoading.value = true
  try {
    diagnoseResult.value = await adminDiagnoseTeamSlot(props.teamId, getSlotId(slot))
  } catch (err: unknown) {
    diagnoseResult.value = {
      ok: false,
      error: sanitizeHealthText(extractApiErrorMessage(err, '诊断请求失败'))
    }
  } finally {
    diagnoseLoading.value = false
  }
}

async function runSlotTestChat(slot: TeamPoolSlot) {
  if (!props.teamId || testChatLoading.value) return
  testChatLoading.value = true
  try {
    testChatResult.value = await adminTestChatTeamSlot(props.teamId, getSlotId(slot), {
      prompt: 'Reply with OK'
    })
  } catch (err: unknown) {
    testChatResult.value = {
      ok: false,
      error: sanitizeHealthText(extractApiErrorMessage(err, '测试对话失败'))
    }
  } finally {
    testChatLoading.value = false
  }
}

function onAdminCreatePlatformChange() {
  const defs = resolveCreateFormDefaults(createDraft.platform, capabilities.value)
  createDraft.runtimeType = defs.runtimeType
  createDraft.memory = defs.memory
  createDraft.vcpus = defs.vcpus
  createDraft.diskGb = defs.diskGb
  createDraft.kernel = defs.kernel
  createDraft.computerOs = defs.computerOs
  createDraft.region = defs.region
  createDraft.locale = defs.locale
  createDraft.autoStart = false
  if (createDraft.platform !== 'anthropic') {
    createDraft.dataplane = 'wrap'
  }
}

function openCreateSlotModal() {
  createError.value = ''
  createDraft.platform = platformFilter.value === 'all' ? 'anthropic' : platformFilter.value
  createDraft.count = 1
  createDraft.namePrefix = ''
  createDraft.proxyMode = 'local'
  createDraft.proxyId = ''
  createDraft.proxyUrl = ''
  onAdminCreatePlatformChange()
  createModalOpen.value = true
}

function openRebindFromImportModal() {
  if (!importRTTarget.value) return
  const target = importRTTarget.value
  importRTTarget.value = null
  rebindSlotTarget.value = target
  rebindMode.value = 'custom'
  selectedRebindProxyId.value = ''
  rebindCustomProxyUrl.value = ''
}

async function submitAdminCreateSlots() {
  if (!props.teamId || createSaving.value || !canSubmitAdminCreate.value) return
  const maxCount = createDraft.proxyMode === 'local' ? 20 : 5
  const count = Math.max(1, Math.min(maxCount, Math.round(Number(createDraft.count) || 1)))
  createSaving.value = true
  createError.value = ''
  let okCount = 0
  try {
    for (let i = 1; i <= count; i++) {
      const payload: CreateTeamPoolSlotRequest = {
        platform: createDraft.platform,
        proxy_mode:
          createDraft.proxyMode === 'local'
            ? 'local'
            : createDraft.proxyMode === 'import'
              ? 'import'
              : 'pool'
      }
      if (createDraft.namePrefix) {
        payload.name = count > 1 ? `${createDraft.namePrefix}-${i}` : createDraft.namePrefix
      }
      if (createDraft.proxyMode === 'public') {
        payload.prefer_public_proxy = true
      } else if (createDraft.proxyMode === 'specific') {
        payload.proxy_id = createDraft.proxyId
      } else if (createDraft.proxyMode === 'import') {
        payload.proxy_url = createDraft.proxyUrl.trim()
      }
      if (createDraft.platform !== 'gemini') {
        payload.runtime_type = createDraft.runtimeType
        if (createDraft.runtimeType !== 'host') {
          payload.memory = createDraft.memory
          if (createDraft.kernel) payload.kernel = createDraft.kernel
        }
        if (createDraft.runtimeType === 'kvm') {
          payload.vcpus = Math.max(1, Math.min(4, Math.round(Number(createDraft.vcpus) || 2)))
          payload.disk_gb = Math.max(1, Math.min(20, Math.round(Number(createDraft.diskGb) || 1)))
        }
        if (createDraft.platform === 'anthropic') {
          payload.dataplane = createDraft.dataplane
          if (createDraft.computerOs) payload.computer_os = createDraft.computerOs
        }
        if (createDraft.region) payload.region = createDraft.region
        if (createDraft.locale) payload.locale = createDraft.locale
        payload.auto_start = createDraft.proxyMode === 'local' ? false : createDraft.autoStart
      }
      await adminCreateTeamPoolSlot(props.teamId, payload)
      okCount++
    }
    appStore.showSuccess(`已为该团队预建 ${okCount} 个空槽`)
    createModalOpen.value = false
    await loadAll()
    emit('updated')
  } catch (err: unknown) {
    const msg = sanitizeHealthText(extractApiErrorMessage(err, '创建空槽失败'))
    createError.value = okCount > 0 ? `已创建 ${okCount} 个，第 ${okCount + 1} 个失败：${msg}` : msg
    if (okCount > 0) {
      await loadAll()
      emit('updated')
    }
  } finally {
    createSaving.value = false
  }
}

async function openClaimSlotModal() {
  if (!props.teamId) return
  claimModalOpen.value = true
  claimLoading.value = true
  unassignedSlots.value = []
  try {
    unassignedSlots.value = await adminListUnassignedTeamPoolSlots(props.teamId)
  } catch (err: unknown) {
    appStore.showError(sanitizeHealthText(extractApiErrorMessage(err, '加载无主槽位失败')))
  } finally {
    claimLoading.value = false
  }
}

async function submitClaimSlot(vmId: string) {
  if (!props.teamId || claimingSlotId.value) return
  claimingSlotId.value = vmId
  try {
    await adminClaimTeamPoolSlot(props.teamId, vmId)
    appStore.showSuccess('已划拨槽位至该团队')
    unassignedSlots.value = unassignedSlots.value.filter((s) => getSlotId(s) !== vmId)
    await loadAll()
    emit('updated')
  } catch (err: unknown) {
    appStore.showError(sanitizeHealthText(extractApiErrorMessage(err, '划拨槽位失败')))
  } finally {
    claimingSlotId.value = ''
  }
}

async function submitRebindProxy() {
  if (!props.teamId || !rebindSlotTarget.value) return
  if (rebindMode.value === 'custom' && !rebindCustomProxyUrl.value.trim()) return
  rebindSaving.value = true
  try {
    await adminSwitchTeamPoolSlotProxy(
      props.teamId,
      getSlotId(rebindSlotTarget.value),
      rebindMode.value === 'custom'
        ? { mode: 'custom', proxy_url: rebindCustomProxyUrl.value.trim() }
        : { mode: 'pool', proxy_id: selectedRebindProxyId.value || undefined }
    )
    appStore.showSuccess(rebindMode.value === 'custom' ? '已检测并切换至自定义代理' : '已切换代理')
    rebindSlotTarget.value = null
    await loadAll()
    emit('updated')
  } catch (err: unknown) {
    appStore.showError(sanitizeHealthText(extractApiErrorMessage(err, '切换代理失败')))
  } finally {
    rebindSaving.value = false
  }
}

async function submitUnbindCurrentSlot() {
  if (!props.teamId || !rebindSlotTarget.value?.proxy_id) return
  rebindSaving.value = true
  try {
    await adminUnbindTeamProxy(
      props.teamId,
      String(rebindSlotTarget.value.proxy_id),
      getSlotId(rebindSlotTarget.value)
    )
    appStore.showSuccess('已解绑代理')
    rebindSlotTarget.value = null
    await loadAll()
    emit('updated')
  } catch (err: unknown) {
    appStore.showError(sanitizeHealthText(extractApiErrorMessage(err, '解绑代理失败')))
  } finally {
    rebindSaving.value = false
  }
}

async function confirmDeleteSlot() {
  if (!props.teamId || !deleteSlotTarget.value) return
  const target = deleteSlotTarget.value
  const vmId = getSlotId(target)
  deleteSlotTarget.value = null
  setSlotBusy(vmId, 'delete', true)
  try {
    await adminDeleteTeamSlot(props.teamId, vmId)
    appStore.showSuccess('已删除槽位')
    await loadAll()
    emit('updated')
  } catch (err: unknown) {
    appStore.showError(sanitizeHealthText(extractApiErrorMessage(err, '删除槽位失败')))
  } finally {
    setSlotBusy(vmId, 'delete', false)
  }
}

async function handleImportProxies() {
  if (!props.teamId || importingProxies.value) return
  const lines = importProxyText.value
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length === 0) return
  importingProxies.value = true
  try {
    const res = await adminImportTeamProxies(props.teamId, lines)
    appStore.showSuccess(`已导入 ${res.imported ?? lines.length} 条代理`)
    importProxyText.value = ''
    showImportProxies.value = false
    await loadAll()
    emit('updated')
  } catch (err: unknown) {
    appStore.showError(sanitizeHealthText(extractApiErrorMessage(err, '导入代理失败')))
  } finally {
    importingProxies.value = false
  }
}

async function handleProbeProxy(proxy: TeamPoolProxy) {
  if (!props.teamId) return
  proxyBusyMap[proxy.id] = true
  try {
    await adminProbeTeamProxy(props.teamId, proxy.id)
    appStore.showSuccess('代理探测完成')
    await loadAll()
    emit('updated')
  } catch (err: unknown) {
    appStore.showError(sanitizeHealthText(extractApiErrorMessage(err, '代理探测失败')))
  } finally {
    proxyBusyMap[proxy.id] = false
  }
}

async function handleUnbindProxy(proxy: TeamPoolProxy, vmId?: string) {
  if (!props.teamId) return
  proxyBusyMap[proxy.id] = true
  try {
    await adminUnbindTeamProxy(props.teamId, proxy.id, vmId)
    appStore.showSuccess('代理已解绑')
    await loadAll()
    emit('updated')
  } catch (err: unknown) {
    appStore.showError(sanitizeHealthText(extractApiErrorMessage(err, '解绑代理失败')))
  } finally {
    proxyBusyMap[proxy.id] = false
  }
}

async function handleDeleteProxy(proxy: TeamPoolProxy) {
  if (!props.teamId) return
  proxyBusyMap[proxy.id] = true
  try {
    await adminDeleteTeamProxy(props.teamId, proxy.id)
    appStore.showSuccess('代理已删除')
    await loadAll()
    emit('updated')
  } catch (err: unknown) {
    appStore.showError(sanitizeHealthText(extractApiErrorMessage(err, '删除代理失败')))
  } finally {
    proxyBusyMap[proxy.id] = false
  }
}

async function handleResetSticky(platform: TeamPoolPlatformId) {
  if (!props.teamId || resettingStickyPlatform.value) return
  resettingStickyPlatform.value = platform
  try {
    await adminResetTeamPoolSticky(props.teamId, platform)
    appStore.showSuccess(`已清空 ${formatPlatformDisplayName(platform)} 子池粘性绑定`)
  } catch (err: unknown) {
    appStore.showError(sanitizeHealthText(extractApiErrorMessage(err, '清空粘性绑定失败')))
  } finally {
    resettingStickyPlatform.value = null
  }
}

async function handleAdminBatchRTImported() {
  await loadAll()
  emit('updated')
}

function closeImportRTModal() {
  if (importingSingleRT.value) return
  importRTTarget.value = null
  importRTInput.value = ''
  importRTError.value = ''
  adminOnboardTab.value = 'oauth'
}

async function handleAdminTerminalLoginSuccess() {
  appStore.showSuccess('已完成 Google 授权换票，系统正在进行上线初始化')
  importRTTarget.value = null
  importRTInput.value = ''
  importRTError.value = ''
  adminOnboardTab.value = 'oauth'
  await loadAll()
  emit('updated')
}

async function handleAdminSingleRTFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  try {
    importRTInput.value = await file.text()
  } catch {
    appStore.showError(`读取文件失败：${file.name}`)
  } finally {
    input.value = ''
  }
}

async function submitAdminImportRT() {
  if (!props.teamId || !importRTTarget.value || importingSingleRT.value) return
  const val = importRTInput.value.trim()
  if (!val || importRTDetection.value?.warning) return
  importingSingleRT.value = true
  importRTError.value = ''
  const vmId = getSlotId(importRTTarget.value)
  try {
    await adminImportTeamSlotCredential(props.teamId, vmId, {
      credential: val,
      type: importRTDetection.value?.kind || 'refresh_token',
    })
    appStore.showSuccess('已导入凭证/RT')
    importRTTarget.value = null
    importRTInput.value = ''
    await loadAll()
    emit('updated')
  } catch (err: unknown) {
    importRTError.value = sanitizeHealthText(extractApiErrorMessage(err, '导入凭证失败'))
  } finally {
    importingSingleRT.value = false
  }
}

function handleClose() {
  if (busyGlobal.value) return
  emit('close')
}
</script>
