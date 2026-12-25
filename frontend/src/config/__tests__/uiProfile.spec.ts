import { beforeEach, describe, expect, it } from 'vitest'
import {
  CLEAN_ADMIN_ADVANCED_GROUP_PATH,
  CLEAN_ADMIN_CORE_PATHS,
  CLEAN_USER_ALLOWED_PATHS,
  UI_MODE_STORAGE_KEY,
  filterAdminNavItemsByUIProfile,
  filterUserNavSectionsByUIProfile,
  isCleanUI,
  setUIMode,
  toggleUIMode,
  useUIProfile,
  type ProfileNavItem,
  type ProfileNavSection,
} from '../uiProfile'

function item(path: string, label = path, children?: ProfileNavItem[]): ProfileNavItem {
  return { path, label, icon: null, children }
}

describe('uiProfile', () => {
  beforeEach(() => {
    localStorage.clear()
    setUIMode('clean')
  })

  it('defaults to clean mode and persists mode switches to localStorage', () => {
    const profile = useUIProfile()
    expect(profile.mode.value).toBe('clean')
    expect(profile.isClean.value).toBe(true)
    expect(isCleanUI()).toBe(true)

    profile.toggleMode()
    expect(profile.mode.value).toBe('full')
    expect(profile.isClean.value).toBe(false)
    expect(isCleanUI()).toBe(false)
    expect(localStorage.getItem(UI_MODE_STORAGE_KEY)).toBe('full')

    toggleUIMode()
    expect(profile.mode.value).toBe('clean')
    expect(localStorage.getItem(UI_MODE_STORAGE_KEY)).toBe('clean')
  })

  it('filters admin nav items in clean mode to 10 core entries plus 1 collapsible advanced tools group', () => {
    const rawAdminItems: ProfileNavItem[] = [
      item('/admin/dashboard', '仪表盘'),
      item('/admin/ops', '运维监控'),
      item('/admin/users', '用户管理'),
      item('/admin/collaboration', '分站与协作'),
      item('/admin/groups', '分组管理'),
      item('/admin/channels', '渠道管理', [
        item('/admin/price-catalog', '全局价卡'),
        item('/admin/channels/pricing', '渠道定价'),
        item('/admin/channels/monitor', '渠道监控'),
      ]),
      item('/admin/subscriptions', '订阅管理'),
      item('/admin/accounts', '账号管理'),
      item('/admin/media-generation', '媒体生成'),
      item('/admin/smart-ops', '智能运维', [
        item('/admin/lottery', '幸运抽奖'),
        item('/admin/qqbot/overview', 'QQ 机器人'),
        item('/admin/pelican-tests', '鹈鹕测智'),
        item('/admin/ai-ops', 'AI 运维'),
      ]),
      item('/admin/plugins', '插件管理'),
      item('/admin/announcements', '公告管理'),
      item('/admin/support-tickets', '工单管理'),
      item('/admin/proxies', '代理管理'),
      item('/admin/security-audit', '安全审计', [
        item('/admin/risk-control', '内容审计'),
        item('/admin/ip-audit', 'IP 审计'),
      ]),
      item('/admin/redeem', '兑换码'),
      item('/admin/promo-codes', '优惠码'),
      item('/admin/affiliates', '推广管理', [item('/admin/affiliates/invites', '邀请记录')]),
      item('/admin/orders', '订单管理', [item('/admin/orders', '订单管理')]),
      item('/admin/usage', '使用记录'),
      item('/admin/audit-logs', '审计日志'),
      item('/admin/settings', '系统设置'),
      item('/custom/my-page', '自定义页'),
    ]

    const clean = filterAdminNavItemsByUIProfile(rawAdminItems, 'clean')
    const topPaths = clean.map((i) => i.path)

    // 10 core paths + 1 advanced tools group + 1 custom item
    for (const corePath of CLEAN_ADMIN_CORE_PATHS) {
      expect(topPaths).toContain(corePath)
    }
    expect(topPaths).toContain(CLEAN_ADMIN_ADVANCED_GROUP_PATH)
    expect(topPaths).toContain('/custom/my-page')

    // Ranxi experimental/marketing entries are hidden
    for (const hidden of ['/admin/smart-ops', '/admin/media-generation', '/admin/plugins', '/admin/promo-codes', '/admin/affiliates', '/admin/orders', '/admin/subscriptions']) {
      expect(topPaths).not.toContain(hidden)
    }

    // Channels children exclude price-catalog in clean mode
    const channels = clean.find((i) => i.path === '/admin/channels')
    expect(channels?.children?.map((c) => c.path)).toEqual(['/admin/channels/pricing', '/admin/channels/monitor'])

    // Collaboration renamed cleanly to 团队管理
    expect(clean.find((i) => i.path === '/admin/collaboration')?.label).toBe('团队管理')

    // Advanced tools group contains audit-logs, announcements, redeem, ip-audit, risk-control
    const advanced = clean.find((i) => i.path === CLEAN_ADMIN_ADVANCED_GROUP_PATH)
    expect(advanced?.label).toBe('高级工具')
    expect(advanced?.children?.map((c) => c.path)).toEqual([
      '/admin/audit-logs',
      '/admin/announcements',
      '/admin/redeem',
      '/admin/ip-audit',
      '/admin/risk-control',
    ])

    // Full mode returns raw items unchanged
    expect(filterAdminNavItemsByUIProfile(rawAdminItems, 'full')).toEqual(rawAdminItems)
  })

  it('filters user nav sections in clean mode to core items only and preserves full mode', () => {
    const sections: ProfileNavSection[] = [
      {
        id: 'workspace',
        label: '工作台',
        items: [
          item('/dashboard'),
          item('/keys'),
          item('/my-sites'),
          item('/teams'),
          item('/usage'),
          item('/monitor'),
        ],
      },
      {
        id: 'connect',
        label: '接入与工具',
        items: [
          item('/connect'),
          item('/video-tasks'),
          item('/batch-image'),
          item('/pelican-showcase'),
          item('/settings/app-grants'),
          item('/custom/tool'),
        ],
      },
      {
        id: 'account',
        label: '充值与账单',
        items: [
          item('/billing'),
          item('/catfk'),
          item('/subscriptions'),
          item('/purchase'),
          item('/lottery'),
          item('/affiliate'),
        ],
      },
      {
        id: 'support',
        label: '账户与支持',
        items: [item('/security-records'), item('/profile'), item('/support-tickets')],
      },
    ]

    const clean = filterUserNavSectionsByUIProfile(sections, 'clean')
    const flatPaths = clean.flatMap((s) => s.items.map((i) => i.path))

    expect(flatPaths).toEqual([
      '/dashboard',
      '/keys',
      '/teams',
      '/usage',
      '/connect',
      '/custom/tool',
      '/profile',
    ])
    for (const p of CLEAN_USER_ALLOWED_PATHS) {
      expect(flatPaths).toContain(p)
    }
    // Account section emptied and dropped
    expect(clean.map((s) => s.id)).toEqual(['workspace', 'connect', 'support'])

    // Full mode preserves everything
    expect(filterUserNavSectionsByUIProfile(sections, 'full')).toEqual(sections)
  })
})
