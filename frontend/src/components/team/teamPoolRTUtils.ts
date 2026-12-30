import type { TeamPoolPlatformId, TeamPoolSlot } from '@/api/teamPool'
import { isSlotPendingOnboarding } from './teamPoolOnboardingUtils'

const CLAUDE_BARE_RT_UNSUPPORTED_MSG =
  'vm2api 暂不支持 Claude 纯 RT 单独导入，请提供含 access_token + refresh_token 的 JSON，或使用 sessionKey / Setup Token'

export interface BatchRTPreviewItem {
  index: number
  label: string
  email?: string
  source: string
  status: 'ready' | 'duplicate' | 'invalid'
  reason?: string
}

export interface BatchRTPreviewSummary {
  total: number
  validCount: number
  duplicateCount: number
  invalidCount: number
  items: BatchRTPreviewItem[]
}

export interface SingleCredentialDetection {
  kind:
    | 'setup_token'
    | 'session_key'
    | 'console_api_key'
    | 'auth_json'
    | 'api_key'
    | 'refresh_token'
    | 'cookie'
  label: string
  warning?: string
}

export interface BatchRTFileLike {
  name: string
  text: string
}

function isKnownTokenPrefix(s: string): boolean {
  const ls = s.trim().toLowerCase()
  return (
    ls.startsWith('rt_') ||
    ls.startsWith('rt-') ||
    ls.startsWith('sk-ant-ort') ||
    ls.startsWith('sk-ant-oat') ||
    ls.startsWith('sk-ant-sid') ||
    ls.startsWith('sk-ant-api') ||
    ls.startsWith('1//') ||
    ls.startsWith('eyj')
  )
}

export function parseDelimitedTokenLine(line: string): { email: string; token: string } {
  const trimmed = line.trim()
  if (!trimmed || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return { email: '', token: trimmed }
  }

  let parts: string[] = []
  if (trimmed.includes('----')) parts = trimmed.split('----')
  else if (trimmed.includes('|')) parts = trimmed.split('|')
  else if (trimmed.includes('\t')) parts = trimmed.split('\t')
  else if (trimmed.includes(',')) parts = trimmed.split(',')
  else if (trimmed.includes(':') && !trimmed.includes('://')) {
    const idx = trimmed.indexOf(':')
    const left = trimmed.slice(0, idx).trim()
    const right = trimmed.slice(idx + 1).trim()
    if (left.includes('@') && !/\s/.test(left) && right) {
      parts = [left, right]
    }
  }

  if (parts.length < 2) {
    return { email: '', token: trimmed }
  }

  const clean = parts.map((p) => p.trim()).filter(Boolean)
  if (clean.length === 0) return { email: '', token: '' }
  if (clean.length === 1) return { email: '', token: clean[0] }

  const email = clean.find((p) => p.includes('@') && !/\s/.test(p) && !isKnownTokenPrefix(p)) || ''
  const known = clean.find((p) => isKnownTokenPrefix(p))
  if (known) return { email, token: known }

  let best = ''
  for (const p of clean) {
    if (p === email) continue
    if (p.length >= best.length) best = p
  }
  return { email, token: best || clean[clean.length - 1] }
}

function isLikelyOpenAIAPIKey(val: string): boolean {
  const ls = val.trim().toLowerCase()
  return ls.startsWith('sk-') && !ls.startsWith('sk-ant-')
}

function isClaudePrefix(val: string): boolean {
  return val.trim().toLowerCase().startsWith('sk-ant-')
}

function isGeminiRT(val: string): boolean {
  return val.trim().startsWith('1//')
}

function isCodexRTPrefix(val: string): boolean {
  const ls = val.trim().toLowerCase()
  return ls.startsWith('rt_') || ls.startsWith('rt-')
}

function maskLabel(email: string, token: string, fallback: string): string {
  if (email.trim()) return email.trim()
  const t = token.trim()
  if (t.length > 16) return `${t.slice(0, 8)}…${t.slice(-4)}`
  return t || fallback
}

function pickStr(obj: Record<string, unknown>, keys: string[]): string {
  for (const k of keys) {
    const v = obj[k]
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return ''
}

function extractObjFields(obj: Record<string, unknown>) {
  let rt = ''
  let at = ''
  let email = ''
  let apiKey = ''
  let sessionKey = ''

  const visit = (m: unknown) => {
    if (!m || typeof m !== 'object' || Array.isArray(m)) return
    const rec = m as Record<string, unknown>
    if (!rt) rt = pickStr(rec, ['refresh_token', 'refreshToken'])
    if (!at) at = pickStr(rec, ['access_token', 'accessToken', 'setup_token'])
    if (!email) email = pickStr(rec, ['email', 'email_address', 'preferred_username', 'user_email', 'account_email'])
    if (!apiKey) apiKey = pickStr(rec, ['api_key', 'apiKey', 'OPENAI_API_KEY', 'openai_api_key'])
    if (!sessionKey) sessionKey = pickStr(rec, ['sessionKey', 'session_key', 'cookie'])
  }

  visit(obj)
  for (const key of ['tokens', 'credentials', 'claudeAiOauth', 'oauth', 'token', 'oauth_account', 'account', 'sub2api']) {
    const nested = obj[key]
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      visit(nested)
      const subCreds = (nested as Record<string, unknown>).credentials
      if (subCreds && typeof subCreds === 'object' && !Array.isArray(subCreds)) {
        visit(subCreds)
      }
    }
  }
  return { rt, at, email, apiKey, sessionKey }
}

function previewObject(
  platform: TeamPoolPlatformId,
  obj: Record<string, unknown>,
  source: string,
  index: number,
  seen: Set<string>,
): BatchRTPreviewItem {
  const { rt, at, email, apiKey, sessionKey } = extractObjFields(obj)
  const fallback = `${source} #${index + 1}`

  if (platform === 'openai') {
    if (sessionKey || isClaudePrefix(rt) || isClaudePrefix(at) || isClaudePrefix(apiKey)) {
      return { index, label: maskLabel(email, rt || at || apiKey, fallback), email, source, status: 'invalid', reason: '不能将 Claude 凭证导入 Codex 槽位' }
    }
    if (isGeminiRT(rt)) {
      return { index, label: maskLabel(email, rt, fallback), email, source, status: 'invalid', reason: '不能将 Gemini RT 导入 Codex 槽位' }
    }
    if (!rt && !at) {
      return {
        index,
        label: maskLabel(email, apiKey, fallback),
        email,
        source,
        status: 'invalid',
        reason: isLikelyOpenAIAPIKey(apiKey)
          ? 'Codex 槽位仅支持 ChatGPT/Codex OAuth RT 或 auth.json，不支持普通 OpenAI API Key'
          : '缺少 refresh_token 或 access_token',
      }
    }
    const dedup = `openai:${rt || at}`
    const dup = seen.has(dedup)
    seen.add(dedup)
    return { index, label: maskLabel(email, rt || at, fallback), email, source, status: dup ? 'duplicate' : 'ready', reason: dup ? '批次内重复' : undefined }
  }

  if (platform === 'gemini') {
    if (isCodexRTPrefix(rt) || isClaudePrefix(rt) || sessionKey) {
      return { index, label: maskLabel(email, rt || sessionKey, fallback), email, source, status: 'invalid', reason: '该凭证不属于 Gemini Refresh Token' }
    }
    if (!rt) {
      return { index, label: maskLabel(email, at, fallback), email, source, status: 'invalid', reason: '缺少 Gemini refresh_token (1//...)' }
    }
    const dedup = `gemini:${rt}`
    const dup = seen.has(dedup)
    seen.add(dedup)
    return { index, label: maskLabel(email, rt, fallback), email, source, status: dup ? 'duplicate' : 'ready', reason: dup ? '批次内重复' : undefined }
  }

  // anthropic
  if (isCodexRTPrefix(rt)) {
    return { index, label: maskLabel(email, rt, fallback), email, source, status: 'invalid', reason: '不能将 Codex RT 导入 Claude 槽位' }
  }
  if (isGeminiRT(rt)) {
    return { index, label: maskLabel(email, rt, fallback), email, source, status: 'invalid', reason: '不能将 Gemini RT 导入 Claude 槽位' }
  }
  if (rt && !at && !sessionKey) {
    return { index, label: maskLabel(email, rt, fallback), email, source, status: 'invalid', reason: CLAUDE_BARE_RT_UNSUPPORTED_MSG }
  }
  const keyToken = sessionKey || at || (apiKey.toLowerCase().startsWith('sk-ant-api') ? apiKey : '')
  if (!keyToken) {
    return { index, label: maskLabel(email, apiKey, fallback), email, source, status: 'invalid', reason: '缺少 access_token（+ refresh_token）、sessionKey 或 api_key' }
  }
  const dedup = `anthropic:${rt || keyToken}`
  const dup = seen.has(dedup)
  seen.add(dedup)
  return { index, label: maskLabel(email, rt || keyToken, fallback), email, source, status: dup ? 'duplicate' : 'ready', reason: dup ? '批次内重复' : undefined }
}

function previewLine(
  platform: TeamPoolPlatformId,
  line: string,
  source: string,
  index: number,
  seen: Set<string>,
): BatchRTPreviewItem {
  const trimmed = line.trim()
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return previewObject(platform, parsed as Record<string, unknown>, source, index, seen)
      }
    } catch {
      return { index, label: maskLabel('', trimmed, `${source} #${index + 1}`), source, status: 'invalid', reason: 'JSON 格式错误' }
    }
  }

  const { email, token } = parseDelimitedTokenLine(trimmed)
  const label = maskLabel(email, token, `${source} #${index + 1}`)
  if (!token) return { index, label, email, source, status: 'invalid', reason: '未识别到有效 Token' }

  if (platform === 'openai') {
    if (isClaudePrefix(token)) return { index, label, email, source, status: 'invalid', reason: '不能将 Claude 凭证导入 Codex 槽位' }
    if (isGeminiRT(token)) return { index, label, email, source, status: 'invalid', reason: '不能将 Gemini RT 导入 Codex 槽位' }
    if (isLikelyOpenAIAPIKey(token)) {
      return { index, label, email, source, status: 'invalid', reason: 'Codex 槽位仅支持 ChatGPT/Codex OAuth RT 或 auth.json，不支持普通 OpenAI API Key' }
    }
  } else if (platform === 'gemini') {
    if (isCodexRTPrefix(token) || isClaudePrefix(token)) {
      return { index, label, email, source, status: 'invalid', reason: '该凭证不属于 Gemini Refresh Token' }
    }
    if (!isGeminiRT(token)) {
      return { index, label, email, source, status: 'invalid', reason: 'Gemini Refresh Token 须以 1// 开头' }
    }
  } else {
    if (isCodexRTPrefix(token)) return { index, label, email, source, status: 'invalid', reason: '不能将 Codex RT 导入 Claude 槽位' }
    if (isGeminiRT(token)) return { index, label, email, source, status: 'invalid', reason: '不能将 Gemini RT 导入 Claude 槽位' }
    if (isLikelyOpenAIAPIKey(token)) return { index, label, email, source, status: 'invalid', reason: '不能将 OpenAI API Key 导入 Claude 槽位' }
    const lt = token.toLowerCase()
    if (!lt.startsWith('sk-ant-sid') && !lt.startsWith('sk-ant-oat') && !lt.startsWith('sk-ant-api')) {
      return { index, label, email, source, status: 'invalid', reason: CLAUDE_BARE_RT_UNSUPPORTED_MSG }
    }
  }

  const dedup = `${platform}:${token}`
  const dup = seen.has(dedup)
  seen.add(dedup)
  return { index, label, email, source, status: dup ? 'duplicate' : 'ready', reason: dup ? '批次内重复' : undefined }
}

function appendPreviewSource(
  platform: TeamPoolPlatformId,
  rawText: string,
  source: string,
  items: BatchRTPreviewItem[],
  seen: Set<string>,
): void {
  const trimmed = rawText.replace(/^\uFEFF/, '').trim()
  if (!trimmed) return

  if (trimmed.startsWith('[')) {
    try {
      const arr = JSON.parse(trimmed) as unknown
      if (Array.isArray(arr)) {
        for (const el of arr) {
          if (el && typeof el === 'object' && !Array.isArray(el)) {
            items.push(previewObject(platform, el as Record<string, unknown>, source, items.length, seen))
          } else if (typeof el === 'string') {
            items.push(previewLine(platform, el, source, items.length, seen))
          } else {
            items.push({ index: items.length, label: `${source} #${items.length + 1}`, source, status: 'invalid', reason: '数组元素格式无效' })
          }
        }
        return
      }
    } catch {
      // fall through to line-by-line
    }
  }

  if (trimmed.startsWith('{')) {
    try {
      const obj = JSON.parse(trimmed) as unknown
      if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
        const rec = obj as Record<string, unknown>
        for (const listKey of ['accounts', 'items', 'credentials']) {
          const list = rec[listKey]
          if (Array.isArray(list)) {
            for (const el of list) {
              if (el && typeof el === 'object' && !Array.isArray(el)) {
                items.push(previewObject(platform, el as Record<string, unknown>, source, items.length, seen))
              } else {
                items.push({ index: items.length, label: `${source} #${items.length + 1}`, source, status: 'invalid', reason: `${listKey} 数组项必须是对象` })
              }
            }
            return
          }
        }
        items.push(previewObject(platform, rec, source, items.length, seen))
        return
      }
    } catch {
      // fall through to line-by-line
    }
  }

  for (const rawLine of trimmed.split(/\r?\n/)) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#') || line.startsWith('//')) continue
    items.push(previewLine(platform, line, source, items.length, seen))
  }
}

export function previewBatchRTInput(
  platform: TeamPoolPlatformId,
  text: string,
  files: BatchRTFileLike[] = [],
): BatchRTPreviewSummary {
  const items: BatchRTPreviewItem[] = []
  const seen = new Set<string>()
  for (const f of files) {
    appendPreviewSource(platform, f.text, f.name || '上传文件', items, seen)
  }
  if (text.trim()) {
    appendPreviewSource(platform, text, '粘贴内容', items, seen)
  }
  let validCount = 0
  let duplicateCount = 0
  let invalidCount = 0
  for (const item of items) {
    if (item.status === 'ready') validCount++
    else if (item.status === 'duplicate') duplicateCount++
    else invalidCount++
  }
  return { total: items.length, validCount, duplicateCount, invalidCount, items }
}

export function detectSingleCredentialKind(
  platform: TeamPoolPlatformId,
  raw: string,
): SingleCredentialDetection | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed) as unknown
      if (platform === 'openai') {
        const target = Array.isArray(parsed)
          ? (parsed[0] as Record<string, unknown>)
          : ((parsed as Record<string, unknown>)?.accounts as Record<string, unknown>[])?.[0] || (parsed as Record<string, unknown>)
        const fields = target ? extractObjFields(target) : { rt: '', at: '', apiKey: '', sessionKey: '' }
        if (!fields.rt && !fields.at && isLikelyOpenAIAPIKey(fields.apiKey)) {
          return {
            kind: 'auth_json',
            label: '仅含 OPENAI_API_KEY（不支持）',
            warning: 'Codex 槽位仅支持 ChatGPT/Codex OAuth RT 或 auth.json，不支持普通 OpenAI API Key。',
          }
        }
        return { kind: 'auth_json', label: 'Codex auth.json / 账号 JSON' }
      }
      if (platform === 'gemini') {
        return { kind: 'auth_json', label: 'Gemini 账号 JSON' }
      }
      const target = Array.isArray(parsed)
        ? (parsed[0] as Record<string, unknown>)
        : ((parsed as Record<string, unknown>)?.accounts as Record<string, unknown>[])?.[0] || (parsed as Record<string, unknown>)
      const fields = target ? extractObjFields(target) : { rt: '', at: '', apiKey: '', sessionKey: '' }
      if (fields.rt && !fields.at && !fields.sessionKey) {
        return {
          kind: 'auth_json',
          label: 'Claude 纯 Refresh Token（需配合 access_token）',
          warning: CLAUDE_BARE_RT_UNSUPPORTED_MSG,
        }
      }
      return { kind: 'auth_json', label: 'Claude OAuth / sub2api JSON' }
    } catch {
      return { kind: 'auth_json', label: 'JSON 格式有误', warning: '无法解析 JSON 内容，请检查括号与引号。' }
    }
  }

  const { token } = parseDelimitedTokenLine(trimmed)
  const lt = token.toLowerCase()

  if (platform === 'openai') {
    if (isClaudePrefix(token)) {
      return { kind: 'refresh_token', label: 'Claude 凭证（平台不匹配）', warning: '不能将 Claude 凭证导入 Codex 槽位。' }
    }
    if (isGeminiRT(token)) {
      return { kind: 'refresh_token', label: 'Gemini Refresh Token（平台不匹配）', warning: '不能将 Gemini RT 导入 Codex 槽位。' }
    }
    if (isLikelyOpenAIAPIKey(token)) {
      return {
        kind: 'api_key',
        label: 'OpenAI API Key（不支持）',
        warning: 'Codex 槽位仅支持 ChatGPT/Codex OAuth RT 或 auth.json，不支持普通 OpenAI API Key。',
      }
    }
    return { kind: 'refresh_token', label: 'Codex Refresh Token (RT)' }
  }

  if (platform === 'gemini') {
    if (!isGeminiRT(token)) {
      return { kind: 'refresh_token', label: '格式提示', warning: 'Gemini Refresh Token 须以 1// 开头，或粘贴包含 refresh_token 的 JSON。' }
    }
    return { kind: 'refresh_token', label: 'Google Refresh Token (1//...)' }
  }

  // anthropic
  if (isCodexRTPrefix(token)) {
    return { kind: 'refresh_token', label: 'Codex RT（平台不匹配）', warning: '不能将 Codex RT 导入 Claude 槽位。' }
  }
  if (isGeminiRT(token)) {
    return { kind: 'refresh_token', label: 'Gemini RT（平台不匹配）', warning: '不能将 Gemini RT 导入 Claude 槽位。' }
  }
  if (lt.startsWith('sk-ant-ort')) {
    return {
      kind: 'refresh_token',
      label: 'Claude 纯 Refresh Token（需配合 access_token）',
      warning: CLAUDE_BARE_RT_UNSUPPORTED_MSG,
    }
  }
  if (lt.startsWith('sk-ant-oat')) return { kind: 'setup_token', label: 'Setup Token (sk-ant-oat...)' }
  if (lt.startsWith('sk-ant-sid')) return { kind: 'session_key', label: 'Session Cookie (sk-ant-sid...)' }
  if (lt.startsWith('sk-ant-api')) return { kind: 'console_api_key', label: 'Console API Key (sk-ant-api...)' }
  return { kind: 'cookie', label: '自定义 Cookie / Token' }
}

export function countPendingSlotsByPlatform(
  slots: TeamPoolSlot[],
  platform: TeamPoolPlatformId,
): number {
  return slots.filter((s) => {
    const raw = String(s.platform || '').toLowerCase()
    const p: TeamPoolPlatformId =
      raw === 'openai' || raw === 'codex'
        ? 'openai'
        : raw === 'gemini' || raw === 'google'
          ? 'gemini'
          : 'anthropic'
    return p === platform && isSlotPendingOnboarding(s)
  }).length
}
