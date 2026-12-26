import { describe, expect, it } from 'vitest'
import type { TeamPoolProxy, TeamPoolSlot } from '@/api/teamPool'
import {
  formatProxyCapacityOptionLabel,
  getProxyBoundSlotIds,
  getProxyPlatformUsage,
  getProxyTotalBound,
  hasAnyProxyCapacity,
  hasProxyCapacityForPlatform,
  sortProxiesForPlatform,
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
})
