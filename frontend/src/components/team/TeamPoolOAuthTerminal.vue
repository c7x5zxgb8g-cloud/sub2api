<template>
  <div class="space-y-4" data-testid="oauth-terminal-panel">
    <!-- 1. 4-step progress strip -->
    <ol class="grid grid-cols-2 gap-2 sm:grid-cols-4" aria-label="授权步骤">
      <li
        v-for="step in progressSteps"
        :key="step.index"
        class="flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[11px] transition-colors"
        :class="currentStep === step.index
          ? 'border-primary-500 bg-primary-50/70 font-medium text-primary-800 dark:bg-primary-900/30 dark:text-primary-200'
          : currentStep > step.index
            ? 'border-emerald-300 bg-emerald-50/60 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200'
            : 'border-gray-200 bg-gray-50/70 text-gray-500 dark:border-dark-600 dark:bg-dark-800/50 dark:text-gray-400'"
      >
        <span
          class="inline-flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold"
          :class="currentStep === step.index
            ? 'bg-primary-600 text-white'
            : currentStep > step.index
              ? 'bg-emerald-600 text-white'
              : 'bg-gray-200 text-gray-600 dark:bg-dark-600 dark:text-gray-300'"
        >
          {{ step.index }}
        </span>
        <span class="truncate">{{ step.label }}</span>
      </li>
    </ol>

    <!-- 2. Authorization Link Card -->
    <div
      v-if="authUrl"
      class="space-y-2.5 rounded-xl border border-emerald-300 bg-emerald-50/60 p-3.5 dark:border-emerald-700/70 dark:bg-emerald-950/25"
      data-testid="oauth-terminal-link-card"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <div class="flex items-center gap-2 text-xs font-semibold text-emerald-900 dark:text-emerald-200">
          <span class="h-2 w-2 rounded-full bg-emerald-500" />
          <span>{{ linkLabel }}</span>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <button
            type="button"
            class="inline-flex items-center gap-1 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-50 dark:border-emerald-700 dark:bg-dark-800 dark:text-emerald-200 dark:hover:bg-emerald-900/40"
            data-testid="oauth-terminal-copy-btn"
            @click="handleCopyAuthUrl"
          >
            {{ copied ? '已复制链接' : '复制链接' }}
          </button>
          <a
            :href="authUrl"
            target="_blank"
            rel="noopener noreferrer"
            class="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-emerald-700"
            data-testid="oauth-terminal-open-link"
          >
            {{ openLinkLabel }}
          </a>
        </div>
      </div>

      <input
        :value="authUrl"
        type="text"
        readonly
        class="w-full rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 font-mono text-xs text-gray-800 focus:border-emerald-500 focus:outline-none dark:border-emerald-800 dark:bg-dark-900 dark:text-emerald-100"
        data-testid="oauth-terminal-auth-url-input"
        @focus="selectAll"
      />

      <p class="text-[11px] leading-4 text-emerald-800/90 dark:text-emerald-300/90">
        请在使用此环境绑定代理的浏览器中打开链接。登录完成后回到此页面，粘贴回调链接或授权码。
      </p>
    </div>

    <div
      v-else-if="!loginCompleted"
      class="flex items-center gap-2.5 rounded-xl border border-dashed border-gray-300 bg-gray-50/70 px-3.5 py-3 text-xs text-gray-600 dark:border-dark-600 dark:bg-dark-800/40 dark:text-gray-300"
      data-testid="oauth-terminal-waiting"
    >
      <span
        class="h-2 w-2 shrink-0 rounded-full"
        :class="wsState === 'connected' ? 'animate-pulse bg-emerald-500' : wsState === 'connecting' ? 'animate-pulse bg-amber-500' : 'bg-gray-400'"
      />
      <span>
        {{ wsState === 'connecting' ? '正在连接授权终端…' : wsState === 'connected' ? waitingLinkText : '终端未连接，请点击「重启终端」建立会话' }}
      </span>
    </div>

    <!-- 3. Callback URL / Auth Code Paste Form -->
    <form class="space-y-2.5 rounded-xl border border-gray-200 bg-white p-3.5 dark:border-dark-600 dark:bg-dark-800/60" @submit.prevent="handleSubmitCode">
      <label class="block text-xs font-medium text-gray-800 dark:text-gray-200">
        {{ callbackLabel }}
      </label>
      <div class="flex flex-col gap-2 sm:flex-row">
        <input
          v-model="callbackInput"
          type="text"
          maxlength="3500"
          autocomplete="off"
          spellcheck="false"
          class="input flex-1 font-mono text-xs"
          :placeholder="callbackPlaceholder"
          :disabled="loginCompleted"
          data-testid="oauth-terminal-callback-input"
        />
        <div class="flex shrink-0 items-center gap-2">
          <button
            type="submit"
            class="btn btn-primary h-9 px-3 text-xs whitespace-nowrap"
            :disabled="wsState !== 'connected' || !callbackInput.trim() || submittingCode || loginCompleted"
            data-testid="oauth-terminal-submit-btn"
          >
            {{ submittingCode ? '等待确认…' : '回填授权码' }}
          </button>
          <button
            type="button"
            class="btn btn-secondary h-9 px-3 text-xs whitespace-nowrap"
            data-testid="oauth-terminal-restart-btn"
            @click="handleRestart"
          >
            重启终端
          </button>
        </div>
      </div>

      <p
        v-if="errorMessage"
        role="alert"
        class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800/70 dark:bg-red-950/30 dark:text-red-300"
        data-testid="oauth-terminal-error"
      >
        {{ errorMessage }}
      </p>

      <p
        v-if="loginCompleted"
        role="status"
        class="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-800 dark:border-emerald-800/70 dark:bg-emerald-950/30 dark:text-emerald-200"
        data-testid="oauth-terminal-success"
      >
        已完成授权换票，正在进入上线初始化…
      </p>
    </form>

    <!-- 4. Embedded Live Terminal -->
    <div class="overflow-hidden rounded-xl border border-gray-800 bg-[#0b0d10] text-gray-100">
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-gray-800 bg-gray-900/90 px-3 py-2 text-[11px]">
        <div class="flex items-center gap-2">
          <span
            class="inline-block h-2 w-2 rounded-full"
            :class="wsState === 'connected' ? 'bg-emerald-400' : wsState === 'connecting' ? 'animate-pulse bg-amber-400' : 'bg-gray-500'"
          />
          <span class="font-medium text-gray-200">{{ statusText }}</span>
          <span v-if="exitCode !== null" class="text-gray-400">(exit {{ exitCode }})</span>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <button
            v-if="wsState === 'connected'"
            type="button"
            class="rounded border border-gray-700 px-2 py-0.5 text-gray-300 transition-colors hover:bg-gray-800 hover:text-white"
            @click="sendCtrlC"
          >
            发送 Ctrl+C
          </button>
          <button
            v-if="wsState === 'closed' || wsState === 'error'"
            type="button"
            class="rounded border border-emerald-700 px-2 py-0.5 text-emerald-300 transition-colors hover:bg-emerald-900/40"
            @click="connect"
          >
            重新连接
          </button>
          <button
            type="button"
            class="rounded border border-gray-700 px-2 py-0.5 text-gray-300 transition-colors hover:bg-gray-800 hover:text-white"
            @click="manualInputOpen = !manualInputOpen"
          >
            {{ manualInputOpen ? '收起手动输入' : '手动输入' }}
          </button>
        </div>
      </div>

      <pre
        ref="terminalOutputRef"
        class="h-60 overflow-auto whitespace-pre-wrap break-all p-3 font-mono text-[11px] leading-5 text-emerald-100/95"
        data-testid="oauth-terminal-output"
      >{{ cleanOutput || (wsState === 'connecting' ? '正在建立终端连接…' : '等待终端输出…') }}</pre>

      <form
        v-if="manualInputOpen"
        class="flex items-center gap-2 border-t border-gray-800 bg-gray-900/80 p-2"
        @submit.prevent="handleSendManualLine"
      >
        <input
          v-model="manualInput"
          type="text"
          autocomplete="off"
          spellcheck="false"
          placeholder="输入命令或按键内容后回车发送"
          class="flex-1 rounded border border-gray-700 bg-gray-950 px-2.5 py-1 font-mono text-xs text-gray-100 placeholder-gray-500 focus:border-emerald-500 focus:outline-none"
          :disabled="wsState !== 'connected'"
        />
        <button
          type="submit"
          class="rounded bg-emerald-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
          :disabled="wsState !== 'connected'"
        >
          发送
        </button>
      </form>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { teamPoolAPI } from '@/api/teamPool'
import { useClipboard } from '@/composables/useClipboard'
import { useAppStore } from '@/stores/app'
import {
  TERMINAL_PING_FRAME,
  buildOAuthCodeSubmitFrame,
  buildTerminalInputFrame,
  extractOAuthAuthorizeUrl,
  feedOAuthUrlStream,
  parseOAuthCallbackInput,
  parseTerminalControlMessage,
  stripTerminalAnsi,
  type OAuthTerminalProvider,
} from './teamPoolOAuthTerminalUtils'

const props = withDefaults(
  defineProps<{
    teamId: number
    vmId: string
    provider?: OAuthTerminalProvider
    autoConnect?: boolean
  }>(),
  {
    provider: 'gemini',
    autoConnect: true,
  },
)

const emit = defineEmits<{
  (e: 'login-success', payload: { environment?: Record<string, unknown> }): void
}>()

const appStore = useAppStore()
const { copied, copyToClipboard } = useClipboard()

const wsState = ref<'idle' | 'connecting' | 'connected' | 'closed' | 'error'>('idle')
const authUrl = ref('')
const rawOutput = ref('')
const callbackInput = ref('')
const submittingCode = ref(false)
const loginCompleted = ref(false)
const errorMessage = ref('')
const exitCode = ref<number | null>(null)
const manualInputOpen = ref(false)
const manualInput = ref('')
const terminalOutputRef = ref<HTMLElement | null>(null)

let socket: WebSocket | null = null
let pingTimer: ReturnType<typeof setInterval> | null = null
let flushTimer: ReturnType<typeof setTimeout> | null = null
let pendingUrlBuffer = ''
let textDecoder: TextDecoder | null = null
let isDisposed = false

const progressSteps = [
  { index: 1, label: '准备中' },
  { index: 2, label: '打开链接登录' },
  { index: 3, label: '粘贴回调链接或授权码' },
  { index: 4, label: '完成' },
]

const currentStep = computed(() => {
  if (loginCompleted.value) return 4
  if (submittingCode.value || (authUrl.value && callbackInput.value.trim())) return 3
  if (authUrl.value) return 2
  return 1
})

const linkLabel = computed(() =>
  props.provider === 'claude' ? 'Claude 授权链接' : 'Google 授权链接',
)

const openLinkLabel = computed(() =>
  props.provider === 'claude' ? '打开授权页' : '打开 Google 授权页',
)

const waitingLinkText = computed(() =>
  props.provider === 'claude'
    ? '正在等待终端输出 Claude 授权链接…'
    : '正在等待终端输出 Google 授权链接…',
)

const callbackLabel = computed(() =>
  props.provider === 'claude' ? '回调链接或 code#state' : '浏览器显示的授权码或完整回调链接',
)

const callbackPlaceholder = computed(() =>
  props.provider === 'claude'
    ? '粘贴 https://platform.claude.com/oauth/code/callback?... 或 code#state'
    : '粘贴 https://antigravity.google/oauth-callback?code=... 或授权码',
)

const statusText = computed(() => {
  switch (wsState.value) {
    case 'connected':
      return '已连接'
    case 'connecting':
      return '连接中…'
    case 'error':
      return '已断开'
    case 'closed':
      return '已断开'
    default:
      return '未连接'
  }
})

const cleanOutput = computed(() => stripTerminalAnsi(rawOutput.value))

function selectAll(event: FocusEvent): void {
  const input = event.target as HTMLInputElement | null
  input?.select()
}

async function handleCopyAuthUrl(): Promise<void> {
  if (!authUrl.value) return
  await copyToClipboard(authUrl.value, '已复制授权链接')
}

function clearTimers(): void {
  if (pingTimer) {
    clearInterval(pingTimer)
    pingTimer = null
  }
  if (flushTimer) {
    clearTimeout(flushTimer)
    flushTimer = null
  }
}

function disconnect(): void {
  clearTimers()
  if (socket) {
    try {
      socket.onopen = null
      socket.onmessage = null
      socket.onerror = null
      socket.onclose = null
      socket.close()
    } catch {
      // ignore close errors
    }
    socket = null
  }
  textDecoder = null
  if (wsState.value === 'connected' || wsState.value === 'connecting') {
    wsState.value = 'closed'
  }
}

function sendPing(): void {
  if (socket && socket.readyState === WebSocket.OPEN) {
    try {
      socket.send(TERMINAL_PING_FRAME)
    } catch {
      // ignore send errors
    }
  }
}

function scheduleUrlFlush(): void {
  if (authUrl.value) return
  if (flushTimer) clearTimeout(flushTimer)
  flushTimer = setTimeout(() => {
    flushTimer = null
    if (authUrl.value || !pendingUrlBuffer) return
    const found = extractOAuthAuthorizeUrl(pendingUrlBuffer, true, props.provider)
    if (found) {
      authUrl.value = found
      pendingUrlBuffer = ''
    }
  }, 350)
}

function appendChunk(chunk: string): void {
  if (!chunk) return
  const maxLen = 32000
  const combined = rawOutput.value + chunk
  rawOutput.value = combined.length > maxLen ? combined.slice(combined.length - maxLen) : combined

  if (!authUrl.value) {
    const res = feedOAuthUrlStream(pendingUrlBuffer, chunk, props.provider)
    pendingUrlBuffer = res.pending
    if (res.url) {
      authUrl.value = res.url
      pendingUrlBuffer = ''
      if (flushTimer) {
        clearTimeout(flushTimer)
        flushTimer = null
      }
    } else {
      scheduleUrlFlush()
    }
  }

  void nextTick(() => {
    if (terminalOutputRef.value) {
      terminalOutputRef.value.scrollTop = terminalOutputRef.value.scrollHeight
    }
  })
}

function connect(): void {
  if (isDisposed || !props.teamId || !props.vmId || typeof WebSocket === 'undefined') return
  disconnect()
  errorMessage.value = ''
  exitCode.value = null
  wsState.value = 'connecting'
  pendingUrlBuffer = ''
  textDecoder = new TextDecoder()

  const url = teamPoolAPI.shellWsUrl(props.teamId, props.vmId, {
    login: true,
    cols: 120,
    rows: 32,
  })
  let ws: WebSocket
  try {
    ws = new WebSocket(url)
    ws.binaryType = 'arraybuffer'
  } catch {
    wsState.value = 'error'
    errorMessage.value = '无法建立授权终端连接'
    return
  }

  socket = ws

  ws.onopen = () => {
    if (socket !== ws) return
    wsState.value = 'connected'
    if (pingTimer) clearInterval(pingTimer)
    pingTimer = setInterval(sendPing, 15000)
  }

  ws.onmessage = (event) => {
    if (socket !== ws) return
    if (event.data instanceof ArrayBuffer) {
      const decoder = textDecoder ?? new TextDecoder()
      textDecoder = decoder
      const text = decoder.decode(new Uint8Array(event.data), { stream: true })
      appendChunk(text)
      return
    }
    if (typeof event.data === 'string') {
      const ctrl = parseTerminalControlMessage(event.data)
      if (ctrl) {
        if (ctrl.t === 'pong') return
        if (ctrl.t === 'login') {
          loginCompleted.value = true
          submittingCode.value = false
          errorMessage.value = ''
          clearTimers()
          appStore.showSuccess(
            props.provider === 'claude' ? '已完成 Claude 授权登录' : '已完成 Google 授权登录',
          )
          emit('login-success', { environment: ctrl.environment })
          return
        }
        if (ctrl.t === 'error') {
          submittingCode.value = false
          errorMessage.value = ctrl.message
          return
        }
        if (ctrl.t === 'exit') {
          submittingCode.value = false
          exitCode.value = ctrl.code
          if (!loginCompleted.value && ctrl.code !== 0) {
            errorMessage.value = `授权终端已退出（exit ${ctrl.code ?? 'unknown'}），可点击「重启终端」重试`
          }
          return
        }
      }
      // Fallback: plain text frame
      appendChunk(event.data)
    }
  }

  ws.onerror = () => {
    if (socket !== ws) return
    submittingCode.value = false
    wsState.value = 'error'
    if (!loginCompleted.value) {
      errorMessage.value = '终端连接异常，请点击「重启终端」重试'
    }
  }

  ws.onclose = () => {
    if (socket !== ws) return
    clearTimers()
    socket = null
    submittingCode.value = false
    if (wsState.value !== 'error') {
      wsState.value = 'closed'
    }
  }
}

function handleRestart(): void {
  authUrl.value = ''
  rawOutput.value = ''
  callbackInput.value = ''
  submittingCode.value = false
  loginCompleted.value = false
  errorMessage.value = ''
  exitCode.value = null
  pendingUrlBuffer = ''
  connect()
}

function handleSubmitCode(): void {
  if (!socket || socket.readyState !== WebSocket.OPEN || submittingCode.value || loginCompleted.value) {
    return
  }
  const parsed = parseOAuthCallbackInput(callbackInput.value, props.provider)
  if (!parsed) {
    errorMessage.value =
      props.provider === 'claude'
        ? '未识别到有效的回调链接或 code#state，请重新粘贴完整内容'
        : '未识别到有效的回调链接或授权码，请检查是否包含 code 参数或取消授权错误'
    return
  }
  errorMessage.value = ''
  submittingCode.value = true
  try {
    socket.send(buildOAuthCodeSubmitFrame(parsed))
  } catch {
    submittingCode.value = false
    errorMessage.value = '发送授权码失败，请重试或重启终端'
  }
}

function sendCtrlC(): void {
  if (!socket || socket.readyState !== WebSocket.OPEN) return
  try {
    socket.send(buildTerminalInputFrame('\x03', true))
  } catch {
    // ignore send errors
  }
}

function handleSendManualLine(): void {
  if (!socket || socket.readyState !== WebSocket.OPEN) return
  const line = manualInput.value
  manualInput.value = ''
  try {
    socket.send(buildTerminalInputFrame(`${line}\r`, true))
  } catch {
    // ignore send errors
  }
}

function handleVisibilityOrOnline(): void {
  if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return
  sendPing()
}

watch(
  () => [props.teamId, props.vmId, props.provider] as const,
  () => {
    if (props.autoConnect) {
      handleRestart()
    } else {
      disconnect()
    }
  },
)

onMounted(() => {
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', handleVisibilityOrOnline)
  }
  if (typeof window !== 'undefined') {
    window.addEventListener('online', handleVisibilityOrOnline)
  }
  if (props.autoConnect) {
    connect()
  }
})

onUnmounted(() => {
  isDisposed = true
  if (typeof document !== 'undefined') {
    document.removeEventListener('visibilitychange', handleVisibilityOrOnline)
  }
  if (typeof window !== 'undefined') {
    window.removeEventListener('online', handleVisibilityOrOnline)
  }
  disconnect()
})
</script>
