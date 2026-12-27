import type { TeamPoolPlatformId, TeamPoolProxy, TeamPoolSlot } from '@/api/teamPool'

export interface ProxyPlatformUsage {
  used: number
  limit: number
  free: number
  full: boolean
}

export interface ProxyBoundSlotEntry {
  id: string
  name: string
  platform: TeamPoolPlatformId
  canUnbind: boolean
}

const DEFAULT_LIMITS: Record<TeamPoolPlatformId, number> = {
  anthropic: 3,
  openai: 3,
  gemini: 1,
}

export function normalizeSlotPlatform(slot: Pick<TeamPoolSlot, 'platform'>): TeamPoolPlatformId {
  const raw = String(slot.platform || '').toLowerCase()
  if (raw === 'openai' || raw === 'codex') return 'openai'
  if (raw === 'gemini' || raw === 'google') return 'gemini'
  return 'anthropic'
}

export function getSlotId(slot: Pick<TeamPoolSlot, 'id' | 'vm_id'>): string {
  return String(slot.vm_id || slot.id || '').trim()
}

export function getSlotDisplayName(slot: Pick<TeamPoolSlot, 'id' | 'vm_id' | 'name' | 'label'>): string {
  return String(slot.name || slot.label || getSlotId(slot)).trim()
}

export function isProxyHealthyForBind(proxy: TeamPoolProxy): boolean {
  const status = String(proxy.status || proxy.health || '').toLowerCase()
  return status !== 'dead'
}

export function getProxyBoundSlotIds(proxy: TeamPoolProxy, slots: TeamPoolSlot[]): ProxyBoundSlotEntry[] {
  const slotById = new Map<string, TeamPoolSlot>()
  for (const s of slots) {
    const id = getSlotId(s)
    if (id) slotById.set(id, s)
  }

  const byId = new Map<string, ProxyBoundSlotEntry>()
  const add = (rawId: string, fallbackPlatform: TeamPoolPlatformId) => {
    const id = String(rawId || '').trim()
    if (!id) return
    const slot = slotById.get(id)
    const platform = slot ? normalizeSlotPlatform(slot) : fallbackPlatform
    byId.set(id, {
      id,
      name: slot ? getSlotDisplayName(slot) : id,
      platform,
      canUnbind: platform !== 'gemini' && Boolean(slot),
    })
  }

  for (const id of proxy.bound_claude_vm_ids || []) add(id, 'anthropic')
  for (const id of proxy.bound_codex_vm_ids || []) add(id, 'openai')
  for (const id of proxy.bound_gemini_env_ids || []) add(id, 'gemini')

  // Include legacy fields when structured lists are absent.
  if (byId.size === 0) {
    for (const id of proxy.bound_vm_ids || []) add(id, 'anthropic')
    const single = String(proxy.bound_vm_id || proxy.vm_id || '').trim()
    if (single) add(single, 'anthropic')
  }

  // Fallback merge from loaded slots matching proxy.id.
  for (const s of slots) {
    if (String(s.proxy_id || '').trim() !== proxy.id) continue
    add(getSlotId(s), normalizeSlotPlatform(s))
  }

  return Array.from(byId.values())
}

export function getProxyPlatformUsage(
  proxy: TeamPoolProxy,
  platform: TeamPoolPlatformId,
  slots: TeamPoolSlot[],
): ProxyPlatformUsage {
  const limitField =
    platform === 'gemini'
      ? proxy.gemini_limit
      : platform === 'openai'
        ? proxy.codex_limit
        : proxy.claude_limit
  const usedField =
    platform === 'gemini'
      ? proxy.gemini_used
      : platform === 'openai'
        ? proxy.codex_used
        : proxy.claude_used

  const limit = typeof limitField === 'number' && limitField > 0 ? limitField : DEFAULT_LIMITS[platform]
  const derivedUsed = getProxyBoundSlotIds(proxy, slots).filter((e) => e.platform === platform).length
  const used = typeof usedField === 'number' && usedField >= 0 ? Math.max(usedField, derivedUsed) : derivedUsed
  return {
    used,
    limit,
    free: Math.max(0, limit - used),
    full: used >= limit,
  }
}

export function getProxyTotalBound(proxy: TeamPoolProxy, slots: TeamPoolSlot[]): number {
  return (
    getProxyPlatformUsage(proxy, 'anthropic', slots).used +
    getProxyPlatformUsage(proxy, 'openai', slots).used +
    getProxyPlatformUsage(proxy, 'gemini', slots).used
  )
}

export function hasProxyCapacityForPlatform(
  proxy: TeamPoolProxy,
  platform: TeamPoolPlatformId,
  slots: TeamPoolSlot[],
): boolean {
  if (!isProxyHealthyForBind(proxy)) return false
  return !getProxyPlatformUsage(proxy, platform, slots).full
}

export function hasAnyProxyCapacity(proxy: TeamPoolProxy, slots: TeamPoolSlot[]): boolean {
  if (!isProxyHealthyForBind(proxy)) return false
  return (
    hasProxyCapacityForPlatform(proxy, 'anthropic', slots) ||
    hasProxyCapacityForPlatform(proxy, 'openai', slots) ||
    hasProxyCapacityForPlatform(proxy, 'gemini', slots)
  )
}

export function sortProxiesForPlatform(
  proxies: TeamPoolProxy[],
  platform: TeamPoolPlatformId,
  slots: TeamPoolSlot[],
): TeamPoolProxy[] {
  return [...proxies].sort((a, b) => {
    const aPub = a.is_public ? 1 : 0
    const bPub = b.is_public ? 1 : 0
    if (aPub !== bPub) return aPub - bPub

    const ua = getProxyPlatformUsage(a, platform, slots).used
    const ub = getProxyPlatformUsage(b, platform, slots).used
    if (ua !== ub) return ua - ub

    return getProxyTotalBound(a, slots) - getProxyTotalBound(b, slots)
  })
}

export function formatProxyCapacityOptionLabel(
  proxy: TeamPoolProxy,
  maskedUrl: string,
  _platform: TeamPoolPlatformId,
  slots: TeamPoolSlot[],
): string {
  const claude = getProxyPlatformUsage(proxy, 'anthropic', slots)
  const codex = getProxyPlatformUsage(proxy, 'openai', slots)
  const gemini = getProxyPlatformUsage(proxy, 'gemini', slots)
  const tag = proxy.is_public ? '公共共享 · ' : '团队专属 · '
  const exit = proxy.exit_ip ? ` · ${proxy.exit_ip}` : ''
  return `${tag}${maskedUrl}${exit} · Codex ${codex.used}/${codex.limit} · Gemini ${gemini.used}/${gemini.limit} · Claude ${claude.used}/${claude.limit}`
}

export function formatQuotaResetCountdown(resetAt?: string | null, nowMs: number = Date.now()): string {
  if (!resetAt) return ''
  const target = Date.parse(resetAt)
  if (!Number.isFinite(target) || target <= nowMs) return ''
  const totalMinutes = Math.floor((target - nowMs) / 60_000)
  if (totalMinutes < 1) return '<1m'
  const days = Math.floor(totalMinutes / (24 * 60))
  const hours = Math.floor((totalMinutes % (24 * 60)) / 60)
  const minutes = totalMinutes % 60
  if (days > 0) return `${days}d${hours}h`
  if (hours > 0) return `${hours}h${minutes}m`
  return `${minutes}m`
}

export function remainingQuotaBarClass(remainingPercent: number | null | undefined): string {
  if (remainingPercent == null || !Number.isFinite(remainingPercent)) {
    return 'bg-gray-300 dark:bg-dark-600'
  }
  if (remainingPercent > 50) return 'bg-emerald-500'
  if (remainingPercent > 20) return 'bg-amber-500'
  return 'bg-red-500'
}

export function formatShortPlanLabel(raw?: string | null): string {
  const s = String(raw || '').trim()
  if (!s) return ''
  const lower = s.toLowerCase()
  if (lower.includes('ultra')) return 'Ultra'
  if (lower.includes('pro')) return 'Pro'
  if (lower.includes('plus')) return 'Plus'
  if (lower.includes('max')) return 'Max'
  if (lower.includes('team')) return 'Team'
  if (lower.includes('enterprise')) return 'Enterprise'
  if (lower.includes('free')) return 'Free'
  return s
}

export function computeRemainingPercent(
  usedPercent: number | null | undefined,
  remainingPercent?: number | null,
): number | null {
  if (typeof remainingPercent === 'number' && Number.isFinite(remainingPercent)) {
    return Math.max(0, Math.min(100, remainingPercent))
  }
  if (typeof usedPercent === 'number' && Number.isFinite(usedPercent)) {
    return Math.max(0, Math.min(100, 100 - usedPercent))
  }
  return null
}

export interface HealthSparkBar {
  total: number
  ok: number
  err: number
  heightPct: number
  hasErr: boolean
}

export interface HealthSparkSummary {
  bars: HealthSparkBar[]
  successRate: number | null
}

export function summarizeHealth24h(
  raw?: Array<[number, number]> | null,
  targetBars = 24,
): HealthSparkSummary {
  const count = Math.max(1, targetBars)
  const emptyBars = (): HealthSparkBar[] =>
    Array.from({ length: count }, () => ({ total: 0, ok: 0, err: 0, heightPct: 12, hasErr: false }))

  if (!Array.isArray(raw) || raw.length === 0) {
    return { bars: emptyBars(), successRate: null }
  }

  const buckets: Array<{ ok: number; err: number }> = Array.from({ length: count }, () => ({ ok: 0, err: 0 }))
  let totalOk = 0
  let totalErr = 0

  for (let i = 0; i < raw.length; i++) {
    const pair = raw[i]
    if (!Array.isArray(pair) || pair.length < 2) continue
    const ok = Number.isFinite(pair[0]) && pair[0] > 0 ? pair[0] : 0
    const err = Number.isFinite(pair[1]) && pair[1] > 0 ? pair[1] : 0
    totalOk += ok
    totalErr += err
    const targetIdx = Math.min(count - 1, Math.floor((i * count) / raw.length))
    buckets[targetIdx].ok += ok
    buckets[targetIdx].err += err
  }

  const maxTotal = buckets.reduce((m, b) => Math.max(m, b.ok + b.err), 0)
  const bars: HealthSparkBar[] = buckets.map((b) => {
    const total = b.ok + b.err
    if (total === 0 || maxTotal === 0) {
      return { total: 0, ok: 0, err: 0, heightPct: 12, hasErr: false }
    }
    return {
      total,
      ok: b.ok,
      err: b.err,
      heightPct: Math.max(22, Math.round((total / maxTotal) * 100)),
      hasErr: b.err > 0,
    }
  })

  const grandTotal = totalOk + totalErr
  const successRate = grandTotal > 0 ? Math.round((totalOk / grandTotal) * 100) : null
  return { bars, successRate }
}

export function computeSevenDaySegments(remainingPercent: number | null | undefined): number[] {
  const segCount = 7
  if (remainingPercent == null || !Number.isFinite(remainingPercent)) {
    return Array.from({ length: segCount }, () => 0)
  }
  const clamped = Math.max(0, Math.min(100, remainingPercent))
  const perSeg = 100 / segCount
  return Array.from({ length: segCount }, (_, idx) => {
    const start = idx * perSeg
    const fill = (clamped - start) / perSeg
    return Math.round(Math.max(0, Math.min(1, fill)) * 100)
  })
}


