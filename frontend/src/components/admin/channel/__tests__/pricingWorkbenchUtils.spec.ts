import { describe, expect, it } from 'vitest'
import type { AccountStatsPricingRule, Channel } from '@/api/admin/channels'
import {
  applyDiscount,
  applyProfitMargin,
  applyProfitMarginWithCap,
  applyProfitPricingToRow,
  applyProfitPricingToRows,
  buildChannelProfitRepricePlan,
  buildWorkbenchUpdateRequest,
  checkExceedsRefPrice,
  computeDiscountRatio,
  computeMargin,
  computeProfitPercent,
  DEFAULT_COST_RULE_NAME,
  extractModelFamily,
  extractSavedRefPrices,
  extractWorkbenchState,
  getChannelActivePlatforms,
  getChannelCostStatus,
  hasAdvancedPricingFields,
  isAccountOverrideCostRule,
  isDefaultChannelCostRule,
  mergeSavedRefPricesIntoFeaturesConfig
} from '../pricingWorkbenchUtils'

function makeBaseChannel(overrides: Partial<Channel> = {}): Channel {
  return {
    id: 42,
    name: 'Premium Relay',
    description: 'High tier channel',
    status: 'active',
    billing_model_source: 'channel_mapped',
    restrict_models: true,
    features_config: {
      expose_response_model: true,
      web_search_emulation: { openai: true }
    },
    group_ids: [10, 20],
    model_mapping: {
      openai: { 'gpt-4o': 'gpt-4o-2024-11-20' },
      anthropic: { 'claude-sonnet-4': 'claude-sonnet-4-20250514' }
    },
    model_pricing: [
      {
        platform: 'openai',
        models: ['deepseek-v3.2', 'deepseek-r1'],
        billing_mode: 'token',
        input_price: 2e-6,
        output_price: 8e-6,
        cache_write_price: 2.5e-6,
        cache_write_1h_price: 3e-6,
        cache_write_12h_price: 4e-6,
        cache_read_price: 0.5e-6,
        fast_multiplier: 1.5,
        flex_multiplier: 0.5,
        ultrafast_multiplier: 2,
        reasoning_effort_multipliers: { high: 1.25 },
        image_input_price: 5e-6,
        image_output_price: 10e-6,
        per_request_price: 0.01,
        intervals: [
          {
            min_tokens: 0,
            max_tokens: 128000,
            tier_label: 'base',
            input_price: 2e-6,
            output_price: 8e-6,
            cache_write_price: null,
            cache_write_1h_price: null,
            cache_write_12h_price: null,
            cache_read_price: null,
            per_request_price: null,
            input_multiplier: null,
            output_multiplier: null,
            cache_write_multiplier: null,
            cache_read_multiplier: null,
            sort_order: 0
          }
        ],
        time_pricing: {
          timezone: 'Asia/Shanghai',
          weekdays_only: true,
          periods: [
            {
              start_time: '00:00:00',
              end_time: '08:00:00',
              multiplier: 0.7
            }
          ]
        }
      },
      {
        platform: 'anthropic',
        models: ['claude-sonnet-4'],
        billing_mode: 'token',
        input_price: 3e-6,
        output_price: 15e-6,
        cache_write_price: 3.75e-6,
        cache_read_price: 0.3e-6,
        image_input_price: null,
        image_output_price: null,
        per_request_price: null,
        intervals: []
      }
    ],
    apply_pricing_to_account_stats: false,
    account_stats_pricing_rules: [
      {
        name: 'VIP Account Override',
        group_ids: [],
        account_ids: [101],
        pricing: [
          {
            platform: 'openai',
            models: ['deepseek-v3.2'],
            billing_mode: 'token',
            input_price: 0.3e-6,
            output_price: 1.2e-6,
            cache_write_price: null,
            cache_read_price: 0.08e-6,
            image_input_price: null,
            image_output_price: null,
            per_request_price: null,
            intervals: [],
            time_pricing: null
          }
        ]
      },
      {
        name: DEFAULT_COST_RULE_NAME,
        group_ids: [10, 20],
        account_ids: [],
        pricing: [
          {
            platform: 'openai',
            models: ['deepseek-v3.2'],
            billing_mode: 'token',
            input_price: 0.4e-6,
            output_price: 1.6e-6,
            cache_write_price: null,
            cache_read_price: 0.1e-6,
            image_input_price: null,
            image_output_price: null,
            per_request_price: null,
            intervals: [],
            time_pricing: null
          }
        ]
      },
      {
        name: 'Anthropic Default Cost',
        group_ids: [10],
        account_ids: [],
        pricing: [
          {
            platform: 'anthropic',
            models: ['claude-sonnet-4'],
            billing_mode: 'token',
            input_price: 1.5e-6,
            output_price: 7.5e-6,
            cache_write_price: null,
            cache_read_price: 0.15e-6,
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
    updated_at: '2026-01-01T00:00:00Z',
    ...overrides
  }
}

describe('pricingWorkbenchUtils', () => {
  it('identifies default channel cost rules vs account override cost rules', () => {
    const defaultRule: AccountStatsPricingRule = {
      name: DEFAULT_COST_RULE_NAME,
      group_ids: [10],
      account_ids: [],
      pricing: []
    }
    const overrideRule: AccountStatsPricingRule = {
      name: 'Account 9',
      group_ids: [],
      account_ids: [9],
      pricing: []
    }
    const hybridRule: AccountStatsPricingRule = {
      name: 'Hybrid',
      group_ids: [10],
      account_ids: [9],
      pricing: []
    }

    expect(isDefaultChannelCostRule(defaultRule)).toBe(true)
    expect(isAccountOverrideCostRule(defaultRule)).toBe(false)

    expect(isDefaultChannelCostRule(overrideRule)).toBe(false)
    expect(isAccountOverrideCostRule(overrideRule)).toBe(true)

    expect(isDefaultChannelCostRule(hybridRule)).toBe(false)
    expect(isAccountOverrideCostRule(hybridRule)).toBe(false)
  })

  it('computes channel cost status accurately', () => {
    expect(getChannelCostStatus(makeBaseChannel())).toBe('configured')
    expect(
      getChannelCostStatus(
        makeBaseChannel({
          account_stats_pricing_rules: [],
          apply_pricing_to_account_stats: true
        })
      )
    ).toBe('by_sell')
    expect(
      getChannelCostStatus(
        makeBaseChannel({
          account_stats_pricing_rules: [],
          apply_pricing_to_account_stats: false
        })
      )
    ).toBe('missing')
  })

  it('extracts model families accurately', () => {
    expect(extractModelFamily('deepseek-v3.2')).toBe('DeepSeek')
    expect(extractModelFamily('glm-5')).toBe('GLM')
    expect(extractModelFamily('kimi-k2.5')).toBe('Kimi')
    expect(extractModelFamily('claude-sonnet-4-6')).toBe('Claude')
    expect(extractModelFamily('gpt-5.4')).toBe('GPT / OpenAI')
    expect(extractModelFamily('o3-mini')).toBe('GPT / OpenAI')
    expect(extractModelFamily('gemini-2.5-pro')).toBe('Gemini')
    expect(extractModelFamily('qwen3-max')).toBe('Qwen')
    expect(extractModelFamily('MiniMax-M2.7')).toBe('MiniMax')
    expect(extractModelFamily('custom-model-x')).toBe('其他')
  })

  it('calculates discount prices and ratios cleanly without float noise', () => {
    expect(applyDiscount(1.5, 0.2)).toBe(0.3)
    expect(applyDiscount(3, 0.3)).toBe(0.9)
    expect(applyDiscount(null, 0.3)).toBeNull()
    expect(applyDiscount(10, -0.1)).toBeNull()
    expect(computeDiscountRatio(0.3, 1.5)).toBe(0.2)
    expect(computeDiscountRatio(0.9, 3)).toBe(0.3)
    expect(computeDiscountRatio(1, 0)).toBeNull()
  })

  it('computes margin for normal, missing cost, and inverted cost scenarios', () => {
    expect(computeMargin(2, 8, null, null)).toEqual({
      percent: null,
      isInverted: false,
      hasCost: false
    })

    // Normal: sell 2+8=10, cost 1+4=5 => 50%
    expect(computeMargin(2, 8, 1, 4)).toEqual({
      percent: 50,
      isInverted: false,
      hasCost: true
    })

    // Inverted on input even though total sell > total cost (sell 1+8=9, cost 1.5+2=3.5)
    const partialInvert = computeMargin(1, 8, 1.5, 2)
    expect(partialInvert.isInverted).toBe(true)
    expect(partialInvert.hasCost).toBe(true)

    // Full inversion: sell 1+2=3, cost 2+4=6 => -100%
    expect(computeMargin(1, 2, 2, 4)).toEqual({
      percent: -100,
      isInverted: true,
      hasCost: true
    })
  })

  it('extracts workbench rows & overrides and round-trips losslessly with strict rule ordering', () => {
    const channel = makeBaseChannel()
    const extracted = extractWorkbenchState(channel, 'openai')

    expect(extracted.rows).toHaveLength(2)
    expect(extracted.rows.map(r => r.model)).toEqual(['deepseek-v3.2', 'deepseek-r1'])
    expect(extracted.rows[0].sell_input).toBe(2)
    expect(extracted.rows[0].sell_output).toBe(8)
    expect(extracted.rows[0].sell_cache_read).toBe(0.5)
    expect(extracted.rows[0].cost_input).toBe(0.4)
    expect(extracted.rows[0].cost_output).toBe(1.6)
    expect(extracted.rows[0].cost_cache_read).toBe(0.1)
    expect(hasAdvancedPricingFields(extracted.rows[0].sell_entry)).toBe(true)

    expect(extracted.accountOverrideRules).toHaveLength(1)
    expect(extracted.accountOverrideRules[0].account_ids).toEqual([101])
    expect(extracted.accountOverrideRules[0].items[0].input_price).toBe(0.3)

    // Edit sell & cost prices on deepseek-v3.2 only
    extracted.rows[0].sell_input = 1.2
    extracted.rows[0].sell_output = 4.8
    extracted.rows[0].cost_input = 0.6
    extracted.rows[0].cost_output = 2.4

    const req = buildWorkbenchUpdateRequest(
      channel,
      'openai',
      extracted.rows,
      extracted.accountOverrideRules
    )

    // Metadata preserved
    expect(req.name).toBe('Premium Relay')
    expect(req.description).toBe('High tier channel')
    expect(req.group_ids).toEqual([10, 20])
    expect(req.restrict_models).toBe(true)
    expect(req.features_config).toEqual(channel.features_config)
    expect(req.model_mapping).toEqual(channel.model_mapping)

    // Other platform (anthropic) pricing preserved untouched
    const anthropicSell = (req.model_pricing || []).find(p => p.platform === 'anthropic')
    expect(anthropicSell).toBeDefined()
    expect(anthropicSell!.models).toEqual(['claude-sonnet-4'])
    expect(anthropicSell!.input_price).toBe(3e-6)

    // Advanced fields on edited openai row preserved losslessly
    const v3Sell = (req.model_pricing || []).find(
      p => p.platform === 'openai' && p.models.includes('deepseek-v3.2')
    )
    expect(v3Sell).toBeDefined()
    expect(v3Sell!.input_price).toBeCloseTo(1.2e-6, 12)
    expect(v3Sell!.output_price).toBeCloseTo(4.8e-6, 12)
    expect(v3Sell!.cache_write_price).toBeCloseTo(2.5e-6, 12)
    expect(v3Sell!.cache_write_1h_price).toBeCloseTo(3e-6, 12)
    expect(v3Sell!.cache_write_12h_price).toBeCloseTo(4e-6, 12)
    expect(v3Sell!.fast_multiplier).toBe(1.5)
    expect(v3Sell!.flex_multiplier).toBe(0.5)
    expect(v3Sell!.ultrafast_multiplier).toBe(2)
    expect(v3Sell!.reasoning_effort_multipliers).toEqual({ high: 1.25 })
    expect(v3Sell!.image_input_price).toBeCloseTo(5e-6, 12)
    expect(v3Sell!.image_output_price).toBeCloseTo(10e-6, 12)
    expect(v3Sell!.per_request_price).toBe(0.01)
    expect(v3Sell!.intervals).toHaveLength(1)
    expect(v3Sell!.time_pricing).toEqual(channel.model_pricing[0].time_pricing)

    // Account stats rules ordering & invariants:
    // 1. Account override comes FIRST, has group_ids: [], time_pricing: null
    // 2. Other platform default rule preserved
    // 3. Current platform default cost rule comes LAST, has group_ids: [10, 20], account_ids: [], time_pricing: null
    const rules = req.account_stats_pricing_rules || []
    expect(rules).toHaveLength(3)

    expect(rules[0].account_ids).toEqual([101])
    expect(rules[0].group_ids).toEqual([])
    expect(rules[0].pricing[0].time_pricing).toBeNull()

    expect(rules[1].name).toBe('Anthropic Default Cost')
    expect(rules[1].pricing[0].platform).toBe('anthropic')
    expect(rules[1].pricing[0].time_pricing).toBeNull()

    expect(rules[2].name).toBe(DEFAULT_COST_RULE_NAME)
    expect(rules[2].group_ids).toEqual([10, 20])
    expect(rules[2].account_ids).toEqual([])
    expect(rules[2].pricing[0].input_price).toBeCloseTo(0.6e-6, 12)
    expect(rules[2].pricing[0].output_price).toBeCloseTo(2.4e-6, 12)
    expect(rules[2].pricing[0].time_pricing).toBeNull()
  })

  it('returns only platforms with actual pricing/mapping/rules, defaulting to openai when empty', () => {
    const channel = makeBaseChannel()
    expect(
      getChannelActivePlatforms(channel, ['anthropic', 'openai', 'gemini', 'antigravity'])
    ).toEqual(['anthropic', 'openai'])

    const emptyChannel = makeBaseChannel({
      model_pricing: [],
      model_mapping: {},
      account_stats_pricing_rules: []
    })
    expect(
      getChannelActivePlatforms(emptyChannel, ['anthropic', 'openai', 'gemini'])
    ).toEqual(['openai'])
  })

  it('computes profit-based selling prices accurately for target_margin and cost_markup', () => {
    expect(applyProfitMargin(1, 10, 'target_margin')).toBeCloseTo(1.111111, 6)
    expect(applyProfitMargin(1, 10, 'cost_markup')).toBeCloseTo(1.1, 6)
    expect(applyProfitMargin(2, 0, 'target_margin')).toBe(2)
    expect(applyProfitMargin(2, 0, 'cost_markup')).toBe(2)
    expect(applyProfitMargin(2, 100, 'target_margin')).toBeNull()
    expect(applyProfitMargin(2, 120, 'target_margin')).toBeNull()
    expect(applyProfitMargin(2, -5, 'cost_markup')).toBeNull()
    expect(applyProfitMargin(null, 10, 'target_margin')).toBeNull()
    expect(applyProfitMargin(2, 100, 'cost_markup')).toBe(4)

    // target_margin guarantees margin matches the requested percent
    const sellIn = applyProfitMargin(1, 10, 'target_margin')
    const sellOut = applyProfitMargin(4, 10, 'target_margin')
    expect(computeMargin(sellIn, sellOut, 1, 4).percent).toBe(10)
  })

  it('applies profit pricing to rows including cost-only rows and skips rows without cost', () => {
    const channel = makeBaseChannel({
      model_pricing: [
        {
          platform: 'openai',
          models: ['deepseek-v3.2'],
          billing_mode: 'token',
          input_price: 2e-6,
          output_price: 8e-6,
          cache_write_price: null,
          cache_read_price: null,
          image_input_price: null,
          image_output_price: null,
          per_request_price: null,
          intervals: []
        }
      ],
      account_stats_pricing_rules: [
        {
          name: DEFAULT_COST_RULE_NAME,
          group_ids: [10, 20],
          account_ids: [],
          pricing: [
            {
              platform: 'openai',
              models: ['glm-5.3'],
              billing_mode: 'token',
              input_price: 1e-6,
              output_price: 4e-6,
              cache_write_price: 1.5e-6,
              cache_read_price: 0.2e-6,
              image_input_price: null,
              image_output_price: null,
              per_request_price: null,
              intervals: [],
              time_pricing: null
            }
          ]
        }
      ]
    })

    const { rows } = extractWorkbenchState(channel, 'openai')
    const result = applyProfitPricingToRows(rows, 10, 'target_margin')
    expect(result).toEqual({ updated: 1, skipped: 1, capped: 0 })

    const noCostRow = rows.find(r => r.model === 'deepseek-v3.2')!
    expect(noCostRow.sell_input).toBe(2)

    const costOnlyRow = rows.find(r => r.model === 'glm-5.3')!
    expect(costOnlyRow.sell_input).toBeCloseTo(1.111111, 6)
    expect(costOnlyRow.sell_output).toBeCloseTo(4.444444, 6)
    expect(costOnlyRow.sell_cache_read).toBeCloseTo(0.222222, 6)
    expect(costOnlyRow.sell_entry.cache_write_price).toBeCloseTo(1.666667, 6)
  })

  it('builds a lossless multi-platform profit reprice plan filtered by family', () => {
    const channel = makeBaseChannel({
      account_stats_pricing_rules: [
        {
          name: 'VIP Account Override',
          group_ids: [],
          account_ids: [101],
          pricing: [
            {
              platform: 'openai',
              models: ['deepseek-v3.2'],
              billing_mode: 'token',
              input_price: 0.3e-6,
              output_price: 1.2e-6,
              cache_write_price: null,
              cache_read_price: 0.08e-6,
              image_input_price: null,
              image_output_price: null,
              per_request_price: null,
              intervals: [],
              time_pricing: null
            }
          ]
        },
        {
          name: DEFAULT_COST_RULE_NAME,
          group_ids: [10, 20],
          account_ids: [],
          pricing: [
            {
              platform: 'openai',
              models: ['deepseek-v3.2'],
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
              platform: 'anthropic',
              models: ['claude-sonnet-4'],
              billing_mode: 'token',
              input_price: 2e-6,
              output_price: 10e-6,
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
      ]
    })

    const plan = buildChannelProfitRepricePlan(channel, {
      percent: 10,
      mode: 'cost_markup',
      family: 'DeepSeek',
      platformOrder: ['anthropic', 'openai']
    })

    expect(plan.updatedModels).toBe(1)
    expect(plan.samples).toHaveLength(1)
    expect(plan.samples[0].model).toBe('deepseek-v3.2')
    expect(plan.samples[0].newSellIn).toBeCloseTo(1.1, 6)
    expect(plan.samples[0].newSellOut).toBeCloseTo(4.4, 6)

    // Untouched anthropic model stays intact
    const anthropicSell = (plan.request.model_pricing || []).find(p => p.platform === 'anthropic')!
    expect(anthropicSell.input_price).toBe(3e-6)

    // Advanced fields on deepseek-v3.2 stay intact
    const deepseekSell = (plan.request.model_pricing || []).find(
      p => p.platform === 'openai' && p.models.includes('deepseek-v3.2')
    )!
    expect(deepseekSell.input_price).toBeCloseTo(1.1e-6, 12)
    expect(deepseekSell.fast_multiplier).toBe(1.5)
    expect(deepseekSell.intervals).toHaveLength(1)
    expect(deepseekSell.time_pricing).toEqual(channel.model_pricing[0].time_pricing)

    // Override rule stays FIRST with group_ids: []
    const rules = plan.request.account_stats_pricing_rules || []
    expect(rules[0].account_ids).toEqual([101])
    expect(rules[0].group_ids).toEqual([])
    expect(rules.every(r => r.pricing.every(p => p.time_pricing === null))).toBe(true)
  })

  it('caps selling prices to reference price and floors at cost when cost exceeds cap', () => {
    // 0.85 cost, 30% markup -> 1.105, capped at 100% of ref ($1) -> $1.00
    expect(
      applyProfitMarginWithCap(0.85, 30, 'cost_markup', 1.0, { enabled: true, maxRefPercent: 100 })
    ).toEqual({ price: 1, capped: true, costExceedsCap: false })

    // Capped at 95% of ref ($1) -> $0.95
    expect(
      applyProfitMarginWithCap(0.85, 30, 'cost_markup', 1.0, { enabled: true, maxRefPercent: 95 })
    ).toEqual({ price: 0.95, capped: true, costExceedsCap: false })

    // Extreme case: cost $1.05 > cap $1.00 -> never sell below cost
    expect(
      applyProfitMarginWithCap(1.05, 10, 'cost_markup', 1.0, { enabled: true, maxRefPercent: 100 })
    ).toEqual({ price: 1.05, capped: true, costExceedsCap: true })

    // Disabled cap allows exceeding ref
    expect(
      applyProfitMarginWithCap(0.85, 30, 'cost_markup', 1.0, { enabled: false, maxRefPercent: 100 })
    ).toEqual({ price: 1.105, capped: false, costExceedsCap: false })
  })

  it('computes profit percents, exceedsRef checks, and per-model overrides in bulk plan', () => {
    expect(computeProfitPercent(1.2, 4.8, 1, 4, 'cost_markup')).toBe(20)
    expect(computeProfitPercent(1.25, 5, 1, 4, 'target_margin')).toBe(20)

    expect(
      checkExceedsRefPrice(1.15, 4.0, { input_price: 1.0, output_price: 4.0, cache_read_price: null })
    ).toEqual({ exceeds: true, ratio: 1.15 })
    expect(
      checkExceedsRefPrice(0.95, 3.8, { input_price: 1.0, output_price: 4.0, cache_read_price: null })
    ).toEqual({ exceeds: false, ratio: 0.95 })

    const channel = makeBaseChannel({
      model_pricing: [],
      account_stats_pricing_rules: [
        {
          name: DEFAULT_COST_RULE_NAME,
          group_ids: [10, 20],
          account_ids: [],
          pricing: [
            {
              platform: 'openai',
              models: ['deepseek-v3.2'],
              billing_mode: 'token',
              input_price: 0.5e-6,
              output_price: 2e-6,
              cache_write_price: null,
              cache_read_price: null,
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
              input_price: 0.85e-6,
              output_price: 3.4e-6,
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
      ]
    })

    const plan = buildChannelProfitRepricePlan(channel, {
      percent: 10,
      mode: 'cost_markup',
      platformOrder: ['openai'],
      perModelPercents: { 'openai:glm-5.3': 30 },
      capOptions: {
        enabled: true,
        maxRefPercent: 100,
        refPrices: {
          'deepseek-v3.2': { input_price: 1, output_price: 4, cache_read_price: null },
          'glm-5.3': { input_price: 1, output_price: 4, cache_read_price: null }
        }
      }
    })

    expect(plan.updatedModels).toBe(2)
    expect(plan.cappedModels).toBe(1)

    const ds = plan.samples.find(s => s.model === 'deepseek-v3.2')!
    expect(ds.effectivePercent).toBe(10)
    expect(ds.newSellIn).toBe(0.55)
    expect(ds.capped).toBe(false)

    const glm = plan.samples.find(s => s.model === 'glm-5.3')!
    expect(glm.effectivePercent).toBe(30)
    expect(glm.newSellIn).toBe(1)
    expect(glm.newSellOut).toBe(4)
    expect(glm.capped).toBe(true)
    expect(glm.exceedsRef).toBe(false)

    // Verify applyProfitPricingToRow updates a single row independently
    const { rows } = extractWorkbenchState(channel, 'openai')
    const singleRes = applyProfitPricingToRow(
      rows[0],
      25,
      'cost_markup',
      { input_price: 1, output_price: 4, cache_read_price: null },
      { enabled: true, maxRefPercent: 100 }
    )
    expect(singleRes).toEqual({ updated: true, capped: false, costExceedsCap: false })
    expect(rows[0].sell_input).toBe(0.625)
  })

  it('persists and extracts saved reference prices without clobbering features_config', () => {
    const channel = makeBaseChannel({
      features_config: {
        expose_response_model: true,
        workbench_ref_prices: {
          'glm-5.3': { input_price: 1.5, output_price: 6, cache_read_price: 0.2 }
        }
      }
    })
    const extracted = extractSavedRefPrices(channel)
    expect(extracted['glm-5.3']).toEqual({
      input_price: 1.5,
      output_price: 6,
      cache_read_price: 0.2,
      found: true
    })

    const merged = mergeSavedRefPricesIntoFeaturesConfig(channel.features_config, {
      'glm-5.3': { input_price: 1.6, output_price: 6.4, cache_read_price: null },
      'empty-model': { input_price: null, output_price: null, cache_read_price: null }
    })
    expect(merged.expose_response_model).toBe(true)
    expect(merged.workbench_ref_prices).toEqual({
      'glm-5.3': { input_price: 1.6, output_price: 6.4, cache_read_price: null }
    })
  })
})
