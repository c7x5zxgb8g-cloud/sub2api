import { createPinia } from 'pinia'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import QuickUpstreamModal from '../QuickUpstreamModal.vue'
import type { AdminGroup } from '@/types'

const mocks = vi.hoisted(() => ({
  createAccount: vi.fn(),
  syncPreview: vi.fn(),
  syncSaved: vi.fn(),
  createGroup: vi.fn(),
  showSuccess: vi.fn(),
  showError: vi.fn(),
  authState: {
    isAdmin: true,
    isObserver: false,
    isSimpleMode: false,
  },
}))

vi.mock('@/api/admin', () => ({
  adminAPI: {
    accounts: {
      create: mocks.createAccount,
      syncUpstreamModelsPreview: mocks.syncPreview,
      syncUpstreamModels: mocks.syncSaved,
    },
    groups: {
      create: mocks.createGroup,
    },
  },
}))

vi.mock('@/stores/app', () => ({
  useAppStore: () => ({
    showSuccess: mocks.showSuccess,
    showError: mocks.showError,
  }),
}))

vi.mock('@/stores/auth', () => ({
  useAuthStore: () => mocks.authState,
}))

vi.mock('vue-i18n', async () => {
  const actual = await vi.importActual<typeof import('vue-i18n')>('vue-i18n')
  return {
    ...actual,
    useI18n: () => ({
      t: (key: string, params?: Record<string, unknown>) =>
        params ? `${key}:${JSON.stringify(params)}` : key,
    }),
  }
})

function makeGroup(overrides: Partial<AdminGroup> = {}): AdminGroup {
  return {
    id: 1,
    name: 'OpenAI Public',
    description: null,
    platform: 'openai',
    rate_multiplier: 1,
    is_exclusive: false,
    status: 'active',
    subscription_type: 'standard',
    daily_limit_usd: null,
    weekly_limit_usd: null,
    monthly_limit_usd: null,
    long_context_pricing_enabled: false,
    allow_image_generation: false,
    allow_batch_image_generation: false,
    image_count_billing: false,
    image_rate_independent: false,
    image_rate_multiplier: 1,
    batch_image_discount_multiplier: 1,
    batch_image_hold_multiplier: 1,
    image_price_1k: null,
    image_price_2k: null,
    image_price_4k: null,
    image_price_8k: null,
    video_rate_independent: false,
    video_rate_multiplier: 1,
    video_price_480p: null,
    video_price_720p: null,
    video_price_1080p: null,
    web_search_price_per_call: null,
    search_price_per_1k: null,
    audio_realtime_price_per_min: null,
    audio_tts_price_per_million_chars: null,
    audio_stt_price_per_hour: null,
    peak_rate_enabled: false,
    peak_start: '',
    peak_end: '',
    peak_rate_multiplier: 1,
    claude_code_only: false,
    fallback_group_id: null,
    fallback_group_id_on_invalid_request: null,
    allow_live: false,
    require_oauth_only: false,
    require_privacy_set: false,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    force_openai_fast: false,
    force_openai_ultrafast: false,
    free_openai_fast: false,
    free_openai_ultrafast: false,
    stream_only: false,
    model_pricing: [],
    profit_control_enabled: false,
    profit_min_margin: 0,
    profit_safety_buffer: 0,
    model_routing: null,
    model_routing_enabled: false,
    mcp_xml_inject: false,
    sort_order: 0,
    ...overrides,
  }
}

function mountModal(groups: AdminGroup[] = [makeGroup()]) {
  return mount(QuickUpstreamModal, {
    props: {
      show: true,
      proxies: [],
      groups,
    },
    global: {
      plugins: [createPinia()],
      stubs: {
        Teleport: true,
        Transition: false,
      },
    },
  })
}

describe('QuickUpstreamModal', () => {
  beforeEach(() => {
    mocks.authState.isAdmin = true
    mocks.authState.isObserver = false
    mocks.authState.isSimpleMode = false
    mocks.createAccount.mockReset().mockResolvedValue({ id: 99, name: 'created' })
    mocks.syncPreview.mockReset().mockResolvedValue({ models: ['gpt-4.1', 'gpt-4o'] })
    mocks.syncSaved.mockReset().mockResolvedValue({ models: ['gpt-4.1', 'gpt-4o'] })
    mocks.createGroup.mockReset().mockImplementation(async (payload) =>
      makeGroup({ id: 55, name: payload.name, platform: payload.platform, rate_multiplier: payload.rate_multiplier })
    )
    mocks.showSuccess.mockReset()
    mocks.showError.mockReset()
  })

  it('normalizes Base URL, auto-names from host, omits model_mapping on allow-all, and passes selected group_ids', async () => {
    const wrapper = mountModal([makeGroup({ id: 7, name: 'Public OpenAI', platform: 'openai' })])
    await wrapper.get('[data-testid="quick-base-url"]').setValue('  https://relay.example.com/v1///  ')
    await wrapper.get('[data-testid="quick-api-key"]').setValue('  sk-test-123  ')
    await wrapper.get('input[type="checkbox"][value="7"]').setValue(true)

    await wrapper.get('[data-testid="quick-submit"]').trigger('click')
    await wrapper.get('form#quick-upstream-form').trigger('submit')
    await flushPromises()

    expect(mocks.createAccount).toHaveBeenCalledTimes(1)
    expect(mocks.createAccount).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'relay.example.com · OpenAI',
        platform: 'openai',
        type: 'apikey',
        group_ids: [7],
        credentials: {
          base_url: 'https://relay.example.com/v1',
          api_key: 'sk-test-123',
        },
      })
    )
    expect(wrapper.emitted('created')).toHaveLength(1)
    expect(wrapper.emitted('close')).toHaveLength(1)
    wrapper.unmount()
  })

  it('tests connection, fetches models, and submits whitelist model_mapping when enabled', async () => {
    const wrapper = mountModal()
    await wrapper.get('[data-testid="quick-base-url"]').setValue('https://api.relay.test/v1')
    await wrapper.get('[data-testid="quick-api-key"]').setValue('sk-live-key')

    await wrapper.get('[data-testid="quick-test-fetch"]').trigger('click')
    await flushPromises()

    expect(mocks.syncPreview).toHaveBeenCalledWith({
      platform: 'openai',
      type: 'apikey',
      upstream_kind: undefined,
      base_url: 'https://api.relay.test/v1',
      api_key: 'sk-live-key',
      proxy_id: undefined,
    })
    expect(wrapper.find('[data-testid="quick-test-success"]').exists()).toBe(true)

    await wrapper.get('[data-testid="quick-model-whitelist"]').setValue(true)
    await wrapper.get('form#quick-upstream-form').trigger('submit')
    await flushPromises()

    expect(mocks.createAccount).toHaveBeenCalledWith(
      expect.objectContaining({
        credentials: expect.objectContaining({
          model_mapping: {
            'gpt-4.1': 'gpt-4.1',
            'gpt-4o': 'gpt-4o',
          },
        }),
      })
    )
    expect(mocks.syncSaved).toHaveBeenCalledWith(99)
    wrapper.unmount()
  })

  it('handles New API / Sub2API gateway preset, rejects query/fragment URLs, and defaults inline group to composite', async () => {
    const wrapper = mountModal([makeGroup({ id: 10, name: 'Composite Relay', platform: 'composite' })])
    await wrapper.get('[data-testid="quick-preset-gateway"]').trigger('click')
    await wrapper.get('[data-testid="quick-base-url"]').setValue('https://relay.example.com?foo=bar')
    await wrapper.get('[data-testid="quick-api-key"]').setValue('sk-gw-123')
    await wrapper.get('form#quick-upstream-form').trigger('submit')
    await flushPromises()

    expect(mocks.createAccount).not.toHaveBeenCalled()
    expect(wrapper.get('[data-testid="quick-form-error"]').text()).toContain(
      'admin.accounts.quickUpstream.invalidGatewayBaseUrl'
    )

    await wrapper.get('[data-testid="quick-inline-group-toggle"]').trigger('click')
    const select = wrapper.get<HTMLSelectElement>('[data-testid="quick-inline-group-platform"]')
    expect(select.element.value).toBe('composite')

    await wrapper.get('[data-testid="quick-base-url"]').setValue('https://relay.example.com/')
    await wrapper.get('form#quick-upstream-form').trigger('submit')
    await flushPromises()

    expect(mocks.createAccount).toHaveBeenCalledWith(
      expect.objectContaining({
        platform: 'gateway',
        type: 'gateway',
        credentials: expect.objectContaining({
          upstream_kind: 'new_api',
          base_url: 'https://relay.example.com',
          api_key: 'sk-gw-123',
          model_mapping: {},
        }),
      })
    )
    wrapper.unmount()
  })

  it('auto-fills DeepSeek default Base URL for CN preset and sends account_mode and api_protocol', async () => {
    const wrapper = mountModal([makeGroup({ id: 12, name: 'DeepSeek Group', platform: 'deepseek' })])
    await wrapper.get('[data-testid="quick-preset-cn"]').trigger('click')
    const urlInput = wrapper.get<HTMLInputElement>('[data-testid="quick-base-url"]')
    expect(urlInput.element.value).toBe('https://api.deepseek.com')

    await wrapper.get('[data-testid="quick-api-key"]').setValue('sk-ds-key')
    await wrapper.get('form#quick-upstream-form').trigger('submit')
    await flushPromises()

    expect(mocks.createAccount).toHaveBeenCalledWith(
      expect.objectContaining({
        platform: 'deepseek',
        type: 'apikey',
        credentials: {
          base_url: 'https://api.deepseek.com',
          api_key: 'sk-ds-key',
          account_mode: 'payg',
          api_protocol: 'chat_completions',
        },
      })
    )
    wrapper.unmount()
  })

  it('creates a group inline, auto-selects it, and emits group-created', async () => {
    const wrapper = mountModal([])
    await wrapper.get('[data-testid="quick-inline-group-toggle"]').trigger('click')
    await wrapper.get('[data-testid="quick-inline-group-name"]').setValue('My Relay Group')
    await wrapper.get('[data-testid="quick-inline-group-rate"]').setValue('1.5')
    await wrapper.get('[data-testid="quick-inline-group-create"]').trigger('click')
    await flushPromises()

    expect(mocks.createGroup).toHaveBeenCalledWith({
      name: 'My Relay Group',
      platform: 'openai',
      rate_multiplier: 1.5,
      subscription_type: 'standard',
      is_exclusive: false,
    })
    expect(wrapper.emitted('group-created')).toHaveLength(1)
    expect(wrapper.emitted('group-created')?.[0]?.[0]).toMatchObject({ id: 55, name: 'My Relay Group' })

    await wrapper.get('[data-testid="quick-base-url"]').setValue('https://api.openai.com')
    await wrapper.get('[data-testid="quick-api-key"]').setValue('sk-inline-group')
    await wrapper.get('form#quick-upstream-form').trigger('submit')
    await flushPromises()

    expect(mocks.createAccount).toHaveBeenCalledWith(
      expect.objectContaining({
        group_ids: [55],
      })
    )
    wrapper.unmount()
  })

  it('emits open-advanced when switching to the full creation form', async () => {
    const wrapper = mountModal()
    await wrapper.get('[data-testid="quick-open-advanced"]').trigger('click')
    expect(wrapper.emitted('open-advanced')).toHaveLength(1)
    wrapper.unmount()
  })
})
