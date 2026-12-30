<template>
  <BaseDialog
    content-class="team-dialog"
    :show="show"
    :title="mode === 'admin' ? '批量 RT 导入（管理员运维）' : '批量 RT 导入'"
    width="wide"
    :z-index="zIndex"
    :close-on-click-outside="false"
    @close="handleClose"
  >
    <div class="space-y-4 text-xs" data-testid="batch-rt-modal">
      <!-- Platform Selector -->
      <div class="space-y-1.5">
        <p class="font-medium text-gray-700 dark:text-gray-200">目标平台</p>
        <div class="grid grid-cols-3 gap-2">
          <button
            v-for="plat in platformChoices"
            :key="plat.id"
            type="button"
            :disabled="submitting || (plat.id === 'gemini' && !geminiReady && plat.pending === 0)"
            class="rounded-xl border px-3 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60"
            :class="platform === plat.id
              ? 'border-primary-500 bg-primary-50/70 text-primary-900 dark:bg-primary-900/30 dark:text-primary-200'
              : 'border-gray-200 text-gray-600 hover:bg-gray-50 dark:border-dark-600 dark:text-gray-300 dark:hover:bg-dark-800'"
            :data-testid="`batch-rt-platform-${plat.id}`"
            @click="selectPlatform(plat.id)"
          >
            <div class="flex items-center justify-between gap-1">
              <span class="font-semibold">{{ plat.label }}</span>
              <span
                class="rounded-full px-1.5 py-0.5 text-[10px] tabular-nums"
                :class="plat.pending > 0
                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-200'
                  : 'bg-gray-100 text-gray-500 dark:bg-dark-700 dark:text-gray-400'"
              >
                空槽 {{ plat.pending }}
              </span>
            </div>
          </button>
        </div>
      </div>

      <!-- Format Hint -->
      <div class="rounded-xl border border-blue-200 bg-blue-50/70 px-3.5 py-2.5 text-blue-800 dark:border-blue-800/60 dark:bg-blue-950/30 dark:text-blue-200">
        <p class="font-medium">{{ formatHintTitle }}</p>
        <p class="mt-0.5 text-[11px] opacity-90">{{ formatHintDesc }}</p>
      </div>

      <!-- Input Area -->
      <div class="space-y-2">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <label class="font-medium text-gray-700 dark:text-gray-200" for="batch-rt-textarea">
            粘贴 RT / JSON（单次最多 50 条）
          </label>
          <div class="flex items-center gap-2">
            <input
              ref="fileInputRef"
              type="file"
              class="hidden"
              accept=".json,.txt,application/json,text/plain"
              multiple
              @change="handleFileChange"
            />
            <button
              type="button"
              class="btn btn-secondary h-7 px-2.5 text-[11px]"
              :disabled="submitting"
              @click="fileInputRef?.click()"
            >
              上传 JSON / TXT 文件
            </button>
            <button
              v-if="files.length > 0 || text.trim()"
              type="button"
              class="btn btn-secondary h-7 px-2.5 text-[11px]"
              :disabled="submitting"
              @click="clearInput"
            >
              清空
            </button>
          </div>
        </div>

        <div v-if="files.length > 0" class="flex flex-wrap gap-1.5">
          <span
            v-for="(f, idx) in files"
            :key="`${f.name}-${idx}`"
            class="inline-flex items-center gap-1 rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 text-[11px] dark:border-dark-600 dark:bg-dark-800"
          >
            <span class="max-w-44 truncate font-mono">{{ f.name }}</span>
            <button
              type="button"
              class="text-gray-400 hover:text-red-500"
              :disabled="submitting"
              @click="files.splice(idx, 1)"
            >
              ×
            </button>
          </span>
        </div>

        <textarea
          id="batch-rt-textarea"
          v-model="text"
          rows="7"
          spellcheck="false"
          class="input w-full resize-y font-mono text-xs leading-5"
          :disabled="submitting"
          :placeholder="textareaPlaceholder"
          data-testid="batch-rt-textarea"
        />
      </div>

      <!-- Live Preview Summary -->
      <div
        v-if="preview.total > 0"
        class="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 text-[11px] dark:border-dark-600 dark:bg-dark-800"
        data-testid="batch-rt-preview-summary"
      >
        <span>识别有效 <strong class="tabular-nums text-emerald-700 dark:text-emerald-300">{{ preview.validCount }}</strong> 条</span>
        <span class="text-gray-300 dark:text-dark-600">|</span>
        <span>待上号空槽 <strong class="tabular-nums text-amber-700 dark:text-amber-300">{{ pendingCount }}</strong> 个</span>
        <template v-if="preview.duplicateCount > 0">
          <span class="text-gray-300 dark:text-dark-600">|</span>
          <span>重复跳过 <strong class="tabular-nums text-gray-600 dark:text-gray-300">{{ preview.duplicateCount }}</strong> 条</span>
        </template>
        <template v-if="preview.invalidCount > 0">
          <span class="text-gray-300 dark:text-dark-600">|</span>
          <span>格式异常 <strong class="tabular-nums text-red-600 dark:text-red-400">{{ preview.invalidCount }}</strong> 条</span>
        </template>
        <template v-if="preview.validCount > pendingCount && !(mode === 'admin' && autoCreateMissing)">
          <span class="text-gray-300 dark:text-dark-600">|</span>
          <span class="text-amber-700 dark:text-amber-300">
            超出空槽 {{ preview.validCount - pendingCount }} 条（将标记为未匹配）
          </span>
        </template>
      </div>

      <!-- Options -->
      <div class="flex flex-col gap-2 rounded-lg border border-gray-200 px-3 py-2.5 dark:border-dark-600">
        <label class="inline-flex cursor-pointer items-center gap-2 text-gray-700 dark:text-gray-200">
          <input v-model="skipExisting" type="checkbox" :disabled="submitting" />
          <span>跳过已存在的重复账号（推荐）</span>
        </label>
        <label
          v-if="mode === 'admin'"
          class="inline-flex cursor-pointer items-center gap-2 text-gray-700 dark:text-gray-200"
          data-testid="batch-rt-auto-create-label"
        >
          <input v-model="autoCreateMissing" type="checkbox" :disabled="submitting" />
          <span>空槽不足时自动预建空槽（使用默认代理池）</span>
        </label>
      </div>

      <p
        v-if="submitError"
        role="alert"
        class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-700 dark:border-red-800/60 dark:bg-red-900/20 dark:text-red-300"
      >
        {{ submitError }}
      </p>

      <!-- Result Table -->
      <div v-if="result" class="space-y-2" data-testid="batch-rt-result">
        <div class="flex flex-wrap items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-[11px] dark:bg-dark-800">
          <span class="font-semibold text-gray-800 dark:text-gray-100">导入结果：</span>
          <span class="text-emerald-700 dark:text-emerald-300">成功 {{ result.imported }}</span>
          <span class="text-gray-500">跳过 {{ result.skipped }}</span>
          <span class="text-red-600 dark:text-red-400">失败 {{ result.failed }}</span>
          <span v-if="result.unmatched > 0" class="text-amber-700 dark:text-amber-300">未匹配 {{ result.unmatched }}</span>
          <span v-if="result.created_slots > 0" class="text-blue-600 dark:text-blue-400">自动建槽 {{ result.created_slots }}</span>
        </div>

        <div class="max-h-64 overflow-auto rounded-lg border border-gray-200 dark:border-dark-700">
          <table class="min-w-full divide-y divide-gray-200 text-left text-[11px] dark:divide-dark-700">
            <thead class="bg-gray-50 text-gray-500 dark:bg-dark-800">
              <tr>
                <th class="px-2.5 py-2 font-medium">#</th>
                <th class="px-2.5 py-2 font-medium">账号 / 来源</th>
                <th class="px-2.5 py-2 font-medium">匹配槽位</th>
                <th class="px-2.5 py-2 font-medium">状态</th>
                <th class="px-2.5 py-2 font-medium">说明</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100 bg-white dark:divide-dark-700 dark:bg-dark-900">
              <tr v-for="item in result.items" :key="item.index">
                <td class="px-2.5 py-1.5 tabular-nums text-gray-400">{{ item.index + 1 }}</td>
                <td class="max-w-44 truncate px-2.5 py-1.5 font-mono text-gray-800 dark:text-gray-200" :title="item.label">
                  {{ item.account_email || item.label }}
                </td>
                <td class="px-2.5 py-1.5 font-mono text-gray-600 dark:text-gray-300">
                  {{ item.slot_name || item.vm_id || '—' }}
                  <span v-if="item.created_slot" class="ml-1 rounded bg-blue-50 px-1 py-0.5 text-[10px] text-blue-700 dark:bg-blue-900/40 dark:text-blue-300">新建</span>
                </td>
                <td class="px-2.5 py-1.5">
                  <span class="inline-flex rounded-full px-2 py-0.5 text-[10px] font-medium" :class="statusPillClass(item.status)">
                    {{ statusLabel(item.status) }}
                  </span>
                </td>
                <td class="px-2.5 py-1.5 text-gray-600 dark:text-gray-300">{{ item.message || '—' }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <template #footer>
      <div class="flex flex-wrap items-center justify-between gap-2 w-full">
        <span class="text-[11px] text-gray-400">
          自动按顺序匹配待上号空槽，绝不会覆盖已有账号的在线槽位。
        </span>
        <div class="flex items-center gap-2">
          <button type="button" class="btn btn-secondary" :disabled="submitting" @click="handleClose">
            关闭
          </button>
          <button
            type="button"
            class="btn btn-primary"
            :disabled="!canSubmit"
            data-testid="batch-rt-submit-btn"
            @click="handleSubmit"
          >
            {{ submitting ? '正在批量导入...' : submitButtonLabel }}
          </button>
        </div>
      </div>
    </template>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import BaseDialog from '@/components/common/BaseDialog.vue'
import { useAppStore } from '@/stores/app'
import { extractTeamErrorMessage } from '@/utils/teamFormat'
import {
  teamPoolAPI,
  type BatchImportRTResult,
  type BatchRTFileInput,
  type TeamPoolPlatformId,
  type TeamPoolSlot,
} from '@/api/teamPool'
import { adminBatchImportTeamPoolRT } from '@/api/admin/channelHealth'
import { countPendingSlotsByPlatform, previewBatchRTInput } from './teamPoolRTUtils'

const props = withDefaults(
  defineProps<{
    show: boolean
    teamId: number
    slots: TeamPoolSlot[]
    initialPlatform?: TeamPoolPlatformId
    mode?: 'team' | 'admin'
    geminiReady?: boolean
    zIndex?: number
  }>(),
  {
    initialPlatform: 'openai',
    mode: 'team',
    geminiReady: true,
    zIndex: 50,
  },
)

const emit = defineEmits<{
  close: []
  imported: [result: BatchImportRTResult]
}>()

const appStore = useAppStore()
const platform = ref<TeamPoolPlatformId>('openai')
const text = ref('')
const files = ref<BatchRTFileInput[]>([])
const skipExisting = ref(true)
const autoCreateMissing = ref(false)
const submitting = ref(false)
const submitError = ref('')
const result = ref<BatchImportRTResult | null>(null)
const fileInputRef = ref<HTMLInputElement | null>(null)

const platformChoices = computed(() => [
  { id: 'openai' as const, label: 'Codex', pending: countPendingSlotsByPlatform(props.slots, 'openai') },
  { id: 'anthropic' as const, label: 'Claude', pending: countPendingSlotsByPlatform(props.slots, 'anthropic') },
  { id: 'gemini' as const, label: 'Gemini', pending: countPendingSlotsByPlatform(props.slots, 'gemini') },
])

const pendingCount = computed(() => countPendingSlotsByPlatform(props.slots, platform.value))

const preview = computed(() => previewBatchRTInput(platform.value, text.value, files.value))

const formatHintTitle = computed(() => {
  if (platform.value === 'openai') return 'Codex 支持格式：rt_... / email----rt / auth.json / {"accounts":[...]}'
  if (platform.value === 'gemini') return 'Gemini 支持格式：1//... / email----1//... / 账号 JSON 或数组'
  return 'Claude 支持格式：OAuth / sub2api JSON（含 access_token + refresh_token）/ sessionKey / Setup Token / Console Key'
})

const formatHintDesc = computed(() => {
  if (platform.value === 'openai') return '暂不支持仅含普通 OpenAI API Key (sk-...) 的凭证；系统将自动匹配待上号空槽并拉起额度探测。'
  if (platform.value === 'gemini') return '系统会提取 refresh_token 并写入 Gemini 槽位，自动触发 Google 账号初始化。'
  return 'vm2api 暂不支持 Claude 纯 RT 单独导入；请提供含 access_token + refresh_token 的 JSON，或使用 sessionKey / Setup Token / Console Key。'
})

const textareaPlaceholder = computed(() => {
  if (platform.value === 'openai') {
    return 'user1@example.com----rt_xxxx\nrt_yyyy\n或粘贴 auth.json / {"accounts":[...]}'
  }
  if (platform.value === 'gemini') {
    return 'user1@gmail.com----1//0gXXXX\n1//0gYYYY\n或粘贴 [{"email":"...","refresh_token":"1//..."}]'
  }
  return '{"email":"...","access_token":"sk-ant-oat01-...","refresh_token":"sk-ant-ort01-..."}\nsk-ant-sid01-xxxx\n或上传 sub2api 导出 JSON 文件'
})

const canSubmit = computed(() => {
  if (submitting.value || preview.value.validCount === 0 || preview.value.total > 50) return false
  if (pendingCount.value === 0 && !(props.mode === 'admin' && autoCreateMissing.value)) return false
  return true
})

const submitButtonLabel = computed(() => {
  const n = preview.value.validCount
  if (n <= 0) return '开始匹配导入'
  return `开始匹配导入 (${n} 条)`
})

watch(
  () => props.show,
  (isOpen) => {
    if (!isOpen) return
    submitError.value = ''
    result.value = null
    autoCreateMissing.value = false
    const cand = props.initialPlatform || 'openai'
    platform.value = cand
    if (countPendingSlotsByPlatform(props.slots, cand) === 0) {
      const withPending = platformChoices.value.find((p) => p.pending > 0)
      if (withPending) platform.value = withPending.id
    }
  },
)

function selectPlatform(p: TeamPoolPlatformId) {
  platform.value = p
  submitError.value = ''
  result.value = null
}

function clearInput() {
  text.value = ''
  files.value = []
  submitError.value = ''
  result.value = null
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement
  const selected = input.files
  if (!selected?.length) return
  for (const file of Array.from(selected)) {
    try {
      const content = await file.text()
      files.value.push({ name: file.name, text: content })
    } catch {
      appStore.showError(`读取文件失败：${file.name}`)
    }
  }
  input.value = ''
}

function statusLabel(status: string): string {
  switch (status) {
    case 'imported':
      return '已导入'
    case 'skipped':
      return '已跳过'
    case 'unmatched':
      return '未匹配'
    default:
      return '失败'
  }
}

function statusPillClass(status: string): string {
  switch (status) {
    case 'imported':
      return 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
    case 'skipped':
      return 'bg-gray-100 text-gray-600 dark:bg-dark-700 dark:text-gray-300'
    case 'unmatched':
      return 'bg-amber-50 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300'
    default:
      return 'bg-red-50 text-red-700 dark:bg-red-900/40 dark:text-red-300'
  }
}

async function handleSubmit() {
  if (!canSubmit.value) return
  submitting.value = true
  submitError.value = ''
  result.value = null
  const payload = {
    platform: platform.value,
    text: text.value,
    files: files.value.length > 0 ? files.value : undefined,
    skip_existing: skipExisting.value,
    auto_create_missing: props.mode === 'admin' ? autoCreateMissing.value : undefined,
  }
  try {
    const res =
      props.mode === 'admin'
        ? await adminBatchImportTeamPoolRT(props.teamId, payload)
        : await teamPoolAPI.batchImportRT(props.teamId, payload)
    result.value = res
    if (res.imported > 0) {
      appStore.showSuccess(`批量导入完成：成功 ${res.imported} 条`)
      emit('imported', res)
    } else if (res.unmatched > 0) {
      appStore.showWarning(`无可用空槽，${res.unmatched} 条未匹配`)
    } else {
      appStore.showWarning(`未成功导入账号（跳过 ${res.skipped}，失败 ${res.failed}）`)
    }
  } catch (err) {
    submitError.value = extractTeamErrorMessage(err, '批量 RT 导入失败')
  } finally {
    submitting.value = false
  }
}

function handleClose() {
  if (submitting.value) return
  emit('close')
}
</script>
