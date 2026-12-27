import type {
  AccountPoolBadge,
  ChannelHealthEntry,
  ChannelHealthStatus,
  PublicChannelHealthStats,
  TeamHealthSummary,
  TeamPlatformHealth
} from '@/api/admin/channelHealth'

export interface HealthStatusMeta {
  status: ChannelHealthStatus
  label: string
  shortLabel: string
  badgeClass: string
  dotClass: string
  borderClass: string
}

export interface TeamPlatformChip {
  platform: string
  name: string
  countText: string
  statusText: string
  text: string
  healthStatus: ChannelHealthStatus
  pillClass: string
  dotClass: string
  tooltip: string
}

export interface PublicHealthWarning {
  key: 'error' | 'rate_limited' | 'temp_unschedulable'
  text: string
  className: string
}

export interface PublicHealthDisplay {
  primaryText: string
  primaryClass: string
  dotClass: string
  warnings: PublicHealthWarning[]
}

const HEALTH_SEVERITY_ORDER: Record<ChannelHealthStatus, number> = {
  down: 0,
  unreachable: 1,
  degraded: 2,
  healthy: 3,
  empty: 4
}

const PLATFORM_ORDER = ['anthropic', 'openai', 'gemini'] as const

const INTERNAL_BRAND_REPLACEMENTS: Array<[RegExp, string]> = [
  [/\bcraggemini\b/gi, 'Gemini 增强'],
  [/\bcodex[\s_-]*rust\b/gi, 'Codex'],
  [/\bcli[\s_-]*node\b/gi, '增强引擎'],
  [/\bvm2api\b/gi, '专属号池服务']
]

/**
 * Strip accidental internal engine identifiers from upstream errors or labels
 * so admin/team UI stays brand-clean.
 */
export function sanitizeHealthText(raw: string | null | undefined): string {
  let text = String(raw || '').trim()
  if (!text) return ''
  for (const [pattern, replacement] of INTERNAL_BRAND_REPLACEMENTS) {
    text = text.replace(pattern, replacement)
  }
  return text
}

export function sanitizeHealthIssues(issues: string[] | null | undefined): string[] {
  if (!Array.isArray(issues)) return []
  return issues.map((item) => sanitizeHealthText(item)).filter(Boolean)
}

export function getHealthSeverityRank(status: ChannelHealthStatus | string | undefined): number {
  if (!status) return 99
  return HEALTH_SEVERITY_ORDER[status as ChannelHealthStatus] ?? 99
}

export function isChannelAbnormal(
  status: ChannelHealthStatus | string | null | undefined
): boolean {
  return status === 'down' || status === 'degraded' || status === 'unreachable'
}

export function sortChannelHealthEntries(entries: ChannelHealthEntry[]): ChannelHealthEntry[] {
  return [...entries].sort((a, b) => {
    const rankDiff = getHealthSeverityRank(a.health_status) - getHealthSeverityRank(b.health_status)
    if (rankDiff !== 0) return rankDiff
    return (a.channel_name || '').localeCompare(b.channel_name || '', 'zh-CN')
  })
}

export function getHealthStatusMeta(
  status: ChannelHealthStatus | string | undefined
): HealthStatusMeta {
  switch (status) {
    case 'healthy':
      return {
        status: 'healthy',
        label: '正常',
        shortLabel: '正常',
        badgeClass: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300',
        dotClass: 'bg-emerald-500',
        borderClass: 'border-emerald-200 dark:border-emerald-800/60'
      }
    case 'degraded':
      return {
        status: 'degraded',
        label: '降级',
        shortLabel: '降级',
        badgeClass: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
        dotClass: 'bg-amber-500',
        borderClass: 'border-amber-200 dark:border-amber-800/60'
      }
    case 'down':
      return {
        status: 'down',
        label: '不可用',
        shortLabel: '不可用',
        badgeClass: 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300',
        dotClass: 'bg-red-500',
        borderClass: 'border-red-200 dark:border-red-800/60'
      }
    case 'unreachable':
      return {
        status: 'unreachable',
        label: '失联',
        shortLabel: '失联',
        badgeClass: 'bg-rose-50 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300',
        dotClass: 'bg-rose-500',
        borderClass: 'border-rose-200 dark:border-rose-800/60'
      }
    case 'empty':
    default:
      return {
        status: 'empty',
        label: '空池',
        shortLabel: '空池',
        badgeClass: 'bg-gray-100 text-gray-600 dark:bg-dark-700 dark:text-gray-300',
        dotClass: 'bg-gray-400',
        borderClass: 'border-gray-200 dark:border-dark-600'
      }
  }
}

export function formatPlatformDisplayName(platform: string | null | undefined): string {
  const p = String(platform || '').trim().toLowerCase()
  if (p === 'openai' || p === 'codex') return 'Codex'
  if (p === 'gemini' || p === 'google') return 'Gemini'
  if (p === 'anthropic' || p === 'claude') return 'Claude'
  return sanitizeHealthText(platform) || 'Claude'
}

export function formatTeamPlatformChips(
  teamPool: TeamHealthSummary | null | undefined
): TeamPlatformChip[] {
  if (!teamPool) return []
  const rawPlatforms = Array.isArray(teamPool.platforms) ? teamPool.platforms : []
  const byPlatform = new Map<string, TeamPlatformHealth>()
  for (const item of rawPlatforms) {
    const key = String(item.platform || '').toLowerCase()
    if (key) byPlatform.set(key, item)
  }

  const orderedKeys: string[] = []
  for (const p of PLATFORM_ORDER) {
    if (byPlatform.has(p)) orderedKeys.push(p)
  }
  for (const key of byPlatform.keys()) {
    if (!orderedKeys.includes(key)) orderedKeys.push(key)
  }

  return orderedKeys.map((key) => {
    const p = byPlatform.get(key)!
    const name = formatPlatformDisplayName(p.platform)
    const meta = getHealthStatusMeta(p.health_status)
    const online = Number(p.schedulable_slots ?? p.online_slots ?? 0)
    const total = Number(p.total_slots ?? 0)
    const countText = `${online}/${total}`
    const issues = sanitizeHealthIssues(p.issues)
    const tooltipParts = [
      `${name} · ${meta.label}`,
      `可调度 ${p.schedulable_slots ?? 0} / 在线 ${p.online_slots ?? 0} / 总计 ${total}`
    ]
    if ((p.unhealthy_slots ?? 0) > 0) tooltipParts.push(`异常槽位 ${p.unhealthy_slots}`)
    if ((p.low_quota_slots ?? 0) > 0) tooltipParts.push(`低额度预警 ${p.low_quota_slots}`)
    if (issues.length > 0) tooltipParts.push(issues.join('；'))

    return {
      platform: key,
      name,
      countText,
      statusText: meta.shortLabel,
      text: `${name} ${countText} ${meta.shortLabel}`,
      healthStatus: meta.status,
      pillClass: meta.badgeClass,
      dotClass: meta.dotClass,
      tooltip: tooltipParts.join(' · ')
    }
  })
}

export function formatPublicHealthSummary(
  stats: PublicChannelHealthStats | null | undefined,
  status: ChannelHealthStatus | undefined
): PublicHealthDisplay {
  const meta = getHealthStatusMeta(status)
  if (!stats) {
    return {
      primaryText: meta.label,
      primaryClass: meta.badgeClass,
      dotClass: meta.dotClass,
      warnings: []
    }
  }

  const total = Number(stats.total_accounts || 0)
  const schedulable = Number(stats.schedulable_accounts || 0)
  const primaryText = total === 0 ? '0/0 空池' : `${schedulable}/${total} ${meta.shortLabel}`

  const warnings: PublicHealthWarning[] = []
  if ((stats.error_accounts || 0) > 0) {
    warnings.push({
      key: 'error',
      text: `异常 ${stats.error_accounts}`,
      className: 'bg-red-50 text-red-700 dark:bg-red-900/30 dark:text-red-300'
    })
  }
  if ((stats.rate_limited_accounts || 0) > 0) {
    warnings.push({
      key: 'rate_limited',
      text: `限流 ${stats.rate_limited_accounts}`,
      className: 'bg-amber-50 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300'
    })
  }
  if ((stats.temp_unschedulable_accounts || 0) > 0) {
    warnings.push({
      key: 'temp_unschedulable',
      text: `暂不可调 ${stats.temp_unschedulable_accounts}`,
      className: 'bg-orange-50 text-orange-700 dark:bg-orange-900/30 dark:text-orange-300'
    })
  }

  return {
    primaryText,
    primaryClass: meta.badgeClass,
    dotClass: meta.dotClass,
    warnings
  }
}

export function formatAccountPoolBadge(badge: AccountPoolBadge): {
  text: string
  badgeClass: string
  dotClass: string
  tooltip: string
} {
  const meta = getHealthStatusMeta(badge.health_status)
  const schedulable = Number(badge.schedulable_slots ?? badge.online_slots ?? 0)
  const total = Number(badge.total_slots ?? 0)

  let text: string
  if (badge.health_status === 'empty' || total === 0) {
    text = `空池 0/0`
  } else if (badge.health_status === 'unreachable') {
    text = `失联 ${schedulable}/${total}`
  } else if (badge.health_status === 'down') {
    text = `不可用 ${schedulable}/${total}`
  } else if (badge.health_status === 'degraded') {
    text = `降级 ${schedulable}/${total}`
  } else {
    text = `在线 ${schedulable}/${total}`
  }

  const platformName = formatPlatformDisplayName(badge.platform)
  const tooltip = `${badge.team_name} · ${platformName} 专属子池（${meta.label}，可调度 ${badge.schedulable_slots}/${total}，在线 ${badge.online_slots}/${total}）`

  return {
    text,
    badgeClass: meta.badgeClass,
    dotClass: meta.dotClass,
    tooltip: sanitizeHealthText(tooltip)
  }
}
