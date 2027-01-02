import { defineComponent } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Channel } from '@/api/admin/channels'
import ChannelBulkProfitPricingDialog from '../ChannelBulkProfitPricingDialog.vue'

const { updateChannel, getModelDefaultPricing, showSuccess, showError } = vi.hoisted(() => ({
  updateChannel: vi.fn(),
  getModelDefaultPricing: vi.fn(),
  showSuccess: vi.fn(),
  showError: vi.fn()
}))

vi.mock('@/api/admin', () => ({
  adminAPI: {
    channels: {
      update: updateChannel,
      getModelDefaultPricing
    }
  }
}))

vi.mock('@/stores/app', () => ({
  useAppStore: () => ({
    showSuccess,
    showError
  })
}))

vi.mock('vue-i18n', () => ({
  useI18n: () => ({
    t: (key: string, params?: Record<string, unknown>) =>
      params ? `${key}:${JSON.stringify(params)}` : key
  })
}))

function makeChannels(): Channel[] {
  return [
    {
      id: 1,
      name: 'tokease-词元工厂',
      description: '',
      status: 'active',
      billing_model_source: 'requested',
      restrict_models: false,
      features_config: {},
      group_ids: [3],
      model_mapping: {},
      model_pricing: [
        {
          platform: 'openai',
          models: ['deepseek-v4.1-flash-1017'],
          billing_mode: 'token',
          input_price: 0.32e-6,
          output_price: 1.28e-6,
          cache_write_price: null,
          cache_read_price: null,
          image_input_price: null,
          image_output_price: null,
          per_request_price: null,
          intervals: [],
          time_pricing: null
        }
      ],
      apply_pricing_to_account_stats: false,
      account_stats_pricing_rules: [
        {
          name: '渠道默认进价',
          group_ids: [3],
          account_ids: [],
          pricing: [
            {
              platform: 'openai',
              models: ['deepseek-v4.1-flash-1017'],
              billing_mode: 'token',
              input_price: 1e-6,
              output_price: 4e-6,
              cache_write_price: null,
              cache_read_price: 0.1e-6,
              image_input_price: null,
              image_output_price: null,
              per_request_price: null,
              intervals: [],
              time_pricing: null
            },
            {
              platform: 'openai',
              models: ['glm-5.3'],
              billing_mode: 'token',
              input_price: 4e-6,
              output_price: 16e-6,
              cache_write_price: null,
              cache_read_price: null,
              image_input_price: null,
              image_output_price: null,
              per_request_price: null,
              intervals: [],
              time_pricing: null
            }
          ]
        }
      ],
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z'
    },
    {
      id: 2,
      name: 'Empty Cost Channel',
      description: '',
      status: 'active',
      billing_model_source: 'requested',
      restrict_models: false,
      features_config: {},
      group_ids: [4],
      model_mapping: {},
      model_pricing: [],
      apply_pricing_to_account_stats: false,
      account_stats_pricing_rules: [],
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z'
    }
  ]
}

function mountDialog(channels = makeChannels()) {
  return mount(ChannelBulkProfitPricingDialog, {
    props: {
      show: true,
      channels
    },
    global: {
      stubs: {
        BaseDialog: defineComponent({
          props: ['show'],
          template: '<div v-if="show"><slot /><slot name="footer" /></div>'
        }),
        Icon: true
      }
    }
  })
}

describe('ChannelBulkProfitPricingDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    updateChannel.mockResolvedValue({})
    getModelDefaultPricing.mockResolvedValue({ found: false })
  })

  it('auto-selects only channels with cost pricing and disables empty ones', () => {
    const wrapper = mountDialog()
    const checkboxes = wrapper.findAll('input[type="checkbox"]:not([data-testid="bulk-cap-enabled"])')
    expect(checkboxes).toHaveLength(2)
    expect((checkboxes[0].element as HTMLInputElement).checked).toBe(true)
    expect((checkboxes[0].element as HTMLInputElement).disabled).toBe(false)
    expect((checkboxes[1].element as HTMLInputElement).checked).toBe(false)
    expect((checkboxes[1].element as HTMLInputElement).disabled).toBe(true)
  })

  it('updates preview prices when switching formula and filters by model family', async () => {
    const wrapper = mountDialog()
    // Default target_margin 10%: $1 -> $1.111111
    expect(wrapper.text()).toContain('$1.11111')
    expect(wrapper.text()).toContain('glm-5.3')

    // Switch to cost_markup 10%: $1 -> $1.1
    await wrapper.get('[data-testid="bulk-profit-mode"]').setValue('cost_markup')
    await flushPromises()
    expect(wrapper.text()).toContain('$1.1 / $4.4')

    // Filter to DeepSeek only
    const deepseekChip = wrapper.findAll('button').find(b => b.text() === 'DeepSeek')
    expect(deepseekChip).toBeDefined()
    await deepseekChip!.trigger('click')
    await flushPromises()
    expect(wrapper.text()).toContain('deepseek-v4.1-flash-1017')
    expect(wrapper.text()).not.toContain('glm-5.3')
  })

  it('submits updated payloads for selected channels and emits updated', async () => {
    const wrapper = mountDialog()
    await wrapper.get('[data-testid="bulk-profit-percent"]').setValue('20')
    await wrapper.get('[data-testid="bulk-profit-mode"]').setValue('cost_markup')
    await wrapper.get('[data-testid="confirm-bulk-profit-pricing"]').trigger('click')
    await flushPromises()

    expect(updateChannel).toHaveBeenCalledTimes(1)
    const [channelId, payload] = updateChannel.mock.calls[0]
    expect(channelId).toBe(1)
    const deepseek = payload.model_pricing.find((p: { models: string[] }) =>
      p.models.includes('deepseek-v4.1-flash-1017')
    )
    expect(deepseek.input_price).toBeCloseTo(1.2e-6, 12)
    expect(deepseek.output_price).toBeCloseTo(4.8e-6, 12)

    const glm = payload.model_pricing.find((p: { models: string[] }) =>
      p.models.includes('glm-5.3')
    )
    expect(glm.input_price).toBeCloseTo(4.8e-6, 12)
    expect(wrapper.emitted('updated')).toEqual([[[1]]])
  })

  it('supports per-model profit % overrides and caps prices to official reference price', async () => {
    getModelDefaultPricing.mockImplementation(async (model: string) => {
      if (model === 'glm-5.3') {
        // Cost is $4/$16, official ref is $4.5/$18 (8.9折) -> +30% markup would exceed ref!
        return { found: true, input_price: 4.5e-6, output_price: 18e-6, cache_read_price: null }
      }
      return { found: true, input_price: 2e-6, output_price: 8e-6, cache_read_price: null }
    })

    const wrapper = mountDialog()
    await flushPromises()
    await wrapper.get('[data-testid="bulk-profit-mode"]').setValue('cost_markup')
    await wrapper.get('[data-testid="bulk-profit-percent"]').setValue('10')

    // Override glm-5.3 (second row) to 30%
    const rowInputs = wrapper.findAll('[data-testid="bulk-row-profit-input"]')
    expect(rowInputs).toHaveLength(2)
    await rowInputs[1].setValue('30')
    await flushPromises()

    // With cap enabled by default (100%), glm-5.3 is capped at $4.5 / $18
    expect((wrapper.get('[data-testid="bulk-cap-enabled"]').element as HTMLInputElement).checked).toBe(true)
    await wrapper.get('[data-testid="confirm-bulk-profit-pricing"]').trigger('click')
    await flushPromises()

    expect(updateChannel).toHaveBeenCalledTimes(1)
    const [, payload] = updateChannel.mock.calls[0]
    const ds = payload.model_pricing.find((p: { models: string[] }) =>
      p.models.includes('deepseek-v4.1-flash-1017')
    )
    const glm = payload.model_pricing.find((p: { models: string[] }) =>
      p.models.includes('glm-5.3')
    )
    // deepseek uses global 10%: $1 -> $1.1
    expect(ds.input_price).toBeCloseTo(1.1e-6, 12)
    // glm uses custom 30% but capped at ref $4.5 / $18
    expect(glm.input_price).toBeCloseTo(4.5e-6, 12)
    expect(glm.output_price).toBeCloseTo(18e-6, 12)
  })
})
