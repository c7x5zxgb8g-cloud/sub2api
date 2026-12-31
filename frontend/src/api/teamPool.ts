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

function buildWsURL(
  path: string,
  params?: Record<string, string | number | boolean | undefined>,
): string {
  const rawBase = getTeamPoolBaseURL().replace(/\/+$/, '')
  let wsBase: string
  if (/^https?:\/\//i.test(rawBase)) {
    wsBase = rawBase.replace(/^http/i, (m) => (m.toLowerCase() === 'https' ? 'wss' : 'ws'))
  } else if (/^wss?:\/\//i.test(rawBase)) {
    wsBase = rawBase
  } else {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : 'http://localhost'
    const absolute = new URL(rawBase.startsWith('/') ? rawBase : `/${rawBase}`, origin)
      .toString()
      .replace(/\/+$/, '')
    wsBase = absolute.replace(/^http/i, (m) => (m.toLowerCase() === 'https' ? 'wss' : 'ws'))
  }
  const normalizedPath = path.startsWith('/') ? path : `/${path}`
  const qs = new URLSearchParams()
  const token = getAuthToken()
  if (token) {
    qs.set('token', token)
  }
  if (params) {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined) {
        qs.set(key, String(value))
      }
    }
  }
  const query = qs.toString()
  return `${wsBase}${normalizedPath}${query ? `?${query}` : ''}`
}

// ==================== Types ====================

export type TeamPoolStatus = 'pending' | 'active' | 'error' | string
export type TeamPoolPlatformId = 'anthropic' | 'openai' | 'gemini'
export type TeamPoolDataplane = 'wrap' | 'crag'
export type TeamPoolRuntimeType = 'docker' | 'kvm' | 'host'

export interface TeamPoolKernelInfo {
  id: string
  label?: string
  name?: string
  paid?: boolean
  ready?: boolean
  version?: string | null
  release_tag?: string | null
  description?: string | null
  reason?: string | null
}

export interface TeamPoolCragCapability {
  supported: boolean
  ready: boolean
  host_ready?: boolean
  version?: string | null
  release_tag?: string | null
  state?: string | null
  available_seats: number
  total_slots: number
  enabled_slots: number
  host_total_slots?: number
  host_used_slots?: number
  host_available_seats?: number
  team_available_seats?: number
  expires_at?: number | null
  bottleneck?: string | null
  allowed: boolean
  team_allowed?: boolean
  team_max_seats?: number
  team_used_seats?: number
  reason?: string | null
}

export interface TeamPoolGeminiCragCapability {
  configured: boolean
  active: boolean
  ready?: boolean
  slot_limit?: number
  used_slots?: number
  available_slots?: number
  reserved_empty_slots?: number
  host_available_slots?: number
  team_used_slots?: number
  team_pending_slots?: number
  expires_at?: number | null
  reason?: string | null
}

export interface TeamPoolCreateOptionItem {
  id: string
  label: string
  crag_only?: boolean
}

export interface TeamPoolCreateOptions {
  vcpu_min: number
  vcpu_max: number
  disk_gb_min: number
  disk_gb_max: number
  crag_debian13_kvm_ready: boolean
  os_images: TeamPoolCreateOptionItem[]
  computer_os_options: TeamPoolCreateOptionItem[]
  region_options: TeamPoolCreateOptionItem[]
  locale_options: TeamPoolCreateOptionItem[]
}

export interface TeamPoolCreateDefaults {
  anthropic_runtime: TeamPoolRuntimeType
  openai_runtime: TeamPoolRuntimeType
  kernel: string
  computer_os: string
  region: string
  locale: string
  memory: string
  vcpus: number
  disk_gb: number
  auto_start: boolean
}

export interface TeamPoolPlatformCapability {
  id: TeamPoolPlatformId
  label: string
  ready: boolean
  reason?: string | null
  runtimes: string[]
  kernels: string[]
}

export interface TeamPoolCapabilities {
  vm2api_version?: string | null
  allow_team_crag: boolean
  kvm_ready: boolean
  crag: TeamPoolCragCapability
  gemini_crag?: TeamPoolGeminiCragCapability
  create_options?: TeamPoolCreateOptions
  create_defaults?: TeamPoolCreateDefaults
  kernels: TeamPoolKernelInfo[]
  memory_options: string[]
  platforms: TeamPoolPlatformCapability[]
}

export interface TeamPoolSubPool {
  platform: TeamPoolPlatformId | string
  label?: string
  status: TeamPoolStatus
  exclusive_group_id?: number | null
  exclusive_group_name?: string
  channel_id?: number | null
  account_id?: number | null
  vm2api_pool_id?: string
  slot_count?: number
  online_slot_count?: number
  last_error?: string
}

export interface TeamPoolInfo {
  team_id: number
  team_name?: string
  status: TeamPoolStatus
  channel_id?: number | null
  channel_name?: string
  exclusive_group_id?: number | null
  exclusive_group_name?: string
  account_id?: number | null
  vm2api_owner_id?: string
  vm2api_pool_id?: string
  vm2api_api_key_id?: string
  slot_count?: number
  online_slot_count?: number
  proxy_count?: number
  free_proxy_count?: number
  online_slots?: number
  total_slots?: number
  free_proxies?: number
  total_proxies?: number
  pools?: TeamPoolSubPool[]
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
  bound_vm_ids?: string[]
  bound_claude_vm_ids?: string[]
  bound_codex_vm_ids?: string[]
  bound_gemini_env_ids?: string[]
  claude_used?: number
  claude_limit?: number
  codex_used?: number
  codex_limit?: number
  gemini_used?: number
  gemini_limit?: number
  is_public?: boolean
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
  remaining_fraction?: number | null
  reset_at?: string | null
  resets_at?: string | null
  status?: string | null
}

export interface TeamPoolQuotaBucket {
  key: 'claude' | 'gemini' | 'banana' | 'other' | string
  label: string
  remaining_percent?: number | null
  used_percent?: number | null
  reset_at?: string | null
  exhausted?: boolean
}

export interface TeamPoolSlot {
  id: string
  vm_id?: string
  slot_code?: string | null
  name?: string
  label?: string
  status?: string
  state?: string
  phase?: string
  owner_user_id?: string
  platform?: TeamPoolPlatformId | string
  dataplane?: TeamPoolDataplane | string | null
  resolved_dataplane?: string | null
  runtime_type?: TeamPoolRuntimeType | string | null
  kernel?: string | null
  credential_type?: string | null
  account_email?: string | null
  account_org?: string | null
  account_plan?: string | null
  desktop_supported?: boolean
  desktop_enabled?: boolean
  desktop_url?: string | null
  proxy_id?: string | null
  proxy_url?: string | null
  proxy_label?: string | null
  proxy_placeholder?: boolean
  pending_materialization?: boolean
  exit_ip?: string | null
  auth_status?: string | null
  bootstrap_status?: string | null
  quota_5h?: TeamPoolQuotaWindow | number | null
  quota_7d?: TeamPoolQuotaWindow | number | null
  quota_5h_percent?: number | null
  quota_7d_percent?: number | null
  quota_buckets?: TeamPoolQuotaBucket[] | null
  today_requests?: number | null
  today_cost?: number | null
  inflight?: number | null
  max_concurrency?: number | null
  active_sessions?: number | null
  max_sessions?: number | null
  health_24h?: Array<[number, number]> | null
  utilization_5h?: number | null
  utilization_7d?: number | null
  reset_5h?: string | null
  reset_7d?: string | null
  reset_5h_at?: string | null
  reset_7d_at?: string | null
  schedulable?: boolean
  unschedulable_reason?: string | null
  health_state?: TeamPoolSlotHealthState | string | null
  restriction_reason?: string | null
  restriction_text?: string | null
  circuit_open?: boolean
  cooldown_until?: string | null
  memory?: string | null
  last_error?: string | null
  last_probed_at?: string | null
  created_at?: string
  updated_at?: string
  [key: string]: unknown
}

export interface CreateTeamPoolSlotRequest {
  name?: string
  platform?: TeamPoolPlatformId
  dataplane?: TeamPoolDataplane
  runtime_type?: TeamPoolRuntimeType
  memory?: string
  kernel?: string
  computer_os?: string
  region?: string
  locale?: string
  vcpus?: number
  disk_gb?: number
  auto_start?: boolean
  prefer_public_proxy?: boolean
  credential?: string
  proxy_mode: 'local' | 'pool' | 'import'
  proxy_id?: string
  proxy_url?: string
}

export interface SwitchSlotProxyRequest {
  mode: 'pool' | 'custom'
  proxy_id?: string
  proxy_url?: string
  auto_start?: boolean
}

export interface SwitchSlotProxyResult {
  ok?: boolean
  proxy_id?: string
  previous_proxy_id?: string
  materialized?: boolean
  previous_vm_id?: string
  vm_id?: string
  slot?: TeamPoolSlot
  message?: string
}

export interface TeamPoolKernelSwitchResult {
  ok?: boolean
  status?: string
  dataplane?: string
  resolved_dataplane?: string
  kernel?: string
  message?: string
  slot?: TeamPoolSlot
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
  session_id?: string
  proxy_hint?: string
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

export type TeamPoolCredentialType =
  | 'session_key'
  | 'setup_token'
  | 'cookie'
  | 'console_api_key'
  | 'auth_json'
  | 'refresh_token'
  | 'api_key'
  | 'oauth'
  | string

export interface ImportCredentialPayload {
  credential?: string
  token?: string
  cookie?: string
  session_key?: string
  setup_token?: string
  auth_json?: string | Record<string, unknown>
  refresh_token?: string
  api_key?: string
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
  slot?: TeamPoolSlot
  bootstrap_triggered?: boolean
}

export interface BatchRTFileInput {
  name: string
  text: string
}

export interface BatchImportRTRequest {
  platform: TeamPoolPlatformId
  text?: string
  files?: BatchRTFileInput[]
  slot_ids?: string[]
  skip_existing?: boolean
  auto_create_missing?: boolean
  name_prefix?: string
}

export interface BatchImportRTItemResult {
  index: number
  label: string
  source?: string
  vm_id?: string
  slot_name?: string
  account_email?: string
  status: 'imported' | 'skipped' | 'failed' | 'unmatched' | string
  code?: string
  message?: string
  created_slot?: boolean
}

export interface BatchImportRTResult {
  ok?: boolean
  platform: string
  total_parsed: number
  available_empty_slots: number
  created_slots: number
  imported: number
  skipped: number
  failed: number
  unmatched: number
  items: BatchImportRTItemResult[]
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
  quota_5h_percent?: number | null
  quota_7d_percent?: number | null
  quota_buckets?: TeamPoolQuotaBucket[] | null
  today_requests?: number | null
  today_cost?: number | null
  inflight?: number | null
  max_concurrency?: number | null
  active_sessions?: number | null
  max_sessions?: number | null
  health_24h?: Array<[number, number]> | null
  slot?: TeamPoolSlot
  message?: string
  error?: string
}

// ==================== Tier 1: Slot Control, Recovery, Proxy & Policy Types ====================

export type TeamPoolSlotHealthState = 'healthy' | 'cooling' | 'circuit_open' | 'degraded' | 'offline'

export interface TeamPoolSlotActionResult {
  ok?: boolean
  vm_id?: string
  schedulable?: boolean
  status?: string
  message?: string
  result?: Record<string, unknown>
  slot?: TeamPoolSlot
  [key: string]: unknown
}

export type TeamPoolRecoverAction = 'all' | 'circuit' | 'cooldown' | 'recover'

export interface TeamPoolRecoverSlotRequest {
  action?: TeamPoolRecoverAction
  clear_ban?: boolean
}

export interface TeamPoolRecoverStepResult {
  step?: string
  name?: string
  action?: string
  ok?: boolean
  status?: string
  skipped?: boolean
  result?: Record<string, unknown>
  message?: string
  error?: string
}

export interface TeamPoolRecoverResult {
  ok?: boolean
  action?: string
  steps?: TeamPoolRecoverStepResult[]
  slot?: TeamPoolSlot
  message?: string
  error?: string
  [key: string]: unknown
}

export interface TeamPoolRefreshSlotResult {
  ok?: boolean
  vm_id?: string
  refreshed?: boolean
  platform?: TeamPoolPlatformId | string
  message?: string
  error?: string
  result?: Record<string, unknown>
  slot?: TeamPoolSlot
  [key: string]: unknown
}

export interface TeamPoolDiagnoseCheck {
  name?: string
  key?: string
  label?: string
  ok?: boolean
  status?: string
  message?: string
  detail?: string
  error?: string
  latency_ms?: number | null
  [key: string]: unknown
}

export interface TeamPoolDiagnoseResult {
  ok?: boolean
  vm_id?: string
  healthy?: boolean
  status?: string
  summary?: string
  message?: string
  error?: string
  diagnosis?: Record<string, unknown>
  checks?: TeamPoolDiagnoseCheck[]
  issues?: string[]
  slot?: TeamPoolSlot
  [key: string]: unknown
}

export interface TeamPoolTestChatRequest {
  model?: string
  prompt?: string
  max_tokens?: number
  reasoning_effort?: string
}

export interface TeamPoolTestChatResult {
  ok?: boolean
  vm_id?: string
  model?: string
  reply?: string
  response?: string
  text?: string
  content?: string
  output?: string
  status_code?: number | null
  duration_ms?: number | null
  latency_ms?: number | null
  usage?: {
    input_tokens?: number
    output_tokens?: number
    total_tokens?: number
    [key: string]: unknown
  } | null
  message?: string
  error?: string
  [key: string]: unknown
}

export interface TeamPoolProxyProbeResult {
  ok?: boolean
  proxy_id?: string
  status?: string
  health?: string
  exit_ip?: string
  country?: string
  latency_ms?: number | null
  message?: string
  error?: string
  result?: Record<string, unknown>
  proxy?: TeamPoolProxy
  [key: string]: unknown
}

export interface TeamPoolProxyBindResult {
  ok?: boolean
  proxy_id?: string
  vm_id?: string | null
  proxy?: TeamPoolProxy
  slot?: TeamPoolSlot
  message?: string
  error?: string
  [key: string]: unknown
}

export interface TeamPoolMemberItem {
  node_type?: string
  node_id?: string
  vm_id: string
  name?: string
  label?: string
  account_email?: string | null
  status?: string
  platform?: TeamPoolPlatformId | string
  member_role?: 'active' | 'standby' | string
  weight_tier_override?: number | null
  sub_weight_override?: number | null
  tier?: number | null
  weight?: number | null
  member_order?: number | null
  enabled: boolean
  schedulable?: boolean
  health_state?: TeamPoolSlotHealthState | string
  [key: string]: unknown
}

export interface TeamPoolMemberInput {
  vm_id: string
  node_id?: string
  tier?: number | null
  weight_tier_override?: number | null
  weight?: number | null
  sub_weight_override?: number | null
  member_role?: 'active' | 'standby'
  member_order?: number
  enabled: boolean
}

export interface TeamPoolConfig {
  id?: string
  pool_id?: string
  platform?: TeamPoolPlatformId | string
  label?: string
  status?: string
  slug?: string
  name?: string
  enabled: boolean
  intra_tier_strategy?: string
  session_sticky_enabled?: boolean
  session_ttl_seconds?: number
  machine_sticky_enabled?: boolean
  machine_ttl_seconds?: number
  session_overflow_policy?: string
  session_busy_wait_ms?: number
  session_queue_max?: number
  session_queue_timeout_ms?: number
  queue_wait_ms?: number
  queue_max?: number
  allowed_models?: string[]
  client_system_policy?: string
  claude_client_policy?: string
  reject_foreign_session?: boolean | null
  members?: TeamPoolMemberItem[]
  slots?: TeamPoolSlot[]
  updated_at?: string
  [key: string]: unknown
}

export interface TeamPoolConfigResponse {
  pool_id?: string
  platform?: TeamPoolPlatformId | string
  label?: string
  status?: string
  vm2api_pool_id?: string
  pool?: TeamPoolConfig
  config?: TeamPoolConfig
  members?: TeamPoolMemberItem[]
  slots?: TeamPoolSlot[]
  updated_at?: string
  enabled?: boolean
  intra_tier_strategy?: string
  session_sticky_enabled?: boolean
  session_ttl_seconds?: number
  machine_sticky_enabled?: boolean
  machine_ttl_seconds?: number
  session_overflow_policy?: string
  session_busy_wait_ms?: number
  session_queue_max?: number
  session_queue_timeout_ms?: number
  queue_wait_ms?: number
  queue_max?: number
  allowed_models?: string[]
  client_system_policy?: string
  claude_client_policy?: string
  reject_foreign_session?: boolean | null
  [key: string]: unknown
}

export interface TeamPoolConfigPatch {
  enabled?: boolean
  intra_tier_strategy?: string
  session_sticky_enabled?: boolean
  session_ttl_seconds?: number
  machine_sticky_enabled?: boolean
  machine_ttl_seconds?: number
  session_busy_wait_ms?: number
  session_overflow_policy?: string
  session_queue_max?: number
  session_queue_timeout_ms?: number
  queue_wait_ms?: number
  queue_max?: number
  allowed_models?: string[]
  client_system_policy?: string
  claude_client_policy?: string
  reject_foreign_session?: boolean
}

export type TeamPoolMembersUpdateResult = TeamPoolConfigResponse

export interface TeamPoolResetStickyResult {
  ok?: boolean
  platform?: TeamPoolPlatformId | string
  pool_id?: string
  cleared?: number
  deleted?: number
  result?: Record<string, unknown>
  message?: string
  [key: string]: unknown
}

// ==================== Tier 2: Realtime Monitor & Scheduler Types ====================

export interface TeamPoolMonitorSummary {
  total_slots: number
  online_slots: number
  schedulable_slots: number
  healthy_slots: number
  degraded_slots: number
  cooling_slots: number
  circuit_open_slots: number
  offline_slots: number
  high_quota_slots: number
  active_sessions_count: number
  sticky_bindings_count: number
}

export interface TeamPoolMonitorUsage {
  hours?: number
  total_requests: number
  success_requests: number
  error_requests: number
  rate_limited_429: number
  server_error_5xx: number
  success_rate: number
  input_tokens: number
  output_tokens: number
  total_tokens: number
  avg_latency_ms: number
}

export interface TeamPoolMonitorHourlyBucket {
  bucket: string
  requests: number
  errors: number
  tokens: number
}

export interface TeamPoolMonitorSlotHealth {
  id?: string
  vm_id: string
  name?: string
  label?: string
  platform?: TeamPoolPlatformId | string
  status?: string
  schedulable?: boolean
  health_state: TeamPoolSlotHealthState | string
  restriction_reason?: string | null
  restriction_text?: string | null
  circuit_open?: boolean
  cooldown_until?: string | null
  quota_5h_percent?: number | null
  quota_7d_percent?: number | null
  quota_buckets?: TeamPoolQuotaBucket[] | null
  today_requests?: number | null
  today_cost?: number | null
  inflight?: number | null
  max_concurrency?: number | null
  max_sessions?: number | null
  health_24h?: Array<[number, number]> | null
  reset_5h?: string | null
  reset_7d?: string | null
  requests_24h?: number
  errors_24h?: number
  tokens_24h?: number
  active_sessions?: number
  proxy_label?: string | null
  exit_ip?: string | null
  account_email?: string | null
  kernel?: string | null
  [key: string]: unknown
}

export interface TeamPoolActiveSession {
  session_id?: string
  vm_id?: string
  vm_name?: string
  slot_name?: string
  platform?: TeamPoolPlatformId | string
  model?: string
  requests?: number
  last_status?: number | null
  last_duration_ms?: number | null
  total_tokens?: number | null
  first_at?: string
  last_at?: string
  started_at?: string
  last_seen_at?: string
  updated_at?: string
  [key: string]: unknown
}

export interface TeamPoolMonitorOverview {
  summary: TeamPoolMonitorSummary
  usage: TeamPoolMonitorUsage
  hourly: TeamPoolMonitorHourlyBucket[]
  slots: TeamPoolMonitorSlotHealth[]
  active_sessions: TeamPoolActiveSession[]
  warnings?: string[]
  generated_at?: string
}

export interface TeamPoolMonitorLogItem {
  id?: string | number
  request_id?: string
  timestamp?: string
  created_at?: string
  platform?: TeamPoolPlatformId | string
  pool_id?: string
  vm_id?: string
  slot_name?: string
  vm_name?: string
  model?: string
  endpoint?: string
  protocol?: string
  status?: string | number
  status_code?: number | null
  http_status?: number | null
  latency_ms?: number | null
  duration_ms?: number | null
  ttft_ms?: number | null
  input_tokens?: number | null
  output_tokens?: number | null
  cache_read_tokens?: number | null
  cache_creation_tokens?: number | null
  total_tokens?: number | null
  error?: string | null
  error_code?: string | null
  error_message?: string | null
  final_state?: string | null
  session_id?: string | null
  [key: string]: unknown
}

export interface TeamPoolMonitorLogsResponse {
  items: TeamPoolMonitorLogItem[]
  total: number
}

export interface TeamPoolStickyBinding {
  id?: string
  platform?: TeamPoolPlatformId | string
  pool_id?: string
  scope_kind?: string
  scope?: string
  model_family?: string
  session_id?: string
  identity_id?: string
  machine_id?: string
  node_key?: string
  vm_id?: string
  slot_name?: string
  vm_name?: string
  hits?: number | null
  stood_in?: boolean
  expires_at?: string | null
  ttl_seconds?: number | null
  created_at?: string | null
  updated_at?: string | null
  [key: string]: unknown
}

export interface TeamPoolStickyBindingsResponse {
  items: TeamPoolStickyBinding[]
  total?: number
}

export interface TeamPoolDeleteStickyParams {
  platform: TeamPoolPlatformId | string
  scope_kind?: string
  model_family?: string
  session_id?: string
  identity_id?: string
  machine_id?: string
}

export interface TeamPoolExplainRequest {
  platform: 'anthropic' | 'openai' | TeamPoolPlatformId
  model: string
  session_id?: string
  machine_id?: string
}

export interface TeamPoolExplainCandidate {
  node_key?: string
  node_id?: string
  node_type?: string
  vm_id?: string
  slot_id?: string
  name?: string
  vm_name?: string
  tier?: number
  weight_tier?: number
  weight?: number
  sub_weight?: number
  score?: number | null
  eligible?: boolean
  selected?: boolean
  reason?: string
  exclude_reason?: string
  rejection_reason?: string
  health_state?: string
  quota_5h_percent?: number | null
  quota_7d_percent?: number | null
  [key: string]: unknown
}

export interface TeamPoolExplainResult {
  ok?: boolean
  platform?: TeamPoolPlatformId | string
  pool_id?: string
  origin_pool_id?: string
  resolved_pool_id?: string
  resolved_pool_name?: string
  fallback_chain?: Array<string | Record<string, unknown>>
  model?: string
  selected_node?: TeamPoolExplainCandidate | null
  selected_vm_id?: string | null
  selected_vm_name?: string | null
  selected?: TeamPoolExplainCandidate | null
  order?: TeamPoolExplainCandidate[]
  decision?: string
  reason?: string
  strategy?: string
  sticky_hit?: boolean
  affinity?: Record<string, unknown> | null
  session_gate?: Record<string, unknown> | null
  candidates?: TeamPoolExplainCandidate[]
  excluded?: TeamPoolExplainCandidate[]
  rejected?: TeamPoolExplainCandidate[]
  steps?: string[]
  error?: string | null
  [key: string]: unknown
}

export interface TeamPoolMonitorEvent {
  id?: string
  event: string
  data: unknown
  raw: string
  received_at: string
}

export interface TeamPoolSSEOptions {
  platform?: 'all' | TeamPoolPlatformId
  onOpen?: () => void
  onEvent: (event: TeamPoolMonitorEvent) => void
  onError?: (err: Error) => void
  onClose?: () => void
}

export interface TeamPoolSSEHandle {
  close: () => void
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

// ==================== Capabilities & Pool ====================

export async function getCapabilities(teamId: number): Promise<TeamPoolCapabilities> {
  const { data } = await apiClient.get<TeamPoolCapabilities>(
    `/teams/${teamId}/capabilities`,
    cfg(),
  )
  return data
}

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

export async function probeProxy(teamId: number, proxyId: string): Promise<TeamPoolProxyProbeResult> {
  const { data } = await apiClient.post<TeamPoolProxyProbeResult>(
    `/teams/${teamId}/proxies/${encodeURIComponent(proxyId)}/probe`,
    {},
    cfg(),
  )
  return data
}

export async function bindProxy(
  teamId: number,
  proxyId: string,
  vmId: string,
): Promise<TeamPoolProxyBindResult> {
  const { data } = await apiClient.post<TeamPoolProxyBindResult>(
    `/teams/${teamId}/proxies/${encodeURIComponent(proxyId)}/bind`,
    { vm_id: vmId },
    cfg(),
  )
  return data
}

export async function unbindProxy(
  teamId: number,
  proxyId: string,
  vmId?: string,
): Promise<TeamPoolProxyBindResult> {
  const payload = vmId ? { vm_id: vmId } : {}
  const { data } = await apiClient.post<TeamPoolProxyBindResult>(
    `/teams/${teamId}/proxies/${encodeURIComponent(proxyId)}/unbind`,
    payload,
    cfg(),
  )
  return data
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
  const payload: CreateTeamPoolSlotRequest = { ...req }
  // vm2api rejects `dataplane` on OpenAI/Codex slot creation.
  if (payload.platform === 'openai') {
    delete payload.dataplane
  }
  const { data } = await apiClient.post<TeamPoolSlot>(`/teams/${teamId}/slots`, payload, cfg())
  return data
}

export async function switchSlotKernel(
  teamId: number,
  vmId: string,
  dataplane: TeamPoolDataplane,
): Promise<TeamPoolKernelSwitchResult> {
  const { data } = await apiClient.post<TeamPoolKernelSwitchResult>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/kernel-switch`,
    { dataplane },
    cfg(),
  )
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

// ==================== Tier 1: Slot Scheduling, Recovery & Diagnostics ====================

export async function setSlotSchedulable(
  teamId: number,
  vmId: string,
  schedulable: boolean,
): Promise<TeamPoolSlotActionResult> {
  const { data } = await apiClient.post<TeamPoolSlotActionResult>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/schedulable`,
    { schedulable },
    cfg(),
  )
  return data
}

export async function recoverSlot(
  teamId: number,
  vmId: string,
  req: TeamPoolRecoverSlotRequest = { action: 'all' },
): Promise<TeamPoolRecoverResult> {
  const { data } = await apiClient.post<TeamPoolRecoverResult>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/recover`,
    req,
    cfg(),
  )
  return data
}

export async function refreshSlot(
  teamId: number,
  vmId: string,
): Promise<TeamPoolRefreshSlotResult> {
  const { data } = await apiClient.post<TeamPoolRefreshSlotResult>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/refresh`,
    {},
    cfg(),
  )
  return data
}

export async function diagnoseSlot(
  teamId: number,
  vmId: string,
): Promise<TeamPoolDiagnoseResult> {
  const { data } = await apiClient.post<TeamPoolDiagnoseResult>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/diagnose`,
    {},
    cfg(),
  )
  return data
}

export async function testChatSlot(
  teamId: number,
  vmId: string,
  req: TeamPoolTestChatRequest = {},
): Promise<TeamPoolTestChatResult> {
  const { data } = await apiClient.post<TeamPoolTestChatResult>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/test-chat`,
    req,
    { ...cfg(), timeout: 65000 },
  )
  return data
}

// ==================== Tier 1: Pool Config, Members & Sticky Reset ====================

export async function getPoolConfig(
  teamId: number,
  platform: TeamPoolPlatformId,
): Promise<TeamPoolConfigResponse> {
  const { data } = await apiClient.get<TeamPoolConfigResponse>(
    `/teams/${teamId}/pools/${encodeURIComponent(platform)}/config`,
    cfg(),
  )
  return data
}

export async function updatePoolConfig(
  teamId: number,
  platform: TeamPoolPlatformId,
  patch: TeamPoolConfigPatch,
): Promise<TeamPoolConfigResponse> {
  const { data } = await apiClient.patch<TeamPoolConfigResponse>(
    `/teams/${teamId}/pools/${encodeURIComponent(platform)}/config`,
    patch,
    cfg(),
  )
  return data
}

export async function updatePoolMembers(
  teamId: number,
  platform: TeamPoolPlatformId,
  members: TeamPoolMemberInput[],
): Promise<TeamPoolMembersUpdateResult> {
  const { data } = await apiClient.put<TeamPoolMembersUpdateResult>(
    `/teams/${teamId}/pools/${encodeURIComponent(platform)}/members`,
    { members },
    cfg(),
  )
  return data
}

export async function resetPoolSticky(
  teamId: number,
  platform: TeamPoolPlatformId,
): Promise<TeamPoolResetStickyResult> {
  const { data } = await apiClient.post<TeamPoolResetStickyResult>(
    `/teams/${teamId}/pools/${encodeURIComponent(platform)}/reset-sticky`,
    {},
    cfg(),
  )
  return data
}

// ==================== Tier 2: Realtime Monitor & Scheduler ====================

export async function getMonitorOverview(
  teamId: number,
  params?: { hours?: number; platform?: 'all' | TeamPoolPlatformId },
): Promise<TeamPoolMonitorOverview> {
  const { data } = await apiClient.get<TeamPoolMonitorOverview>(
    `/teams/${teamId}/monitor/overview`,
    { ...cfg(), params },
  )
  return data
}

export async function getMonitorLogs(
  teamId: number,
  params?: {
    platform?: 'all' | TeamPoolPlatformId
    vm_id?: string
    status?: string
    limit?: number
  },
): Promise<TeamPoolMonitorLogsResponse> {
  const query: Record<string, string | number> = {}
  if (params?.platform) query.platform = params.platform
  if (params?.vm_id) query.vm_id = params.vm_id
  if (params?.status) query.status = params.status
  if (params?.limit != null) query.limit = params.limit
  const { data } = await apiClient.get<unknown>(`/teams/${teamId}/monitor/logs`, {
    ...cfg(),
    params: query,
  })
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const obj = data as Record<string, unknown>
    const items = unwrapList<TeamPoolMonitorLogItem>(obj, ['items', 'logs', 'list'])
    const total = typeof obj.total === 'number' ? obj.total : items.length
    return { items, total }
  }
  const items = unwrapList<TeamPoolMonitorLogItem>(data, ['items', 'logs', 'list'])
  return { items, total: items.length }
}

export async function getMonitorSticky(
  teamId: number,
  params?: { platform?: 'all' | TeamPoolPlatformId },
): Promise<TeamPoolStickyBindingsResponse> {
  const { data } = await apiClient.get<unknown>(`/teams/${teamId}/monitor/sticky`, {
    ...cfg(),
    params,
  })
  if (data && typeof data === 'object' && !Array.isArray(data)) {
    const obj = data as Record<string, unknown>
    const items = unwrapList<TeamPoolStickyBinding>(obj, ['items', 'bindings', 'sticky', 'list'])
    const total = typeof obj.total === 'number' ? obj.total : items.length
    return { items, total }
  }
  const items = unwrapList<TeamPoolStickyBinding>(data, ['items', 'bindings', 'sticky', 'list'])
  return { items, total: items.length }
}

export async function deleteMonitorSticky(
  teamId: number,
  params: TeamPoolDeleteStickyParams,
): Promise<{ ok?: boolean; platform?: string; deleted?: number; result?: Record<string, unknown>; message?: string }> {
  const query: Record<string, string> = {}
  if (params.platform) query.platform = String(params.platform)
  if (params.scope_kind) query.scope_kind = params.scope_kind
  if (params.model_family) query.model_family = params.model_family
  if (params.session_id) query.session_id = params.session_id
  if (params.identity_id) query.identity_id = params.identity_id
  if (params.machine_id) query.machine_id = params.machine_id
  const { data } = await apiClient.delete<{ ok?: boolean; platform?: string; deleted?: number; result?: Record<string, unknown>; message?: string }>(
    `/teams/${teamId}/monitor/sticky`,
    { ...cfg(), params: query },
  )
  return data
}

export async function explainScheduler(
  teamId: number,
  req: TeamPoolExplainRequest,
): Promise<TeamPoolExplainResult> {
  const payload: Record<string, string> = {
    platform: req.platform,
    model: req.model,
  }
  if (req.session_id?.trim()) payload.session_id = req.session_id.trim()
  if (req.machine_id?.trim()) payload.machine_id = req.machine_id.trim()
  const { data } = await apiClient.post<TeamPoolExplainResult>(
    `/teams/${teamId}/monitor/explain`,
    payload,
    cfg(),
  )
  return data
}

export function streamMonitorEvents(
  teamId: number,
  options: TeamPoolSSEOptions,
): TeamPoolSSEHandle {
  const controller = new AbortController()
  let closed = false

  const base = getTeamPoolBaseURL().replace(/\/+$/, '')
  const qs = new URLSearchParams()
  qs.set('platform', options.platform || 'anthropic')
  const url = `${base}/teams/${teamId}/monitor/events?${qs.toString()}`
  const token = getAuthToken()

  const dispatchBlock = (block: string) => {
    const lines = block.split(/\r?\n/)
    let eventName = 'message'
    let eventId: string | undefined
    const dataLines: string[] = []
    for (const line of lines) {
      if (!line || line.startsWith(':')) continue
      const colonIdx = line.indexOf(':')
      const field = colonIdx >= 0 ? line.slice(0, colonIdx) : line
      const value = colonIdx >= 0 ? line.slice(colonIdx + 1).replace(/^ /, '') : ''
      if (field === 'event') eventName = value || 'message'
      else if (field === 'id') eventId = value
      else if (field === 'data') dataLines.push(value)
    }
    if (!dataLines.length) return
    const raw = dataLines.join('\n')
    let parsed: unknown = raw
    try {
      parsed = JSON.parse(raw)
    } catch {
      // keep raw string
    }
    options.onEvent({
      id: eventId,
      event: eventName,
      data: parsed,
      raw,
      received_at: new Date().toISOString(),
    })
  }

  void (async () => {
    try {
      const headers: Record<string, string> = {
        Accept: 'text/event-stream',
      }
      if (token) {
        headers.Authorization = `Bearer ${token}`
      }
      const response = await fetch(url, {
        method: 'GET',
        headers,
        credentials: 'include',
        signal: controller.signal,
      })
      if (!response.ok) {
        let detail = `HTTP ${response.status}`
        try {
          const text = await response.text()
          if (text) {
            try {
              const parsed = JSON.parse(text) as { message?: string; error?: string }
              detail = parsed.message || parsed.error || detail
            } catch {
              detail = text.slice(0, 200)
            }
          }
        } catch {
          // ignore body parse errors
        }
        throw new Error(`事件流连接失败（${detail}）`)
      }
      if (!response.body) {
        throw new Error('浏览器不支持流式响应读取')
      }
      options.onOpen?.()
      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (!closed) {
        const { done, value } = await reader.read()
        if (done) break
        buffer += decoder.decode(value, { stream: true })
        const parts = buffer.split(/\r?\n\r?\n/)
        buffer = parts.pop() ?? ''
        for (const part of parts) {
          if (part.trim()) dispatchBlock(part)
        }
      }
      if (!closed && buffer.trim()) {
        dispatchBlock(buffer)
      }
      if (!closed) {
        options.onClose?.()
      }
    } catch (err) {
      if (closed || controller.signal.aborted) return
      const errorObj = err instanceof Error ? err : new Error(String(err))
      options.onError?.(errorObj)
      options.onClose?.()
    }
  })()

  return {
    close: () => {
      if (closed) return
      closed = true
      controller.abort()
      options.onClose?.()
    },
  }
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
  options?: { session_id?: string; flavor?: string },
): Promise<TeamPoolOAuthExchangeResult> {
  const payload: Record<string, string> = { code }
  if (options?.session_id) payload.session_id = options.session_id
  if (options?.flavor) payload.flavor = options.flavor
  const { data } = await apiClient.post<TeamPoolOAuthExchangeResult>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/oauth/exchange-code`,
    payload,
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

export async function batchImportRT(
  teamId: number,
  payload: BatchImportRTRequest,
): Promise<BatchImportRTResult> {
  const { data } = await apiClient.post<BatchImportRTResult>(
    `/teams/${teamId}/slots/batch-import-rt`,
    payload,
    { ...cfg(), timeout: 180000 },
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

export async function switchSlotProxy(
  teamId: number,
  vmId: string,
  payload: SwitchSlotProxyRequest,
): Promise<SwitchSlotProxyResult> {
  const { data } = await apiClient.post<SwitchSlotProxyResult>(
    `/teams/${teamId}/slots/${encodeURIComponent(vmId)}/switch-proxy`,
    payload,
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

export function shellWsUrl(
  teamId: number,
  vmId: string,
  options?: { login?: boolean; cols?: number; rows?: number },
): string {
  return buildWsURL(`/teams/${teamId}/slots/${encodeURIComponent(vmId)}/shell`, {
    login: options?.login === false ? '0' : '1',
    cols: options?.cols ?? 120,
    rows: options?.rows ?? 32,
  })
}

export const teamPoolAPI = {
  getCapabilities,
  getPool,
  listProxies,
  importProxies,
  deleteProxy,
  probeProxy,
  bindProxy,
  unbindProxy,
  listSlots,
  getSlot,
  createSlot,
  switchSlotKernel,
  switchSlotProxy,
  startSlot,
  stopSlot,
  probeSlot,
  deleteSlot,
  setSlotSchedulable,
  recoverSlot,
  refreshSlot,
  diagnoseSlot,
  testChatSlot,
  getPoolConfig,
  updatePoolConfig,
  updatePoolMembers,
  resetPoolSticky,
  getMonitorOverview,
  getMonitorLogs,
  getMonitorSticky,
  deleteMonitorSticky,
  explainScheduler,
  streamMonitorEvents,
  getDesktop,
  setDesktop,
  generateOAuthURL,
  exchangeOAuthCode,
  importCredential,
  batchImportRT,
  getBootstrap,
  triggerBootstrap,
  desktopWsUrl,
  shellWsUrl,
}

export default teamPoolAPI
