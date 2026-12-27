import { defineComponent, reactive } from 'vue'
import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import ChannelMonitorView from '@/views/admin/ChannelMonitorView.vue'
import type { AdminChannelsHealthResponse, ChannelHealthEntry } from '@/api/admin/channelHealth'

const mocks = vi.hoisted(() => ({
  getChannelsHealth: vi.fn(),
  probeAllChannels: vi.fn(),
  listMonitors: vi.fn(),
  showSuccess: vi.fn(),
  showError: vi.fn(),
}))

const store = vi.hoisted(() => ({
  settings: null as null | { channel_monitor_enabled: boolean; channel_monitor_mode: string },
}))

vi.mock('@/utils/featureFlags', () => ({
  getChannelMonitorMode: () => store.settings!.channel_monitor_mode,
  isChannelMonitorV1Mode: () => store.settings!.channel_monitor_mode === 'v1',
}))

vi.mock('@/composables/usePersistedPageSize', () => ({
  getPersistedPageSize: () => 20,
}))

vi.mock('@/stores/app', () => ({
  useAppStore: () => ({
    get cachedPublicSettings() {
      return store.settings
    },
    fetchPublicSettings: vi.fn(),
    showSuccess: mocks.showSuccess,
    showError: mocks.showError,
  }),
}))

vi.mock('@/api/admin', () => ({
  adminAPI: {
    channelMonitor: {
      list: mocks.listMonitors,
    },
  },
}))

vi.mock('@/api/admin/channelHealth', () => ({
  getChannelsHealth: mocks.getChannelsHealth,
  probeAllChannels: mocks.probeAllChannels,
  syncChannelsToMonitorV3: vi.fn(),
}))

vi.mock('@/api/channelMonitorV3', () => ({ setMonitorMode: vi.fn() }))
vi.mock('@/features/channel-monitor-v2/MonitorSettingsPanel.vue', () => ({
  default: { template: '<div data-testid="v2-panel" />' },
}))
vi.mock('@/features/channel-monitor-v3/V3SettingsPanel.vue', () => ({
  default: { template: '<div data-testid="v3-panel" />' },
}))
vi.mock('vue-i18n', async () => {
  const actual = await vi.importActual<typeof import('vue-i18n')>('vue-i18n')
  return {
    ...actual,
    useI18n: () => ({ t: (key: string) => key }),
  }
})

function buildChannelsResponse(): AdminChannelsHealthResponse {
  const channels: Record<string, ChannelHealthEntry> = {}
  let healthy = 0
  let degraded = 0
  let down = 0
  let empty = 0
  let teamCount = 0
  let publicCount = 0

  for (let i = 1; i <= 25; i++) {
    const isTeam = i <= 12
    if (isTeam) teamCount++
    else publicCount++

    let status: ChannelHealthEntry['health_status'] = 'healthy'
    if (i === 1) status = 'down'
    else if (i === 2 || i === 3) status = 'degraded'
    else if (i === 4 || i === 5) status = 'empty'

    if (status === 'healthy') healthy++
    else if (status === 'degraded') degraded++
    else if (status === 'down') down++
    else if (status === 'empty') empty++

    channels[String(i)] = {
      channel_id: i,
      channel_name: isTeam ? `团队渠道-${i}` : `公共渠道-${i}`,
      kind: isTeam ? 'team_exclusive' : 'public',
      team_id: isTeam ? 100 + i : undefined,
      team_name: isTeam ? `团队-${i}` : undefined,
      health_status: status,
      issues: status === 'degraded' ? [`Codex 额度偏低 #${i}`] : status === 'down' ? ['无可用槽位'] : [],
      public_stats: isTeam
        ? undefined
        : {
            total_accounts: 10,
            active_accounts: 10,
            schedulable_accounts: status === 'down' ? 0 : 10,
            error_accounts: status === 'degraded' ? 1 : 0,
            rate_limited_accounts: 0,
            temp_unschedulable_accounts: 0,
          },
      team_pool: isTeam
        ? {
            team_id: 100 + i,
            team_name: `团队-${i}`,
            health_status: status,
            total_slots: status === 'empty' ? 0 : 2,
            online_slots: status === 'empty' || status === 'down' ? 0 : 2,
            schedulable_slots: status === 'empty' || status === 'down' ? 0 : 2,
            unhealthy_slots: status === 'degraded' ? 1 : 0,
            low_quota_slots: 0,
            today_requests: 10 * i,
            success_rate_24h: 99.5,
            platforms: [],
          }
        : undefined,
    }
  }

  return {
    checked_at: '2026-12-27T12:00:00Z',
    vm2api_reachable: true,
    summary: {
      total_channels: 25,
      healthy,
      degraded,
      down,
      empty,
      unreachable: 0,
      team_channels: teamCount,
      public_channels: publicCount,
    },
    channels,
    account_pool_badges: {},
  }
}

const TablePageLayoutStub = defineComponent({
  template: '<section data-testid="table-page-layout"><slot name="filters" /><slot name="table" /><slot name="pagination" /></section>',
})

const DataTableStub = defineComponent({
  props: {
    data: { type: Array, default: () => [] },
    columns: { type: Array, default: () => [] },
    loading: { type: Boolean, default: false },
  },
  template: '<table data-testid="live-data-table"><tbody><tr v-for="row in data" :key="row.channel_id" data-testid="live-row"><td>{{ row.channel_name }}</td><td>{{ row.health_status }}</td></tr></tbody></table>',
})

const PaginationStub = defineComponent({
  props: {
    page: { type: Number, default: 1 },
    total: { type: Number, default: 0 },
    pageSize: { type: Number, default: 20 },
  },
  emits: ['update:page', 'update:pageSize'],
  template: '<div data-testid="live-pagination" :data-total="total" :data-page="page"><button type="button" data-testid="next-page" @click="$emit(\'update:page\', page + 1)">next</button></div>',
})

const stubs = {
  AppLayout: { template: '<main><slot /></main>' },
  TablePageLayout: TablePageLayoutStub,
  DataTable: DataTableStub,
  Pagination: PaginationStub,
  EmptyState: true,
  ConfirmDialog: true,
  MonitorFormDialog: true,
  MonitorTemplateManagerDialog: true,
  MonitorRunResultDialog: true,
  ChannelProbeResultModal: true,
  AdminTeamPoolDrawer: true,
  ChannelHealthBadge: true,
  Icon: true,
  RouterLink: true,
}

beforeEach(() => {
  vi.clearAllMocks()
  store.settings = reactive({ channel_monitor_enabled: true, channel_monitor_mode: 'v1' })
  mocks.listMonitors.mockResolvedValue({ items: [], total: 0 })
  mocks.getChannelsHealth.mockResolvedValue(buildChannelsResponse())
  mocks.probeAllChannels.mockResolvedValue(buildChannelsResponse())
})

describe('ChannelMonitorView live health paginated table tab', () => {
  it('auto-switches from empty V1 to live tab, keeps top bar compact, and paginates 25 channels', async () => {
    const wrapper = mount(ChannelMonitorView, { global: { stubs } })
    await flushPromises()

    // Compact summary strip only, zero flat card grid at the top
    const summary = wrapper.get('[data-testid="channels-live-health-summary"]')
    expect(summary.find('[data-testid="live-kpi-healthy"]').text()).toContain('20')
    expect(summary.find('[data-testid="live-kpi-degraded"]').text()).toContain('2')
    expect(summary.find('[data-testid="live-kpi-down"]').text()).toContain('1')
    expect(summary.find('[data-testid="live-kpi-empty"]').text()).toContain('2')
    expect(wrapper.find('[data-testid="channels-live-health-overview"]').exists()).toBe(false)

    // Auto-switched to live tab because V1 has 0 monitors
    expect(wrapper.get('[data-testid="monitor-tab-live"]').attributes('aria-selected')).toBe('true')

    // Page 1 shows 20 rows with abnormal entries sorted first (down -> degraded -> healthy -> empty)
    const rowsPage1 = wrapper.findAll('[data-testid="live-row"]')
    expect(rowsPage1).toHaveLength(20)
    expect(rowsPage1[0].text()).toContain('down')
    expect(rowsPage1[1].text()).toContain('degraded')
    expect(rowsPage1[2].text()).toContain('degraded')
    expect(wrapper.get('[data-testid="live-pagination"]').attributes('data-total')).toBe('25')

    // Page 2 shows remaining 5 rows
    await wrapper.get('[data-testid="next-page"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="live-row"]')).toHaveLength(5)
  })

  it('filters by search, kind, and clicking KPI chips', async () => {
    const wrapper = mount(ChannelMonitorView, { global: { stubs } })
    await flushPromises()

    // Kind filter: team_exclusive (12 rows)
    await wrapper.get('[data-testid="live-kind-team_exclusive"]').trigger('click')
    await flushPromises()
    expect(wrapper.findAll('[data-testid="live-row"]')).toHaveLength(12)

    // Click degraded KPI chip (2 degraded team channels)
    await wrapper.get('[data-testid="live-kpi-degraded"]').trigger('click')
    await flushPromises()
    const degradedRows = wrapper.findAll('[data-testid="live-row"]')
    expect(degradedRows).toHaveLength(2)
    expect(degradedRows[0].text()).toContain('团队渠道-2')

    // Search narrows down to 1
    await wrapper.get('[data-testid="live-search-input"]').setValue('团队渠道-3')
    await flushPromises()
    const searched = wrapper.findAll('[data-testid="live-row"]')
    expect(searched).toHaveLength(1)
    expect(searched[0].text()).toContain('团队渠道-3')
  })
})
