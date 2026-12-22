<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import Icon from '@/components/icons/Icon.vue'
import PlatformIcon from '@/components/common/PlatformIcon.vue'
import type { GroupPlatform } from '@/types'

type ProtocolId = 'claude' | 'openai' | 'gemini' | 'domestic'

interface ProtocolSpec {
  id: ProtocolId
  platform: GroupPlatform
  iconClass: string
  tabKey: string
  label: string
  method: string
  path: string
  upstreamName: string
  requestLines: Array<{
    tokens: Array<{ text: string; tone: 'muted' | 'accent' | 'plain' | 'string' | 'key' }>
  }>
  responseJson: string
}

const props = withDefaults(
  defineProps<{
    siteName?: string
  }>(),
  {
    siteName: '三人行',
  },
)

const { t } = useI18n()

const activeProtocol = ref<ProtocolId>('claude')
const copied = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | null = null

const baseUrl = computed(() => {
  if (typeof window !== 'undefined' && window.location?.origin) {
    const origin = window.location.origin
    if (origin.startsWith('http://') || origin.startsWith('https://')) {
      return origin
    }
  }
  return 'https://gateway.example.com'
})

const protocols = computed<ProtocolSpec[]>(() => {
  const origin = baseUrl.value

  return [
    {
      id: 'claude',
      platform: 'anthropic',
      iconClass: 'text-[#D97757] dark:text-[#E59277]',
      tabKey: 'home.enterprise.workbench.tabs.claude',
      label: 'Claude',
      method: 'POST',
      path: '/v1/messages',
      upstreamName: 'Upstream Pool · Claude',
      requestLines: [
        {
          tokens: [
            { text: 'curl ', tone: 'accent' },
            { text: `${origin}/v1/messages`, tone: 'string' },
            { text: ' \\', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '  -H ', tone: 'muted' },
            { text: '"x-api-key: $API_KEY"', tone: 'string' },
            { text: ' \\', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '  -H ', tone: 'muted' },
            { text: '"anthropic-version: 2023-06-01"', tone: 'string' },
            { text: ' \\', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '  -H ', tone: 'muted' },
            { text: '"content-type: application/json"', tone: 'string' },
            { text: ' \\', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '  -d ', tone: 'muted' },
            { text: "'{", tone: 'plain' },
          ],
        },
        {
          tokens: [
            { text: '    "model"', tone: 'key' },
            { text: ': ', tone: 'muted' },
            { text: '"claude-sonnet-4-20250514"', tone: 'string' },
            { text: ',', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '    "max_tokens"', tone: 'key' },
            { text: ': ', tone: 'muted' },
            { text: '1024', tone: 'accent' },
            { text: ',', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '    "messages"', tone: 'key' },
            { text: ': [', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '      { ', tone: 'muted' },
            { text: '"role"', tone: 'key' },
            { text: ': ', tone: 'muted' },
            { text: '"user"', tone: 'string' },
            { text: ', ', tone: 'muted' },
            { text: '"content"', tone: 'key' },
            { text: ': ', tone: 'muted' },
            { text: '"Ping"', tone: 'string' },
            { text: ' }', tone: 'muted' },
          ],
        },
        {
          tokens: [{ text: '    ]', tone: 'muted' }],
        },
        {
          tokens: [{ text: "  }'", tone: 'plain' }],
        },
      ],
      responseJson: JSON.stringify(
        {
          id: 'msg_01SRX9f4Kp',
          type: 'message',
          role: 'assistant',
          model: 'claude-sonnet-4-20250514',
          content: [{ type: 'text', text: 'Gateway routing ready.' }],
          usage: { input_tokens: 16, output_tokens: 12 },
        },
        null,
        2,
      ),
    },
    {
      id: 'openai',
      platform: 'openai',
      iconClass: 'text-[#1D1D1D] dark:text-[#F5F5F2]',
      tabKey: 'home.enterprise.workbench.tabs.openai',
      label: 'OpenAI',
      method: 'POST',
      path: '/v1/responses',
      upstreamName: 'Upstream Pool · OpenAI',
      requestLines: [
        {
          tokens: [
            { text: 'curl ', tone: 'accent' },
            { text: `${origin}/v1/responses`, tone: 'string' },
            { text: ' \\', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '  -H ', tone: 'muted' },
            { text: '"Authorization: Bearer $API_KEY"', tone: 'string' },
            { text: ' \\', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '  -H ', tone: 'muted' },
            { text: '"Content-Type: application/json"', tone: 'string' },
            { text: ' \\', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '  -d ', tone: 'muted' },
            { text: "'{", tone: 'plain' },
          ],
        },
        {
          tokens: [
            { text: '    "model"', tone: 'key' },
            { text: ': ', tone: 'muted' },
            { text: '"gpt-4.1"', tone: 'string' },
            { text: ',', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '    "input"', tone: 'key' },
            { text: ': ', tone: 'muted' },
            { text: '"Summarize gateway status."', tone: 'string' },
          ],
        },
        {
          tokens: [{ text: "  }'", tone: 'plain' }],
        },
      ],
      responseJson: JSON.stringify(
        {
          id: 'resp_01SRX2m8Qa',
          object: 'response',
          model: 'gpt-4.1',
          output: [
            {
              type: 'message',
              role: 'assistant',
              content: [{ type: 'output_text', text: 'Gateway routing ready.' }],
            },
          ],
          usage: { input_tokens: 18, output_tokens: 10, total_tokens: 28 },
        },
        null,
        2,
      ),
    },
    {
      id: 'gemini',
      platform: 'gemini',
      iconClass: 'text-[#4285F4] dark:text-[#73A7FF]',
      tabKey: 'home.enterprise.workbench.tabs.gemini',
      label: 'Gemini',
      method: 'POST',
      path: '/v1beta/models/gemini-2.5-pro:generateContent',
      upstreamName: 'Upstream Pool · Gemini',
      requestLines: [
        {
          tokens: [
            { text: 'curl ', tone: 'accent' },
            { text: `${origin}/v1beta/models/gemini-2.5-pro:generateContent`, tone: 'string' },
            { text: ' \\', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '  -H ', tone: 'muted' },
            { text: '"x-goog-api-key: $API_KEY"', tone: 'string' },
            { text: ' \\', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '  -H ', tone: 'muted' },
            { text: '"Content-Type: application/json"', tone: 'string' },
            { text: ' \\', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '  -d ', tone: 'muted' },
            { text: "'{", tone: 'plain' },
          ],
        },
        {
          tokens: [
            { text: '    "contents"', tone: 'key' },
            { text: ': [{', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '      "parts"', tone: 'key' },
            { text: ': [{ ', tone: 'muted' },
            { text: '"text"', tone: 'key' },
            { text: ': ', tone: 'muted' },
            { text: '"Ping"', tone: 'string' },
            { text: ' }]', tone: 'muted' },
          ],
        },
        {
          tokens: [{ text: '    }]', tone: 'muted' }],
        },
        {
          tokens: [{ text: "  }'", tone: 'plain' }],
        },
      ],
      responseJson: JSON.stringify(
        {
          candidates: [
            {
              content: {
                role: 'model',
                parts: [{ text: 'Gateway routing ready.' }],
              },
              finishReason: 'STOP',
            },
          ],
          usageMetadata: {
            promptTokenCount: 14,
            candidatesTokenCount: 10,
            totalTokenCount: 24,
          },
        },
        null,
        2,
      ),
    },
    {
      id: 'domestic',
      platform: 'deepseek',
      iconClass: 'text-[#4D6BFE] dark:text-[#758EFF]',
      tabKey: 'home.enterprise.workbench.tabs.domestic',
      label: 'CN Models',
      method: 'POST',
      path: '/v1/chat/completions',
      upstreamName: 'Domestic Pool · DeepSeek',
      requestLines: [
        {
          tokens: [
            { text: '# Switch model: qwen-max / kimi-k2 / glm-4.5 / doubao / minimax', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: 'curl ', tone: 'accent' },
            { text: `${origin}/v1/chat/completions`, tone: 'string' },
            { text: ' \\', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '  -H ', tone: 'muted' },
            { text: '"Authorization: Bearer $API_KEY"', tone: 'string' },
            { text: ' \\', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '  -H ', tone: 'muted' },
            { text: '"Content-Type: application/json"', tone: 'string' },
            { text: ' \\', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '  -d ', tone: 'muted' },
            { text: "'{", tone: 'plain' },
          ],
        },
        {
          tokens: [
            { text: '    "model"', tone: 'key' },
            { text: ': ', tone: 'muted' },
            { text: '"deepseek-chat"', tone: 'string' },
            { text: ',', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '    "messages"', tone: 'key' },
            { text: ': [', tone: 'muted' },
          ],
        },
        {
          tokens: [
            { text: '      { ', tone: 'muted' },
            { text: '"role"', tone: 'key' },
            { text: ': ', tone: 'muted' },
            { text: '"user"', tone: 'string' },
            { text: ', ', tone: 'muted' },
            { text: '"content"', tone: 'key' },
            { text: ': ', tone: 'muted' },
            { text: '"Ping"', tone: 'string' },
            { text: ' }', tone: 'muted' },
          ],
        },
        {
          tokens: [{ text: '    ]', tone: 'muted' }],
        },
        {
          tokens: [{ text: "  }'", tone: 'plain' }],
        },
      ],
      responseJson: JSON.stringify(
        {
          id: 'chatcmpl-01SRX8d2Cn',
          object: 'chat.completion',
          model: 'deepseek-chat',
          choices: [
            {
              index: 0,
              message: { role: 'assistant', content: 'Gateway routing ready.' },
              finish_reason: 'stop',
            },
          ],
          usage: { prompt_tokens: 12, completion_tokens: 8, total_tokens: 20 },
        },
        null,
        2,
      ),
    },
  ]
})

const currentSpec = computed(
  () => protocols.value.find((item) => item.id === activeProtocol.value) ?? protocols.value[0],
)

const rawSnippet = computed(() =>
  currentSpec.value.requestLines
    .map((line) => line.tokens.map((token) => token.text).join(''))
    .join('\n'),
)

function toneClass(tone: 'muted' | 'accent' | 'plain' | 'string' | 'key'): string {
  switch (tone) {
    case 'accent':
      return 'text-[#F07C3D]'
    case 'key':
      return 'text-[#D4D4D8]'
    case 'string':
      return 'text-[#F3EFEA]'
    case 'muted':
      return 'text-[#8B8F98]'
    default:
      return 'text-[#E4E4E7]'
  }
}

function selectProtocol(id: ProtocolId) {
  activeProtocol.value = id
  copied.value = false
  if (copyTimer) {
    clearTimeout(copyTimer)
    copyTimer = null
  }
}

async function copySnippet() {
  const text = rawSnippet.value
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
    } else {
      const textarea = document.createElement('textarea')
      textarea.value = text
      textarea.setAttribute('readonly', '')
      textarea.style.position = 'fixed'
      textarea.style.opacity = '0'
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
    }
    copied.value = true
    if (copyTimer) clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copied.value = false
    }, 1800)
  } catch {
    copied.value = false
  }
}

onBeforeUnmount(() => {
  if (copyTimer) clearTimeout(copyTimer)
})
</script>

<template>
  <div
    class="w-full min-w-0 overflow-hidden rounded-lg border border-[#E7E5E0] bg-white shadow-[0_18px_40px_-24px_rgba(29,29,29,0.18)] dark:border-[#26292E] dark:bg-[#15171A] dark:shadow-[0_24px_50px_-24px_rgba(0,0,0,0.65)]"
  >
    <!-- Workbench Top Bar -->
    <div
      class="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E5E0] px-4 py-3 dark:border-[#26292E]"
    >
      <div class="flex min-w-0 items-center gap-2">
        <svg class="h-2.5 w-2.5 shrink-0" viewBox="0 0 12 12" aria-hidden="true">
          <polygon points="6,0 12,6 6,12 0,6" class="fill-[#E86F2D] dark:fill-[#F07C3D]" />
        </svg>
        <span class="truncate text-xs font-semibold tracking-tight text-[#1D1D1D] dark:text-[#F5F5F2]">
          {{ t('home.enterprise.workbench.title') }}
        </span>
      </div>

      <!-- Protocol Tabs -->
      <div
        role="tablist"
        aria-label="API Protocols"
        class="flex flex-wrap items-center gap-0.5 sm:gap-1"
      >
        <button
          v-for="spec in protocols"
          :key="spec.id"
          type="button"
          role="tab"
          :aria-selected="activeProtocol === spec.id"
          :data-testid="`workbench-tab-${spec.id}`"
          class="relative inline-flex items-center gap-1 whitespace-nowrap border-b-2 px-1.5 py-1.5 text-[11px] font-medium transition-colors sm:gap-1.5 sm:px-2.5 sm:text-xs"
          :class="
            activeProtocol === spec.id
              ? 'border-[#E86F2D] text-[#1D1D1D] dark:border-[#F07C3D] dark:text-[#F5F5F2]'
              : 'border-transparent text-[#57534E] hover:text-[#1D1D1D] dark:text-[#A1A1AA] dark:hover:text-[#F5F5F2]'
          "
          @click="selectProtocol(spec.id)"
        >
          <PlatformIcon :platform="spec.platform" size="xs" :class="spec.iconClass" />
          <span>{{ t(spec.tabKey) }}</span>
        </button>
      </div>
    </div>

    <!-- Endpoint Strip -->
    <div
      class="flex items-center justify-between gap-3 border-b border-[#E7E5E0] bg-[#F2F0EC] px-4 py-2.5 dark:border-[#26292E] dark:bg-[#1B1E23]"
    >
      <div class="flex min-w-0 items-center gap-2.5">
        <span
          class="shrink-0 rounded-sm border border-[#E86F2D]/30 bg-[#E86F2D]/10 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider text-[#C24E12] dark:border-[#F07C3D]/35 dark:bg-[#F07C3D]/15 dark:text-[#F07C3D]"
        >
          {{ currentSpec.method }}
        </span>
        <span
          data-testid="workbench-endpoint"
          class="truncate font-mono text-xs text-[#1D1D1D] dark:text-[#F5F5F2]"
          :title="currentSpec.path"
        >
          {{ currentSpec.path }}
        </span>
      </div>

      <button
        type="button"
        data-testid="workbench-copy"
        class="inline-flex shrink-0 items-center gap-1.5 rounded border border-[#D6D3CD] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1D1D1D] transition-colors hover:border-[#1D1D1D] dark:border-[#2E3238] dark:bg-[#15171A] dark:text-[#F5F5F2] dark:hover:border-[#52525B]"
        @click="copySnippet"
      >
        <Icon :name="copied ? 'check' : 'copy'" size="xs" />
        <span>{{
          copied ? t('home.enterprise.workbench.copied') : t('home.enterprise.workbench.copy')
        }}</span>
      </button>
    </div>

    <!-- Request Code Surface -->
    <div class="overflow-x-auto border-b border-[#26292E] bg-[#141619] px-4 py-4">
      <pre
        class="m-0 font-mono text-[12px] leading-[1.7] text-[#E4E4E7] [font-variant-numeric:tabular-nums]"
      ><code><span
        v-for="(line, lineIdx) in currentSpec.requestLines"
        :key="`${currentSpec.id}-${lineIdx}`"
        class="block whitespace-pre"
      ><span
          v-for="(token, tokenIdx) in line.tokens"
          :key="tokenIdx"
          :class="toneClass(token.tone)"
        >{{ token.text }}</span></span></code></pre>
    </div>

    <!-- Response Preview -->
    <div class="bg-[#0F1114] px-4 py-3.5">
      <div class="mb-2 flex items-center justify-between gap-2">
        <div class="flex items-center gap-2">
          <span class="font-mono text-[10px] font-medium tracking-[0.08em] text-[#8B8F98]">
            RESPONSE
          </span>
          <span
            class="inline-flex items-center gap-1 rounded-sm bg-emerald-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-400 tabular-nums"
          >
            <span class="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            200 OK
          </span>
        </div>
        <span class="font-mono text-[10px] text-[#71717A]">application/json</span>
      </div>
      <pre
        data-testid="workbench-response"
        class="m-0 overflow-x-auto font-mono text-[11.5px] leading-[1.6] text-[#D4D4D8] tabular-nums"
      ><code>{{ currentSpec.responseJson }}</code></pre>
    </div>

    <!-- Routing Status Bar -->
    <div
      class="flex flex-wrap items-center justify-between gap-2 border-t border-[#E7E5E0] bg-[#F2F0EC] px-4 py-2.5 text-[11px] dark:border-[#26292E] dark:bg-[#1B1E23]"
    >
      <div class="flex min-w-0 flex-wrap items-center gap-1.5 font-mono text-[#57534E] dark:text-[#A1A1AA]">
        <span>SDK</span>
        <span aria-hidden="true" class="text-[#C24E12] dark:text-[#F07C3D]">→</span>
        <span class="font-semibold text-[#1D1D1D] dark:text-[#F5F5F2]">{{ props.siteName }} Gateway</span>
        <span aria-hidden="true" class="text-[#C24E12] dark:text-[#F07C3D]">→</span>
        <span>{{ currentSpec.upstreamName }}</span>
      </div>
      <span class="shrink-0 font-mono font-medium text-emerald-700 tabular-nums dark:text-emerald-400">
        200 OK
      </span>
    </div>
  </div>
  <p class="mt-2.5 text-xs leading-relaxed text-[#57534E] dark:text-[#A1A1AA]">
    {{ t('home.enterprise.workbench.note') }}
  </p>
</template>
