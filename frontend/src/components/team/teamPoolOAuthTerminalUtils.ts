/**
 * Utilities for extracting OAuth authorize URLs, parsing pasted callback URLs/codes,
 * framing vm2api WsTerminal JSON messages, and sanitizing terminal ANSI output.
 * Parity with vm2api login-terminal-Y2vu2q-4.js.
 */

export type OAuthTerminalProvider = 'gemini' | 'claude'

export type TerminalControlMessage =
  | { t: 'pong' }
  | { t: 'error'; message: string }
  | { t: 'exit'; code: number | null }
  | { t: 'login'; environment?: Record<string, unknown> }

const OSC8_REGEX = /\x1b\]8;[^;\x07\x1b]*;([^\x07\x1b]+)(?:\x07|\x1b\\)/g
const OSC52_REGEX = /\x1b\]52;[^;\x07\x1b]*;([A-Za-z0-9+/=]+)(?:\x07|\x1b\\)/g
const CSI_REGEX = /\x1b\[[0-?]*[ -/]*[@-~]/g
const OSC_REGEX = /\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g
const ESC_SEQ_REGEX = /\x1b[@-Z\\-_]/g

const GOOGLE_AUTH_URL_REGEX =
  /https:\/\/accounts\.google\.com\/o\/oauth2\/auth\?[^\s\p{Cc}<>"']+/gu
const CLAUDE_AUTH_URL_REGEX =
  /https:\/\/(?:claude\.com\/cai|claude\.ai|platform\.claude\.com)\/oauth\/authorize\?[^\s\p{Cc}<>"']+/gu

const VALID_CODE_VALUE_REGEX = /^[A-Za-z0-9._~+/%=-]+$/
const CLAUDE_BARE_STATE_TOKEN_REGEX = /^[A-Za-z0-9_-]{44,}$/

const PENDING_BUFFER_MAX = 8192

export const TERMINAL_PING_FRAME = JSON.stringify({ t: 'ping' })

function decodeBase64Safe(encoded: string): string {
  try {
    if (typeof atob === 'function') {
      const binary = atob(encoded)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i)
      }
      return new TextDecoder().decode(bytes)
    }
    if (typeof globalThis !== 'undefined' && 'Buffer' in globalThis) {
      const bufCtor = (globalThis as unknown as { Buffer?: { from: (s: string, enc: string) => { toString: (enc: string) => string } } }).Buffer
      if (bufCtor) {
        return bufCtor.from(encoded, 'base64').toString('utf8')
      }
    }
  } catch {
    return ''
  }
  return ''
}

export function isValidOAuthAuthorizeUrl(
  rawUrl: string,
  provider: OAuthTerminalProvider = 'gemini',
): boolean {
  const trimmed = String(rawUrl || '').trim()
  if (!trimmed) return false
  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    return false
  }
  if (parsed.username || parsed.password) return false

  if (provider === 'claude') {
    const validOriginPath =
      (parsed.origin === 'https://claude.com' && parsed.pathname === '/cai/oauth/authorize') ||
      ((parsed.origin === 'https://claude.ai' || parsed.origin === 'https://platform.claude.com') &&
        parsed.pathname === '/oauth/authorize')
    if (!validOriginPath) return false
    const state = parsed.searchParams.get('state')?.trim() || ''
    if (state) return true
    const rawQuery = parsed.search.startsWith('?') ? parsed.search.slice(1) : parsed.search
    const firstToken = rawQuery.split('&')[0] || ''
    return !firstToken.includes('=') && CLAUDE_BARE_STATE_TOKEN_REGEX.test(firstToken)
  }

  // Gemini (Google OAuth)
  if (parsed.origin !== 'https://accounts.google.com') return false
  if (parsed.pathname !== '/o/oauth2/auth') return false
  if (parsed.hash) return false
  if (parsed.searchParams.get('redirect_uri') !== 'https://antigravity.google/oauth-callback') {
    return false
  }
  if (parsed.searchParams.get('response_type') !== 'code') return false
  const state = parsed.searchParams.get('state')?.trim() || ''
  const challenge = parsed.searchParams.get('code_challenge')?.trim() || ''
  return Boolean(state && challenge)
}

export function extractOAuthAuthorizeUrl(
  buffer: string,
  allowAtEnd = true,
  provider: OAuthTerminalProvider = 'gemini',
): string {
  if (!buffer) return ''

  // Rejoin wrapped query lines such as "...&\n  state=..."
  const normalized = buffer.replace(/&\r?\n[ \t]*(?=[\w-]+=)/g, '&')

  // 1. Check OSC 8 hyperlinks
  for (const match of normalized.matchAll(OSC8_REGEX)) {
    const candidate = (match[1] || '').trim()
    if (candidate && isValidOAuthAuthorizeUrl(candidate, provider)) {
      return candidate
    }
  }

  // 2. Check OSC 52 base64 clipboard payloads
  for (const match of normalized.matchAll(OSC52_REGEX)) {
    const decoded = decodeBase64Safe(match[1] || '')
    if (!decoded) continue
    const found = extractOAuthAuthorizeUrl(decoded, true, provider)
    if (found) return found
  }

  // 3. Strip CSI ANSI escapes and match authorize URLs
  const stripped = normalized.replace(CSI_REGEX, '')
  const regex = new RegExp(
    provider === 'claude' ? CLAUDE_AUTH_URL_REGEX.source : GOOGLE_AUTH_URL_REGEX.source,
    'gu',
  )
  for (const match of stripped.matchAll(regex)) {
    const raw = match[0]
    const start = match.index ?? 0
    if (!allowAtEnd && start + raw.length >= stripped.length) {
      continue
    }
    const candidate = raw.replace(/[)\]}>.,]+$/, '')
    if (isValidOAuthAuthorizeUrl(candidate, provider)) {
      return candidate
    }
  }

  return ''
}

export function feedOAuthUrlStream(
  pending: string,
  chunk: string,
  provider: OAuthTerminalProvider = 'gemini',
): { url: string; pending: string } {
  const combined = `${pending}${chunk}`
  const url = extractOAuthAuthorizeUrl(combined, false, provider)
  return {
    url,
    pending: combined.length > PENDING_BUFFER_MAX ? combined.slice(-PENDING_BUFFER_MAX) : combined,
  }
}

function extractValidSingleParam(params: URLSearchParams, name: string): string {
  const values = params.getAll(name)
  if (values.length !== 1) return ''
  const value = values[0].trim()
  if (value.length < 1 || value.length > 2048 || !VALID_CODE_VALUE_REGEX.test(value)) {
    return ''
  }
  return value
}

export function parseOAuthCallbackInput(
  rawInput: string,
  provider: OAuthTerminalProvider = 'gemini',
): string {
  const trimmed = String(rawInput || '').trim()
  if (!trimmed) return ''
  if (/[\s\p{Cc}]/u.test(trimmed)) return ''

  if (provider === 'claude') {
    if (/^https?:\/\//i.test(trimmed)) {
      let parsed: URL
      try {
        parsed = new URL(trimmed)
      } catch {
        return ''
      }
      if (parsed.username || parsed.password || parsed.hash) return ''
      const validHost =
        (parsed.origin === 'https://platform.claude.com' ||
          parsed.origin === 'https://console.anthropic.com') &&
        parsed.pathname === '/oauth/code/callback'
      if (!validHost) return ''
      if (parsed.searchParams.has('error')) return ''
      const code = extractValidSingleParam(parsed.searchParams, 'code')
      const state = extractValidSingleParam(parsed.searchParams, 'state')
      return code && state ? `${code}#${state}` : ''
    }

    if (trimmed.includes('#')) {
      const parts = trimmed.split('#')
      if (parts.length !== 2) return ''
      const [code, state] = parts
      if (
        code.length < 1 ||
        code.length > 2048 ||
        state.length < 1 ||
        state.length > 2048 ||
        !VALID_CODE_VALUE_REGEX.test(code) ||
        !VALID_CODE_VALUE_REGEX.test(state)
      ) {
        return ''
      }
      return `${code}#${state}`
    }

    return ''
  }

  // Gemini (Google OAuth)
  if (/^https?:\/\//i.test(trimmed)) {
    let parsed: URL
    try {
      parsed = new URL(trimmed)
    } catch {
      return ''
    }
    if (parsed.username || parsed.password) return ''
    if (parsed.searchParams.has('error')) return ''
    return extractValidSingleParam(parsed.searchParams, 'code')
  }

  if (trimmed.includes('code=')) {
    const qIndex = trimmed.indexOf('?')
    const queryStr = (qIndex >= 0 ? trimmed.slice(qIndex + 1) : trimmed).replace(/#.*$/, '')
    const params = new URLSearchParams(queryStr)
    if (params.has('error')) return ''
    return extractValidSingleParam(params, 'code')
  }

  if (trimmed.length >= 4 && trimmed.length <= 2048 && VALID_CODE_VALUE_REGEX.test(trimmed)) {
    return trimmed
  }

  return ''
}

export function buildTerminalInputFrame(data: string, user = true): string {
  return JSON.stringify(user ? { t: 'd', d: data, user: true } : { t: 'd', d: data })
}

export function buildOAuthCodeSubmitFrame(code: string): string {
  const clean = String(code || '').replace(/[\r\n]+$/, '')
  return buildTerminalInputFrame(`${clean}\r`, true)
}

export function buildTerminalResizeFrame(cols: number, rows: number): string {
  return JSON.stringify({ t: 'r', c: cols, r: rows })
}

export function parseTerminalControlMessage(rawText: string): TerminalControlMessage | null {
  if (!rawText || typeof rawText !== 'string') return null
  let parsed: unknown
  try {
    parsed = JSON.parse(rawText)
  } catch {
    return null
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null
  const msg = parsed as Record<string, unknown>
  switch (msg.t) {
    case 'pong':
      return { t: 'pong' }
    case 'error':
      return {
        t: 'error',
        message: typeof msg.message === 'string' && msg.message.trim()
          ? msg.message
          : typeof msg.error === 'string' && msg.error.trim()
            ? msg.error
            : '终端返回错误',
      }
    case 'exit':
      return {
        t: 'exit',
        code: typeof msg.code === 'number' && Number.isFinite(msg.code) ? msg.code : null,
      }
    case 'login':
      return {
        t: 'login',
        environment:
          msg.environment && typeof msg.environment === 'object' && !Array.isArray(msg.environment)
            ? (msg.environment as Record<string, unknown>)
            : undefined,
      }
    default:
      return null
  }
}

function applyCarriageReturns(line: string): string {
  if (!line.includes('\r')) return line
  const segments = line.split('\r')
  let current = ''
  for (const seg of segments) {
    if (seg.length === 0) continue
    if (seg.length >= current.length) {
      current = seg
    } else {
      current = seg + current.slice(seg.length)
    }
  }
  return current
}

export function stripTerminalAnsi(raw: string): string {
  if (!raw) return ''
  const withoutEscapes = raw
    .replace(OSC_REGEX, '')
    .replace(CSI_REGEX, '')
    .replace(ESC_SEQ_REGEX, '')
    .replace(/\x1b/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '')

  return withoutEscapes
    .split('\n')
    .map(applyCarriageReturns)
    .join('\n')
}
