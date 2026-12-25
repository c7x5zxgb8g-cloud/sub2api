import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils'
import { createMemoryHistory, createRouter, RouterView } from 'vue-router'
import TeamRequestsPanel from '@/components/teams/TeamRequestsPanel.vue'
import { clearViewCache } from '@/utils/viewCache'
import TeamWorkspaceView from '../TeamWorkspaceView.vue'

const mocks = vi.hoisted(() => ({
  claimKey: vi.fn(), showWarning: vi.fn(), setActiveTeamId: vi.fn(),
  depositToTeam: vi.fn(), depositPreview: vi.fn(), showError: vi.fn(), showSuccess: vi.fn(),
  refreshUser: vi.fn(), role: 'member',
  availableGroups: [] as Array<Record<string, unknown>>,
  teamKeys: [] as Array<Record<string, unknown>>,
  listTeamAPIKeys: vi.fn(),
  createTeamAPIKey: vi.fn(),
  updateTeamAPIKey: vi.fn(),
  listMembers: vi.fn(),
  needsKeyVerification: true,
  cachedPublicSettings: { api_key_multi_group_enabled: true } as Record<string, unknown>,
}))
vi.mock('@/api/teams', () => ({
  teamsAPI: {
    getTeamDetail: async (id: number) => ({
      id,
      name: 'Team',
      status: 'active',
      my_role: mocks.role,
      my_status: 'active',
      allow_member_key_creation: true,
    }),
    listWalletLedger: async () => ({ items: [], total: 0 }),
    listTeamAPIKeys: (...args: unknown[]) => mocks.listTeamAPIKeys(...args),
    createTeamAPIKey: (...args: unknown[]) => mocks.createTeamAPIKey(...args),
    updateTeamAPIKey: (...args: unknown[]) => mocks.updateTeamAPIKey(...args),
    listMembers: (...args: unknown[]) => mocks.listMembers(...args),
    depositToTeam: mocks.depositToTeam,
    depositPreview: mocks.depositPreview,
    claimKey: mocks.claimKey,
  },
}))
vi.mock('@/api/groups', () => ({
  userGroupsAPI: {
    getAvailable: async () => mocks.availableGroups,
  },
}))
vi.mock('@/api/teamKeyVerification', () => ({
  teamKeyVerificationAPI: { getVerificationFactors: async () => null },
  needsKeyVerification: () => mocks.needsKeyVerification,
}))
vi.mock('@/stores/app', () => ({ useAppStore: () => ({
  showWarning: mocks.showWarning,
  showError: mocks.showError,
  showSuccess: mocks.showSuccess,
  cachedPublicSettings: mocks.cachedPublicSettings,
}) }))
vi.mock('@/stores/auth', () => ({ useAuthStore: () => ({ user: { id: 17 }, refreshUser: mocks.refreshUser }) }))
vi.mock('@/stores/teams', () => ({
  useTeamsStore: () => ({
    myTeams: [{ id: 7, name: 'A' }, { id: 8, name: 'B' }],
    fetchMyTeams: async () => [],
    setActiveTeamId: mocks.setActiveTeamId,
  }),
}))
vi.mock('vue-i18n', async original => ({
  ...await original<typeof import('vue-i18n')>(),
  useI18n: () => ({ t: (key: string) => key }),
}))

enableAutoUnmount(afterEach)
beforeEach(() => {
  clearViewCache()
  vi.clearAllMocks()
  mocks.role = 'member'
  mocks.availableGroups = []
  mocks.teamKeys = []
  mocks.needsKeyVerification = true
  mocks.cachedPublicSettings = { api_key_multi_group_enabled: true }
  mocks.listTeamAPIKeys.mockImplementation(async () => ({ items: mocks.teamKeys, total: mocks.teamKeys.length }))
  mocks.listMembers.mockResolvedValue([])
})

async function mountWorkspace(tab: 'requests' | 'billing' | 'keys') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      { path: '/teams/:id', component: TeamWorkspaceView },
      { path: '/teams', component: { template: '<div />' } },
    ],
  })
  await router.push('/teams/7?tab=' + tab)
  const wrapper = shallowMount(RouterView, {
    global: {
      plugins: [router],
      stubs: {
        TeamWorkspaceView: false,
        ...(tab === 'billing' ? {
          TeamDepositCheck: false,
          UInput: false,
          UButton: false,
          UFormField: { template: '<div><slot /></div>' },
          BaseDialog: { props: ['show'], template: '<div v-if="show"><slot /><slot name="footer" /></div>' },
        } : {}),
        ...(tab === 'keys' ? {
          DataTable: {
            props: ['data'],
            template: '<div><div v-for="row in data" :key="row.id" :data-testid="`key-row-${row.id}`"><slot name="cell-group" :row="row" /><slot name="cell-actions" :row="row" /></div></div>',
          },
          GroupBadge: { props: ['name'], template: '<span class="group-badge">{{ name }}</span>' },
          UBadge: { props: ['title'], template: '<span :title="title"><slot /></span>' },
          UInput: false,
          UButton: false,
          UFormField: { template: '<div><slot /></div>' },
          BaseDialog: { props: ['show'], template: '<div v-if="show"><slot /><slot name="footer" /></div>' },
        } : {}),
        AppLayout: { template: '<main><slot /></main>' },
        UserPageHeader: { template: '<header><slot name="actions" /></header>' },
        ApiKeySecretDialog: { props: ['secret'], template: '<output>{{ secret }}</output>' },
      },
    },
  })
  await flushPromises()
  return { wrapper, router }
}

async function openWorkspace() {
  const { wrapper, router } = await mountWorkspace('requests')
  const claim = wrapper.getComponent(TeamRequestsPanel).props('claim')
  return { wrapper, router, claim: () => claim(88, { method: 'password', password: 'fixture' }) }
}

function unloadPrevented() {
  const event = new Event('beforeunload', { cancelable: true })
  window.dispatchEvent(event)
  return event.defaultPrevented
}

describe('personal deposits', () => {
  it('allows 4 reviews and 3 live requests, checks updated availability and never resubmits credentials on refresh', async () => {
    mocks.role = 'admin'
    const funds = {
      balance: 100, frozen_balance: 0, pending_debits: 0, reserved_amount: 0, available: 93, estimated_amount: 7,
      waiting_requests: 3, review_requests: 4, active_requests: 7, frozen_mismatch: false,
    }
    mocks.depositPreview.mockResolvedValueOnce(funds).mockResolvedValue({
      ...funds, estimated_amount: 0, review_requests: 0, balance: 40, available: 40, waiting_requests: 0, active_requests: 0,
    })
    const { wrapper, router } = await mountWorkspace('billing')
    const byID = (id: string) => wrapper.get(`[data-testid="${id}"]`)
    await byID('open-deposit-btn').trigger('click')
    await flushPromises()
    await byID('deposit-all').trigger('click')
    expect((byID('deposit-amount-input').element as HTMLInputElement).value).toBe('93')
    await byID('deposit-amount-input').setValue('94')
    expect(wrapper.text()).toContain('teams.billing.contribution')
    expect(byID('submit-deposit-btn').attributes('disabled')).toBeDefined()
    await wrapper.get('#team-deposit-form').trigger('submit')
    expect(mocks.depositToTeam).not.toHaveBeenCalled()
    await byID('deposit-amount-input').setValue('50')
    expect(byID('submit-deposit-btn').attributes('disabled')).toBeUndefined()
    const password = () => wrapper.get('#team-deposit-form input[type=password]')
    await password().setValue('fixture')
    let reject!: (error: unknown) => void
    mocks.depositToTeam.mockReturnValueOnce(new Promise((_, fail) => { reject = fail }))
    await wrapper.get('#team-deposit-form').trigger('submit')
    await wrapper.get('#team-deposit-form').trigger('submit')
    expect(mocks.depositToTeam).toHaveBeenCalledTimes(1)
    const first = mocks.depositToTeam.mock.calls[0][1]
    expect(first).toMatchObject({ amount: 50, password: 'fixture' })
    expect(first).not.toHaveProperty('wait_for_settlement')
    await router.push('/teams/8')
    expect(router.currentRoute.value.path).toBe('/teams/7')
    reject({ reason: 'USER_INSUFFICIENT_BALANCE' })
    await flushPromises()
    expect(mocks.showError).toHaveBeenCalledWith('teams.billing.depositFunds.updated')
    expect(mocks.depositPreview).toHaveBeenCalledTimes(2)
    expect(mocks.depositToTeam).toHaveBeenCalledTimes(1)
    expect((password().element as HTMLInputElement).value).toBe('')
    expect((byID('deposit-amount-input').element as HTMLInputElement).value).toBe('50')
    expect(byID('submit-deposit-btn').attributes('disabled')).toBeDefined()
    await byID('deposit-all').trigger('click')
    mocks.depositToTeam.mockResolvedValueOnce({})
    await wrapper.get('#team-deposit-form').trigger('submit')
    await flushPromises()
    expect(mocks.depositToTeam).toHaveBeenLastCalledWith(7, expect.objectContaining({
      ref_id: first.ref_id, amount: 40, password: undefined,
    }))
    expect(mocks.refreshUser).toHaveBeenCalledOnce()
    expect(wrapper.find('#team-deposit-form').exists()).toBe(false)
    await router.push('/teams')
    expect(router.currentRoute.value.path).toBe('/teams')
  })
})

describe('one-time team key receipt', () => {
  it('keeps the workspace mounted until the key arrives, then releases navigation', async () => {
    const { wrapper, router, claim } = await openWorkspace()
    let finish!: (key: { id: number; key: string }) => void
    mocks.claimKey.mockReturnValueOnce(new Promise(resolve => { finish = resolve }))
    expect(unloadPrevented()).toBe(false)
    const pending = claim()
    expect(unloadPrevented()).toBe(true)
    await router.push('/teams')
    await router.push('/teams/8?tab=requests')
    expect(router.currentRoute.value.path).toBe('/teams/7')
    expect(mocks.showWarning).toHaveBeenCalledWith('teams.access.claimInProgress')
    const switcher = wrapper.getComponent('[data-testid="workspace-team-switcher"]')
    expect(switcher.props('disabled')).toBe(true)
    switcher.vm.$emit('update:modelValue', 8)
    expect(mocks.setActiveTeamId).not.toHaveBeenCalledWith(8)
    await expect(claim()).rejects.toThrow('teams.access.claimInProgress')
    expect(mocks.claimKey).toHaveBeenCalledTimes(1)

    finish({ id: 34, key: 'one-time-fixture' })
    await pending
    await flushPromises()
    expect(wrapper.get('output').text()).toBe('one-time-fixture')
    expect(unloadPrevented()).toBe(false)
    expect(switcher.props('disabled')).toBe(false)
    await router.push('/teams')
    expect(router.currentRoute.value.path).toBe('/teams')
    expect(wrapper.find('output').exists()).toBe(false)
  })

  it('does not trap the member after a failed claim or a missing credential', async () => {
    const { router, claim } = await openWorkspace()
    mocks.claimKey.mockRejectedValueOnce(new Error('rejected')).mockResolvedValueOnce({})
    await expect(claim()).rejects.toThrow('rejected')
    expect(unloadPrevented()).toBe(false)
    await expect(claim()).rejects.toThrow('teams.access.noCredential')
    expect(unloadPrevented()).toBe(false)
    await router.push('/teams/8?tab=requests')
    expect(router.currentRoute.value.path).toBe('/teams/8')
  })
})

describe('team api key multi-group binding', () => {
  const sampleGroups = [
    { id: 2, name: 'Public Claude', platform: 'anthropic', subscription_type: 'standard', rate_multiplier: 0.5, status: 'active', is_exclusive: false },
    { id: 14, name: 'Team Exclusive Claude', platform: 'anthropic', subscription_type: 'standard', rate_multiplier: 1.0, status: 'active', is_exclusive: true },
    { id: 3, name: 'Public Codex', platform: 'openai', subscription_type: 'standard', rate_multiplier: 0.8, status: 'active', is_exclusive: false },
    { id: 15, name: 'Team Exclusive Codex', platform: 'openai', subscription_type: 'standard', rate_multiplier: 1.0, status: 'active', is_exclusive: true },
  ]

  it('defaults to selecting all bindable groups with exclusive groups first and submits group_id + group_ids on create', async () => {
    mocks.role = 'admin'
    mocks.needsKeyVerification = false
    mocks.availableGroups = sampleGroups
    mocks.createTeamAPIKey.mockResolvedValueOnce({
      id: 101,
      name: 'Multi Pool Key',
      key: 'tk_test_secret',
      group_id: 14,
      group_ids: [14, 15, 2, 3],
      status: 'active',
    })

    const { wrapper } = await mountWorkspace('keys')
    await wrapper.get('[data-testid="create-team-key-btn"]').trigger('click')
    await flushPromises()

    const panel = wrapper.get('[data-testid="team-key-group-select"]')
    expect(panel.text()).toContain('已选 4 / 4')
    expect(wrapper.get('[data-testid="team-key-group-exclusive-badge-14"]').text()).toContain('团队专属')
    expect(wrapper.get('[data-testid="team-key-group-exclusive-badge-15"]').text()).toContain('团队专属')
    expect(wrapper.find('[data-testid="team-key-group-exclusive-badge-2"]').exists()).toBe(false)

    // Verify quick-select exclusive button and select-all button
    await wrapper.get('[data-testid="team-key-groups-select-exclusive"]').trigger('click')
    expect(wrapper.get('[data-testid="team-key-groups-count"]').text()).toContain('已选 2 / 4')
    expect((wrapper.get('[data-testid="team-key-group-option-14"]').element as HTMLInputElement).checked).toBe(true)
    expect((wrapper.get('[data-testid="team-key-group-option-2"]').element as HTMLInputElement).checked).toBe(false)

    await wrapper.get('[data-testid="team-key-groups-select-all"]').trigger('click')
    expect(wrapper.get('[data-testid="team-key-groups-count"]').text()).toContain('已选 4 / 4')

    await wrapper.get('[data-testid="team-key-name-input"]').setValue('Multi Pool Key')
    await wrapper.get('#team-api-key-form').trigger('submit')
    await flushPromises()

    expect(mocks.createTeamAPIKey).toHaveBeenCalledTimes(1)
    expect(mocks.createTeamAPIKey).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        name: 'Multi Pool Key',
        group_id: 14,
        group_ids: [14, 15, 2, 3],
      }),
    )
  })

  it('displays +N extra pools badge in list and hydrates/updates group_ids when editing a team key', async () => {
    mocks.role = 'admin'
    mocks.needsKeyVerification = false
    mocks.availableGroups = sampleGroups
    mocks.teamKeys = [
      {
        id: 202,
        user_id: 17,
        name: 'Existing Multi Key',
        group_id: 14,
        group_ids: [14, 15, 2],
        group: sampleGroups[1],
        quota: 0,
        quota_used: 0,
        concurrency_limit: 0,
        rate_limit_5h: 0,
        rate_limit_1d: 0,
        rate_limit_7d: 0,
        status: 'active',
        ip_whitelist: [],
      },
    ]
    mocks.updateTeamAPIKey.mockResolvedValueOnce({
      ...mocks.teamKeys[0],
      group_id: 14,
      group_ids: [14, 15, 3],
    })

    const { wrapper } = await mountWorkspace('keys')
    const extraBadge = wrapper.get('[data-testid="team-key-extra-groups-202"]')
    expect(extraBadge.text()).toContain('+2 个号池')
    expect(extraBadge.attributes('title')).toBe('Team Exclusive Claude、Team Exclusive Codex、Public Claude')

    await wrapper.get('[data-testid="edit-team-key-202"]').trigger('click')
    await flushPromises()

    expect(wrapper.get('[data-testid="team-key-groups-count"]').text()).toContain('已选 3 / 4')
    expect((wrapper.get('[data-testid="team-key-group-option-14"]').element as HTMLInputElement).checked).toBe(true)
    expect((wrapper.get('[data-testid="team-key-group-option-15"]').element as HTMLInputElement).checked).toBe(true)
    expect((wrapper.get('[data-testid="team-key-group-option-2"]').element as HTMLInputElement).checked).toBe(true)
    expect((wrapper.get('[data-testid="team-key-group-option-3"]').element as HTMLInputElement).checked).toBe(false)

    // Uncheck group 2 and check group 3
    await wrapper.get('[data-testid="team-key-group-option-2"]').trigger('change')
    await wrapper.get('[data-testid="team-key-group-option-3"]').trigger('change')
    expect(wrapper.get('[data-testid="team-key-groups-count"]').text()).toContain('已选 3 / 4')

    await wrapper.get('#team-api-key-form').trigger('submit')
    await flushPromises()

    expect(mocks.updateTeamAPIKey).toHaveBeenCalledTimes(1)
    expect(mocks.updateTeamAPIKey).toHaveBeenCalledWith(
      7,
      202,
      expect.objectContaining({
        group_id: 14,
        group_ids: [14, 15, 3],
      }),
    )
  })
})
