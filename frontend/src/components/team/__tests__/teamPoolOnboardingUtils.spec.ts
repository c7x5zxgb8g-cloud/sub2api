import { describe, expect, it } from 'vitest'
import {
  formatAdvancedSummary,
  formatClaudeSeatBadge,
  formatGeminiSeatBadge,
  isSlotLocalPlaceholder,
  isSlotPendingOnboarding,
  resolveCreateFormDefaults,
} from '../teamPoolOnboardingUtils'
import type { TeamPoolCapabilities } from '@/api/teamPool'

const FORBIDDEN_BRAND_RE = /vm2api|crag|cli-node|codex rust|kin-os/i

describe('teamPoolOnboardingUtils', () => {
  it('distinguishes Claude host pool full vs team quota full bottlenecks', () => {
    const hostFull = formatClaudeSeatBadge({
      supported: true,
      ready: true,
      host_ready: true,
      state: 'active',
      allowed: true,
      available_seats: 0,
      total_slots: 5,
      enabled_slots: 0,
      team_max_seats: 5,
      team_used_seats: 0,
      team_available_seats: 5,
      host_total_slots: 1,
      host_used_slots: 1,
      host_available_seats: 0,
      bottleneck: 'host_seats_full',
      reason: '平台增强席位池已满（平台已用 1/1；本团队配额 0/5），请先使用标准模式或联系管理员扩容',
    })
    expect(hostFull.canAllocate).toBe(false)
    expect(hostFull.color).toBe('error')
    expect(hostFull.text).toBe('平台已满 1/1')
    expect(hostFull.detail).toContain('团队 0/5')
    expect(hostFull.reason).toContain('1/1')
    expect(hostFull.text).not.toMatch(FORBIDDEN_BRAND_RE)
    expect(hostFull.reason).not.toMatch(FORBIDDEN_BRAND_RE)

    const teamFull = formatClaudeSeatBadge({
      supported: true,
      ready: true,
      host_ready: true,
      state: 'active',
      allowed: true,
      available_seats: 0,
      total_slots: 2,
      enabled_slots: 2,
      team_max_seats: 2,
      team_used_seats: 2,
      team_available_seats: 0,
      host_total_slots: 10,
      host_used_slots: 3,
      host_available_seats: 7,
      bottleneck: 'team_quota_full',
    })
    expect(teamFull.canAllocate).toBe(false)
    expect(teamFull.text).toBe('团队已满 2/2')
    expect(teamFull.detail).toContain('平台余 7/10')
    expect(teamFull.reason).not.toMatch(FORBIDDEN_BRAND_RE)
  })

  it('reports available Claude enhanced seats with dual breakdown', () => {
    const ok = formatClaudeSeatBadge({
      supported: true,
      ready: true,
      host_ready: true,
      state: 'active',
      allowed: true,
      available_seats: 2,
      total_slots: 3,
      enabled_slots: 1,
      team_max_seats: 3,
      team_used_seats: 1,
      team_available_seats: 2,
      host_total_slots: 5,
      host_used_slots: 2,
      host_available_seats: 3,
      bottleneck: 'none',
    })
    expect(ok.canAllocate).toBe(true)
    expect(ok.color).toBe('success')
    expect(ok.text).toBe('余 2 席')
    expect(ok.detail).toBe('团队 1/3 · 平台余 3/5')
    expect(ok.text).not.toMatch(FORBIDDEN_BRAND_RE)
  })

  it('handles Gemini seat full and available states', () => {
    const full = formatGeminiSeatBadge(true, {
      configured: true,
      active: true,
      ready: false,
      slot_limit: 2,
      used_slots: 2,
      available_slots: 0,
      team_used_slots: 1,
    })
    expect(full.canAllocate).toBe(false)
    expect(full.color).toBe('error')
    expect(full.text).toBe('已满 2/2')
    expect(full.detail).toContain('本团队已用 1 席')
    expect(full.reason).not.toMatch(FORBIDDEN_BRAND_RE)

    const avail = formatGeminiSeatBadge(true, {
      configured: true,
      active: true,
      ready: true,
      slot_limit: 4,
      used_slots: 2,
      available_slots: 2,
      team_used_slots: 1,
    })
    expect(avail.canAllocate).toBe(true)
    expect(avail.text).toBe('余 2/4 席')
    expect(avail.detail).toContain('平台已用 2/4')

    const reservedAvail = formatGeminiSeatBadge(true, {
      configured: true,
      active: true,
      ready: true,
      slot_limit: 5,
      used_slots: 2,
      reserved_empty_slots: 1,
      available_slots: 2,
      team_used_slots: 1,
    })
    expect(reservedAvail.canAllocate).toBe(true)
    expect(reservedAvail.color).toBe('success')
    expect(reservedAvail.text).toBe('余 2/5 席')
    expect(reservedAvail.detail).toBe('本团队已用 1 席 · 平台已占席 2 · 预留空槽 1 · 总 5')
    expect(reservedAvail.detail).not.toMatch(FORBIDDEN_BRAND_RE)

    const reservedFull = formatGeminiSeatBadge(true, {
      configured: true,
      active: true,
      ready: false,
      slot_limit: 3,
      used_slots: 1,
      reserved_empty_slots: 2,
      available_slots: 0,
      team_used_slots: 0,
    })
    expect(reservedFull.canAllocate).toBe(false)
    expect(reservedFull.color).toBe('error')
    expect(reservedFull.text).toBe('已满 3/3')
    expect(reservedFull.detail).toBe('本团队暂未占用 · 平台已占席 1 · 预留空槽 2 · 总 3')
    expect(reservedFull.reason).not.toMatch(FORBIDDEN_BRAND_RE)

    const inactive = formatGeminiSeatBadge(true, {
      configured: true,
      active: false,
      ready: false,
      slot_limit: 2,
      used_slots: 0,
      available_slots: 0,
      team_used_slots: 0,
    })
    expect(inactive.canAllocate).toBe(false)
    expect(inactive.color).toBe('warning')
    expect(inactive.text).toBe('未激活')
    expect(inactive.reason).not.toMatch(FORBIDDEN_BRAND_RE)

    const strippedTeamCap = formatGeminiSeatBadge(true, {
      configured: true,
      active: true,
      ready: true,
      team_used_slots: 2,
    })
    expect(strippedTeamCap.canAllocate).toBe(true)
    expect(strippedTeamCap.color).toBe('success')
    expect(strippedTeamCap.text).toBe('已就绪')
    expect(strippedTeamCap.detail).toBe('本团队已用 2 席')
  })

  it('detects local placeholder slots reliably across all three platforms', () => {
    expect(isSlotLocalPlaceholder(null)).toBe(false)
    expect(isSlotLocalPlaceholder({ id: 'vm-1', proxy_id: 'px-1' })).toBe(false)
    expect(isSlotLocalPlaceholder({ id: 'vm-2', proxy_id: '' })).toBe(true)
    expect(isSlotLocalPlaceholder({ id: 'vm-3', proxy_id: 'px-1', proxy_placeholder: true })).toBe(true)
    expect(isSlotLocalPlaceholder({ id: 'pending-gemini-a1b2c3d4', proxy_id: 'px-1' })).toBe(true)
    expect(isSlotLocalPlaceholder({ id: 'g-1', proxy_id: 'px-1', pending_materialization: true })).toBe(true)
  })

  it('resolves platform-specific defaults and concise summary without leaking internals', () => {
    const caps: TeamPoolCapabilities = {
      allow_team_crag: true,
      kvm_ready: true,
      crag: {
        supported: true,
        ready: true,
        allowed: true,
        available_seats: 0,
        total_slots: 1,
        enabled_slots: 0,
      },
      kernels: [],
      memory_options: ['512m', '1g', '2g', '3g', '4g'],
      create_defaults: {
        anthropic_runtime: 'kvm',
        openai_runtime: 'host',
        kernel: 'ubuntu-24.04',
        computer_os: 'macos',
        region: 'us-west',
        locale: 'en_US.UTF-8',
        memory: '512m',
        vcpus: 2,
        disk_gb: 1,
        auto_start: true,
      },
      platforms: [
        { id: 'anthropic', label: 'Claude', ready: true, runtimes: ['kvm', 'docker'], kernels: ['wrap', 'crag'] },
        { id: 'openai', label: 'Codex', ready: true, runtimes: ['host', 'docker', 'kvm'], kernels: [] },
      ],
    }

    const codexDef = resolveCreateFormDefaults('openai', caps)
    expect(codexDef.runtimeType).toBe('host')
    expect(codexDef.region).toBe('us-west')

    const claudeDef = resolveCreateFormDefaults('anthropic', caps)
    expect(claudeDef.runtimeType).toBe('kvm')
    expect(claudeDef.computerOs).toBe('macos')

    const summary = formatAdvancedSummary({
      platform: 'anthropic',
      dataplane: 'wrap',
      runtimeType: 'kvm',
      memory: '2g',
      vcpus: 4,
      diskGb: 10,
      kernel: 'debian-12',
      computerOs: 'macos',
      region: 'us-west',
      locale: 'zh_CN.UTF-8',
      autoStart: false,
    })
    expect(summary).toContain('独立虚拟机 (KVM)')
    expect(summary).toContain('2G · 4C · 10G')
    expect(summary).toContain('标准模式')
    expect(summary).toContain('macOS')
    expect(summary).toContain('美西')
    expect(summary).toContain('创建后暂不启动')
    expect(summary).not.toMatch(FORBIDDEN_BRAND_RE)
  })

  it('detects empty slots pending team onboarding accurately', () => {
    expect(isSlotPendingOnboarding({ id: 'vm-1', status: 'stopped', auth_status: '' })).toBe(true)
    expect(isSlotPendingOnboarding({ id: 'vm-2', status: 'stopped', auth_status: 'unbound' })).toBe(true)
    expect(isSlotPendingOnboarding({ id: 'vm-3', status: 'running', auth_status: 'unauthorized' })).toBe(true)
    expect(isSlotPendingOnboarding({ id: 'gemini-1', status: 'ready', auth_status: 'authorizing' })).toBe(true)
    expect(isSlotPendingOnboarding({ id: 'gemini-u1', platform: 'gemini', status: 'stopped', auth_status: 'unverified' })).toBe(true)
    expect(isSlotPendingOnboarding({ id: 'gemini-r1', platform: 'gemini', status: 'ready', auth_status: 'reauth_required' })).toBe(true)

    expect(
      isSlotPendingOnboarding({
        id: 'gemini-u2',
        platform: 'gemini',
        status: 'ready',
        auth_status: 'unverified',
        account_email: 'verified@gmail.com',
      }),
    ).toBe(false)
    expect(
      isSlotPendingOnboarding({
        id: 'gemini-r2',
        platform: 'gemini',
        status: 'ready',
        auth_status: 'reauth_required',
        account_email: 'existing@gmail.com',
      }),
    ).toBe(false)
    expect(
      isSlotPendingOnboarding({
        id: 'gemini-2',
        status: 'ready',
        auth_status: 'authorized',
        account_email: 'user@gmail.com',
      }),
    ).toBe(false)
    expect(
      isSlotPendingOnboarding({
        id: 'vm-4',
        status: 'error',
        auth_status: 'unbound',
        account_email: 'paid@example.com',
      }),
    ).toBe(false)
    expect(isSlotPendingOnboarding({ id: 'vm-5', status: 'running', auth_status: 'ready' })).toBe(false)
  })
})
