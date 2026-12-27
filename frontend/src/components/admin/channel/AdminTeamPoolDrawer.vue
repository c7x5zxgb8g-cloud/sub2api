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

        <div class="flex items-center gap-2">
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

  <!-- Sub-Modal: Rebind Proxy -->
  <BaseDialog
    :show="Boolean(rebindSlotTarget)"
    :title="rebindSlotTarget ? `换绑代理 · ${getSlotDisplayName(rebindSlotTarget)}` : '换绑代理'"
    width="normal"
    :z-index="60"
    @close="rebindSlotTarget = null"
  >
    <div v-if="rebindSlotTarget" class="space-y-3 text-xs">
      <p class="text-gray-500 dark:text-gray-400">
        当前代理：{{ resolveProxyLabel(rebindSlotTarget) }}
      </p>
      <div class="space-y-1.5">
        <label class="block font-medium text-gray-700 dark:text-gray-200">选择目标代理</label>
        <select v-model="selectedRebindProxyId" class="input text-xs">
          <option value="">请选择代理...</option>
          <option
            v-for="p in proxies"
            :key="p.id"
            :value="p.id"
          >
            {{ p.label || p.name || p.id }} ({{ p.exit_ip || p.host || '未探测' }})
          </option>
        </select>
      </div>
    </div>
    <template #footer>
      <div class="flex items-center justify-between gap-2 w-full">
        <button
          v-if="rebindSlotTarget?.proxy_id"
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
            :disabled="rebindSaving || !selectedRebindProxyId"
            @click="submitRebindProxy"
          >
            {{ rebindSaving ? '保存中...' : '确认绑定' }}
          </button>
        </div>
      </div>
    </template>
  </BaseDialog>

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
import TeamPoolSlotCard from '@/components/team/TeamPoolSlotCard.vue'
import { useAppStore } from '@/stores/app'
import { extractApiErrorMessage } from '@/utils/apiError'
import type {
  TeamPoolDiagnoseResult,
  TeamPoolPlatformId,
  TeamPoolProxy,
  TeamPoolSlot,
  TeamPoolTestChatResult
} from '@/api/teamPool'
import {
  getProxyBoundSlotIds,
  getProxyPlatformUsage,
  getSlotDisplayName,
  getSlotId,
  isProxyHealthyForBind,
  normalizeSlotPlatform
} from '@/components/team/teamPoolProxyUtils'
import {
  adminBindTeamProxy,
  adminDeleteTeamProxy,
  adminDeleteTeamSlot,
  adminDiagnoseTeamSlot,
  adminImportTeamProxies,
  adminListTeamProxies,
  adminListTeamSlots,
  adminProbeTeamProxy,
  adminProbeTeamSlot,
  adminRecoverTeamSlot,
  adminRefreshTeamSlot,
  adminResetTeamPoolSticky,
  adminSetTeamSlotSchedulable,
  adminStartTeamSlot,
  adminStopTeamSlot,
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
const selectedRebindProxyId = ref('')
const rebindSaving = ref(false)

const deleteSlotTarget = ref<TeamPoolSlot | null>(null)

const subModalOpen = computed(() =>
  Boolean(diagnoseSlotTarget.value || rebindSlotTarget.value || deleteSlotTarget.value)
)
const busyGlobal = computed(() => loading.value || probingAll.value || rebindSaving.value)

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
  return p === 'anthropic' || p === 'gemini'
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

const healthySlots = computed(() => filteredSlots.value.filter(isSlotRunningAndSchedulable))
const abnormalSlots = computed(() => filteredSlots.value.filter((s) => !isSlotRunningAndSchedulable(s)))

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
    const [slotList, proxyList] = await Promise.all([
      adminListTeamSlots(props.teamId),
      adminListTeamProxies(props.teamId)
    ])
    slots.value = slotList
    proxies.value = proxyList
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

  if (action === 'desktop' || action === 'resume') {
    appStore.showSuccess('桌面连接与重新授权上号请在团队工作台内操作')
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
    selectedRebindProxyId.value = String(slot.proxy_id || '')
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

async function submitRebindProxy() {
  if (!props.teamId || !rebindSlotTarget.value || !selectedRebindProxyId.value) return
  rebindSaving.value = true
  try {
    await adminBindTeamProxy(props.teamId, selectedRebindProxyId.value, getSlotId(rebindSlotTarget.value))
    appStore.showSuccess('已换绑代理')
    rebindSlotTarget.value = null
    await loadAll()
    emit('updated')
  } catch (err: unknown) {
    appStore.showError(sanitizeHealthText(extractApiErrorMessage(err, '换绑代理失败')))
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

function handleClose() {
  if (busyGlobal.value) return
  emit('close')
}
</script>
