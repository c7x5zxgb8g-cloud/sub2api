<template>
  <BaseDialog
    :show="show"
    :title="t('admin.accounts.quickUpstream.title')"
    :description="t('admin.accounts.quickUpstream.subtitle')"
    width="wide"
    @close="handleClose"
  >
    <form id="quick-upstream-form" class="space-y-5" @submit.prevent="handleSubmit">
      <!-- 1. Protocol Preset -->
      <section class="space-y-3">
        <label class="input-label mb-0">{{ t('admin.accounts.quickUpstream.protocolLabel') }}</label>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          <button
            v-for="item in presetCards"
            :key="item.id"
            type="button"
            :data-testid="`quick-preset-${item.id}`"
            :class="[
              'flex flex-col items-start rounded-xl border-2 px-3.5 py-2.5 text-left transition-all',
              preset === item.id
                ? 'border-primary-500 bg-primary-50/70 text-primary-900 dark:border-primary-400 dark:bg-primary-950/30 dark:text-primary-100'
                : 'border-gray-200 bg-white text-gray-800 hover:border-gray-300 dark:border-dark-600 dark:bg-dark-800 dark:text-gray-200 dark:hover:border-dark-500'
            ]"
            @click="selectPreset(item.id)"
          >
            <div class="flex w-full items-center justify-between gap-2">
              <span class="text-sm font-semibold">{{ item.title }}</span>
              <Icon
                v-if="preset === item.id"
                name="checkCircle"
                size="sm"
                class="shrink-0 text-primary-500 dark:text-primary-400"
              />
            </div>
            <span class="mt-0.5 text-xs text-gray-500 dark:text-gray-400">{{ item.desc }}</span>
          </button>
        </div>

        <!-- Sub-selector for Gateway -->
        <div
          v-if="preset === 'gateway'"
          class="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 dark:border-dark-600 dark:bg-dark-800"
        >
          <span class="text-xs font-medium text-gray-600 dark:text-gray-300">
            {{ t('admin.accounts.quickUpstream.gatewayKindLabel') }}
          </span>
          <button
            type="button"
            data-testid="quick-gateway-new-api"
            :class="[
              'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              gatewayKind === 'new_api'
                ? 'bg-primary-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100 dark:bg-dark-700 dark:text-gray-200 dark:hover:bg-dark-600'
            ]"
            @click="gatewayKind = 'new_api'"
          >
            New API / One API
          </button>
          <button
            type="button"
            data-testid="quick-gateway-sub2api"
            :class="[
              'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              gatewayKind === 'sub2api'
                ? 'bg-primary-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100 dark:bg-dark-700 dark:text-gray-200 dark:hover:bg-dark-600'
            ]"
            @click="gatewayKind = 'sub2api'"
          >
            Sub2API
          </button>
        </div>

        <!-- Sub-selector for CN Providers -->
        <div
          v-if="preset === 'cn'"
          class="flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2 dark:border-dark-600 dark:bg-dark-800"
        >
          <span class="text-xs font-medium text-gray-600 dark:text-gray-300">
            {{ t('admin.accounts.quickUpstream.cnProviderLabel') }}
          </span>
          <button
            v-for="provider in cnProviders"
            :key="provider.id"
            type="button"
            :data-testid="`quick-cn-${provider.id}`"
            :class="[
              'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              cnPlatform === provider.id
                ? 'bg-primary-600 text-white'
                : 'bg-white text-gray-700 hover:bg-gray-100 dark:bg-dark-700 dark:text-gray-200 dark:hover:bg-dark-600'
            ]"
            @click="selectCNProvider(provider.id)"
          >
            {{ provider.label }}
          </button>
        </div>
      </section>

      <!-- 2. Connection Credentials -->
      <section class="space-y-3 rounded-xl border border-gray-200 bg-gray-50/50 p-4 dark:border-dark-700 dark:bg-dark-800/40">
        <h4 class="text-sm font-semibold text-gray-900 dark:text-white">
          {{ t('admin.accounts.quickUpstream.connectionSection') }}
        </h4>

        <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div class="sm:col-span-2">
            <label for="quick-upstream-base-url" class="input-label">
              {{ t('admin.accounts.quickUpstream.baseUrlLabel') }}
              <span class="text-red-500">*</span>
            </label>
            <input
              id="quick-upstream-base-url"
              v-model="baseUrl"
              data-testid="quick-base-url"
              type="text"
              class="input"
              :placeholder="baseUrlPlaceholder"
              autocomplete="off"
              @input="onBaseUrlInput"
            />
            <p class="input-hint">
              {{ preset === 'gateway' ? t('admin.accounts.quickUpstream.baseUrlGatewayHint') : t('admin.accounts.quickUpstream.baseUrlHint') }}
            </p>
          </div>

          <div class="sm:col-span-2">
            <label for="quick-upstream-api-key" class="input-label">
              {{ t('admin.accounts.quickUpstream.apiKeyLabel') }}
              <span class="text-red-500">*</span>
            </label>
            <div class="relative">
              <input
                id="quick-upstream-api-key"
                v-model="apiKey"
                data-testid="quick-api-key"
                :type="showApiKey ? 'text' : 'password'"
                class="input pr-10"
                :placeholder="t('admin.accounts.quickUpstream.apiKeyPlaceholder')"
                autocomplete="new-password"
                @input="clearPreviewFeedback"
              />
              <button
                type="button"
                class="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
                @click="showApiKey = !showApiKey"
              >
                <Icon :name="showApiKey ? 'eyeOff' : 'eye'" size="sm" />
              </button>
            </div>
          </div>

          <div class="sm:col-span-2">
            <label for="quick-upstream-name" class="input-label">
              {{ t('admin.accounts.quickUpstream.nameLabel') }}
            </label>
            <input
              id="quick-upstream-name"
              v-model="name"
              data-testid="quick-name"
              type="text"
              class="input"
              :placeholder="suggestedName"
            />
            <p class="input-hint">
              {{ t('admin.accounts.quickUpstream.nameAutoHint', { suggested: suggestedName }) }}
            </p>
          </div>
        </div>

        <!-- Test Connection & Fetch Models -->
        <div class="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            data-testid="quick-test-fetch"
            class="btn btn-secondary btn-sm inline-flex items-center gap-1.5"
            :disabled="testing"
            @click="handleTestConnection"
          >
            <Icon name="sync" size="sm" :class="testing ? 'animate-spin' : ''" />
            {{ testing ? t('admin.accounts.quickUpstream.testing') : t('admin.accounts.quickUpstream.testAndFetch') }}
          </button>

          <span
            v-if="testStatus === 'success' && fetchedModels.length > 0"
            data-testid="quick-test-success"
            class="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400"
          >
            <Icon name="checkCircle" size="sm" />
            {{ t('admin.accounts.quickUpstream.testSuccess', { count: fetchedModels.length }) }}
          </span>
          <span
            v-else-if="testStatus === 'success' && fetchedModels.length === 0"
            class="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400"
          >
            <Icon name="checkCircle" size="sm" />
            {{ t('admin.accounts.quickUpstream.testEmpty') }}
          </span>
        </div>

        <div
          v-if="testStatus === 'error' && testError"
          data-testid="quick-test-error"
          role="alert"
          class="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-800/60 dark:bg-amber-950/30 dark:text-amber-200"
        >
          <div class="flex items-start gap-1.5 font-medium">
            <Icon name="exclamationCircle" size="sm" class="mt-0.5 shrink-0" />
            <span>{{ testError }}</span>
          </div>
          <p class="mt-1 pl-5 text-amber-800/90 dark:text-amber-300/90">
            {{ t('admin.accounts.quickUpstream.testFailedHint') }}
          </p>
        </div>

        <!-- Model Access Policy (shown after models are fetched) -->
        <div
          v-if="fetchedModels.length > 0"
          class="space-y-2.5 rounded-lg border border-gray-200 bg-white p-3 dark:border-dark-600 dark:bg-dark-900"
        >
          <div class="text-xs font-semibold text-gray-700 dark:text-gray-200">
            {{ t('admin.accounts.quickUpstream.modelPolicyLabel') }}
          </div>
          <div class="flex flex-wrap gap-4 text-xs">
            <label class="inline-flex cursor-pointer items-center gap-1.5 text-gray-700 dark:text-gray-300">
              <input
                v-model="restrictModels"
                type="radio"
                :value="false"
                data-testid="quick-model-allow-all"
                class="text-primary-600 focus:ring-primary-500"
              />
              {{ t('admin.accounts.quickUpstream.modelPolicyAllowAll') }}
            </label>
            <label class="inline-flex cursor-pointer items-center gap-1.5 text-gray-700 dark:text-gray-300">
              <input
                v-model="restrictModels"
                type="radio"
                :value="true"
                data-testid="quick-model-whitelist"
                class="text-primary-600 focus:ring-primary-500"
              />
              {{ t('admin.accounts.quickUpstream.modelPolicyWhitelist', { count: selectedModels.length }) }}
            </label>
          </div>

          <div v-if="restrictModels" class="space-y-2 pt-1">
            <div class="flex flex-wrap items-center gap-2">
              <input
                v-model="modelSearch"
                type="text"
                class="input flex-1 text-xs"
                :placeholder="t('admin.accounts.quickUpstream.searchModelsPlaceholder')"
              />
              <button
                type="button"
                class="btn btn-secondary btn-sm text-xs"
                @click="selectAllFilteredModels"
              >
                {{ t('admin.accounts.quickUpstream.selectAllModels') }}
              </button>
              <button
                type="button"
                class="btn btn-secondary btn-sm text-xs"
                @click="selectedModels = []"
              >
                {{ t('admin.accounts.quickUpstream.clearModels') }}
              </button>
            </div>
            <div class="grid max-h-36 grid-cols-1 gap-1 overflow-y-auto rounded-md border border-gray-200 p-2 sm:grid-cols-2 dark:border-dark-700">
              <label
                v-for="model in filteredFetchedModels"
                :key="model"
                class="flex cursor-pointer items-center gap-2 rounded px-2 py-1 text-xs hover:bg-gray-50 dark:hover:bg-dark-800"
              >
                <input
                  type="checkbox"
                  :value="model"
                  :checked="selectedModels.includes(model)"
                  class="h-3.5 w-3.5 rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  @change="toggleModel(model, ($event.target as HTMLInputElement).checked)"
                />
                <span class="truncate text-gray-800 dark:text-gray-200">{{ model }}</span>
              </label>
            </div>
          </div>
        </div>
      </section>

      <!-- 3. Bind Group -->
      <section class="space-y-2.5">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-sm font-semibold text-gray-900 dark:text-white">
            {{ t('admin.accounts.quickUpstream.groupsSection') }}
          </span>
          <button
            v-if="authStore.isAdmin"
            type="button"
            data-testid="quick-inline-group-toggle"
            class="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-primary-600 hover:bg-primary-50 dark:text-primary-400 dark:hover:bg-primary-950/30"
            @click="toggleInlineGroup"
          >
            <Icon :name="showInlineGroup ? 'x' : 'plus'" size="xs" />
            {{ showInlineGroup ? t('admin.accounts.quickUpstream.inlineGroupCancel') : t('admin.accounts.quickUpstream.inlineGroupToggle') }}
          </button>
        </div>

        <div
          v-if="showInlineGroup && authStore.isAdmin"
          data-testid="quick-inline-group-card"
          class="space-y-3 rounded-xl border border-primary-200 bg-primary-50/40 p-3.5 dark:border-primary-800/60 dark:bg-primary-950/20"
        >
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div class="sm:col-span-2">
              <label class="input-label text-xs">{{ t('admin.accounts.quickUpstream.inlineGroupName') }}</label>
              <input
                v-model="inlineGroupName"
                data-testid="quick-inline-group-name"
                type="text"
                class="input text-sm"
                :placeholder="t('admin.accounts.quickUpstream.inlineGroupNamePlaceholder')"
              />
            </div>
            <div>
              <label class="input-label text-xs">{{ t('admin.accounts.quickUpstream.inlineGroupRate') }}</label>
              <input
                v-model.number="inlineGroupRate"
                data-testid="quick-inline-group-rate"
                type="number"
                step="0.1"
                min="0"
                class="input text-sm"
              />
            </div>
          </div>
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2 text-xs">
              <span class="text-gray-600 dark:text-gray-300">{{ t('admin.accounts.quickUpstream.inlineGroupPlatform') }}:</span>
              <select
                v-if="effectivePlatform === 'gateway'"
                v-model="inlineGroupPlatform"
                data-testid="quick-inline-group-platform"
                class="input py-1 text-xs"
              >
                <option v-if="!authStore.isSimpleMode" value="composite">
                  {{ t('admin.accounts.quickUpstream.inlineGroupPlatformComposite') }}
                </option>
                <option value="openai">OpenAI</option>
                <option value="anthropic">Anthropic</option>
                <option value="gemini">Gemini</option>
              </select>
              <span
                v-else
                class="inline-flex items-center rounded-md bg-white px-2 py-0.5 font-medium text-gray-800 ring-1 ring-gray-200 dark:bg-dark-700 dark:text-gray-100 dark:ring-dark-600"
              >
                {{ effectivePlatform }}
              </span>
            </div>
            <button
              type="button"
              data-testid="quick-inline-group-create"
              class="btn btn-primary btn-sm"
              :disabled="creatingGroup"
              @click="handleCreateInlineGroup"
            >
              {{ creatingGroup ? t('admin.accounts.quickUpstream.inlineGroupCreating') : t('admin.accounts.quickUpstream.inlineGroupCreateBtn') }}
            </button>
          </div>
        </div>

        <GroupSelector
          v-model="selectedGroupIds"
          :groups="localGroups"
          :platform="effectivePlatform"
        />

        <p
          v-if="selectedGroupIds.length === 0"
          class="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs text-amber-800 dark:border-amber-800/50 dark:bg-amber-950/20 dark:text-amber-300"
        >
          <Icon name="infoCircle" size="sm" class="mt-0.5 shrink-0" />
          <span>{{ t('admin.accounts.quickUpstream.noGroupWarning') }}</span>
        </p>
      </section>

      <!-- Collapsible Advanced Options -->
      <section class="rounded-xl border border-gray-200 dark:border-dark-700">
        <button
          type="button"
          class="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-medium text-gray-700 hover:bg-gray-50 dark:text-gray-300 dark:hover:bg-dark-800/60"
          @click="showAdvanced = !showAdvanced"
        >
          <span>{{ t('admin.accounts.quickUpstream.advancedToggle') }}</span>
          <Icon :name="showAdvanced ? 'chevronUp' : 'chevronDown'" size="sm" />
        </button>
        <div v-if="showAdvanced" class="space-y-3 border-t border-gray-200 p-4 dark:border-dark-700">
          <div v-if="!authStore.isObserver">
            <label class="input-label text-xs">{{ t('admin.accounts.quickUpstream.proxyLabel') }}</label>
            <ProxySelector v-model="proxyId" :proxies="proxies" />
          </div>
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label class="input-label text-xs">{{ t('admin.accounts.quickUpstream.concurrencyLabel') }}</label>
              <input v-model.number="concurrency" type="number" min="1" class="input text-sm" />
            </div>
            <div>
              <label class="input-label text-xs">{{ t('admin.accounts.quickUpstream.priorityLabel') }}</label>
              <input v-model.number="priority" type="number" min="1" class="input text-sm" />
            </div>
          </div>
          <div>
            <label class="input-label text-xs">{{ t('admin.accounts.quickUpstream.notesLabel') }}</label>
            <textarea
              v-model="notes"
              rows="2"
              class="input text-sm"
              :placeholder="t('admin.accounts.quickUpstream.notesPlaceholder')"
            ></textarea>
          </div>
        </div>
      </section>

      <!-- Validation / Mixed Channel Warning -->
      <div
        v-if="formError"
        data-testid="quick-form-error"
        role="alert"
        class="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-800/60 dark:bg-red-950/30 dark:text-red-300"
      >
        {{ formError }}
      </div>

      <div
        v-if="mixedChannelMessage"
        role="alert"
        class="space-y-2 rounded-lg border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 dark:border-amber-700 dark:bg-amber-950/30 dark:text-amber-200"
      >
        <div class="font-semibold">{{ t('admin.accounts.quickUpstream.mixedChannelWarningTitle') }}</div>
        <p>{{ mixedChannelMessage }}</p>
        <button
          type="button"
          class="btn btn-secondary btn-sm"
          :disabled="submitting"
          @click="confirmMixedChannelAndSubmit"
        >
          {{ t('admin.accounts.quickUpstream.mixedChannelConfirmBtn') }}
        </button>
      </div>
    </form>

    <template #footer>
      <div class="flex w-full flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          data-testid="quick-open-advanced"
          class="text-xs font-medium text-primary-600 hover:underline dark:text-primary-400"
          @click="emit('open-advanced')"
        >
          {{ t('admin.accounts.quickUpstream.switchToFullForm') }}
        </button>
        <div class="flex items-center gap-2">
          <button type="button" class="btn btn-secondary" :disabled="submitting" @click="handleClose">
            {{ t('common.cancel') }}
          </button>
          <button
            type="submit"
            form="quick-upstream-form"
            data-testid="quick-submit"
            class="btn btn-primary"
            :disabled="submitting"
          >
            {{ submitting ? t('admin.accounts.quickUpstream.saving') : t('admin.accounts.quickUpstream.saveButton') }}
          </button>
        </div>
      </div>
    </template>
  </BaseDialog>
</template>

<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import BaseDialog from '@/components/common/BaseDialog.vue'
import GroupSelector from '@/components/common/GroupSelector.vue'
import ProxySelector from '@/components/common/ProxySelector.vue'
import Icon from '@/components/icons/Icon.vue'
import { adminAPI } from '@/api/admin'
import { useAppStore } from '@/stores/app'
import { useAuthStore } from '@/stores/auth'
import { buildModelMappingObject } from '@/composables/useModelWhitelist'
import { getProviderMode, getProviderProfile } from '@/constants/platformCatalog'
import { extractApiErrorMessage } from '@/utils/apiError'
import type {
  AccountPlatform,
  AccountType,
  AdminGroup,
  CreateAccountRequest,
  GroupPlatform,
  Proxy as AccountProxy,
} from '@/types'

type PresetId = 'openai' | 'anthropic' | 'gemini' | 'gateway' | 'cn'
type CNPlatformId = 'deepseek' | 'kimi' | 'zhipu' | 'minimax' | 'qwen'

const props = defineProps<{
  show: boolean
  proxies: AccountProxy[]
  groups: AdminGroup[]
}>()

const emit = defineEmits<{
  close: []
  created: []
  'group-created': [group: AdminGroup]
  'open-advanced': []
}>()

const { t } = useI18n()
const appStore = useAppStore()
const authStore = useAuthStore()

const cnProviders: { id: CNPlatformId; label: string }[] = [
  { id: 'deepseek', label: 'DeepSeek' },
  { id: 'kimi', label: 'Kimi' },
  { id: 'zhipu', label: 'Zhipu GLM' },
  { id: 'minimax', label: 'MiniMax' },
  { id: 'qwen', label: 'Qwen' },
]

const presetCards = computed(() => [
  {
    id: 'openai' as PresetId,
    title: t('admin.accounts.quickUpstream.presets.openaiTitle'),
    desc: t('admin.accounts.quickUpstream.presets.openaiDesc'),
  },
  {
    id: 'anthropic' as PresetId,
    title: t('admin.accounts.quickUpstream.presets.anthropicTitle'),
    desc: t('admin.accounts.quickUpstream.presets.anthropicDesc'),
  },
  {
    id: 'gemini' as PresetId,
    title: t('admin.accounts.quickUpstream.presets.geminiTitle'),
    desc: t('admin.accounts.quickUpstream.presets.geminiDesc'),
  },
  {
    id: 'gateway' as PresetId,
    title: t('admin.accounts.quickUpstream.presets.gatewayTitle'),
    desc: t('admin.accounts.quickUpstream.presets.gatewayDesc'),
  },
  {
    id: 'cn' as PresetId,
    title: t('admin.accounts.quickUpstream.presets.cnTitle'),
    desc: t('admin.accounts.quickUpstream.presets.cnDesc'),
  },
])

const preset = ref<PresetId>('openai')
const gatewayKind = ref<'new_api' | 'sub2api'>('new_api')
const cnPlatform = ref<CNPlatformId>('deepseek')
const baseUrl = ref('')
const lastAutoFilledBaseUrl = ref('')
const apiKey = ref('')
const showApiKey = ref(false)
const name = ref('')
const selectedGroupIds = ref<number[]>([])
const proxyId = ref<number | null>(null)
const concurrency = ref(10)
const priority = ref(1)
const notes = ref('')
const showAdvanced = ref(false)

// Test & model selection state
const testing = ref(false)
const testStatus = ref<'idle' | 'success' | 'error'>('idle')
const testError = ref('')
const fetchedModels = ref<string[]>([])
const restrictModels = ref(false)
const selectedModels = ref<string[]>([])
const modelSearch = ref('')

// Inline group creation state
const localGroups = ref<AdminGroup[]>([])
const showInlineGroup = ref(false)
const inlineGroupName = ref('')
const inlineGroupPlatform = ref<GroupPlatform>('composite')
const inlineGroupRate = ref(1)
const creatingGroup = ref(false)

// Submit & error state
const submitting = ref(false)
const formError = ref('')
const mixedChannelMessage = ref('')
const mixedChannelConfirmed = ref(false)

const effectivePlatform = computed<AccountPlatform>(() => {
  if (preset.value === 'cn') return cnPlatform.value
  return preset.value
})

const effectiveType = computed<AccountType>(() =>
  effectivePlatform.value === 'gateway' ? 'gateway' : 'apikey'
)

const presetShortLabel = computed(() => {
  if (preset.value === 'openai') return 'OpenAI'
  if (preset.value === 'anthropic') return 'Anthropic'
  if (preset.value === 'gemini') return 'Gemini'
  if (preset.value === 'gateway') return gatewayKind.value === 'sub2api' ? 'Sub2API' : 'New API'
  return cnProviders.find((p) => p.id === cnPlatform.value)?.label ?? cnPlatform.value
})

const baseUrlPlaceholder = computed(() => {
  if (preset.value === 'openai') return 'https://api.openai.com'
  if (preset.value === 'anthropic') return 'https://api.anthropic.com'
  if (preset.value === 'gemini') return 'https://generativelanguage.googleapis.com'
  if (preset.value === 'gateway') return 'https://relay.example.com'
  return getProviderMode(cnPlatform.value, 'payg')?.base_urls.chat_completions ?? 'https://api.deepseek.com'
})

const suggestedName = computed(() => {
  const trimmed = baseUrl.value.trim()
  let host = 'upstream'
  if (trimmed) {
    try {
      const parsed = new URL(trimmed)
      if (parsed.hostname) host = parsed.hostname
    } catch {
      // Keep fallback host while typing
    }
  }
  return `${host} · ${presetShortLabel.value}`
})

const filteredFetchedModels = computed(() => {
  const q = modelSearch.value.trim().toLowerCase()
  if (!q) return fetchedModels.value
  return fetchedModels.value.filter((m) => m.toLowerCase().includes(q))
})

function mergeGroups(incoming: AdminGroup[]) {
  const map = new Map<number, AdminGroup>()
  for (const g of incoming) map.set(g.id, g)
  for (const g of localGroups.value) {
    if (!map.has(g.id)) map.set(g.id, g)
  }
  localGroups.value = [...map.values()]
}

watch(
  () => props.groups,
  (next) => {
    mergeGroups(next ?? [])
  },
  { immediate: true, deep: false }
)

function filterCompatibleGroupIds(platform: AccountPlatform) {
  selectedGroupIds.value = selectedGroupIds.value.filter((id) => {
    const group = localGroups.value.find((g) => g.id === id)
    if (!group) return false
    if (platform === 'gateway') return !group.require_oauth_only
    return group.platform === platform || group.platform === 'composite'
  })
}

function defaultInlineGroupPlatform(): GroupPlatform {
  if (effectivePlatform.value === 'gateway') {
    return authStore.isSimpleMode ? 'openai' : 'composite'
  }
  return effectivePlatform.value
}

function clearPreviewFeedback() {
  testStatus.value = 'idle'
  testError.value = ''
  fetchedModels.value = []
  selectedModels.value = []
  restrictModels.value = false
  modelSearch.value = ''
  formError.value = ''
  mixedChannelMessage.value = ''
  mixedChannelConfirmed.value = false
}

function onBaseUrlInput() {
  clearPreviewFeedback()
}

function selectPreset(next: PresetId) {
  if (preset.value === next) return
  preset.value = next
  clearPreviewFeedback()

  if (next === 'cn') {
    const cnDefault = getProviderMode(cnPlatform.value, 'payg')?.base_urls.chat_completions ?? ''
    if (!baseUrl.value.trim() || baseUrl.value.trim() === lastAutoFilledBaseUrl.value) {
      baseUrl.value = cnDefault
      lastAutoFilledBaseUrl.value = cnDefault
    }
  } else if (baseUrl.value.trim() === lastAutoFilledBaseUrl.value) {
    baseUrl.value = ''
    lastAutoFilledBaseUrl.value = ''
  }

  filterCompatibleGroupIds(effectivePlatform.value)
  inlineGroupPlatform.value = defaultInlineGroupPlatform()
}

function selectCNProvider(providerId: CNPlatformId) {
  if (cnPlatform.value === providerId) return
  cnPlatform.value = providerId
  clearPreviewFeedback()
  const cnDefault = getProviderMode(providerId, 'payg')?.base_urls.chat_completions ?? ''
  if (!baseUrl.value.trim() || baseUrl.value.trim() === lastAutoFilledBaseUrl.value) {
    baseUrl.value = cnDefault
    lastAutoFilledBaseUrl.value = cnDefault
  }
  filterCompatibleGroupIds(effectivePlatform.value)
  inlineGroupPlatform.value = defaultInlineGroupPlatform()
}

function normalizeAndValidateBaseUrl(): string | null {
  const raw = baseUrl.value.trim()
  const normalized = raw.replace(/\/+$/, '')
  if (!normalized) {
    formError.value = t('admin.accounts.quickUpstream.invalidBaseUrl')
    return null
  }
  let parsed: URL
  try {
    parsed = new URL(normalized)
  } catch {
    formError.value = t('admin.accounts.quickUpstream.invalidBaseUrl')
    return null
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || !parsed.hostname) {
    formError.value = t('admin.accounts.quickUpstream.invalidBaseUrl')
    return null
  }
  if (effectivePlatform.value === 'gateway') {
    if (
      parsed.username ||
      parsed.password ||
      parsed.search ||
      parsed.hash ||
      raw.includes('?') ||
      raw.includes('#')
    ) {
      formError.value = t('admin.accounts.quickUpstream.invalidGatewayBaseUrl')
      return null
    }
  }
  return normalized
}

async function handleTestConnection() {
  formError.value = ''
  testError.value = ''
  const normalizedBaseUrl = normalizeAndValidateBaseUrl()
  if (!normalizedBaseUrl) return
  const trimmedKey = apiKey.value.trim()
  if (!trimmedKey) {
    formError.value = t('admin.accounts.quickUpstream.apiKeyRequired')
    return
  }

  testing.value = true
  testStatus.value = 'idle'
  try {
    const result = await adminAPI.accounts.syncUpstreamModelsPreview({
      platform: effectivePlatform.value,
      type: effectiveType.value,
      upstream_kind: effectivePlatform.value === 'gateway' ? gatewayKind.value : undefined,
      base_url: normalizedBaseUrl,
      api_key: trimmedKey,
      proxy_id: proxyId.value ?? undefined,
    })
    const models = [
      ...new Set(
        (result.models || [])
          .map((m) => m.trim())
          .filter((m) => m && !m.includes('*'))
      ),
    ]
    fetchedModels.value = models
    selectedModels.value = [...models]
    restrictModels.value = effectivePlatform.value === 'gateway' && models.length > 0
    testStatus.value = 'success'
  } catch (error) {
    testStatus.value = 'error'
    testError.value = extractApiErrorMessage(error, t('admin.accounts.syncUpstreamModelsFailed'))
  } finally {
    testing.value = false
  }
}

function toggleModel(model: string, checked: boolean) {
  if (checked) {
    if (!selectedModels.value.includes(model)) {
      selectedModels.value = [...selectedModels.value, model]
    }
  } else {
    selectedModels.value = selectedModels.value.filter((m) => m !== model)
  }
}

function selectAllFilteredModels() {
  const next = new Set(selectedModels.value)
  for (const m of filteredFetchedModels.value) next.add(m)
  selectedModels.value = [...next]
}

function toggleInlineGroup() {
  showInlineGroup.value = !showInlineGroup.value
  if (showInlineGroup.value) {
    inlineGroupPlatform.value = defaultInlineGroupPlatform()
    if (!inlineGroupName.value.trim()) {
      inlineGroupName.value = name.value.trim() || suggestedName.value
    }
  }
}

async function handleCreateInlineGroup() {
  formError.value = ''
  const trimmedName = inlineGroupName.value.trim()
  if (!trimmedName) {
    formError.value = t('admin.accounts.quickUpstream.inlineGroupNameRequired')
    return
  }
  const targetPlatform: GroupPlatform =
    effectivePlatform.value === 'gateway' ? inlineGroupPlatform.value : effectivePlatform.value
  const rate = Number.isFinite(Number(inlineGroupRate.value)) && Number(inlineGroupRate.value) >= 0
    ? Number(inlineGroupRate.value)
    : 1

  creatingGroup.value = true
  try {
    const created = await adminAPI.groups.create({
      name: trimmedName,
      platform: targetPlatform,
      rate_multiplier: rate,
      subscription_type: 'standard',
      is_exclusive: false,
    })
    localGroups.value = [...localGroups.value.filter((g) => g.id !== created.id), created]
    if (!selectedGroupIds.value.includes(created.id)) {
      selectedGroupIds.value = [...selectedGroupIds.value, created.id]
    }
    emit('group-created', created)
    showInlineGroup.value = false
    inlineGroupName.value = ''
    inlineGroupRate.value = 1
    appStore.showSuccess(t('admin.accounts.quickUpstream.inlineGroupCreated', { name: created.name }))
  } catch (error) {
    formError.value = extractApiErrorMessage(error, t('admin.accounts.quickUpstream.inlineGroupCreateFailed'))
  } finally {
    creatingGroup.value = false
  }
}

function buildCredentials(normalizedBaseUrl: string, trimmedKey: string): Record<string, unknown> {
  const modelMapping =
    restrictModels.value && selectedModels.value.length > 0
      ? buildModelMappingObject('whitelist', selectedModels.value, [])
      : null

  if (effectivePlatform.value === 'gateway') {
    return {
      upstream_kind: gatewayKind.value,
      base_url: normalizedBaseUrl,
      api_key: trimmedKey,
      model_mapping: modelMapping ?? {},
    }
  }

  if (preset.value === 'cn') {
    const profile = getProviderProfile(cnPlatform.value)
    return {
      base_url: normalizedBaseUrl,
      api_key: trimmedKey,
      account_mode: profile?.default_mode ?? 'payg',
      api_protocol: 'chat_completions',
      ...(modelMapping ? { model_mapping: modelMapping } : {}),
    }
  }

  return {
    base_url: normalizedBaseUrl,
    api_key: trimmedKey,
    ...(modelMapping ? { model_mapping: modelMapping } : {}),
  }
}

async function handleSubmit() {
  formError.value = ''
  mixedChannelMessage.value = ''

  const normalizedBaseUrl = normalizeAndValidateBaseUrl()
  if (!normalizedBaseUrl) return
  const trimmedKey = apiKey.value.trim()
  if (!trimmedKey) {
    formError.value = t('admin.accounts.quickUpstream.apiKeyRequired')
    return
  }

  const resolvedName = name.value.trim() || suggestedName.value
  const payload: CreateAccountRequest = {
    name: resolvedName,
    notes: notes.value.trim() || undefined,
    platform: effectivePlatform.value,
    type: effectiveType.value,
    credentials: buildCredentials(normalizedBaseUrl, trimmedKey),
    proxy_id: authStore.isObserver ? undefined : proxyId.value,
    concurrency: Math.max(1, Math.trunc(Number(concurrency.value) || 10)),
    priority: Math.max(1, Math.trunc(Number(priority.value) || 1)),
    rate_multiplier: 1,
    group_ids: [...selectedGroupIds.value],
    auto_pause_on_expired: true,
    ...(effectivePlatform.value === 'gateway' && gatewayKind.value === 'sub2api'
      ? { upstream_billing_probe_enabled: true }
      : {}),
    ...(mixedChannelConfirmed.value && effectivePlatform.value === 'anthropic'
      ? { confirm_mixed_channel_risk: true }
      : {}),
  }

  submitting.value = true
  try {
    const created = await adminAPI.accounts.create(payload)
    if (testStatus.value === 'success' && fetchedModels.value.length > 0) {
      try {
        await adminAPI.accounts.syncUpstreamModels(created.id)
      } catch {
        // Non-blocking best-effort sync after creation
      }
    }
    appStore.showSuccess(t('admin.accounts.quickUpstream.createdSuccess', { name: resolvedName }))
    emit('created')
    emit('close')
  } catch (error: unknown) {
    const err = error as { response?: { status?: number; data?: { error?: string; message?: string; detail?: string } } }
    if (
      err.response?.status === 409 &&
      err.response?.data?.error === 'mixed_channel_warning' &&
      effectivePlatform.value === 'anthropic'
    ) {
      mixedChannelMessage.value =
        err.response.data.message || t('admin.accounts.failedToCreate')
      return
    }
    formError.value = extractApiErrorMessage(error, t('admin.accounts.failedToCreate'))
  } finally {
    submitting.value = false
  }
}

async function confirmMixedChannelAndSubmit() {
  mixedChannelConfirmed.value = true
  await handleSubmit()
}

function resetState() {
  preset.value = 'openai'
  gatewayKind.value = 'new_api'
  cnPlatform.value = 'deepseek'
  baseUrl.value = ''
  lastAutoFilledBaseUrl.value = ''
  apiKey.value = ''
  showApiKey.value = false
  name.value = ''
  selectedGroupIds.value = []
  proxyId.value = null
  concurrency.value = 10
  priority.value = 1
  notes.value = ''
  showAdvanced.value = false
  showInlineGroup.value = false
  inlineGroupName.value = ''
  inlineGroupPlatform.value = authStore.isSimpleMode ? 'openai' : 'composite'
  inlineGroupRate.value = 1
  creatingGroup.value = false
  submitting.value = false
  clearPreviewFeedback()
  localGroups.value = [...(props.groups ?? [])]
}

function handleClose() {
  if (submitting.value) return
  emit('close')
}

watch(
  () => props.show,
  (open, wasOpen) => {
    if (open && !wasOpen) {
      resetState()
    }
  },
  { immediate: true }
)
</script>
