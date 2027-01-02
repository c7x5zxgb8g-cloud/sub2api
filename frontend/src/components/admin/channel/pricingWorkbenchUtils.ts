import type {
  AccountStatsPricingRule,
  Channel,
  ChannelModelPricing,
  UpdateChannelRequest
} from '@/api/admin/channels'
import type { GroupPlatform } from '@/types'
import {
  apiIntervalsToForm,
  apiTimePricingToForm,
  createDefaultTimePricingForm,
  formIntervalsToAPI,
  formReasoningEffortMultipliersToAPI,
  formTimePricingToAPI,
  mTokToPerToken,
  perTokenToMTok,
  type PricingFormEntry
} from './types'

export const DEFAULT_COST_RULE_NAME = '渠道默认进价'

export type ProfitPricingMode = 'target_margin' | 'cost_markup'

export const QUICK_PROFIT_PERCENTS = [5, 10, 15, 20, 30, 50] as const

export interface ProfitCapOptions {
  enabled: boolean
  maxRefPercent: number
  refPrices?: Record<string, RefPriceMTok>
}

export interface ChannelProfitRepriceSample {
  model: string
  platform: GroupPlatform
  family: ModelFamily
  costIn: number | null
  costOut: number | null
  refIn: number | null
  refOut: number | null
  oldSellIn: number | null
  oldSellOut: number | null
  newSellIn: number | null
  newSellOut: number | null
  effectivePercent: number
  capped: boolean
  exceedsRef: boolean
  exceedsRefRatio: number | null
  marginPercent: number | null
}

export type ModelFamily =
  | 'DeepSeek'
  | 'GLM'
  | 'Kimi'
  | 'Claude'
  | 'GPT / OpenAI'
  | 'Gemini'
  | 'Qwen'
  | 'MiniMax'
  | '其他'

export type ChannelCostStatus = 'configured' | 'by_sell' | 'missing'

export interface RefPriceMTok {
  input_price: number | null
  output_price: number | null
  cache_read_price: number | null
  found?: boolean
}

export interface WorkbenchPricingRow {
  id: string
  model: string
  sell_input: number | null
  sell_output: number | null
  sell_cache_read: number | null
  cost_input: number | null
  cost_output: number | null
  cost_cache_read: number | null
  sell_entry: PricingFormEntry
  cost_entry: PricingFormEntry | null
}

export interface WorkbenchAccountOverrideItem {
  id: string
  model: string
  input_price: number | null
  output_price: number | null
  cache_read_price: number | null
  source_entry: PricingFormEntry | null
}

export interface WorkbenchAccountOverrideRule {
  id: string
  name: string
  account_ids: number[]
  items: WorkbenchAccountOverrideItem[]
}

export interface MarginResult {
  percent: number | null
  isInverted: boolean
  hasCost: boolean
}

export interface ExtractedWorkbenchState {
  rows: WorkbenchPricingRow[]
  accountOverrideRules: WorkbenchAccountOverrideRule[]
}

let uidCounter = 0
export function nextWorkbenchId(prefix = 'wb'): string {
  uidCounter += 1
  return `${prefix}-${uidCounter}`
}

export function roundPriceMTok(value: number): number {
  return Math.round(value * 1_000_000) / 1_000_000
}

export function parseOptionalPrice(value: number | string | null | undefined): number | null {
  if (value === null || value === undefined || value === '') return null
  const num = typeof value === 'number' ? value : Number(String(value).trim())
  if (!Number.isFinite(num) || num < 0) return null
  return num
}

export function isDefaultChannelCostRule(rule: AccountStatsPricingRule): boolean {
  const accountIds = rule.account_ids || []
  const groupIds = rule.group_ids || []
  return accountIds.length === 0 && groupIds.length > 0
}

export function isAccountOverrideCostRule(rule: AccountStatsPricingRule): boolean {
  const accountIds = rule.account_ids || []
  const groupIds = rule.group_ids || []
  return accountIds.length > 0 && groupIds.length === 0
}

export function getChannelCostStatus(
  channel: Pick<Channel, 'account_stats_pricing_rules' | 'apply_pricing_to_account_stats'>
): ChannelCostStatus {
  const rules = channel.account_stats_pricing_rules || []
  if (rules.some(rule => (rule.pricing || []).length > 0)) {
    return 'configured'
  }
  if (channel.apply_pricing_to_account_stats) {
    return 'by_sell'
  }
  return 'missing'
}

export function extractModelFamily(model: string): ModelFamily {
  const m = (model || '').trim().toLowerCase()
  if (!m) return '其他'
  if (m.includes('deepseek')) return 'DeepSeek'
  if (m.includes('glm') || m.includes('zhipu')) return 'GLM'
  if (m.includes('kimi') || m.includes('moonshot')) return 'Kimi'
  if (m.includes('claude')) return 'Claude'
  if (
    m.includes('gpt') ||
    m.includes('codex') ||
    m.includes('chatgpt') ||
    m.includes('openai') ||
    m.includes('dall-e') ||
    m.includes('sora') ||
    m.includes('whisper') ||
    /(^|[/:-])o[134]($|[-._])/.test(m)
  ) {
    return 'GPT / OpenAI'
  }
  if (m.includes('gemini') || m.includes('imagen') || m.includes('veo')) return 'Gemini'
  if (m.includes('qwen') || m.includes('qwq')) return 'Qwen'
  if (m.includes('minimax') || m.includes('abab')) return 'MiniMax'
  return '其他'
}

export function applyDiscount(
  refPrice: number | null | undefined,
  rate: number | null | undefined
): number | null {
  if (refPrice === null || refPrice === undefined || !Number.isFinite(refPrice) || refPrice < 0) {
    return null
  }
  if (rate === null || rate === undefined || !Number.isFinite(rate) || rate < 0) {
    return null
  }
  return roundPriceMTok(refPrice * rate)
}

export function computeDiscountRatio(
  price: number | null | undefined,
  refPrice: number | null | undefined
): number | null {
  if (
    price === null ||
    price === undefined ||
    refPrice === null ||
    refPrice === undefined ||
    !Number.isFinite(price) ||
    !Number.isFinite(refPrice) ||
    refPrice <= 0
  ) {
    return null
  }
  return Math.round((price / refPrice) * 1000) / 1000
}

export function formatDiscountLabel(ratio: number | null): string {
  if (ratio === null || !Number.isFinite(ratio)) return ''
  const fold = Math.round(ratio * 100) / 10
  return `${fold}折`
}

export function computeMargin(
  sellIn: number | null,
  sellOut: number | null,
  costIn: number | null,
  costOut: number | null
): MarginResult {
  const hasCost = costIn !== null || costOut !== null
  if (!hasCost) {
    return { percent: null, isInverted: false, hasCost: false }
  }

  const hasInPair = sellIn !== null && costIn !== null
  const hasOutPair = sellOut !== null && costOut !== null
  if (!hasInPair && !hasOutPair) {
    return { percent: null, isInverted: false, hasCost: true }
  }

  const inInverted = hasInPair && costIn > sellIn
  const outInverted = hasOutPair && costOut > sellOut

  let totalSell = 0
  let totalCost = 0
  if (hasInPair) {
    totalSell += sellIn
    totalCost += costIn
  }
  if (hasOutPair) {
    totalSell += sellOut
    totalCost += costOut
  }

  if (totalSell <= 0) {
    const isInverted = inInverted || outInverted || totalCost > 0
    return {
      percent: totalCost > 0 ? -100 : 0,
      isInverted,
      hasCost: true
    }
  }

  const rawPercent = ((totalSell - totalCost) / totalSell) * 100
  const percent = Math.round(rawPercent * 10) / 10
  const isInverted = inInverted || outInverted || totalCost > totalSell

  return { percent, isInverted, hasCost: true }
}

export function createEmptyPricingFormEntry(model = ''): PricingFormEntry {
  return {
    models: model ? [model] : [],
    billing_mode: 'token',
    input_price: null,
    output_price: null,
    cache_write_price: null,
    cache_write_1h_price: null,
    cache_write_12h_price: null,
    cache_read_price: null,
    fast_multiplier: null,
    flex_multiplier: null,
    ultrafast_multiplier: null,
    reasoning_effort_multipliers: null,
    image_input_price: null,
    image_output_price: null,
    per_request_price: null,
    intervals: [],
    time_pricing: createDefaultTimePricingForm()
  }
}

export function clonePricingFormEntry(entry: PricingFormEntry, modelsOverride?: string[]): PricingFormEntry {
  return {
    ...entry,
    models: modelsOverride ? [...modelsOverride] : [...(entry.models || [])],
    reasoning_effort_multipliers: entry.reasoning_effort_multipliers
      ? { ...entry.reasoning_effort_multipliers }
      : null,
    intervals: (entry.intervals || []).map(iv => ({ ...iv })),
    time_pricing: entry.time_pricing
      ? {
          ...entry.time_pricing,
          periods: (entry.time_pricing.periods || []).map(p => ({ ...p }))
        }
      : createDefaultTimePricingForm()
  }
}

export function apiPricingToFormEntry(
  p: ChannelModelPricing,
  modelsOverride?: string[]
): PricingFormEntry {
  return {
    models: modelsOverride ? [...modelsOverride] : [...(p.models || [])],
    billing_mode: p.billing_mode || 'token',
    input_price: perTokenToMTok(p.input_price),
    output_price: perTokenToMTok(p.output_price),
    cache_write_price: perTokenToMTok(p.cache_write_price),
    cache_write_1h_price: perTokenToMTok(p.cache_write_1h_price),
    cache_write_12h_price: perTokenToMTok(p.cache_write_12h_price),
    cache_read_price: perTokenToMTok(p.cache_read_price),
    fast_multiplier: p.fast_multiplier ?? null,
    flex_multiplier: p.flex_multiplier ?? null,
    ultrafast_multiplier: p.ultrafast_multiplier ?? null,
    reasoning_effort_multipliers: p.reasoning_effort_multipliers
      ? { ...p.reasoning_effort_multipliers }
      : null,
    image_input_price: perTokenToMTok(p.image_input_price),
    image_output_price: perTokenToMTok(p.image_output_price),
    per_request_price: p.per_request_price ?? null,
    intervals: apiIntervalsToForm(p.intervals || []),
    time_pricing: apiTimePricingToForm(p.time_pricing)
  }
}

function parseOptionalMultiplier(val: number | string | null | undefined): number | null {
  if (val === null || val === undefined || val === '') return null
  const num = Number(val)
  return Number.isFinite(num) && num > 0 ? num : null
}

function parseOptionalRequestPrice(val: number | string | null | undefined): number | null {
  if (val === null || val === undefined || val === '') return null
  const num = Number(val)
  return Number.isFinite(num) && num >= 0 ? num : null
}

export function formEntryToApiPricing(
  entry: PricingFormEntry,
  platform: GroupPlatform,
  options?: { stripTimePricing?: boolean }
): ChannelModelPricing {
  const models = (entry.models || []).map(m => m.trim()).filter(Boolean)
  return {
    platform,
    models,
    billing_mode: entry.billing_mode || 'token',
    input_price: mTokToPerToken(entry.input_price),
    output_price: mTokToPerToken(entry.output_price),
    cache_write_price: mTokToPerToken(entry.cache_write_price),
    cache_write_1h_price: mTokToPerToken(entry.cache_write_1h_price),
    cache_write_12h_price: mTokToPerToken(entry.cache_write_12h_price),
    cache_read_price: mTokToPerToken(entry.cache_read_price),
    fast_multiplier: parseOptionalMultiplier(entry.fast_multiplier),
    flex_multiplier: parseOptionalMultiplier(entry.flex_multiplier),
    ultrafast_multiplier: parseOptionalMultiplier(entry.ultrafast_multiplier),
    reasoning_effort_multipliers: formReasoningEffortMultipliersToAPI(
      entry.reasoning_effort_multipliers
    ),
    image_input_price: mTokToPerToken(entry.image_input_price),
    image_output_price: mTokToPerToken(entry.image_output_price),
    per_request_price: parseOptionalRequestPrice(entry.per_request_price),
    intervals: formIntervalsToAPI(entry.intervals || []),
    time_pricing: options?.stripTimePricing ? null : formTimePricingToAPI(entry.time_pricing)
  }
}

export function hasAdvancedPricingFields(entry: PricingFormEntry | null | undefined): boolean {
  if (!entry) return false
  if (entry.billing_mode && entry.billing_mode !== 'token') return true
  if ((entry.intervals || []).length > 0) return true
  if ((entry.time_pricing?.periods || []).length > 0) return true
  if (
    parseOptionalPrice(entry.cache_write_price) !== null ||
    parseOptionalPrice(entry.cache_write_1h_price) !== null ||
    parseOptionalPrice(entry.cache_write_12h_price) !== null ||
    parseOptionalPrice(entry.image_input_price) !== null ||
    parseOptionalPrice(entry.image_output_price) !== null ||
    parseOptionalRequestPrice(entry.per_request_price) !== null ||
    parseOptionalMultiplier(entry.fast_multiplier) !== null ||
    parseOptionalMultiplier(entry.flex_multiplier) !== null ||
    parseOptionalMultiplier(entry.ultrafast_multiplier) !== null
  ) {
    return true
  }
  const rem = formReasoningEffortMultipliersToAPI(entry.reasoning_effort_multipliers)
  return rem !== null && Object.keys(rem).length > 0
}

export function getChannelActivePlatforms(
  channel: Channel,
  platformOrder: GroupPlatform[]
): GroupPlatform[] {
  const active = new Set<GroupPlatform>()
  for (const p of channel.model_pricing || []) {
    const plat = (p.platform || 'anthropic') as GroupPlatform
    if (platformOrder.includes(plat)) active.add(plat)
  }
  for (const plat of Object.keys(channel.model_mapping || {})) {
    if (platformOrder.includes(plat as GroupPlatform)) active.add(plat as GroupPlatform)
  }
  for (const rule of channel.account_stats_pricing_rules || []) {
    for (const p of rule.pricing || []) {
      const plat = (p.platform || 'anthropic') as GroupPlatform
      if (platformOrder.includes(plat)) active.add(plat)
    }
  }
  const ordered = platformOrder.filter(p => active.has(p))
  if (ordered.length > 0) return ordered
  if (platformOrder.includes('openai')) return ['openai']
  return platformOrder.length > 0 ? [platformOrder[0]] : ['openai']
}

export function extractWorkbenchState(
  channel: Channel,
  platform: GroupPlatform
): ExtractedWorkbenchState {
  const rows: WorkbenchPricingRow[] = []
  const rowByModel = new Map<string, WorkbenchPricingRow>()

  // 1. Extract sell pricing entries for the target platform
  for (const entry of channel.model_pricing || []) {
    if ((entry.platform || 'anthropic') !== platform) continue
    const models = (entry.models || []).map(m => m.trim()).filter(Boolean)
    for (const model of models) {
      const formEntry = apiPricingToFormEntry(entry, [model])
      const existing = rowByModel.get(model)
      if (existing) {
        existing.sell_input = parseOptionalPrice(formEntry.input_price)
        existing.sell_output = parseOptionalPrice(formEntry.output_price)
        existing.sell_cache_read = parseOptionalPrice(formEntry.cache_read_price)
        existing.sell_entry = formEntry
      } else {
        const row: WorkbenchPricingRow = {
          id: nextWorkbenchId('row'),
          model,
          sell_input: parseOptionalPrice(formEntry.input_price),
          sell_output: parseOptionalPrice(formEntry.output_price),
          sell_cache_read: parseOptionalPrice(formEntry.cache_read_price),
          cost_input: null,
          cost_output: null,
          cost_cache_read: null,
          sell_entry: formEntry,
          cost_entry: null
        }
        rows.push(row)
        rowByModel.set(model, row)
      }
    }
  }

  // 2. Partition account_stats_pricing_rules for this platform into default cost vs account overrides
  const accountOverrideRules: WorkbenchAccountOverrideRule[] = []
  const rules = channel.account_stats_pricing_rules || []

  for (const rule of rules) {
    const platformPricing = (rule.pricing || []).filter(
      p => (p.platform || 'anthropic') === platform
    )
    if (platformPricing.length === 0) continue

    const accountIds = (rule.account_ids || []).filter(id => Number.isSafeInteger(id) && id > 0)

    if (accountIds.length > 0) {
      const items: WorkbenchAccountOverrideItem[] = []
      for (const p of platformPricing) {
        const models = (p.models || []).map(m => m.trim()).filter(Boolean)
        for (const model of models) {
          const formEntry = apiPricingToFormEntry(p, [model])
          items.push({
            id: nextWorkbenchId('ov-item'),
            model,
            input_price: parseOptionalPrice(formEntry.input_price),
            output_price: parseOptionalPrice(formEntry.output_price),
            cache_read_price: parseOptionalPrice(formEntry.cache_read_price),
            source_entry: formEntry
          })
        }
      }
      accountOverrideRules.push({
        id: nextWorkbenchId('ov-rule'),
        name: rule.name || '',
        account_ids: [...new Set(accountIds)],
        items
      })
    } else if (isDefaultChannelCostRule(rule) || (rule.group_ids || []).length === 0) {
      // Default channel cost rule (or fallback cost rule without account_ids)
      for (const p of platformPricing) {
        const models = (p.models || []).map(m => m.trim()).filter(Boolean)
        for (const model of models) {
          const formEntry = apiPricingToFormEntry(p, [model])
          const existing = rowByModel.get(model)
          if (existing) {
            existing.cost_input = parseOptionalPrice(formEntry.input_price)
            existing.cost_output = parseOptionalPrice(formEntry.output_price)
            existing.cost_cache_read = parseOptionalPrice(formEntry.cache_read_price)
            existing.cost_entry = formEntry
          } else {
            const row: WorkbenchPricingRow = {
              id: nextWorkbenchId('row'),
              model,
              sell_input: null,
              sell_output: null,
              sell_cache_read: null,
              cost_input: parseOptionalPrice(formEntry.input_price),
              cost_output: parseOptionalPrice(formEntry.output_price),
              cost_cache_read: parseOptionalPrice(formEntry.cache_read_price),
              sell_entry: createEmptyPricingFormEntry(model),
              cost_entry: formEntry
            }
            rows.push(row)
            rowByModel.set(model, row)
          }
        }
      }
    }
  }

  return { rows, accountOverrideRules }
}

function hasAnyCostValue(row: WorkbenchPricingRow): boolean {
  if (
    parseOptionalPrice(row.cost_input) !== null ||
    parseOptionalPrice(row.cost_output) !== null ||
    parseOptionalPrice(row.cost_cache_read) !== null
  ) {
    return true
  }
  return hasAdvancedPricingFields(row.cost_entry)
}

function hasAnyOverrideItemValue(item: WorkbenchAccountOverrideItem): boolean {
  if (
    parseOptionalPrice(item.input_price) !== null ||
    parseOptionalPrice(item.output_price) !== null ||
    parseOptionalPrice(item.cache_read_price) !== null
  ) {
    return true
  }
  return hasAdvancedPricingFields(item.source_entry)
}

export function extractSavedRefPrices(channel: Pick<Channel, 'features_config'>): Record<string, RefPriceMTok> {
  const result: Record<string, RefPriceMTok> = {}
  const raw = channel.features_config?.workbench_ref_prices
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result
  for (const [model, value] of Object.entries(raw as Record<string, unknown>)) {
    const key = model.trim()
    if (!key || !value || typeof value !== 'object' || Array.isArray(value)) continue
    const obj = value as Record<string, unknown>
    const input_price = parseOptionalPrice(obj.input_price as number | string | null | undefined)
    const output_price = parseOptionalPrice(obj.output_price as number | string | null | undefined)
    const cache_read_price = parseOptionalPrice(obj.cache_read_price as number | string | null | undefined)
    if (input_price !== null || output_price !== null || cache_read_price !== null) {
      result[key] = { input_price, output_price, cache_read_price, found: true }
    }
  }
  return result
}

export function mergeSavedRefPricesIntoFeaturesConfig(
  featuresConfig: Record<string, unknown> | undefined,
  savedMap: Record<string, RefPriceMTok>
): Record<string, unknown> {
  const next: Record<string, unknown> = featuresConfig ? { ...featuresConfig } : {}
  const cleaned: Record<string, { input_price: number | null; output_price: number | null; cache_read_price: number | null }> = {}
  for (const [model, refPrice] of Object.entries(savedMap || {})) {
    const key = model.trim()
    if (!key || !refPrice) continue
    const input_price = parseOptionalPrice(refPrice.input_price)
    const output_price = parseOptionalPrice(refPrice.output_price)
    const cache_read_price = parseOptionalPrice(refPrice.cache_read_price)
    if (input_price !== null || output_price !== null || cache_read_price !== null) {
      cleaned[key] = { input_price, output_price, cache_read_price }
    }
  }
  if (Object.keys(cleaned).length > 0) {
    next.workbench_ref_prices = cleaned
  }
  return next
}

export function buildWorkbenchUpdateRequest(
  channel: Channel,
  platform: GroupPlatform,
  rows: WorkbenchPricingRow[],
  accountOverrideRules: WorkbenchAccountOverrideRule[],
  options?: { defaultCostRuleName?: string; savedRefPrices?: Record<string, RefPriceMTok> }
): UpdateChannelRequest {
  // 1. Preserve sell pricing for all OTHER platforms untouched
  const otherPlatformSellPricing = (channel.model_pricing || []).filter(
    p => (p.platform || 'anthropic') !== platform
  )

  // 2. Build lossless sell pricing for the current platform
  const currentPlatformSellPricing: ChannelModelPricing[] = []
  for (const row of rows) {
    const model = row.model.trim()
    if (!model) continue
    const mergedEntry: PricingFormEntry = clonePricingFormEntry(row.sell_entry, [model])
    mergedEntry.input_price = parseOptionalPrice(row.sell_input)
    mergedEntry.output_price = parseOptionalPrice(row.sell_output)
    mergedEntry.cache_read_price = parseOptionalPrice(row.sell_cache_read)
    currentPlatformSellPricing.push(formEntryToApiPricing(mergedEntry, platform))
  }

  // 3. Preserve account_stats_pricing_rules belonging to OTHER platforms
  const otherPlatformOverrides: AccountStatsPricingRule[] = []
  const otherPlatformDefaults: AccountStatsPricingRule[] = []
  for (const rule of channel.account_stats_pricing_rules || []) {
    const otherPricing = (rule.pricing || []).filter(
      p => (p.platform || 'anthropic') !== platform
    )
    if (otherPricing.length === 0) continue
    const clonedRule: AccountStatsPricingRule = {
      name: rule.name,
      group_ids: [...(rule.group_ids || [])],
      account_ids: [...(rule.account_ids || [])],
      pricing: otherPricing.map(p => ({ ...p, time_pricing: null }))
    }
    if ((clonedRule.account_ids || []).length > 0) {
      otherPlatformOverrides.push(clonedRule)
    } else {
      otherPlatformDefaults.push(clonedRule)
    }
  }

  // 4. Build account-specific override cost rules (MUST come BEFORE default rule, MUST have group_ids: [])
  const currentPlatformOverrides: AccountStatsPricingRule[] = []
  for (const override of accountOverrideRules) {
    const accountIds = [
      ...new Set((override.account_ids || []).filter(id => Number.isSafeInteger(id) && id > 0))
    ]
    if (accountIds.length === 0) continue

    const pricing: ChannelModelPricing[] = []
    for (const item of override.items || []) {
      const model = item.model.trim()
      if (!model || !hasAnyOverrideItemValue(item)) continue
      const baseEntry = item.source_entry
        ? clonePricingFormEntry(item.source_entry, [model])
        : createEmptyPricingFormEntry(model)
      baseEntry.input_price = parseOptionalPrice(item.input_price)
      baseEntry.output_price = parseOptionalPrice(item.output_price)
      baseEntry.cache_read_price = parseOptionalPrice(item.cache_read_price)
      pricing.push(formEntryToApiPricing(baseEntry, platform, { stripTimePricing: true }))
    }

    if (pricing.length === 0) continue

    currentPlatformOverrides.push({
      name: override.name.trim() || `账号覆写 #${accountIds.join(',')}`,
      group_ids: [],
      account_ids: accountIds,
      pricing
    })
  }

  // 5. Build channel default cost rule (placed LAST as fallback; group_ids = channel.group_ids, account_ids = [])
  const defaultCostPricing: ChannelModelPricing[] = []
  for (const row of rows) {
    const model = row.model.trim()
    if (!model || !hasAnyCostValue(row)) continue
    const baseEntry = row.cost_entry
      ? clonePricingFormEntry(row.cost_entry, [model])
      : createEmptyPricingFormEntry(model)
    baseEntry.input_price = parseOptionalPrice(row.cost_input)
    baseEntry.output_price = parseOptionalPrice(row.cost_output)
    baseEntry.cache_read_price = parseOptionalPrice(row.cost_cache_read)
    defaultCostPricing.push(formEntryToApiPricing(baseEntry, platform, { stripTimePricing: true }))
  }

  const channelGroupIds = [...(channel.group_ids || [])]
  const currentPlatformDefaultRules: AccountStatsPricingRule[] = []
  if (defaultCostPricing.length > 0 && channelGroupIds.length > 0) {
    currentPlatformDefaultRules.push({
      name: options?.defaultCostRuleName || DEFAULT_COST_RULE_NAME,
      group_ids: channelGroupIds,
      account_ids: [],
      pricing: defaultCostPricing
    })
  }

  // Order: account overrides first, default fallback rules last
  const finalAccountStatsRules: AccountStatsPricingRule[] = [
    ...currentPlatformOverrides,
    ...otherPlatformOverrides,
    ...otherPlatformDefaults,
    ...currentPlatformDefaultRules
  ]

  return {
    name: channel.name,
    description: channel.description ?? '',
    status: channel.status,
    group_ids: channelGroupIds,
    model_pricing: [...otherPlatformSellPricing, ...currentPlatformSellPricing],
    model_mapping: channel.model_mapping ? { ...channel.model_mapping } : {},
    billing_model_source: channel.billing_model_source,
    restrict_models: channel.restrict_models,
    features_config: options?.savedRefPrices
      ? mergeSavedRefPricesIntoFeaturesConfig(channel.features_config, options.savedRefPrices)
      : (channel.features_config ? { ...channel.features_config } : {}),
    apply_pricing_to_account_stats: channel.apply_pricing_to_account_stats,
    account_stats_pricing_rules: finalAccountStatsRules
  }
}

export function applyProfitMargin(
  costPrice: number | null | undefined,
  percent: number | null | undefined,
  mode: ProfitPricingMode
): number | null {
  if (costPrice === null || costPrice === undefined || !Number.isFinite(costPrice) || costPrice < 0) {
    return null
  }
  if (percent === null || percent === undefined || !Number.isFinite(percent) || percent < 0) {
    return null
  }
  if (mode === 'target_margin') {
    if (percent >= 100) return null
    return roundPriceMTok(costPrice / (1 - percent / 100))
  }
  return roundPriceMTok(costPrice * (1 + percent / 100))
}

export function applyProfitMarginWithCap(
  costPrice: number | null | undefined,
  percent: number | null | undefined,
  mode: ProfitPricingMode,
  refPrice?: number | null,
  capOptions?: { enabled: boolean; maxRefPercent: number }
): { price: number | null; capped: boolean; costExceedsCap: boolean } {
  const raw = applyProfitMargin(costPrice, percent, mode)
  if (raw === null) {
    return { price: null, capped: false, costExceedsCap: false }
  }
  if (
    capOptions?.enabled &&
    refPrice !== null &&
    refPrice !== undefined &&
    Number.isFinite(refPrice) &&
    refPrice > 0 &&
    Number.isFinite(capOptions.maxRefPercent) &&
    capOptions.maxRefPercent > 0
  ) {
    const cap = roundPriceMTok(refPrice * (capOptions.maxRefPercent / 100))
    if (raw > cap) {
      if (costPrice !== null && costPrice !== undefined && costPrice > cap) {
        return { price: roundPriceMTok(costPrice), capped: true, costExceedsCap: true }
      }
      return { price: cap, capped: true, costExceedsCap: false }
    }
  }
  return { price: raw, capped: false, costExceedsCap: false }
}

export function computeProfitPercent(
  sellIn: number | null,
  sellOut: number | null,
  costIn: number | null,
  costOut: number | null,
  mode: ProfitPricingMode
): number | null {
  if (mode === 'target_margin') {
    return computeMargin(sellIn, sellOut, costIn, costOut).percent
  }
  const hasInPair = sellIn !== null && costIn !== null
  const hasOutPair = sellOut !== null && costOut !== null
  if (!hasInPair && !hasOutPair) return null
  let totalSell = 0
  let totalCost = 0
  if (hasInPair) {
    totalSell += sellIn
    totalCost += costIn
  }
  if (hasOutPair) {
    totalSell += sellOut
    totalCost += costOut
  }
  if (totalCost <= 0) return null
  return Math.round(((totalSell - totalCost) / totalCost) * 1000) / 10
}

export function checkExceedsRefPrice(
  sellIn: number | null,
  sellOut: number | null,
  refPrice?: RefPriceMTok | null
): { exceeds: boolean; ratio: number | null } {
  if (!refPrice) return { exceeds: false, ratio: null }
  let maxRatio: number | null = null
  if (sellIn !== null && refPrice.input_price !== null && refPrice.input_price > 0) {
    maxRatio = sellIn / refPrice.input_price
  }
  if (sellOut !== null && refPrice.output_price !== null && refPrice.output_price > 0) {
    const outRatio = sellOut / refPrice.output_price
    maxRatio = maxRatio === null ? outRatio : Math.max(maxRatio, outRatio)
  }
  if (maxRatio === null) return { exceeds: false, ratio: null }
  return {
    exceeds: maxRatio > 1.0005,
    ratio: Math.round(maxRatio * 100) / 100
  }
}

const EXTRA_PROFIT_PRICE_FIELDS = [
  'cache_write_price',
  'cache_write_1h_price',
  'cache_write_12h_price',
  'image_input_price',
  'image_output_price',
  'per_request_price'
] as const

export function rowHasAnyCostPrice(row: WorkbenchPricingRow): boolean {
  if (
    parseOptionalPrice(row.cost_input) !== null ||
    parseOptionalPrice(row.cost_output) !== null ||
    parseOptionalPrice(row.cost_cache_read) !== null
  ) {
    return true
  }
  if (!row.cost_entry) return false
  return EXTRA_PROFIT_PRICE_FIELDS.some(field => parseOptionalPrice(row.cost_entry?.[field]) !== null)
}

export function applyProfitPricingToRow(
  row: WorkbenchPricingRow,
  percent: number,
  mode: ProfitPricingMode,
  refPrice?: RefPriceMTok | null,
  capOptions?: { enabled: boolean; maxRefPercent: number }
): { updated: boolean; capped: boolean; costExceedsCap: boolean } {
  if (!Number.isFinite(percent) || percent < 0 || (mode === 'target_margin' && percent >= 100)) {
    return { updated: false, capped: false, costExceedsCap: false }
  }
  if (!rowHasAnyCostPrice(row)) {
    return { updated: false, capped: false, costExceedsCap: false }
  }

  let changed = false
  let capped = false
  let costExceedsCap = false

  const costIn = parseOptionalPrice(row.cost_input)
  if (costIn !== null) {
    const res = applyProfitMarginWithCap(costIn, percent, mode, refPrice?.input_price ?? null, capOptions)
    if (res.price !== null) {
      row.sell_input = res.price
      row.sell_entry.input_price = res.price
      changed = true
      if (res.capped) capped = true
      if (res.costExceedsCap) costExceedsCap = true
    }
  }

  const costOut = parseOptionalPrice(row.cost_output)
  if (costOut !== null) {
    const res = applyProfitMarginWithCap(costOut, percent, mode, refPrice?.output_price ?? null, capOptions)
    if (res.price !== null) {
      row.sell_output = res.price
      row.sell_entry.output_price = res.price
      changed = true
      if (res.capped) capped = true
      if (res.costExceedsCap) costExceedsCap = true
    }
  }

  const costCacheRead = parseOptionalPrice(row.cost_cache_read)
  if (costCacheRead !== null) {
    const res = applyProfitMarginWithCap(costCacheRead, percent, mode, refPrice?.cache_read_price ?? null, capOptions)
    if (res.price !== null) {
      row.sell_cache_read = res.price
      row.sell_entry.cache_read_price = res.price
      changed = true
      if (res.capped) capped = true
      if (res.costExceedsCap) costExceedsCap = true
    }
  }

  if (row.cost_entry) {
    for (const field of EXTRA_PROFIT_PRICE_FIELDS) {
      const val = parseOptionalPrice(row.cost_entry[field])
      if (val !== null) {
        const next = applyProfitMargin(val, percent, mode)
        if (next !== null) {
          row.sell_entry[field] = next
          changed = true
        }
      }
    }
    if (
      row.cost_entry.billing_mode &&
      row.cost_entry.billing_mode !== 'token' &&
      !hasAdvancedPricingFields(row.sell_entry)
    ) {
      row.sell_entry.billing_mode = row.cost_entry.billing_mode
    }
  }

  return { updated: changed, capped, costExceedsCap }
}

export function applyProfitPricingToRows(
  rows: WorkbenchPricingRow[],
  percent: number,
  mode: ProfitPricingMode,
  capOptions?: ProfitCapOptions
): { updated: number; skipped: number; capped: number } {
  let updated = 0
  let skipped = 0
  let capped = 0

  if (!Number.isFinite(percent) || percent < 0 || (mode === 'target_margin' && percent >= 100)) {
    return { updated: 0, skipped: rows.length, capped: 0 }
  }

  for (const row of rows) {
    const refPrice = capOptions?.refPrices?.[row.model] ?? null
    const res = applyProfitPricingToRow(row, percent, mode, refPrice, capOptions)
    if (res.updated) {
      updated += 1
      if (res.capped) capped += 1
    } else {
      skipped += 1
    }
  }

  return { updated, skipped, capped }
}

export function buildChannelProfitRepricePlan(
  channel: Channel,
  options: {
    percent: number
    mode: ProfitPricingMode
    family?: 'ALL' | ModelFamily
    platformOrder: GroupPlatform[]
    defaultCostRuleName?: string
    perModelPercents?: Record<string, number>
    capOptions?: ProfitCapOptions
  }
): {
  request: UpdateChannelRequest
  updatedModels: number
  skippedModels: number
  cappedModels: number
  samples: ChannelProfitRepriceSample[]
} {
  let workingChannel: Channel = JSON.parse(JSON.stringify(channel)) as Channel
  const activePlatforms = getChannelActivePlatforms(workingChannel, options.platformOrder)
  const targetFamily = options.family || 'ALL'

  let updatedModels = 0
  let skippedModels = 0
  let cappedModels = 0
  const samples: ChannelProfitRepriceSample[] = []
  let latestRequest: UpdateChannelRequest = {
    name: workingChannel.name,
    description: workingChannel.description ?? '',
    status: workingChannel.status,
    group_ids: [...(workingChannel.group_ids || [])],
    model_pricing: [...(workingChannel.model_pricing || [])],
    model_mapping: workingChannel.model_mapping ? { ...workingChannel.model_mapping } : {},
    billing_model_source: workingChannel.billing_model_source,
    restrict_models: workingChannel.restrict_models,
    features_config: workingChannel.features_config ? { ...workingChannel.features_config } : {},
    apply_pricing_to_account_stats: workingChannel.apply_pricing_to_account_stats,
    account_stats_pricing_rules: [...(workingChannel.account_stats_pricing_rules || [])]
  }

  for (const platform of activePlatforms) {
    const state = extractWorkbenchState(workingChannel, platform)
    if (state.rows.length === 0) continue

    const targetRows = state.rows.filter(
      row => targetFamily === 'ALL' || extractModelFamily(row.model) === targetFamily
    )
    if (targetRows.length === 0) continue

    let platformUpdated = 0

    for (const row of targetRows) {
      if (!rowHasAnyCostPrice(row)) {
        skippedModels += 1
        continue
      }

      const oldSellIn = row.sell_input
      const oldSellOut = row.sell_output
      const scopedKey = `${platform}:${row.model}`
      const overridePercent = options.perModelPercents?.[scopedKey] ?? options.perModelPercents?.[row.model]
      const effectivePercent =
        overridePercent !== undefined && Number.isFinite(overridePercent) && overridePercent >= 0
          ? overridePercent
          : options.percent
      const refPrice = options.capOptions?.refPrices?.[row.model] ?? null

      const res = applyProfitPricingToRow(row, effectivePercent, options.mode, refPrice, options.capOptions)
      if (!res.updated) {
        skippedModels += 1
        continue
      }

      platformUpdated += 1
      updatedModels += 1
      if (res.capped) cappedModels += 1

      const margin = computeMargin(row.sell_input, row.sell_output, row.cost_input, row.cost_output)
      const exceedsCheck = checkExceedsRefPrice(row.sell_input, row.sell_output, refPrice)

      samples.push({
        model: row.model,
        platform,
        family: extractModelFamily(row.model),
        costIn: row.cost_input,
        costOut: row.cost_output,
        refIn: refPrice?.input_price ?? null,
        refOut: refPrice?.output_price ?? null,
        oldSellIn,
        oldSellOut,
        newSellIn: row.sell_input,
        newSellOut: row.sell_output,
        effectivePercent,
        capped: res.capped,
        exceedsRef: exceedsCheck.exceeds,
        exceedsRefRatio: exceedsCheck.ratio,
        marginPercent: margin.percent
      })
    }

    if (platformUpdated === 0) continue

    latestRequest = buildWorkbenchUpdateRequest(
      workingChannel,
      platform,
      state.rows,
      state.accountOverrideRules,
      options.defaultCostRuleName ? { defaultCostRuleName: options.defaultCostRuleName } : undefined
    )

    workingChannel = {
      ...workingChannel,
      model_pricing: latestRequest.model_pricing || [],
      account_stats_pricing_rules: latestRequest.account_stats_pricing_rules || []
    }
  }

  return {
    request: latestRequest,
    updatedModels,
    skippedModels,
    cappedModels,
    samples
  }
}
