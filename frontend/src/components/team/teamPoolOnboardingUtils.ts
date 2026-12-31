import type {
  TeamPoolCapabilities,
  TeamPoolCragCapability,
  TeamPoolCreateOptionItem,
  TeamPoolDataplane,
  TeamPoolGeminiCragCapability,
  TeamPoolPlatformId,
  TeamPoolRuntimeType,
  TeamPoolSlot,
} from '@/api/teamPool'

export interface SeatStatusInfo {
  text: string
  color: 'success' | 'warning' | 'error' | 'neutral'
  detail: string
  available: number
  canAllocate: boolean
  reason: string
}

export interface ResolvedCreateDefaults {
  runtimeType: TeamPoolRuntimeType
  memory: string
  vcpus: number
  diskGb: number
  kernel: string
  computerOs: string
  region: string
  locale: string
  autoStart: boolean
}

export interface CreateSummaryInput {
  platform: TeamPoolPlatformId
  dataplane: TeamPoolDataplane
  runtimeType: TeamPoolRuntimeType
  memory: string
  vcpus: number
  diskGb: number
  kernel: string
  computerOs: string
  region: string
  locale: string
  autoStart: boolean
}

export const DEFAULT_OS_IMAGES: TeamPoolCreateOptionItem[] = [
  { id: 'ubuntu-24.04', label: 'Ubuntu 24.04 (LTS)' },
  { id: 'debian-12', label: 'Debian 12' },
  { id: 'archlinux', label: 'Arch Linux' },
  { id: 'fedora-41', label: 'Fedora 41' },
]

export const DEFAULT_COMPUTER_OS_OPTIONS: TeamPoolCreateOptionItem[] = [
  { id: 'macos', label: 'macOS（推荐）' },
  { id: 'linux', label: 'Linux' },
  { id: 'windows', label: 'Windows' },
  { id: 'auto', label: '自动均衡' },
]

export const DEFAULT_REGION_OPTIONS: TeamPoolCreateOptionItem[] = [
  { id: 'auto', label: '自动跟随代理' },
  { id: 'us-west', label: '美西' },
  { id: 'us-central', label: '美中' },
  { id: 'us-east', label: '美东' },
  { id: 'eu-west', label: '欧洲' },
  { id: 'ap-east', label: '亚太东' },
  { id: 'ap-southeast', label: '亚太东南' },
]

export const DEFAULT_LOCALE_OPTIONS: TeamPoolCreateOptionItem[] = [
  { id: 'en_US.UTF-8', label: 'English' },
  { id: 'zh_CN.UTF-8', label: '中文' },
  { id: 'ja_JP.UTF-8', label: '日本語' },
  { id: 'C.UTF-8', label: 'C' },
]

export function formatClaudeSeatBadge(crag?: TeamPoolCragCapability | null): SeatStatusInfo {
  if (!crag) {
    return {
      text: '检测中',
      color: 'neutral',
      detail: '正在读取增强席位状态',
      available: 0,
      canAllocate: false,
      reason: '',
    }
  }

  const teamUsed = Number(crag.team_used_seats ?? crag.enabled_slots ?? 0)
  const teamMax = Number(crag.team_max_seats ?? crag.total_slots ?? 0)
  const hostUsed = Number(crag.host_used_slots ?? 0)
  const hostTotal = Number(crag.host_total_slots ?? 0)
  const hostAvail = Number(crag.host_available_seats ?? crag.available_seats ?? 0)
  const effectiveAvail = Math.max(0, Number(crag.available_seats ?? 0))

  const hasHostStats = hostTotal > 0
  const hasTeamStats = teamMax > 0
  const detailParts: string[] = []
  if (hasTeamStats) {
    detailParts.push(`团队 ${teamUsed}/${teamMax}`)
  }
  if (hasHostStats) {
    detailParts.push(`平台余 ${Math.max(0, hostAvail)}/${hostTotal}`)
  }
  const detail = detailParts.join(' · ')

  const bottleneck = String(crag.bottleneck || '').trim().toLowerCase()
  const fallbackReason = (msg: string) => String(crag.reason || '').trim() || msg

  if (bottleneck === 'policy_disabled') {
    return {
      text: '暂未开放',
      color: 'neutral',
      detail,
      available: 0,
      canAllocate: false,
      reason: fallbackReason('平台暂未开放团队增强模式。'),
    }
  }
  if (bottleneck === 'team_not_enabled' || (!crag.allowed && !bottleneck)) {
    return {
      text: '未开通',
      color: 'neutral',
      detail,
      available: 0,
      canAllocate: false,
      reason: fallbackReason('当前团队尚未开通增强模式，请联系平台管理员开通。'),
    }
  }
  if (bottleneck === 'team_no_quota') {
    return {
      text: '未分配席位',
      color: 'neutral',
      detail,
      available: 0,
      canAllocate: false,
      reason: fallbackReason('当前团队暂未分配增强席位配额，请联系平台管理员配置。'),
    }
  }
  if (bottleneck === 'host_not_ready' || !crag.supported || !crag.ready || crag.state === 'unredeemed') {
    return {
      text: '暂未就绪',
      color: 'warning',
      detail,
      available: 0,
      canAllocate: false,
      reason: fallbackReason('增强模式暂未就绪，请先使用标准模式。'),
    }
  }
  if (bottleneck === 'team_quota_full' || (hasTeamStats && teamUsed >= teamMax)) {
    return {
      text: `团队已满 ${teamUsed}/${teamMax}`,
      color: 'error',
      detail,
      available: 0,
      canAllocate: false,
      reason: fallbackReason(`本团队增强席位已满（已用 ${teamUsed}/${teamMax}），请释放闲置账号或联系管理员扩容。`),
    }
  }
  if (bottleneck === 'host_seats_full' || (hasHostStats && hostAvail <= 0) || effectiveAvail <= 0) {
    const label = hasHostStats ? `平台已满 ${hostUsed}/${hostTotal}` : '席位已满'
    return {
      text: label,
      color: 'error',
      detail,
      available: 0,
      canAllocate: false,
      reason: fallbackReason(
        hasHostStats
          ? `平台增强席位池已满（平台已用 ${hostUsed}/${hostTotal}${hasTeamStats ? `；本团队配额 ${teamUsed}/${teamMax}` : ''}），请先使用标准模式或联系管理员扩容。`
          : '增强模式可用席位已满，请先使用标准模式或联系管理员扩容。',
      ),
    }
  }

  return {
    text: `余 ${effectiveAvail} 席`,
    color: 'success',
    detail: detail || `当前可分配 ${effectiveAvail} 个增强席位`,
    available: effectiveAvail,
    canAllocate: true,
    reason: '',
  }
}

export function formatGeminiSeatBadge(
  geminiReady: boolean,
  geminiCrag?: TeamPoolGeminiCragCapability | null,
): SeatStatusInfo {
  if (!geminiReady) {
    return {
      text: '暂未就绪',
      color: 'neutral',
      detail: '当前环境未启用 Gemini 运行时',
      available: 0,
      canAllocate: false,
      reason: '当前环境暂不支持新增 Gemini 账号。',
    }
  }

  if (!geminiCrag || !geminiCrag.configured) {
    return {
      text: '已就绪',
      color: 'success',
      detail: '',
      available: 1,
      canAllocate: true,
      reason: '',
    }
  }

  const limit = Number(geminiCrag.slot_limit ?? 0)
  const used = Number(geminiCrag.used_slots ?? 0)
  const reserved = Math.max(0, Number(geminiCrag.reserved_empty_slots ?? 0))
  const avail = Math.max(0, Number(geminiCrag.available_slots ?? 0))
  const teamUsed = Number(geminiCrag.team_used_slots ?? 0)
  const teamDetail = teamUsed > 0 ? `本团队已用 ${teamUsed} 席` : '本团队暂未占用'
  const platformDetail =
    limit > 0
      ? reserved > 0
        ? `平台已占席 ${used} · 预留空槽 ${reserved} · 总 ${limit}`
        : `平台已用 ${used}/${limit}`
      : ''

  if (!geminiCrag.active) {
    return {
      text: '未激活',
      color: 'warning',
      detail: teamDetail,
      available: 0,
      canAllocate: false,
      reason: String(geminiCrag.reason || '').trim() || 'Gemini 席位授权未激活，请联系平台管理员处理。',
    }
  }

  if (limit > 0 && avail <= 0) {
    const occupied = Math.min(limit, used + reserved)
    return {
      text: `已满 ${occupied}/${limit}`,
      color: 'error',
      detail: `${teamDetail} · ${platformDetail}`,
      available: 0,
      canAllocate: false,
      reason:
        String(geminiCrag.reason || '').trim() ||
        `平台 Gemini 席位已满（已占席 ${used}${reserved > 0 ? `，预留空槽 ${reserved}` : ''}，总 ${limit}），请释放闲置账号或联系平台管理员扩容。`,
    }
  }

  if (limit > 0) {
    return {
      text: `余 ${avail}/${limit} 席`,
      color: 'success',
      detail: `${teamDetail} · ${platformDetail}`,
      available: avail,
      canAllocate: true,
      reason: '',
    }
  }

  return {
    text: '已就绪',
    color: 'success',
    detail: teamDetail,
    available: Math.max(1, avail),
    canAllocate: true,
    reason: '',
  }
}

export function formatRuntimeLabel(runtime: string): string {
  switch (String(runtime || '').toLowerCase()) {
    case 'host':
      return '轻量直连'
    case 'kvm':
      return '独立虚拟机 (KVM)'
    case 'docker':
      return '容器'
    default:
      return runtime || '容器'
  }
}

export function formatRuntimeDescription(runtime: string, platform: TeamPoolPlatformId): string {
  switch (String(runtime || '').toLowerCase()) {
    case 'host':
      return '零容器开销，启动最快（推荐）。'
    case 'kvm':
      return '独立虚拟内核与硬件隔离，资源占用较高。'
    case 'docker':
      return platform === 'openai' ? '容器隔离运行，适合需要独立系统环境的场景。' : '轻量隔离，启动较快，资源占用低。'
    default:
      return ''
  }
}

export function formatComputerOSLabel(osId: string): string {
  switch (String(osId || '').toLowerCase()) {
    case 'macos':
      return 'macOS'
    case 'linux':
      return 'Linux'
    case 'windows':
      return 'Windows'
    case 'auto':
      return '自动均衡'
    default:
      return osId
  }
}

export function formatRegionLabel(regionId: string): string {
  const found = DEFAULT_REGION_OPTIONS.find((item) => item.id === regionId)
  return found ? found.label : regionId || '自动跟随代理'
}

export function resolveCreateFormDefaults(
  platform: TeamPoolPlatformId,
  capabilities?: TeamPoolCapabilities | null,
): ResolvedCreateDefaults {
  const cd = capabilities?.create_defaults
  const platCap = capabilities?.platforms?.find((p) => p.id === platform)
  const runtimes = platCap?.runtimes ?? []

  let runtimeType: TeamPoolRuntimeType = 'docker'
  if (platform === 'openai') {
    const preferred = cd?.openai_runtime || 'host'
    runtimeType = (runtimes.length === 0 || runtimes.includes(preferred)
      ? preferred
      : runtimes[0]) as TeamPoolRuntimeType
  } else if (platform === 'anthropic') {
    const preferred = cd?.anthropic_runtime || (capabilities?.kvm_ready ? 'kvm' : 'docker')
    runtimeType = (runtimes.length === 0 || runtimes.includes(preferred)
      ? preferred
      : runtimes[0]) as TeamPoolRuntimeType
  }

  const memOpts = capabilities?.memory_options?.length ? capabilities.memory_options : ['512m', '1g', '2g', '3g', '4g']
  const defaultMem = cd?.memory && memOpts.includes(cd.memory)
    ? cd.memory
    : memOpts.includes('1g')
      ? '1g'
      : memOpts[0]

  return {
    runtimeType,
    memory: defaultMem,
    vcpus: cd?.vcpus && cd.vcpus >= 1 && cd.vcpus <= 4 ? cd.vcpus : 2,
    diskGb: cd?.disk_gb && cd.disk_gb >= 1 && cd.disk_gb <= 20 ? cd.disk_gb : 1,
    kernel: cd?.kernel || 'ubuntu-24.04',
    computerOs: cd?.computer_os || 'macos',
    region: cd?.region || 'auto',
    locale: cd?.locale || 'en_US.UTF-8',
    autoStart: cd?.auto_start !== false,
  }
}

export function formatAdvancedSummary(input: CreateSummaryInput): string {
  if (input.platform === 'gemini') {
    return '云端托管环境'
  }
  const parts: string[] = [formatRuntimeLabel(input.runtimeType)]
  if (input.runtimeType === 'kvm') {
    parts.push(`${input.memory.toUpperCase()} · ${input.vcpus}C · ${input.diskGb}G`)
  } else if (input.runtimeType === 'docker') {
    parts.push(`${input.memory.toUpperCase()} 内存`)
  }
  if (input.platform === 'anthropic') {
    parts.push(input.dataplane === 'crag' ? '增强模式' : '标准模式')
    parts.push(formatComputerOSLabel(input.computerOs))
  }
  if (input.region && input.region !== 'auto') {
    parts.push(formatRegionLabel(input.region))
  }
  if (!input.autoStart) {
    parts.push('创建后暂不启动')
  }
  return parts.join(' · ')
}

const AUTHORIZED_STATUS_SET = new Set([
  'authorized',
  'authenticated',
  'ready',
  'active',
  'ok',
  'completed',
  'bound',
])

const PENDING_AUTH_STATUS_SET = new Set([
  '',
  'unbound',
  'unauthorized',
  'unauthenticated',
  'unverified',
  'reauth_required',
  'pending',
  'none',
  'init',
  'authorizing',
  'not_authorized',
])

export function isSlotPendingOnboarding(slot: TeamPoolSlot): boolean {
  if (!slot) return false
  const hasEmail = Boolean(String(slot.account_email || '').trim())
  if (hasEmail) return false
  const auth = String(slot.auth_status || '').trim().toLowerCase()
  if (AUTHORIZED_STATUS_SET.has(auth)) return false
  if (PENDING_AUTH_STATUS_SET.has(auth)) return true
  const boot = String(slot.bootstrap_status || '').trim().toLowerCase()
  if (boot === 'pending' || boot === 'unauthorized' || boot === 'unbound') return true
  return false
}

export function isSlotLocalPlaceholder(slot?: TeamPoolSlot | null): boolean {
  if (!slot) return false
  if (slot.proxy_placeholder === true || slot.pending_materialization === true) return true
  const id = String(slot.vm_id || slot.id || '').trim().toLowerCase()
  if (id.startsWith('pending-gemini-')) return true
  return !String(slot.proxy_id || '').trim()
}
