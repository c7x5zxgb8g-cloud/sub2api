import { describe, expect, it } from 'vitest'
import type { TeamPoolProxy, TeamPoolSlot } from '@/api/teamPool'
import {
  computeRemainingPercent,
  computeSevenDaySegments,
  formatProxyCapacityOptionLabel,
  formatQuotaResetCountdown,
  formatShortPlanLabel,
  getProxyBoundSlotIds,
  getProxyPlatformUsage,
  getProxyTotalBound,
  hasAnyProxyCapacity,
  hasProxyCapacityForPlatform,
  remainingQuotaBarClass,
  sortProxiesForPlatform,
  summarizeHealth24h,
} from '../teamPoolProxyUtils'

describe('teamPoolProxyUtils', () => {
  const slots: TeamPoolSlot[] = [
    { id: 'gpt-2', name: 'Codex-2', platform: 'openai', proxy_id: 'px-1' },
    { id: 'gem-1', name: 'Gem-1', platform: 'gemini', proxy_id: 'px-1' },
  ]

  const px1: TeamPoolProxy = {
    id: 'px-1',
    host: '23.230.203.117',
    port: 46849,
    status: 'ok',
    exit_ip: '23.230.203.117',
    bound_claude_vm_ids: [],
    bound_codex_vm_ids: ['gpt-2'],
    bound_gemini_env_ids: ['gem-1'],
    claude_used: 0,
    claude_limit: 3,
    codex_used: 1,
    codex_limit: 3,
    gemini_used: 1,
    gemini_limit: 1,
    is_public: false,
  }

  const px2: TeamPoolProxy = {
    id: 'px-2',
    host: '23.230.203.118',
    port: 46850,
    status: 'ok',
    claude_used: 0,
    claude_limit: 3,
    codex_used: 0,
    codex_limit: 3,
    gemini_used: 0,
    gemini_limit: 1,
    is_public: false,
  }

  it('computes independent platform capacities and respects full Gemini while Codex stays open', () => {
    expect(getProxyPlatformUsage(px1, 'gemini', slots)).toEqual({ used: 1, limit: 1, free: 0, full: true })
    expect(getProxyPlatformUsage(px1, 'openai', slots)).toEqual({ used: 1, limit: 3, free: 2, full: false })
    expect(getProxyPlatformUsage(px1, 'anthropic', slots)).toEqual({ used: 0, limit: 3, free: 3, full: false })

    expect(hasProxyCapacityForPlatform(px1, 'gemini', slots)).toBe(false)
    expect(hasProxyCapacityForPlatform(px1, 'openai', slots)).toBe(true)
    expect(hasProxyCapacityForPlatform(px1, 'anthropic', slots)).toBe(true)
    expect(hasAnyProxyCapacity(px1, slots)).toBe(true)
    expect(getProxyTotalBound(px1, slots)).toBe(2)
  })

  it('falls back to loaded slots when server usage fields are missing', () => {
    const legacy: TeamPoolProxy = { id: 'px-1', status: 'ok', bound_vm_id: 'gpt-2' }
    expect(getProxyPlatformUsage(legacy, 'openai', slots)).toEqual({ used: 1, limit: 3, free: 2, full: false })
    expect(getProxyPlatformUsage(legacy, 'gemini', slots)).toEqual({ used: 1, limit: 1, free: 0, full: true })
  })

  it('sorts team proxies before public proxies and least-loaded first', () => {
    const pub: TeamPoolProxy = { ...px2, id: 'px-pub', is_public: true }
    expect(sortProxiesForPlatform([pub, px1, px2], 'openai', slots).map((p) => p.id)).toEqual([
      'px-2',
      'px-1',
      'px-pub',
    ])
  })

  it('returns bound entries with unbind eligibility and formats option labels', () => {
    const entries = getProxyBoundSlotIds(px1, slots)
    expect(entries.find((e) => e.id === 'gpt-2')?.canUnbind).toBe(true)
    expect(entries.find((e) => e.id === 'gem-1')?.canUnbind).toBe(false)
    expect(formatProxyCapacityOptionLabel(px1, 'socks5://23.230.203.117:46849', 'openai', slots)).toContain(
      'Codex 1/3 · Gemini 1/1 · Claude 0/3',
    )
  })

  it('formats quota reset countdowns and remaining bar color classes', () => {
    const now = Date.parse('2026-12-27T08:00:00Z')
    expect(formatQuotaResetCountdown('2026-12-27T12:59:30Z', now)).toBe('4h59m')
    expect(formatQuotaResetCountdown('2026-12-31T14:17:00Z', now)).toBe('4d6h')
    expect(formatQuotaResetCountdown('2026-12-27T08:28:10Z', now)).toBe('28m')
    expect(formatQuotaResetCountdown('2026-12-27T07:59:00Z', now)).toBe('')
    expect(formatQuotaResetCountdown(null, now)).toBe('')

    expect(remainingQuotaBarClass(61.5)).toBe('bg-emerald-500')
    expect(remainingQuotaBarClass(35)).toBe('bg-amber-500')
    expect(remainingQuotaBarClass(10)).toBe('bg-red-500')
    expect(remainingQuotaBarClass(null)).toBe('bg-gray-300 dark:bg-dark-600')
  })

  it('formats short plans, remaining percent, 7-day segments, and 24h sparkline', () => {
    expect(formatShortPlanLabel('Google AI Pro')).toBe('Pro')
    expect(formatShortPlanLabel('ChatGPT Plus')).toBe('Plus')
    expect(formatShortPlanLabel('plus')).toBe('Plus')
    expect(formatShortPlanLabel('Claude Max 20x')).toBe('Max')
    expect(formatShortPlanLabel('custom-tier')).toBe('custom-tier')

    expect(computeRemainingPercent(94, null)).toBe(6)
    expect(computeRemainingPercent(38.5, 61.5)).toBe(61.5)
    expect(computeRemainingPercent(null, null)).toBeNull()

    const segs = computeSevenDaySegments(85)
    expect(segs).toHaveLength(7)
    expect(segs.slice(0, 5)).toEqual([100, 100, 100, 100, 100])
    expect(segs[5]).toBe(95)
    expect(segs[6]).toBe(0)
    expect(computeSevenDaySegments(null)).toEqual([0, 0, 0, 0, 0, 0, 0])

    const empty = summarizeHealth24h(null, 24)
    expect(empty.bars).toHaveLength(24)
    expect(empty.successRate).toBeNull()

    const summary = summarizeHealth24h(
      [
        [10, 0],
        [0, 0],
        [8, 2],
        [20, 0],
      ],
      4,
    )
    expect(summary.bars).toHaveLength(4)
    expect(summary.bars[0].heightPct).toBeGreaterThanOrEqual(22)
    expect(summary.bars[1].total).toBe(0)
    expect(summary.bars[2].hasErr).toBe(true)
    expect(summary.bars[3].heightPct).toBe(100)
    expect(summary.successRate).toBe(95)
  })
})
