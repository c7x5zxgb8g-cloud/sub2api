<template>
  <BaseDialog
    content-class="team-dialog"
    :show="show"
    title="调度策略与成员权重"
    description="按平台配置本团队专属号池的成员梯队、权重与池级调度策略（仅允许修改安全调度参数）。"
    width="extra-wide"
    placement="right"
    :close-on-click-outside="false"
    @close="handleClose"
  >
    <div class="space-y-5" data-testid="team-pool-policy-modal">
      <!-- Platform Switcher & Actions Bar -->
      <div class="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-default bg-muted/25 px-4 py-3">
        <div class="flex flex-wrap items-center gap-2" role="tablist" aria-label="选择平台配置">
          <button
            v-for="tab in platformTabs"
            :key="tab.id"
            type="button"
            role="tab"
            :aria-selected="selectedPlatform === tab.id"
            class="inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors"
            :class="selectedPlatform === tab.id
              ? 'border-primary-500 bg-primary-50 text-primary-800 dark:bg-primary-900/30 dark:text-primary-200'
              : 'border-default bg-transparent text-muted hover:bg-muted/40 hover:text-highlighted'"
            :data-testid="`policy-platform-${tab.id}`"
            @click="switchPlatform(tab.id)"
          >
            <span>{{ tab.label }}</span>
          </button>
          <code
            v-if="resolvedPoolId"
            class="rounded bg-elevated px-2 py-0.5 font-mono text-[11px] text-muted"
          >
            池 ID: {{ resolvedPoolId }}
          </code>
        </div>

        <div class="flex flex-wrap items-center gap-2">
          <UButton
            color="neutral"
            variant="outline"
            size="xs"
            icon="i-lucide-refresh-cw"
            label="重新加载"
            :loading="loading"
            @click="loadConfig"
          />
          <UButton
            color="warning"
            variant="outline"
            size="xs"
            icon="i-lucide-rotate-ccw"
            label="一键清空机器粘性"
            :loading="resettingSticky"
            :disabled="loading || Boolean(loadError)"
            data-testid="policy-reset-sticky-btn"
            @click="confirmResetStickyOpen = true"
          />
        </div>
      </div>

      <UAlert
        v-if="loadError"
        color="error"
        variant="subtle"
        icon="i-lucide-circle-alert"
        title="加载池策略配置失败"
        :description="loadError"
      >
        <template #actions>
          <UButton color="error" size="xs" label="重试" @click="loadConfig" />
        </template>
      </UAlert>

      <div v-else-if="loading && !loadedOnce" class="py-12 text-center text-sm text-muted" role="status">
        正在加载 {{ platformLabel(selectedPlatform) }} 调度策略与成员列表...
      </div>

      <template v-else>
        <!-- ==================== Pool-Level Scheduling Policy Form ==================== -->
        <section class="surface-card overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default px-4 py-3">
            <div>
              <h4 class="text-sm font-semibold text-highlighted">
                池级调度策略 · {{ platformLabel(selectedPlatform) }}
              </h4>
              <p class="mt-0.5 text-xs text-muted">
                控制号池开关、同梯队路由算法、会话/机器粘性 TTL、排队溢出策略与允许的模型范围。
              </p>
            </div>
            <UButton
              color="primary"
              size="xs"
              icon="i-lucide-check"
              label="保存调度策略"
              :loading="savingConfig"
              :disabled="loading"
              data-testid="policy-save-config-btn"
              @click="handleSaveConfig"
            />
          </div>

          <div class="space-y-4 p-4">
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div class="flex items-center justify-between rounded-xl border border-default bg-muted/20 px-3.5 py-2.5">
                <div>
                  <p class="text-xs font-medium text-highlighted">启用号池调度</p>
                  <p class="text-[11px] text-muted">关闭后不再向本平台池分发新请求</p>
                </div>
                <USwitch v-model="policyForm.enabled" data-testid="policy-enabled-switch" />
              </div>

              <UFormField label="同梯队调度策略">
                <Select
                  v-model="policyForm.intra_tier_strategy"
                  :options="strategyOptions"
                  :searchable="false"
                  data-testid="policy-strategy-select"
                />
              </UFormField>

              <UFormField label="会话溢出策略">
                <Select
                  v-model="policyForm.session_overflow_policy"
                  :options="overflowPolicyOptions"
                  :searchable="false"
                  data-testid="policy-overflow-select"
                />
              </UFormField>
            </div>

            <!-- Session & Machine Sticky Settings -->
            <div class="grid grid-cols-1 gap-4 rounded-xl border border-default bg-muted/15 p-3.5 sm:grid-cols-2">
              <div class="space-y-3">
                <div class="flex items-center justify-between">
                  <div>
                    <p class="text-xs font-semibold text-highlighted">会话粘性（Session Sticky）</p>
                    <p class="text-[11px] text-muted">同一会话优先复用相同槽位以提升缓存命中</p>
                  </div>
                  <USwitch v-model="policyForm.session_sticky_enabled" />
                </div>
                <UFormField label="会话粘性 TTL（秒）" hint="建议 300 ~ 3600 秒">
                  <UInput
                    v-model.number="policyForm.session_ttl_seconds"
                    type="number"
                    min="0"
                    step="30"
                    :disabled="!policyForm.session_sticky_enabled"
                    data-testid="policy-session-ttl-input"
                  />
                </UFormField>
              </div>

              <div class="space-y-3">
                <div class="flex items-center justify-between">
                  <div>
                    <p class="text-xs font-semibold text-highlighted">机器粘性（Machine Sticky）</p>
                    <p class="text-[11px] text-muted">同一客户端机器优先保持出口与账号稳定</p>
                  </div>
                  <USwitch v-model="policyForm.machine_sticky_enabled" />
                </div>
                <UFormField label="机器粘性 TTL（秒）" hint="建议 600 ~ 86400 秒">
                  <UInput
                    v-model.number="policyForm.machine_ttl_seconds"
                    type="number"
                    min="0"
                    step="60"
                    :disabled="!policyForm.machine_sticky_enabled"
                    data-testid="policy-machine-ttl-input"
                  />
                </UFormField>
              </div>
            </div>

            <!-- Queue & Wait Limits -->
            <div class="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <UFormField label="会话繁忙等待（ms）" hint="同会话槽位繁忙时的最大等待">
                <UInput
                  v-model.number="policyForm.session_busy_wait_ms"
                  type="number"
                  min="0"
                  step="500"
                  data-testid="policy-session-busy-wait-input"
                />
              </UFormField>

              <UFormField label="池级排队等待（ms）" hint="无立即可用槽位时排队超时">
                <UInput
                  v-model.number="policyForm.queue_wait_ms"
                  type="number"
                  min="0"
                  step="500"
                  data-testid="policy-queue-wait-input"
                />
              </UFormField>

              <UFormField label="最大排队长度" hint="超出后直接返回繁忙">
                <UInput
                  v-model.number="policyForm.queue_max"
                  type="number"
                  min="0"
                  step="1"
                  data-testid="policy-queue-max-input"
                />
              </UFormField>
            </div>

            <!-- Allowed Models Tag / Comma Input -->
            <div class="space-y-2">
              <UFormField
                label="允许模型白名单（留空表示不限制）"
                hint="输入模型名后按回车或逗号添加，也可一次粘贴多个以逗号分隔的模型"
              >
                <div class="flex flex-col gap-2 sm:flex-row">
                  <UInput
                    v-model.trim="modelInputDraft"
                    class="flex-1 font-mono text-xs"
                    :placeholder="selectedPlatform === 'openai' ? '例如：gpt-5, gpt-5-codex, o3' : '例如：claude-sonnet-4-5, claude-opus-4-1'"
                    data-testid="policy-allowed-models-input"
                    @keydown.enter.prevent="commitModelInput"
                  />
                  <UButton
                    color="neutral"
                    variant="outline"
                    size="xs"
                    icon="i-lucide-plus"
                    label="添加模型"
                    :disabled="!modelInputDraft"
                    @click="commitModelInput"
                  />
                  <UButton
                    v-if="policyForm.allowed_models.length > 0"
                    color="neutral"
                    variant="ghost"
                    size="xs"
                    label="清空"
                    @click="policyForm.allowed_models = []"
                  />
                </div>
              </UFormField>

              <div v-if="policyForm.allowed_models.length > 0" class="flex flex-wrap gap-1.5">
                <span
                  v-for="model in policyForm.allowed_models"
                  :key="model"
                  class="inline-flex items-center gap-1 rounded-full border border-default bg-muted/40 px-2.5 py-0.5 font-mono text-[11px] text-highlighted"
                >
                  <span>{{ model }}</span>
                  <button
                    type="button"
                    class="ml-0.5 text-muted hover:text-error"
                    :aria-label="`移除 ${model}`"
                    @click="removeAllowedModel(model)"
                  >
                    ×
                  </button>
                </span>
              </div>
              <p v-else class="text-[11px] text-muted">
                当前未设置模型白名单，允许该平台支持的所有模型通过本号池路由。
              </p>
            </div>

            <UAlert
              v-if="configError"
              color="error"
              variant="subtle"
              icon="i-lucide-circle-alert"
              :description="configError"
            />
          </div>
        </section>

        <!-- ==================== Pool Members Tier & Weight Table ==================== -->
        <section class="surface-card overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-default px-4 py-3">
            <div>
              <h4 class="text-sm font-semibold text-highlighted">
                成员槽位梯队与权重（{{ memberRows.length }}）
              </h4>
              <p class="mt-0.5 text-xs text-muted">
                梯队数字越小优先级越高（如 Tier 1 优先于 Tier 2）；同梯队内按权重分配流量。
              </p>
            </div>
            <UButton
              color="primary"
              size="xs"
              icon="i-lucide-check"
              label="保存成员权重"
              :loading="savingMembers"
              :disabled="loading || memberRows.length === 0"
              data-testid="policy-save-members-btn"
              @click="handleSaveMembers"
            />
          </div>

          <div v-if="!memberRows.length" class="p-6 text-center text-xs text-muted">
            当前 {{ platformLabel(selectedPlatform) }} 号池暂无槽位成员。请先在“槽位与代理”中创建并上线槽位。
          </div>

          <div v-else class="overflow-x-auto">
            <table class="min-w-full divide-y divide-gray-100 text-left text-xs dark:divide-dark-700">
              <thead class="bg-muted/30 text-muted">
                <tr>
                  <th class="px-4 py-2.5 font-medium">槽位</th>
                  <th class="px-4 py-2.5 font-medium">状态</th>
                  <th class="w-28 px-4 py-2.5 font-medium">梯队（Tier）</th>
                  <th class="w-28 px-4 py-2.5 font-medium">权重（Weight）</th>
                  <th class="w-24 px-4 py-2.5 text-center font-medium">启用</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-gray-100 dark:divide-dark-700">
                <tr v-for="row in memberRows" :key="row.vm_id" :data-testid="`policy-member-row-${row.vm_id}`">
                  <td class="px-4 py-2.5">
                    <div class="flex flex-col gap-0.5">
                      <span class="font-medium text-highlighted">{{ row.name || row.vm_id }}</span>
                      <code class="font-mono text-[11px] text-muted">{{ row.vm_id }}</code>
                    </div>
                  </td>
                  <td class="px-4 py-2.5">
                    <UBadge :color="memberStatusColor(row.status, row.schedulable)" variant="subtle" size="xs">
                      {{ memberStatusLabel(row.status, row.schedulable) }}
                    </UBadge>
                  </td>
                  <td class="px-4 py-2.5">
                    <UInput
                      v-model.number="row.tier"
                      type="number"
                      min="1"
                      max="10"
                      step="1"
                      class="w-20 text-xs tabular-nums"
                    />
                  </td>
                  <td class="px-4 py-2.5">
                    <UInput
                      v-model.number="row.weight"
                      type="number"
                      min="1"
                      max="1000"
                      step="1"
                      class="w-20 text-xs tabular-nums"
                    />
                  </td>
                  <td class="px-4 py-2.5 text-center">
                    <USwitch v-model="row.enabled" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div v-if="membersError" class="p-4 pt-0">
            <UAlert
              color="error"
              variant="subtle"
              icon="i-lucide-circle-alert"
              :description="membersError"
            />
          </div>
        </section>
      </template>
    </div>

    <template #footer>
      <div class="flex flex-wrap items-center justify-between gap-2">
        <span class="text-xs text-muted">策略保存后立即生效。</span>
        <UButton color="neutral" variant="outline" size="sm" label="关闭" @click="handleClose" />
      </div>
    </template>
  </BaseDialog>

  <ConfirmDialog
    :show="confirmResetStickyOpen"
    title="清空机器粘性绑定"
    :message="`确定清空 ${platformLabel(selectedPlatform)} 号池当前的全部机器粘性绑定吗？后续请求将按当前权重和负载重新分配槽位。`"
    @confirm="handleResetSticky"
    @cancel="confirmResetStickyOpen = false"
  />
</template>

<script setup lang="ts">
import { computed, reactive, ref, watch } from 'vue'
import UAlert from '@/components/teams/Alert.vue'
import UBadge from '@/components/teams/Badge.vue'
import UButton from '@/components/teams/Button.vue'
import UFormField from '@/components/teams/FormField.vue'
import UInput from '@/components/teams/Input.vue'
import USwitch from '@/components/teams/Switch.vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import ConfirmDialog from '@/components/common/ConfirmDialog.vue'
import Select, { type SelectOption } from '@/components/common/Select.vue'
import { useAppStore } from '@/stores/app'
import { extractTeamErrorMessage } from '@/utils/teamFormat'
import {
  teamPoolAPI,
  type TeamPoolConfig,
  type TeamPoolConfigPatch,
  type TeamPoolConfigResponse,
  type TeamPoolMemberInput,
  type TeamPoolMemberItem,
  type TeamPoolPlatformId,
  type TeamPoolSlot,
} from '@/api/teamPool'

const props = defineProps<{
  show: boolean
  teamId: number
  slots?: TeamPoolSlot[]
  initialPlatform?: TeamPoolPlatformId
}>()

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'updated'): void
}>()

const appStore = useAppStore()

const platformTabs: Array<{ id: TeamPoolPlatformId; label: string }> = [
  { id: 'anthropic', label: 'Claude (Anthropic)' },
  { id: 'openai', label: 'Codex (OpenAI)' },
  { id: 'gemini', label: 'Gemini (Google)' },
]

const baseStrategyOptions: SelectOption[] = [
  { value: 'weighted_least_loaded', label: '加权最小负载（weighted_least_loaded）' },
  { value: 'weighted_round_robin', label: '加权轮询（weighted_round_robin）' },
  { value: 'round_robin', label: '轮询（round_robin）' },
  { value: 'least_loaded', label: '最小负载（least_loaded）' },
  { value: 'lowest_quota', label: '最低配额优先（lowest_quota）' },
  { value: 'random', label: '随机（random）' },
]

const baseOverflowPolicyOptions: SelectOption[] = [
  { value: 'failover', label: '故障切换其他槽位（failover）' },
  { value: 'queue', label: '等待队列（queue）' },
  { value: 'reject', label: '直接拒绝（reject）' },
  { value: 'wait_then_failover', label: '等待后切换（wait_then_failover）' },
]

const strategyOptions = computed<SelectOption[]>(() => {
  const cur = policyForm.intra_tier_strategy
  if (cur && !baseStrategyOptions.some((o) => o.value === cur)) {
    return [{ value: cur, label: cur }, ...baseStrategyOptions]
  }
  return baseStrategyOptions
})

const overflowPolicyOptions = computed<SelectOption[]>(() => {
  const cur = policyForm.session_overflow_policy
  if (cur && !baseOverflowPolicyOptions.some((o) => o.value === cur)) {
    return [{ value: cur, label: cur }, ...baseOverflowPolicyOptions]
  }
  return baseOverflowPolicyOptions
})

const selectedPlatform = ref<TeamPoolPlatformId>('anthropic')
const loading = ref(false)
const loadedOnce = ref(false)
const loadError = ref('')
const resolvedPoolId = ref('')

const savingConfig = ref(false)
const configError = ref('')
const savingMembers = ref(false)
const membersError = ref('')
const resettingSticky = ref(false)
const confirmResetStickyOpen = ref(false)

const modelInputDraft = ref('')

interface EditableMemberRow {
  vm_id: string
  name: string
  status: string
  schedulable?: boolean
  tier: number
  weight: number
  enabled: boolean
}

const memberRows = ref<EditableMemberRow[]>([])

const policyForm = reactive<{
  enabled: boolean
  intra_tier_strategy: string
  session_sticky_enabled: boolean
  session_ttl_seconds: number
  machine_sticky_enabled: boolean
  machine_ttl_seconds: number
  session_overflow_policy: string
  session_busy_wait_ms: number
  queue_wait_ms: number
  queue_max: number
  allowed_models: string[]
}>({
  enabled: true,
  intra_tier_strategy: 'weighted_least_loaded',
  session_sticky_enabled: true,
  session_ttl_seconds: 1800,
  machine_sticky_enabled: false,
  machine_ttl_seconds: 3600,
  session_overflow_policy: 'failover',
  session_busy_wait_ms: 5000,
  queue_wait_ms: 0,
  queue_max: 0,
  allowed_models: [],
})

const slotNameMap = computed(() => {
  const map = new Map<string, TeamPoolSlot>()
  for (const s of props.slots ?? []) {
    const id = String(s.vm_id || s.id || '')
    if (id) map.set(id, s)
  }
  return map
})

function platformLabel(platform: TeamPoolPlatformId | string): string {
  const p = String(platform || '').toLowerCase()
  if (p === 'openai' || p === 'codex') return 'Codex'
  if (p === 'gemini' || p === 'google') return 'Gemini'
  return 'Claude'
}

function memberStatusColor(status: string, schedulable?: boolean): string {
  if (schedulable === false) return 'warning'
  const s = String(status || '').toLowerCase()
  if (s === 'running' || s === 'active' || s === 'online' || s === 'ready' || s === 'healthy') return 'success'
  if (s === 'error' || s === 'failed' || s === 'circuit_open') return 'error'
  return 'neutral'
}

function memberStatusLabel(status: string, schedulable?: boolean): string {
  if (schedulable === false) return '已暂停调度'
  const s = String(status || '').toLowerCase()
  const map: Record<string, string> = {
    running: '运行中',
    active: '运行中',
    online: '在线',
    ready: '就绪',
    healthy: '健康',
    stopped: '已停止',
    offline: '离线',
    error: '异常',
  }
  return map[s] || status || '未知'
}

function normalizeNum(val: unknown, fallback: number): number {
  const n = Number(val)
  return Number.isFinite(n) ? n : fallback
}

function extractConfigObject(res: TeamPoolConfigResponse): TeamPoolConfig {
  const base = res.pool ?? res.config ?? res
  return base as TeamPoolConfig
}

function hydrateFromResponse(res: TeamPoolConfigResponse): void {
  const cfg = extractConfigObject(res)
  resolvedPoolId.value = String(res.pool_id || res.vm2api_pool_id || cfg.pool_id || cfg.id || '')

  policyForm.enabled = cfg.enabled !== false
  policyForm.intra_tier_strategy = String(cfg.intra_tier_strategy || 'weighted_least_loaded')
  policyForm.session_sticky_enabled = Boolean(cfg.session_sticky_enabled ?? true)
  policyForm.session_ttl_seconds = normalizeNum(cfg.session_ttl_seconds, 1800)
  policyForm.machine_sticky_enabled = Boolean(cfg.machine_sticky_enabled ?? false)
  policyForm.machine_ttl_seconds = normalizeNum(cfg.machine_ttl_seconds, 3600)
  policyForm.session_overflow_policy = String(cfg.session_overflow_policy || 'failover')
  policyForm.session_busy_wait_ms = normalizeNum(cfg.session_busy_wait_ms, 5000)
  policyForm.queue_wait_ms = normalizeNum(cfg.queue_wait_ms, 0)
  policyForm.queue_max = normalizeNum(cfg.queue_max, 0)
  policyForm.allowed_models = Array.isArray(cfg.allowed_models)
    ? cfg.allowed_models.map((m) => String(m).trim()).filter(Boolean)
    : []

  const rawMembers: TeamPoolMemberItem[] = Array.isArray(res.members)
    ? res.members
    : Array.isArray(cfg.members)
      ? cfg.members
      : []

  const byVmId = new Map<string, EditableMemberRow>()
  for (const m of rawMembers) {
    const vmId = String(m.vm_id || m.node_id || '').trim()
    if (!vmId) continue
    const slotMeta = slotNameMap.value.get(vmId)
    const rawTier = m.tier ?? m.weight_tier_override
    const rawWeight = m.weight ?? m.sub_weight_override
    byVmId.set(vmId, {
      vm_id: vmId,
      name: String(m.name || m.label || slotMeta?.name || slotMeta?.label || vmId),
      status: String(m.status || slotMeta?.status || slotMeta?.state || 'unknown'),
      schedulable: m.schedulable ?? slotMeta?.schedulable,
      tier: Math.min(10, Math.max(1, Math.round(normalizeNum(rawTier ?? 1, 1)))),
      weight: Math.min(1000, Math.max(1, Math.round(normalizeNum(rawWeight ?? 100, 100)))),
      enabled: m.enabled !== false,
    })
  }

  // Also include team slots on this platform (from response.slots or props.slots) not yet listed in members
  const candidateSlots: TeamPoolSlot[] = [
    ...(Array.isArray(res.slots) ? res.slots : []),
    ...(props.slots ?? []),
  ]
  for (const s of candidateSlots) {
    const sPlat = String(s.platform || 'anthropic').toLowerCase()
    const normalizedPlat = sPlat === 'codex' ? 'openai' : sPlat
    if (normalizedPlat !== selectedPlatform.value) continue
    const vmId = String(s.vm_id || s.id || '').trim()
    if (!vmId || byVmId.has(vmId)) continue
    byVmId.set(vmId, {
      vm_id: vmId,
      name: String(s.name || s.label || vmId),
      status: String(s.status || s.state || 'unknown'),
      schedulable: s.schedulable,
      tier: 1,
      weight: 100,
      enabled: true,
    })
  }

  memberRows.value = Array.from(byVmId.values())
}

let loadToken = 0

async function loadConfig(): Promise<void> {
  if (!props.teamId) return
  const seq = ++loadToken
  loading.value = true
  loadError.value = ''
  configError.value = ''
  membersError.value = ''
  try {
    const res = await teamPoolAPI.getPoolConfig(props.teamId, selectedPlatform.value)
    if (seq !== loadToken) return
    hydrateFromResponse(res)
    loadedOnce.value = true
  } catch (err) {
    if (seq !== loadToken) return
    loadError.value = extractTeamErrorMessage(err, `加载 ${platformLabel(selectedPlatform.value)} 策略配置失败`)
  } finally {
    if (seq === loadToken) {
      loading.value = false
    }
  }
}

function switchPlatform(platform: TeamPoolPlatformId): void {
  if (selectedPlatform.value === platform) return
  selectedPlatform.value = platform
  loadedOnce.value = false
  modelInputDraft.value = ''
  void loadConfig()
}

function commitModelInput(): void {
  const parts = modelInputDraft.value
    .split(/[,，\s]+/)
    .map((s) => s.trim())
    .filter(Boolean)
  if (!parts.length) return
  const next = new Set(policyForm.allowed_models)
  for (const p of parts) next.add(p)
  policyForm.allowed_models = Array.from(next)
  modelInputDraft.value = ''
}

function removeAllowedModel(model: string): void {
  policyForm.allowed_models = policyForm.allowed_models.filter((m) => m !== model)
}

async function handleSaveConfig(): Promise<void> {
  if (savingConfig.value) return
  if (modelInputDraft.value.trim()) {
    commitModelInput()
  }
  savingConfig.value = true
  configError.value = ''

  const patch: TeamPoolConfigPatch = {
    enabled: Boolean(policyForm.enabled),
    intra_tier_strategy: policyForm.intra_tier_strategy,
    session_sticky_enabled: Boolean(policyForm.session_sticky_enabled),
    session_ttl_seconds: Math.max(0, Math.round(normalizeNum(policyForm.session_ttl_seconds, 1800))),
    machine_sticky_enabled: Boolean(policyForm.machine_sticky_enabled),
    machine_ttl_seconds: Math.max(0, Math.round(normalizeNum(policyForm.machine_ttl_seconds, 3600))),
    session_overflow_policy: policyForm.session_overflow_policy,
    session_busy_wait_ms: Math.max(0, Math.round(normalizeNum(policyForm.session_busy_wait_ms, 5000))),
    queue_wait_ms: Math.max(0, Math.round(normalizeNum(policyForm.queue_wait_ms, 0))),
    queue_max: Math.max(0, Math.round(normalizeNum(policyForm.queue_max, 0))),
    allowed_models: [...policyForm.allowed_models],
  }

  try {
    const updated = await teamPoolAPI.updatePoolConfig(props.teamId, selectedPlatform.value, patch)
    if (updated && typeof updated === 'object') {
      hydrateFromResponse(updated)
    }
    appStore.showSuccess(`已保存 ${platformLabel(selectedPlatform.value)} 调度策略`)
    emit('updated')
  } catch (err) {
    configError.value = extractTeamErrorMessage(err, '保存调度策略失败')
  } finally {
    savingConfig.value = false
  }
}

async function handleSaveMembers(): Promise<void> {
  if (savingMembers.value || memberRows.value.length === 0) return
  savingMembers.value = true
  membersError.value = ''

  const payload: TeamPoolMemberInput[] = memberRows.value.map((r, index) => ({
    vm_id: r.vm_id,
    tier: Math.min(10, Math.max(1, Math.round(normalizeNum(r.tier, 1)))),
    weight: Math.min(1000, Math.max(1, Math.round(normalizeNum(r.weight, 100)))),
    member_order: index,
    enabled: Boolean(r.enabled),
  }))

  try {
    const updated = await teamPoolAPI.updatePoolMembers(props.teamId, selectedPlatform.value, payload)
    if (updated && typeof updated === 'object') {
      hydrateFromResponse(updated)
    }
    appStore.showSuccess(`已更新 ${platformLabel(selectedPlatform.value)} 成员权重与梯队`)
    emit('updated')
  } catch (err) {
    membersError.value = extractTeamErrorMessage(err, '保存成员权重失败')
  } finally {
    savingMembers.value = false
  }
}

async function handleResetSticky(): Promise<void> {
  confirmResetStickyOpen.value = false
  if (resettingSticky.value) return
  resettingSticky.value = true
  try {
    const res = await teamPoolAPI.resetPoolSticky(props.teamId, selectedPlatform.value)
    appStore.showSuccess(res?.message || `已清空 ${platformLabel(selectedPlatform.value)} 机器粘性绑定`)
    emit('updated')
  } catch (err) {
    appStore.showError(extractTeamErrorMessage(err, '清空机器粘性失败'))
  } finally {
    resettingSticky.value = false
  }
}

function handleClose(): void {
  if (savingConfig.value || savingMembers.value) return
  emit('close')
}

watch(
  () => props.show,
  (open) => {
    if (open) {
      if (props.initialPlatform) {
        selectedPlatform.value = props.initialPlatform
      }
      loadedOnce.value = false
      modelInputDraft.value = ''
      void loadConfig()
    }
  },
)
</script>
