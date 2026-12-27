import { describe, expect, it } from 'vitest'
import type { AccountPoolBadge, ChannelHealthEntry } from '@/api/admin/channelHealth'
import {
  formatAccountPoolBadge,
  formatPlatformDisplayName,
  formatPublicHealthSummary,
  formatTeamPlatformChips,
  getHealthSeverityRank,
  getHealthStatusMeta,
  isChannelAbnormal,
  sanitizeHealthIssues,
  sanitizeHealthText,
  sortChannelHealthEntries
} from '../channelHealthUtils'

describe('channelHealthUtils', () => {
  it('sanitizes internal engine names without leaking brand terms', () => {
    expect(sanitizeHealthText('vm2api connection refused')).toBe('专属号池服务 connection refused')
    expect(sanitizeHealthText('CRAGGemini slot timeout via cli-node')).toBe(
      'Gemini 增强 slot timeout via 增强引擎'
    )
    expect(sanitizeHealthText('Codex Rust worker healthy')).toBe('Codex worker healthy')
    expect(sanitizeHealthIssues(['vm2api down', '', '  '])).toEqual(['专属号池服务 down'])
  })

  it('orders health statuses by severity (down > unreachable > degraded > healthy > empty)', () => {
    expect(getHealthSeverityRank('down')).toBeLessThan(getHealthSeverityRank('unreachable'))
    expect(getHealthSeverityRank('unreachable')).toBeLessThan(getHealthSeverityRank('degraded'))
    expect(getHealthSeverityRank('degraded')).toBeLessThan(getHealthSeverityRank('healthy'))
    expect(getHealthSeverityRank('healthy')).toBeLessThan(getHealthSeverityRank('empty'))

    const entries: ChannelHealthEntry[] = [
      { channel_id: 1, channel_name: 'EmptyPool', kind: 'team_exclusive', health_status: 'empty', issues: [] },
      { channel_id: 2, channel_name: 'HealthyPub', kind: 'public', health_status: 'healthy', issues: [] },
      { channel_id: 3, channel_name: 'DownTeam', kind: 'team_exclusive', health_status: 'down', issues: ['all down'] },
      { channel_id: 4, channel_name: 'DegradedPub', kind: 'public', health_status: 'degraded', issues: [] },
      { channel_id: 5, channel_name: 'UnreachTeam', kind: 'team_exclusive', health_status: 'unreachable', issues: [] }
    ]

    expect(sortChannelHealthEntries(entries).map((e) => e.health_status)).toEqual([
      'down',
      'unreachable',
      'degraded',
      'healthy',
      'empty'
    ])
  })

  it('detects abnormal states and maps health metadata cleanly', () => {
    expect(isChannelAbnormal('down')).toBe(true)
    expect(isChannelAbnormal('degraded')).toBe(true)
    expect(isChannelAbnormal('unreachable')).toBe(true)
    expect(isChannelAbnormal('healthy')).toBe(false)
    expect(isChannelAbnormal('empty')).toBe(false)

    expect(getHealthStatusMeta('healthy').label).toBe('正常')
    expect(getHealthStatusMeta('degraded').label).toBe('降级')
    expect(getHealthStatusMeta('down').label).toBe('不可用')
    expect(getHealthStatusMeta('unreachable').label).toBe('失联')
    expect(getHealthStatusMeta('empty').label).toBe('空池')
  })

  it('formats team platform chips in Claude / Codex / Gemini order', () => {
    const chips = formatTeamPlatformChips({
      team_id: 5,
      team_name: '试用团队',
      health_status: 'healthy',
      total_slots: 4,
      online_slots: 4,
      schedulable_slots: 4,
      unhealthy_slots: 0,
      low_quota_slots: 0,
      platforms: [
        {
          platform: 'gemini',
          health_status: 'healthy',
          total_slots: 2,
          online_slots: 2,
          schedulable_slots: 2,
          unhealthy_slots: 0,
          low_quota_slots: 0
        },
        {
          platform: 'anthropic',
          health_status: 'empty',
          total_slots: 0,
          online_slots: 0,
          schedulable_slots: 0,
          unhealthy_slots: 0,
          low_quota_slots: 0
        },
        {
          platform: 'openai',
          health_status: 'healthy',
          total_slots: 2,
          online_slots: 2,
          schedulable_slots: 2,
          unhealthy_slots: 0,
          low_quota_slots: 0
        }
      ]
    })

    expect(chips.map((c) => c.text)).toEqual([
      'Claude 0/0 空池',
      'Codex 2/2 正常',
      'Gemini 2/2 正常'
    ])
    expect(formatPlatformDisplayName('openai')).toBe('Codex')
    expect(formatPlatformDisplayName('anthropic')).toBe('Claude')
    expect(formatPlatformDisplayName('gemini')).toBe('Gemini')
  })

  it('formats public channel stats and warning pills', () => {
    const healthy = formatPublicHealthSummary(
      {
        total_accounts: 30,
        active_accounts: 30,
        schedulable_accounts: 30,
        error_accounts: 0,
        rate_limited_accounts: 0,
        temp_unschedulable_accounts: 0
      },
      'healthy'
    )
    expect(healthy.primaryText).toBe('30/30 正常')
    expect(healthy.warnings).toHaveLength(0)

    const degraded = formatPublicHealthSummary(
      {
        total_accounts: 10,
        active_accounts: 10,
        schedulable_accounts: 7,
        error_accounts: 1,
        rate_limited_accounts: 1,
        temp_unschedulable_accounts: 1
      },
      'degraded'
    )
    expect(degraded.primaryText).toBe('7/10 降级')
    expect(degraded.warnings.map((w) => w.text)).toEqual(['异常 1', '限流 1', '暂不可调 1'])
  })

  it('formats account pool badges for healthy, empty, and down states', () => {
    const makeBadge = (overrides: Partial<AccountPoolBadge>): AccountPoolBadge => ({
      team_id: 5,
      team_name: '试用团队',
      channel_id: 12,
      platform: 'openai',
      health_status: 'healthy',
      online_slots: 2,
      total_slots: 2,
      schedulable_slots: 2,
      ...overrides
    })

    expect(formatAccountPoolBadge(makeBadge({})).text).toBe('在线 2/2')
    expect(
      formatAccountPoolBadge(
        makeBadge({ health_status: 'empty', online_slots: 0, total_slots: 0, schedulable_slots: 0 })
      ).text
    ).toBe('空池 0/0')
    expect(
      formatAccountPoolBadge(
        makeBadge({ health_status: 'down', online_slots: 0, total_slots: 2, schedulable_slots: 0 })
      ).text
    ).toBe('不可用 0/2')
  })
})
