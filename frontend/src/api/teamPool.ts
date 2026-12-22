/**
 * Team Exclusive Pool BFF API Client
 * Calls /api/team-pool/teams/:teamId/* (backed by team-pool-bff + native vm2api)
 */

import { apiClient, buildGatewayUrl } from './client'

const TEAM_POOL_BASE_PATH = '/api/team-pool'

function getTeamPoolBaseURL(): string {
  return buildGatewayUrl(TEAM_POOL_BASE_PATH)
}

function getAuthToken(): string {
  try {
    return localStorage.getItem('auth_token') || ''
  } catch {
    return ''
  }
}

function buildWsURL(path: string): string {
  const httpBase = getTeamPoolBaseURL().replace(/\/+$/, '')
  const wsBase = httpBase.replace(/^http/i, (m) => (m.toLowerCase() === 'https' ? 'wss' : 'ws'))
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const token = getAuthToken()
  const query = token ? `?token=${encodeURIComponent(token)}` : ''
  return `${wsBase}${normalizedPath}${query}`
}

// ==================== Types ====================

export type TeamPoolStatus = 'pending' | 'active' | 'error' | string

export interface TeamPoolInfo {
  team_id: number
  team_name?: string
  status: TeamPoolStatus
  exclusive_group_id?: number | null
  exclusive_group_name?: string
  channel_id?: number | null
  channel_name?: string
  account_id?: number | null
  vm2api_owner_id?: string
  vm2api_pool_id?: string
  vm2api_api_key_id?: string
  online_slots?: number
  total_slots?: number
  free_proxies?: number
  total_proxies?: number
  last_error?: string
  updated_at?: string
}

export interface TeamPoolProxy {
  id: string
  url?: string
  proxy_url?: string
  host?: string
  port?: number
  scheme?: string
  protocol?: string
  label?: string
  name?: string
  status?: string
  health?: string
  latency_ms?: number | null
  exit_ip?: string
  country?: string
  bound_vm_id?: string | null
  vm_id?: string | null
  owner_user_id?: string
  created_at?: string
  last_probed_at?: string
}

export interface ImportProxiesResult {
  imported?: number
  failed?: number
  items?: TeamPoolProxy[]
  proxies?: TeamPoolProxy[]
  errors?: Array<{ url?: string; error?: string }>
}

export interface TeamPoolQuotaWindow {
  used_percent?: number | null
  utilization?: number | null
  percent?: number | null
  remaining_percent?: number | null
  reset_at?: string | null
  resets_at?: string | null
  status?: string | null
}

export interface TeamPoolSlot {
  id: string
  vm_id?: string
  name?: string
  label?: string
  status?: string
  state?: string
  phase?: string
  owner_user_id?: string
  platform?: string
  proxy_id?: string | null
  proxy_url?: string | null
  proxy_label?: string | null
  exit_ip?: string | null
  desktop_enabled?: boolean
  desktop_url?: string | null
  account_email?: string | null
  auth_status?: string | null
  bootstrap_status?: string | null
  quota_5h?: TeamPoolQuotaWindow | number | null
  quota_7d?: TeamPoolQuotaWindow | number | null
  utilization_5h?: number | null
  utilization_7d?: number | null
  reset_5h_at?: string | null
  reset_7d_at?: string | null
  memory?: string | null
  last_error?: string | null
  last_probed_at?: string | null
  created_at?: string
  updated_at?: string
  [key: string]: unknown
}

export interface CreateTeamPoolSlotRequest {
  name?: string
  proxy_mode: 'pool' | 'import'
  proxy_id?: string
  proxy_url?: string
}

export interface TeamPoolDesktopState {
  enabled: boolean
  status?: string
  running?: boolean
  url?: string | null
  novnc_url?: string | null
  ws_path?: string | null
  auto_close_at?: string | null
  idle_timeout_minutes?: number | null
  message?: string | null
}

export interface TeamPoolOAuthURLResult {
  url?: string
  auth_url?: string
  authorize_url?: string
  state?: string
  flavor?: string
  expires_at?: string
}

export interface TeamPoolOAuthExchangeResult {
  ok?: boolean
  success?: boolean
  status?: string
  message?: string
  account_email?: string
  bootstrap_triggered?: boolean
}

export type TeamPoolCredentialType = 'session_key' | 'setup_token' | 'cookie' | 'oauth' | string

export interface ImportCredentialPayload {
  credential?: string
  token?: string
  cookie?: string
  session_key?: string
  setup_token?: string
  type?: TeamPoolCredentialType
  credential_type?: TeamPoolCredentialType
  email?: string
  note?: string
}

export interface ImportCredentialResult {
  ok?: boolean
  success?: boolean
  status?: string
  message?: string
  account_email?: string
  bootstrap_triggered?: boolean
}

export interface TeamPoolBootstrapStep {
  name?: string
  key?: string
  label?: string
  status?: string
  message?: string
  error?: string
}

export interface TeamPoolBootstrapStatus {
  status?: string
  state?: string
  ready?: boolean
  completed?: boolean
  desktop_closed?: boolean
  progress?: number | null
  message?: string
  error?: string
  last_error?: string
  steps?: TeamPoolBootstrapStep[]
  updated_at?: string
}

export interface TeamPoolProbeResult {
  ok?: boolean
  status?: string
  exit_ip?: string
  quota_5h?: TeamPoolQuotaWindow | number | null
  quota_7d?: TeamPoolQuotaWindow | number | null
  slot?: TeamPoolSlot
  message?: string
  error?: string
}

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

function cfg() {
  return { baseURL: getTeamPoolBaseURL() }
}

// ==================== Pool ====================

export async function getPool(teamId: number): Promise<TeamPoolInfo> {
  const { data } = await apiClient.get<TeamPoolInfo>(`/teams/${teamId}/pool`, cfg())
  return data
}

// ==================== Proxies ====================

export async function listProxies(teamId: number): Promise<TeamPoolProxy[]> {
  const { data } = await apiClient.get<unknown>(`/teams/${teamId}/proxies`, cfg())
  return unwrapList<TeamPoolProxy>(data, ['proxies', 'items', 'list'])
}

export async function importProxies(teamId: number, proxies: string[]): Promise<ImportProxiesResult> {
  const { data } = await apiClient.post<ImportProxiesResult>(
    `/teams/${teamId}/proxies/import`,
    { proxies },
    cfg(),
  )
  return data
}

export async function deleteProxy(teamId: number, proxyId: string): Promise<void> {
  await apiClient.delete(`/teams/${teamId}/proxies/${encodeURIComponent(proxyId)}`, cfg())
}

// ==================== Slots ====================

export async function listSlots(teamId: number): Promise<TeamPoolSlot[]> {
  const { data } = await apiClient.get<unknown>(`/teams/${teamId}/slots`, cfg())
  return unwrapList<TeamPoolSlot>(data, ['slots', 'vms', 'items', 'list'])
}

export async function getSlot(teamId: number, vmId: string): Promise<TeamPoolSlot> {
  const { data } = await apiClient.get<TeamPoolSlot>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}`,
    cfg(),
  )
  return data
}

export async function createSlot(teamId: number, req: CreateTeamPoolSlotRequest): Promise<TeamPoolSlot> {
  const { data } = await apiClient.post<TeamPoolSlot>(`/teams/${teamId}/slots`, req, cfg())
  return data
}

export async function startSlot(teamId: number, vmId: string): Promise<TeamPoolSlot | void> {
  const { data } = await apiClient.post<TeamPoolSlot | void>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/start`,
    {},
    cfg(),
  )
  return data
}

export async function stopSlot(teamId: number, vmId: string): Promise<TeamPoolSlot | void> {
  const { data } = await apiClient.post<TeamPoolSlot | void>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/stop`,
    {},
    cfg(),
  )
  return data
}

export async function probeSlot(teamId: number, vmId: string): Promise<TeamPoolProbeResult> {
  const { data } = await apiClient.post<TeamPoolProbeResult>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/probe`,
    {},
    cfg(),
  )
  return data
}

export async function deleteSlot(teamId: number, vmId: string): Promise<void> {
  await apiClient.delete(`/teams/${teamId}/slots/${encodeURIComponent(vmId)}`, cfg())
}

// ==================== Desktop ====================

export async function getDesktop(teamId: number, vmId: string): Promise<TeamPoolDesktopState> {
  const { data } = await apiClient.get<TeamPoolDesktopState>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/desktop`,
    cfg(),
  )
  return data
}

export async function setDesktop(
  teamId: number,
  vmId: string,
  enabled: boolean,
): Promise<TeamPoolDesktopState> {
  const { data } = await apiClient.post<TeamPoolDesktopState>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/desktop`,
    { enabled },
    cfg(),
  )
  return data
}

// ==================== Native vm2api Onboarding ====================

export async function generateOAuthURL(
  teamId: number,
  vmId: string,
  flavor?: string,
): Promise<TeamPoolOAuthURLResult> {
  const payload = flavor ? { flavor } : {}
  const { data } = await apiClient.post<TeamPoolOAuthURLResult>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/oauth/generate-auth-url`,
    payload,
    cfg(),
  )
  return data
}

export async function exchangeOAuthCode(
  teamId: number,
  vmId: string,
  code: string,
): Promise<TeamPoolOAuthExchangeResult> {
  const { data } = await apiClient.post<TeamPoolOAuthExchangeResult>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/oauth/exchange-code`,
    { code },
    cfg(),
  )
  return data
}

export async function importCredential(
  teamId: number,
  vmId: string,
  payload: ImportCredentialPayload,
): Promise<ImportCredentialResult> {
  const { data } = await apiClient.post<ImportCredentialResult>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/import-credential`,
    payload,
    cfg(),
  )
  return data
}

export async function getBootstrap(teamId: number, vmId: string): Promise<TeamPoolBootstrapStatus> {
  const { data } = await apiClient.get<TeamPoolBootstrapStatus>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/bootstrap`,
    cfg(),
  )
  return data
}

export async function triggerBootstrap(
  teamId: number,
  vmId: string,
): Promise<TeamPoolBootstrapStatus> {
  const { data } = await apiClient.post<TeamPoolBootstrapStatus>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/bootstrap`,
    {},
    cfg(),
  )
  return data
}

// ==================== WebSocket URL Helpers ====================

export function desktopWsUrl(teamId: number, vmId: string): string {
  return buildWsURL(`/teams/${teamId}/slots/${encodeURIComponent(vmId)}/desktop/ws`)
}

export function shellWsUrl(teamId: number, vmId: string): string {
  return buildWsURL(`/teams/${teamId}/slots/${encodeURIComponent(vmId)}/shell`)
}

export const teamPoolAPI = {
  getPool,
  listProxies,
  importProxies,
  deleteProxy,
  listSlots,
  getSlot,
  createSlot,
  startSlot,
  stopSlot,
  probeSlot,
  deleteSlot,
  getDesktop,
  setDesktop,
  generateOAuthURL,
  exchangeOAuthCode,
  importCredential,
  getBootstrap,
  triggerBootstrap,
  desktopWsUrl,
  shellWsUrl,
}

export default teamPoolAPI
