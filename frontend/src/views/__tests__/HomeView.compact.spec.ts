import { beforeEach, describe, expect, it, vi } from 'vitest'
import { mount, RouterLinkStub } from '@vue/test-utils'

import HomeView from '../HomeView.vue'

const { appStore, authStore } = vi.hoisted(() => ({
  appStore: {
    cachedPublicSettings: {} as Record<string, unknown>,
    siteName: 'Fallback site',
    siteLogo: '',
    docUrl: '',
    publicSettingsLoaded: true,
    fetchPublicSettings: vi.fn(),
  },
  authStore: {
    isAuthenticated: false,
    isAdmin: false,
    user: null as { email?: string } | null,
    checkAuth: vi.fn(),
  },
}))

vi.mock('@/stores', () => ({
  useAppStore: () => appStore,
  useAuthStore: () => authStore,
}))

vi.mock('@/stores/app', () => ({
  useAppStore: () => appStore,
}))

vi.mock('vue-i18n', async (importOriginal) => {
  const actual = await importOriginal<typeof import('vue-i18n')>()
  return {
    ...actual,
    useI18n: () => ({ t: (key: string) => key }),
  }
})

function mountHome(settings: Record<string, unknown> = {}) {
  appStore.cachedPublicSettings = {
    site_name: 'Test site',
    site_subtitle: 'Test subtitle',
    ...settings,
  }

  return mount(HomeView, {
    global: {
      stubs: {
        RouterLink: RouterLinkStub,
        LocaleSwitcher: { template: '<div data-testid="locale-switcher" />' },
        Icon: { template: '<span data-testid="icon" />' },
      },
    },
  })
}

function compactDestination(wrapper: ReturnType<typeof mountHome>) {
  return wrapper.get('[data-testid="compact-home"]').findComponent(RouterLinkStub).props('to')
}

function modelPlazaDestination(wrapper: ReturnType<typeof mountHome>) {
  return wrapper
    .findAllComponents(RouterLinkStub)
    .find((link) => link.props('to') === '/model-plaza')
    ?.props('to')
}

describe('HomeView compact mode', () => {
  beforeEach(() => {
    authStore.isAuthenticated = false
    authStore.isAdmin = false
    authStore.user = null
    authStore.checkAuth.mockClear()
    appStore.fetchPublicSettings.mockClear()
    localStorage.clear()
    vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList)
  })

  it('renders custom HTML ahead of compact mode', () => {
    const wrapper = mountHome({
      compact_home_enabled: true,
      home_content: '<section id="custom-home">Custom home</section>',
    })

    expect(wrapper.get('#custom-home').text()).toBe('Custom home')
    expect(wrapper.find('[data-testid="compact-home"]').exists()).toBe(false)
  })

  it('renders custom URL content ahead of compact mode', () => {
    const wrapper = mountHome({
      compact_home_enabled: true,
      home_content: ' https://example.com/home ',
    })

    expect(wrapper.get('iframe').attributes('src')).toBe('https://example.com/home')
    expect(wrapper.find('[data-testid="compact-home"]').exists()).toBe(false)
  })

  it('treats whitespace-only custom content as empty and selects compact mode', () => {
    const wrapper = mountHome({ compact_home_enabled: true, home_content: ' \n\t ' })

    expect(wrapper.get('[data-testid="compact-home"]').text()).toContain('Test site')
  })

  it.each([undefined, false])('selects the default home when compact mode is %s', (enabled) => {
    const settings = enabled === undefined ? {} : { compact_home_enabled: enabled }
    const wrapper = mountHome(settings)

    expect(wrapper.find('[data-testid="compact-home"]').exists()).toBe(false)
    expect(wrapper.find('.terminal-container').exists()).toBe(true)
  })

  it('links unauthenticated visitors to login', () => {
    expect(compactDestination(mountHome({ compact_home_enabled: true }))).toBe('/login')
  })

  it('links authenticated users to their dashboard', () => {
    authStore.isAuthenticated = true

    expect(compactDestination(mountHome({ compact_home_enabled: true }))).toBe('/dashboard')
  })

  it('links administrators to the admin dashboard', () => {
    authStore.isAuthenticated = true
    authStore.isAdmin = true

    const wrapper = mountHome({ compact_home_enabled: true })
    expect(compactDestination(wrapper)).toBe('/admin/dashboard')
    expect(authStore.checkAuth).toHaveBeenCalledOnce()
    expect(appStore.fetchPublicSettings).not.toHaveBeenCalled()
  })

  it('shows the model plaza link to anonymous visitors when public access is enabled', () => {
    const wrapper = mountHome({
      compact_home_enabled: true,
      model_plaza_enabled: true,
      model_plaza_require_auth: false,
    })

    expect(modelPlazaDestination(wrapper)).toBe('/model-plaza')
  })

  it('hides the model plaza link from anonymous visitors when sign-in is required', () => {
    const wrapper = mountHome({
      compact_home_enabled: true,
      model_plaza_enabled: true,
      model_plaza_require_auth: true,
    })

    expect(modelPlazaDestination(wrapper)).toBeUndefined()
  })

  it('shows the model plaza link to authenticated visitors when sign-in is required', () => {
    authStore.isAuthenticated = true

    const wrapper = mountHome({
      compact_home_enabled: true,
      model_plaza_enabled: true,
      model_plaza_require_auth: true,
    })

    expect(modelPlazaDestination(wrapper)).toBe('/model-plaza')
  })

  it('shows the model plaza link in the default home header', () => {
    const wrapper = mountHome({
      model_plaza_enabled: true,
      model_plaza_require_auth: false,
    })

    expect(modelPlazaDestination(wrapper)).toBe('/model-plaza')
  })

  it('hides the model plaza link when the feature is disabled', () => {
    const wrapper = mountHome({
      compact_home_enabled: true,
      model_plaza_enabled: false,
      model_plaza_require_auth: false,
    })

    expect(modelPlazaDestination(wrapper)).toBeUndefined()
  })

  it('switches interactive API workbench tabs across Claude, OpenAI, and Gemini', async () => {
    const wrapper = mountHome()

    expect(wrapper.get('[data-testid="workbench-endpoint"]').text()).toBe('/v1/messages')
    expect(wrapper.get('[data-testid="workbench-response"]').text()).toContain(
      'claude-sonnet-4-20250514',
    )

    await wrapper.get('[data-testid="workbench-tab-openai"]').trigger('click')
    expect(wrapper.get('[data-testid="workbench-endpoint"]').text()).toBe('/v1/responses')
    expect(wrapper.get('[data-testid="workbench-response"]').text()).toContain('gpt-4.1')

    await wrapper.get('[data-testid="workbench-tab-gemini"]').trigger('click')
    expect(wrapper.get('[data-testid="workbench-endpoint"]').text()).toBe(
      '/v1beta/models/gemini-2.5-pro:generateContent',
    )
    expect(wrapper.get('[data-testid="workbench-response"]').text()).toContain('usageMetadata')

    await wrapper.get('[data-testid="workbench-tab-domestic"]').trigger('click')
    expect(wrapper.get('[data-testid="workbench-endpoint"]').text()).toBe('/v1/chat/completions')
    expect(wrapper.get('[data-testid="workbench-response"]').text()).toContain('deepseek-chat')
  })

  it('renders all 8 domestic and 5 global providers expanded with no collapse toggle', () => {
    const wrapper = mountHome()
    const domestic = wrapper.get('[data-testid="ecosystem-domestic"]')
    const global = wrapper.get('[data-testid="ecosystem-global"]')

    for (const id of [
      'deepseek',
      'qwen',
      'kimi',
      'zhipu',
      'minimax',
      'doubao',
      'hunyuan',
      'mimo',
    ]) {
      const card = domestic.find(`[data-testid="provider-card-${id}"]`)
      expect(card.exists()).toBe(true)
      expect(card.find('svg').exists()).toBe(true)
    }

    for (const id of ['claude', 'gpt', 'gemini', 'grok', 'antigravity']) {
      const card = global.find(`[data-testid="provider-card-${id}"]`)
      expect(card.exists()).toBe(true)
      expect(card.find('svg').exists()).toBe(true)
    }

    expect(domestic.findAll('button').length).toBe(0)
    expect(global.findAll('button').length).toBe(0)
  })

  it('falls back to 三人行 and omits legacy GitHub links in the default enterprise home', () => {
    appStore.siteName = ''
    const wrapper = mountHome({ site_name: '', site_logo: 'javascript:alert(1)' })

    expect(wrapper.find('h1').text()).toBe('三人行')
    expect(wrapper.find('a[href*="Wei-Shaw"]').exists()).toBe(false)
    expect(wrapper.find('img[src^="javascript:"]').exists()).toBe(false)
    expect(
      wrapper
        .findAllComponents(RouterLinkStub)
        .some((link) => link.props('to') === '/key-usage'),
    ).toBe(true)
    appStore.siteName = 'Fallback site'
  })

  it('routes closing CTA to /register when enabled and /login when disabled', () => {
    const enabledWrapper = mountHome({ registration_enabled: true })
    expect(
      enabledWrapper
        .findAllComponents(RouterLinkStub)
        .some((link) => link.props('to') === '/register'),
    ).toBe(true)

    const disabledWrapper = mountHome({ registration_enabled: false })
    expect(
      disabledWrapper
        .findAllComponents(RouterLinkStub)
        .some((link) => link.props('to') === '/register'),
    ).toBe(false)
  })
})
