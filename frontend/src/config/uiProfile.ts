import { computed, readonly, ref, type ComputedRef, type Ref } from 'vue'

export type UIMode = 'clean' | 'full'

export const UI_MODE_STORAGE_KEY = 'ai_hub_ui_mode'

/**
 * Core admin destinations kept visible at top-level in Clean UI mode.
 * Channels stays a collapsible group whose visible children are filtered
 * against CLEAN_ADMIN_CHANNELS_CHILD_PATHS.
 */
export const CLEAN_ADMIN_CORE_PATHS: readonly string[] = [
  '/admin/dashboard',
  '/admin/collaboration',
  '/admin/users',
  '/admin/accounts',
  '/admin/groups',
  '/admin/proxies',
  '/admin/channels',
  '/admin/ops',
  '/admin/usage',
  '/admin/settings',
]

export const CLEAN_ADMIN_CHANNELS_CHILD_PATHS: readonly string[] = [
  '/admin/channels/pricing',
  '/admin/channels/monitor',
]

/**
 * Low-frequency admin tools grouped into a single collapsible "高级工具"
 * section in Clean UI mode.
 */
export const CLEAN_ADMIN_ADVANCED_PATHS: readonly string[] = [
  '/admin/audit-logs',
  '/admin/announcements',
  '/admin/redeem',
  '/admin/ip-audit',
  '/admin/risk-control',
  '/admin/prompt-audit',
  '/admin/safety-prompt-audit',
]

/**
 * Ranxi experimental / community / marketing admin destinations hidden by
 * default in Clean UI mode (routes remain mounted for upstream compatibility
 * and full mode access).
 */
export const CLEAN_HIDDEN_ADMIN_PATHS: readonly string[] = [
  '/admin/smart-ops',
  '/admin/lottery',
  '/admin/auto-config',
  '/admin/priority-scheduling',
  '/admin/qqbot/overview',
  '/admin/channel-config',
  '/admin/account-quality',
  '/admin/controlled-experiments',
  '/admin/token-guard-v2',
  '/admin/pelican-tests',
  '/admin/group-cache-tests',
  '/admin/request-captures',
  '/admin/ai-ops',
  '/admin/usage-discount',
  '/admin/load-balancer',
  '/admin/oauth-apps',
  '/admin/media-generation',
  '/admin/plugins',
  '/admin/subscriptions',
  '/admin/support-tickets',
  '/admin/promo-codes',
  '/admin/affiliates',
  '/admin/orders',
  '/admin/price-catalog',
]

/**
 * Core user-facing destinations kept visible in Clean UI mode.
 */
export const CLEAN_USER_ALLOWED_PATHS: readonly string[] = [
  '/dashboard',
  '/teams',
  '/keys',
  '/usage',
  '/profile',
  '/connect',
]

export const CLEAN_ADMIN_ADVANCED_GROUP_PATH = '#clean-advanced-tools'

const CLEAN_ADMIN_CORE_ORDER = new Map(CLEAN_ADMIN_CORE_PATHS.map((p, idx) => [p, idx]))
const CLEAN_ADMIN_ADVANCED_ORDER = new Map(CLEAN_ADMIN_ADVANCED_PATHS.map((p, idx) => [p, idx]))
const CLEAN_ADMIN_CHANNELS_CHILD_SET = new Set(CLEAN_ADMIN_CHANNELS_CHILD_PATHS)
const CLEAN_USER_ALLOWED_SET = new Set(CLEAN_USER_ALLOWED_PATHS)

function readStoredMode(): UIMode {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return 'clean'
    const raw = window.localStorage.getItem(UI_MODE_STORAGE_KEY)
    return raw === 'full' ? 'full' : 'clean'
  } catch {
    return 'clean'
  }
}

const uiModeRef = ref<UIMode>(readStoredMode())
const isCleanComputed = computed(() => uiModeRef.value === 'clean')

export function setUIMode(next: UIMode): void {
  const normalized: UIMode = next === 'full' ? 'full' : 'clean'
  uiModeRef.value = normalized
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(UI_MODE_STORAGE_KEY, normalized)
    }
  } catch {
    // ignore storage errors in restricted contexts
  }
}

export function toggleUIMode(): void {
  setUIMode(uiModeRef.value === 'clean' ? 'full' : 'clean')
}

export function isCleanUI(): boolean {
  return uiModeRef.value === 'clean'
}

export function useUIProfile(): {
  mode: Readonly<Ref<UIMode>>
  isClean: ComputedRef<boolean>
  setMode: (mode: UIMode) => void
  toggleMode: () => void
} {
  return {
    mode: readonly(uiModeRef),
    isClean: isCleanComputed,
    setMode: setUIMode,
    toggleMode: toggleUIMode,
  }
}

export interface ProfileNavItem {
  path: string
  label: string
  icon: unknown
  iconSvg?: string
  hideInSimpleMode?: boolean
  children?: ProfileNavItem[]
  noticeId?: string
  expandOnly?: boolean
  featureFlag?: () => boolean | undefined
  badge?: () => number
}

export interface ProfileNavSection<T extends ProfileNavItem = ProfileNavItem> {
  id: string
  label: string
  items: T[]
}

const CLEAN_ADMIN_LABEL_OVERRIDES: Record<string, string> = {
  '/admin/collaboration': '团队管理',
  '/admin/accounts': '账号号池',
  '/admin/channels': '渠道与监控',
  '/admin/ops': '实时运维',
  '/admin/usage': '调用日志',
}

/**
 * Pure function that filters and organizes admin navigation items according
 * to the active UI mode. In `full` mode, returns items unchanged.
 */
export function filterAdminNavItemsByUIProfile<T extends ProfileNavItem>(
  items: T[],
  mode: UIMode = uiModeRef.value,
  advancedGroupIcon?: unknown,
): T[] {
  if (mode === 'full') return items

  const coreEntries: Array<{ order: number; item: T }> = []
  const advancedEntries: Array<{ order: number; item: T }> = []
  const customEntries: T[] = []

  const collectAdvanced = (candidate: T) => {
    const order = CLEAN_ADMIN_ADVANCED_ORDER.get(candidate.path)
    if (order !== undefined) {
      advancedEntries.push({ order, item: candidate })
    }
  }

  for (const item of items) {
    if (item.path.startsWith('/custom/')) {
      customEntries.push(item)
      continue
    }

    if (CLEAN_ADMIN_CORE_ORDER.has(item.path)) {
      const order = CLEAN_ADMIN_CORE_ORDER.get(item.path)!
      const label = CLEAN_ADMIN_LABEL_OVERRIDES[item.path] ?? item.label
      if (item.path === '/admin/channels' && Array.isArray(item.children)) {
        const filteredChildren = item.children.filter((c) => CLEAN_ADMIN_CHANNELS_CHILD_SET.has(c.path))
        if (filteredChildren.length > 0) {
          coreEntries.push({
            order,
            item: { ...item, label, children: filteredChildren },
          })
        }
      } else {
        coreEntries.push({ order, item: { ...item, label } })
      }
      continue
    }

    if (CLEAN_ADMIN_ADVANCED_ORDER.has(item.path)) {
      collectAdvanced(item)
      continue
    }

    // Flatten security-audit children into advanced tools if permitted
    if (item.path === '/admin/security-audit' && Array.isArray(item.children)) {
      for (const child of item.children) {
        collectAdvanced(child as T)
      }
    }
  }

  coreEntries.sort((a, b) => a.order - b.order)
  advancedEntries.sort((a, b) => a.order - b.order)

  const result: T[] = coreEntries.map((entry) => entry.item)

  if (advancedEntries.length > 0) {
    const advancedChildren = advancedEntries.map((entry) => entry.item)
    const fallbackIcon = advancedGroupIcon ?? advancedChildren[0]?.icon ?? null
    const advancedGroup = {
      path: CLEAN_ADMIN_ADVANCED_GROUP_PATH,
      label: '高级工具',
      icon: fallbackIcon,
      expandOnly: true,
      children: advancedChildren,
    } as unknown as T

    // Place "高级工具" right before "系统设置" for predictable navigation order
    const settingsIdx = result.findIndex((i) => i.path === '/admin/settings')
    if (settingsIdx >= 0) {
      result.splice(settingsIdx, 0, advancedGroup)
    } else {
      result.push(advancedGroup)
    }
  }

  return [...result, ...customEntries]
}

/**
 * Pure function that filters user navigation sections according to the active
 * UI mode. Keeps only core user destinations + custom user menu items.
 */
export function filterUserNavSectionsByUIProfile<T extends ProfileNavItem>(
  sections: ProfileNavSection<T>[],
  mode: UIMode = uiModeRef.value,
): ProfileNavSection<T>[] {
  if (mode === 'full') return sections

  return sections
    .map((section) => ({
      ...section,
      items: section.items.filter(
        (item) => CLEAN_USER_ALLOWED_SET.has(item.path) || item.path.startsWith('/custom/'),
      ),
    }))
    .filter((section) => section.items.length > 0)
}
