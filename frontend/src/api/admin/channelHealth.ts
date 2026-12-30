/**
 * Admin Channel Health, Probe, Monitor V3 Sync & Admin Team-Pool Proxy API Client
 */

import { apiClient } from '../client'
import type {
  BatchImportRTRequest,
  BatchImportRTResult,
  CreateTeamPoolSlotRequest,
  ImportCredentialPayload,
  ImportCredentialResult,
  ImportProxiesResult,
  SwitchSlotProxyRequest,
  SwitchSlotProxyResult,
  TeamPoolCapabilities,
  TeamPoolConfigPatch,
  TeamPoolConfigResponse,
  TeamPoolDataplane,
  TeamPoolDiagnoseResult,
  TeamPoolInfo,
  TeamPoolKernelSwitchResult,
  TeamPoolMemberInput,
  TeamPoolMembersUpdateResult,
  TeamPoolMonitorOverview,
  TeamPoolPlatformId,
  TeamPoolProbeResult,
  TeamPoolProxy,
  TeamPoolProxyBindResult,
  TeamPoolProxyProbeResult,
  TeamPoolRecoverResult,
  TeamPoolRecoverSlotRequest,
  TeamPoolRefreshSlotResult,
  TeamPoolResetStickyResult,
  TeamPoolSlot,
  TeamPoolSlotActionResult,
  TeamPoolTestChatRequest,
  TeamPoolTestChatResult
} from '../teamPool'

// ==================== Channel Health & Probe Types ====================

export type ChannelHealthStatus = 'healthy' | 'degraded' | 'down' | 'empty' | 'unreachable'
export type ChannelKind = 'public' | 'team_exclusive'

export interface PublicChannelHealthStats {
  total_accounts: number
  active_accounts: number
  schedulable_accounts: number
  error_accounts: number
  rate_limited_accounts: number
  temp_unschedulable_accounts: number
}

export interface TeamPlatformHealth {
  platform: TeamPoolPlatformId | string
  label?: string
  group_id?: number
  account_id?: number
  pool_status?: string
  health_status: ChannelHealthStatus
  total_slots: number
  online_slots: number
  schedulable_slots: number
  unhealthy_slots: number
  low_quota_slots: number
  today_requests?: number
  today_cost?: number
  success_rate_24h?: number | null
  inflight?: number
  issues?: string[]
}

export interface TeamHealthSummary {
  team_id: number
  team_name: string
  team_status?: string
  channel_id?: number
  health_status: ChannelHealthStatus
  total_slots: number
  online_slots: number
  schedulable_slots: number
  unhealthy_slots: number
  low_quota_slots: number
  proxy_total?: number
  proxy_ok?: number
  proxy_failed?: number
  today_requests?: number
  today_cost?: number
  success_rate_24h?: number | null
  inflight?: number
  issues?: string[]
  platforms?: TeamPlatformHealth[]
  slots?: TeamPoolSlot[]
  proxies?: TeamPoolProxy[]
}

export interface ChannelE2EProbeResult {
  group_id: number
  group_name: string
  platform: string
  model: string
  status: 'success' | 'failed' | 'skipped' | 'ok' | 'error' | string
  latency_ms?: number
  message?: string
  checked_at?: string
}

export interface ChannelLastE2EProbe {
  probed_at: string
  overall_ok: boolean
  results: ChannelE2EProbeResult[]
}

export interface ChannelHealthEntry {
  channel_id: number
  channel_name: string
  kind: ChannelKind
  team_id?: number
  team_name?: string
  health_status: ChannelHealthStatus
  public_stats?: PublicChannelHealthStats
  team_pool?: TeamHealthSummary
  issues: string[]
  last_e2e_probe?: ChannelLastE2EProbe
}

export interface AccountPoolBadge {
  team_id: number
  team_name: string
  channel_id: number
  platform: string
  label?: string
  health_status: ChannelHealthStatus
  online_slots: number
  total_slots: number
  schedulable_slots: number
}

export interface AdminChannelsHealthSummary {
  total_channels: number
  healthy: number
  degraded: number
  down: number
  empty: number
  unreachable: number
  team_channels: number
  public_channels: number
}

export interface AdminChannelsHealthResponse {
  checked_at: string
  vm2api_reachable?: boolean
  vm2api_error?: string
  summary: AdminChannelsHealthSummary
  channels: Record<string, ChannelHealthEntry>
  account_pool_badges: Record<string, AccountPoolBadge>
}

export interface ChannelProbeRequest {
  include_e2e?: boolean
  platform?: 'all' | 'anthropic' | 'openai' | 'gemini' | string
  model?: string
}

export interface ChannelProbeSlotResult {
  vm_id: string
  name?: string
  platform?: string
  ok: boolean
  error?: string
}

export interface ChannelProbeProxyResult {
  proxy_id: string
  ok: boolean
  error?: string
}

export interface ChannelProbeControlPlane {
  team_id?: number
  probed_at?: string
  slot_results?: ChannelProbeSlotResult[]
  proxy_results?: ChannelProbeProxyResult[]
  health?: TeamHealthSummary
  public_stats?: PublicChannelHealthStats
  [key: string]: unknown
}

export interface ChannelProbeResponse {
  channel_id: number
  channel_name: string
  kind: ChannelKind
  health_status: ChannelHealthStatus
  probed_at: string
  control_plane?: ChannelProbeControlPlane
  e2e_results: ChannelE2EProbeResult[]
  issues: string[]
}

export interface SyncMonitorV3Request {
  enable_v3_mode?: boolean
  enable_idle_probe?: boolean
}

export interface SyncMonitorV3Result {
  categories_created: number
  components_created: number
  components_existing: number
  mode: string
}

// ==================== Helpers ====================

function unwrapList<T>(raw: unknown, keys: string[]): T[] {
  if (Array.isArray(raw)) return raw as T[]
  if (raw && typeof raw === 'object') {
    const obj = raw as Record<string, unknown>
    for (const key of keys) {
      if (Array.isArray(obj[key])) return obj[key] as T[]
    }
    if (obj.data && typeof obj.data === 'object') {
      return unwrapList<T>(obj.data, keys)
    }
  }
  return []
}

function unwrapObject<T>(raw: unknown): T {
  if (raw && typeof raw === 'object' && 'data' in (raw as Record<string, unknown>)) {
    const inner = (raw as Record<string, unknown>).data
    if (inner && typeof inner === 'object') {
      return inner as T
    }
  }
  return raw as T
}

function teamPoolBase(teamId: number): string {
  return `/admin/team-pool/teams/${teamId}`
}

// ==================== Channel Health & Monitor V3 Sync ====================

export async function getChannelsHealth(refresh = false): Promise<AdminChannelsHealthResponse> {
  const { data } = await apiClient.get<AdminChannelsHealthResponse>('/admin/channels/health', {
    params: { refresh: refresh ? 1 : 0 },
    timeout: 45000
  })
  return data
}

export async function probeChannel(
  channelId: number,
  req: ChannelProbeRequest = {}
): Promise<ChannelProbeResponse> {
  const { data } = await apiClient.post<ChannelProbeResponse>(
    `/admin/channels/${channelId}/probe`,
    req,
    { timeout: 90000 }
  )
  return data
}

export async function probeAllChannels(includeE2E = false): Promise<AdminChannelsHealthResponse> {
  const { data } = await apiClient.post<AdminChannelsHealthResponse>(
    '/admin/channels/probe-all',
    { include_e2e: includeE2E },
    { timeout: 120000 }
  )
  return data
}

export async function syncChannelsToMonitorV3(
  req: SyncMonitorV3Request = {}
): Promise<SyncMonitorV3Result> {
  const { data } = await apiClient.post<SyncMonitorV3Result>(
    '/admin/channel-monitor-v3/sync-channels',
    req,
    { timeout: 30000 }
  )
  return data
}

// ==================== Admin Team-Pool Proxy Endpoints ====================

export async function adminGetTeamPool(teamId: number): Promise<TeamPoolInfo> {
  const { data } = await apiClient.get<unknown>(`${teamPoolBase(teamId)}/pool`)
  return unwrapObject<TeamPoolInfo>(data)
}

export async function adminListTeamSlots(teamId: number): Promise<TeamPoolSlot[]> {
  const { data } = await apiClient.get<unknown>(`${teamPoolBase(teamId)}/slots`)
  return unwrapList<TeamPoolSlot>(data, ['slots', 'vms', 'items', 'list'])
}

export async function adminGetTeamSlot(teamId: number, vmId: string): Promise<TeamPoolSlot> {
  const { data } = await apiClient.get<unknown>(
    `${teamPoolBase(teamId)}/slots/${encodeURIComponent(vmId)}`
  )
  return unwrapObject<TeamPoolSlot>(data)
}

export async function adminStartTeamSlot(teamId: number, vmId: string): Promise<TeamPoolSlot | void> {
  const { data } = await apiClient.post<unknown>(
    `${teamPoolBase(teamId)}/slots/${encodeURIComponent(vmId)}/start`,
    {}
  )
  return unwrapObject<TeamPoolSlot | void>(data)
}

export async function adminStopTeamSlot(teamId: number, vmId: string): Promise<TeamPoolSlot | void> {
  const { data } = await apiClient.post<unknown>(
    `${teamPoolBase(teamId)}/slots/${encodeURIComponent(vmId)}/stop`,
    {}
  )
  return unwrapObject<TeamPoolSlot | void>(data)
}

export async function adminProbeTeamSlot(teamId: number, vmId: string): Promise<TeamPoolProbeResult> {
  const { data } = await apiClient.post<unknown>(
    `${teamPoolBase(teamId)}/slots/${encodeURIComponent(vmId)}/probe`,
    {},
    { timeout: 45000 }
  )
  return unwrapObject<TeamPoolProbeResult>(data)
}

export async function adminRefreshTeamSlot(
  teamId: number,
  vmId: string
): Promise<TeamPoolRefreshSlotResult> {
  const { data } = await apiClient.post<unknown>(
    `${teamPoolBase(teamId)}/slots/${encodeURIComponent(vmId)}/refresh`,
    {},
    { timeout: 45000 }
  )
  return unwrapObject<TeamPoolRefreshSlotResult>(data)
}

export async function adminRecoverTeamSlot(
  teamId: number,
  vmId: string,
  req: TeamPoolRecoverSlotRequest = { action: 'all' }
): Promise<TeamPoolRecoverResult> {
  const { data } = await apiClient.post<unknown>(
    `${teamPoolBase(teamId)}/slots/${encodeURIComponent(vmId)}/recover`,
    req,
    { timeout: 45000 }
  )
  return unwrapObject<TeamPoolRecoverResult>(data)
}

export async function adminDiagnoseTeamSlot(
  teamId: number,
  vmId: string
): Promise<TeamPoolDiagnoseResult> {
  const { data } = await apiClient.post<unknown>(
    `${teamPoolBase(teamId)}/slots/${encodeURIComponent(vmId)}/diagnose`,
    {},
    { timeout: 45000 }
  )
  return unwrapObject<TeamPoolDiagnoseResult>(data)
}

export async function adminSetTeamSlotSchedulable(
  teamId: number,
  vmId: string,
  schedulable: boolean
): Promise<TeamPoolSlotActionResult> {
  const { data } = await apiClient.post<unknown>(
    `${teamPoolBase(teamId)}/slots/${encodeURIComponent(vmId)}/schedulable`,
    { schedulable }
  )
  return unwrapObject<TeamPoolSlotActionResult>(data)
}

export async function adminSwitchTeamSlotKernel(
  teamId: number,
  vmId: string,
  dataplane: TeamPoolDataplane
): Promise<TeamPoolKernelSwitchResult> {
  const { data } = await apiClient.post<unknown>(
    `${teamPoolBase(teamId)}/slots/${encodeURIComponent(vmId)}/kernel-switch`,
    { dataplane },
    { timeout: 60000 }
  )
  return unwrapObject<TeamPoolKernelSwitchResult>(data)
}

export async function adminTestChatTeamSlot(
  teamId: number,
  vmId: string,
  req: TeamPoolTestChatRequest = {}
): Promise<TeamPoolTestChatResult> {
  const { data } = await apiClient.post<unknown>(
    `${teamPoolBase(teamId)}/slots/${encodeURIComponent(vmId)}/test-chat`,
    req,
    { timeout: 60000 }
  )
  return unwrapObject<TeamPoolTestChatResult>(data)
}

export async function adminDeleteTeamSlot(teamId: number, vmId: string): Promise<void> {
  await apiClient.delete(`${teamPoolBase(teamId)}/slots/${encodeURIComponent(vmId)}`)
}

export async function adminListTeamProxies(teamId: number): Promise<TeamPoolProxy[]> {
  const { data } = await apiClient.get<unknown>(`${teamPoolBase(teamId)}/proxies`)
  return unwrapList<TeamPoolProxy>(data, ['proxies', 'items', 'list'])
}

export async function adminImportTeamProxies(
  teamId: number,
  proxies: string[]
): Promise<ImportProxiesResult> {
  const { data } = await apiClient.post<unknown>(`${teamPoolBase(teamId)}/proxies/import`, {
    proxies
  })
  return unwrapObject<ImportProxiesResult>(data)
}

export async function adminProbeTeamProxy(
  teamId: number,
  proxyId: string
): Promise<TeamPoolProxyProbeResult> {
  const { data } = await apiClient.post<unknown>(
    `${teamPoolBase(teamId)}/proxies/${encodeURIComponent(proxyId)}/probe`,
    {},
    { timeout: 30000 }
  )
  return unwrapObject<TeamPoolProxyProbeResult>(data)
}

export async function adminBindTeamProxy(
  teamId: number,
  proxyId: string,
  vmId: string
): Promise<TeamPoolProxyBindResult> {
  const { data } = await apiClient.post<unknown>(
    `${teamPoolBase(teamId)}/proxies/${encodeURIComponent(proxyId)}/bind`,
    { vm_id: vmId }
  )
  return unwrapObject<TeamPoolProxyBindResult>(data)
}

export async function adminUnbindTeamProxy(
  teamId: number,
  proxyId: string,
  vmId?: string
): Promise<TeamPoolProxyBindResult> {
  const { data } = await apiClient.post<unknown>(
    `${teamPoolBase(teamId)}/proxies/${encodeURIComponent(proxyId)}/unbind`,
    vmId ? { vm_id: vmId } : {}
  )
  return unwrapObject<TeamPoolProxyBindResult>(data)
}

export async function adminDeleteTeamProxy(teamId: number, proxyId: string): Promise<void> {
  await apiClient.delete(`${teamPoolBase(teamId)}/proxies/${encodeURIComponent(proxyId)}`)
}

export async function adminGetTeamPoolConfig(
  teamId: number,
  platform: TeamPoolPlatformId | string
): Promise<TeamPoolConfigResponse> {
  const { data } = await apiClient.get<unknown>(
    `${teamPoolBase(teamId)}/pools/${encodeURIComponent(platform)}/config`
  )
  return unwrapObject<TeamPoolConfigResponse>(data)
}

export async function adminUpdateTeamPoolConfig(
  teamId: number,
  platform: TeamPoolPlatformId | string,
  patch: TeamPoolConfigPatch
): Promise<TeamPoolConfigResponse> {
  const { data } = await apiClient.patch<unknown>(
    `${teamPoolBase(teamId)}/pools/${encodeURIComponent(platform)}/config`,
    patch
  )
  return unwrapObject<TeamPoolConfigResponse>(data)
}

export async function adminUpdateTeamPoolMembers(
  teamId: number,
  platform: TeamPoolPlatformId | string,
  members: TeamPoolMemberInput[]
): Promise<TeamPoolMembersUpdateResult> {
  const { data } = await apiClient.put<unknown>(
    `${teamPoolBase(teamId)}/pools/${encodeURIComponent(platform)}/members`,
    { members }
  )
  return unwrapObject<TeamPoolMembersUpdateResult>(data)
}

export async function adminResetTeamPoolSticky(
  teamId: number,
  platform: TeamPoolPlatformId | string
): Promise<TeamPoolResetStickyResult> {
  const { data } = await apiClient.post<unknown>(
    `${teamPoolBase(teamId)}/pools/${encodeURIComponent(platform)}/reset-sticky`,
    {}
  )
  return unwrapObject<TeamPoolResetStickyResult>(data)
}

export async function adminGetTeamPoolCapabilities(
  teamId: number
): Promise<TeamPoolCapabilities> {
  const { data } = await apiClient.get<unknown>(`${teamPoolBase(teamId)}/capabilities`)
  return unwrapObject<TeamPoolCapabilities>(data)
}

export async function adminCreateTeamPoolSlot(
  teamId: number,
  payload: CreateTeamPoolSlotRequest
): Promise<TeamPoolSlot> {
  const { data } = await apiClient.post<unknown>(`${teamPoolBase(teamId)}/slots`, payload)
  return unwrapObject<TeamPoolSlot>(data)
}

export async function adminListUnassignedTeamPoolSlots(teamId: number): Promise<TeamPoolSlot[]> {
  const { data } = await apiClient.get<unknown>(`${teamPoolBase(teamId)}/unassigned-slots`)
  return unwrapList<TeamPoolSlot>(data, ['items'])
}

export async function adminClaimTeamPoolSlot(
  teamId: number,
  vmId: string
): Promise<{ ok?: boolean; slot?: TeamPoolSlot }> {
  const { data } = await apiClient.post<unknown>(`${teamPoolBase(teamId)}/slots/claim`, {
    vm_id: vmId
  })
  return unwrapObject<{ ok?: boolean; slot?: TeamPoolSlot }>(data)
}

export async function adminSwitchTeamPoolSlotProxy(
  teamId: number,
  vmId: string,
  payload: SwitchSlotProxyRequest
): Promise<SwitchSlotProxyResult> {
  const { data } = await apiClient.post<unknown>(
    `${teamPoolBase(teamId)}/slots/${encodeURIComponent(vmId)}/switch-proxy`,
    payload
  )
  return unwrapObject<SwitchSlotProxyResult>(data)
}

export async function adminImportTeamSlotCredential(
  teamId: number,
  vmId: string,
  payload: ImportCredentialPayload
): Promise<ImportCredentialResult> {
  const { data } = await apiClient.post<unknown>(
    `${teamPoolBase(teamId)}/slots/${encodeURIComponent(vmId)}/import-credential`,
    payload,
    { timeout: 60000 }
  )
  return unwrapObject<ImportCredentialResult>(data)
}

export async function adminBatchImportTeamPoolRT(
  teamId: number,
  payload: BatchImportRTRequest
): Promise<BatchImportRTResult> {
  const { data } = await apiClient.post<unknown>(
    `${teamPoolBase(teamId)}/slots/batch-import-rt`,
    payload,
    { timeout: 180000 }
  )
  return unwrapObject<BatchImportRTResult>(data)
}

export async function adminGetTeamPoolMonitorOverview(
  teamId: number,
  params: { hours?: number; platform?: string } = {}
): Promise<TeamPoolMonitorOverview> {
  const { data } = await apiClient.get<unknown>(`${teamPoolBase(teamId)}/monitor/overview`, {
    params
  })
  return unwrapObject<TeamPoolMonitorOverview>(data)
}

const channelHealthAPI = {
  getChannelsHealth,
  probeChannel,
  probeAllChannels,
  syncChannelsToMonitorV3,
  adminGetTeamPool,
  adminListTeamSlots,
  adminGetTeamSlot,
  adminStartTeamSlot,
  adminStopTeamSlot,
  adminProbeTeamSlot,
  adminRefreshTeamSlot,
  adminRecoverTeamSlot,
  adminDiagnoseTeamSlot,
  adminSetTeamSlotSchedulable,
  adminSwitchTeamSlotKernel,
  adminTestChatTeamSlot,
  adminDeleteTeamSlot,
  adminListTeamProxies,
  adminImportTeamProxies,
  adminProbeTeamProxy,
  adminBindTeamProxy,
  adminUnbindTeamProxy,
  adminDeleteTeamProxy,
  adminGetTeamPoolConfig,
  adminUpdateTeamPoolConfig,
  adminUpdateTeamPoolMembers,
  adminResetTeamPoolSticky,
  adminGetTeamPoolCapabilities,
  adminCreateTeamPoolSlot,
  adminListUnassignedTeamPoolSlots,
  adminClaimTeamPoolSlot,
  adminSwitchTeamPoolSlotProxy,
  adminImportTeamSlotCredential,
  adminBatchImportTeamPoolRT,
  adminGetTeamPoolMonitorOverview
}

export default channelHealthAPI
