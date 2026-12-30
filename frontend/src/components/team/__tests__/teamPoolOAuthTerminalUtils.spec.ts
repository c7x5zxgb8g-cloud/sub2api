import { describe, expect, it } from 'vitest'
import {
  TERMINAL_PING_FRAME,
  buildOAuthCodeSubmitFrame,
  buildTerminalInputFrame,
  buildTerminalResizeFrame,
  extractOAuthAuthorizeUrl,
  feedOAuthUrlStream,
  isValidOAuthAuthorizeUrl,
  parseOAuthCallbackInput,
  parseTerminalControlMessage,
  stripTerminalAnsi,
} from '../teamPoolOAuthTerminalUtils'

const GOOGLE_URL =
  'https://accounts.google.com/o/oauth2/auth?client_id=12345.apps.googleusercontent.com&redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback&response_type=code&scope=openid%20email&state=state_abc123&code_challenge=challenge_xyz789&code_challenge_method=S256'

const CLAUDE_URL =
  'https://claude.ai/oauth/authorize?code=true&client_id=abc&response_type=code&redirect_uri=https%3A%2F%2Fplatform.claude.com%2Foauth%2Fcode%2Fcallback&state=st_123456'

describe('teamPoolOAuthTerminalUtils', () => {
  describe('extractOAuthAuthorizeUrl & isValidOAuthAuthorizeUrl', () => {
    it('extracts plain Google OAuth URL', () => {
      const out = `Open this URL in your browser:\n${GOOGLE_URL}\nPaste the code below:`
      expect(extractOAuthAuthorizeUrl(out, true, 'gemini')).toBe(GOOGLE_URL)
    })

    it('extracts line-wrapped Google OAuth URL', () => {
      const wrapped =
        'https://accounts.google.com/o/oauth2/auth?client_id=12345.apps.googleusercontent.com&\n  redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback&\r\n\tresponse_type=code&state=state_abc123&code_challenge=challenge_xyz789\n'
      const extracted = extractOAuthAuthorizeUrl(wrapped, true, 'gemini')
      expect(extracted).toContain('accounts.google.com/o/oauth2/auth?')
      expect(extracted).toContain('state=state_abc123')
      expect(extracted).toContain('code_challenge=challenge_xyz789')
    })

    it('extracts ANSI-colored Google OAuth URL and trims trailing punctuation', () => {
      const colored = `Visit (\x1b[32m${GOOGLE_URL}\x1b[0m).`
      expect(extractOAuthAuthorizeUrl(colored, true, 'gemini')).toBe(GOOGLE_URL)
    })

    it('extracts OSC 8 hyperlink', () => {
      const osc8 = `Click \x1b]8;;${GOOGLE_URL}\x07here\x1b]8;;\x07`
      expect(extractOAuthAuthorizeUrl(osc8, true, 'gemini')).toBe(GOOGLE_URL)
    })

    it('extracts OSC 52 base64 clipboard payload', () => {
      const b64 = Buffer.from(GOOGLE_URL, 'utf8').toString('base64')
      const osc52 = `\x1b]52;c;${b64}\x07`
      expect(extractOAuthAuthorizeUrl(osc52, true, 'gemini')).toBe(GOOGLE_URL)
    })

    it('waits for split chunks before emitting URL when allowAtEnd is false', () => {
      const mid = Math.floor(GOOGLE_URL.length / 2)
      const part1 = GOOGLE_URL.slice(0, mid)
      const part2 = GOOGLE_URL.slice(mid)

      const step1 = feedOAuthUrlStream('', part1, 'gemini')
      expect(step1.url).toBe('')

      // Even once full URL arrives without trailing whitespace, allowAtEnd=false waits
      const step2 = feedOAuthUrlStream(step1.pending, part2, 'gemini')
      expect(step2.url).toBe('')

      // Flushing with allowAtEnd=true succeeds
      expect(extractOAuthAuthorizeUrl(step2.pending, true, 'gemini')).toBe(GOOGLE_URL)

      // Or once a newline arrives, feedOAuthUrlStream emits immediately
      const step3 = feedOAuthUrlStream(step2.pending, '\n', 'gemini')
      expect(step3.url).toBe(GOOGLE_URL)
    })

    it('rejects invalid / wrong-origin / missing-code_challenge URLs', () => {
      expect(isValidOAuthAuthorizeUrl('https://evil.example/o/oauth2/auth?redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback&response_type=code&state=s&code_challenge=c', 'gemini')).toBe(false)
      expect(isValidOAuthAuthorizeUrl('https://accounts.google.com/o/oauth2/auth?redirect_uri=https%3A%2F%2Fantigravity.google%2Foauth-callback&response_type=code&state=s', 'gemini')).toBe(false)
      expect(isValidOAuthAuthorizeUrl('https://accounts.google.com/o/oauth2/auth?redirect_uri=https%3A%2F%2Fexample.com&response_type=code&state=s&code_challenge=c', 'gemini')).toBe(false)
      expect(isValidOAuthAuthorizeUrl(`${GOOGLE_URL}#frag`, 'gemini')).toBe(false)
      expect(isValidOAuthAuthorizeUrl(CLAUDE_URL, 'gemini')).toBe(false)
      expect(isValidOAuthAuthorizeUrl(CLAUDE_URL, 'claude')).toBe(true)
      expect(isValidOAuthAuthorizeUrl('https://claude.com/cai/oauth/authorize?code=true&' + 'a'.repeat(44), 'claude')).toBe(false)
      expect(isValidOAuthAuthorizeUrl('https://claude.com/cai/oauth/authorize?' + 'a'.repeat(44) + '&foo=bar', 'claude')).toBe(true)
    })
  })

  describe('parseOAuthCallbackInput', () => {
    it('parses Gemini full callback URL, query string, and raw code', () => {
      expect(
        parseOAuthCallbackInput('https://antigravity.google/oauth-callback?state=xyz&code=4%2F0AfJohX_abc123', 'gemini'),
      ).toBe('4/0AfJohX_abc123')
      expect(parseOAuthCallbackInput('state=xyz&code=4/0AfJohX_abc123', 'gemini')).toBe('4/0AfJohX_abc123')
      expect(parseOAuthCallbackInput('  4/0AfJohX_abc123  ', 'gemini')).toBe('4/0AfJohX_abc123')
    })

    it('rejects Gemini error callbacks, empty strings, and whitespace', () => {
      expect(
        parseOAuthCallbackInput('https://antigravity.google/oauth-callback?error=access_denied', 'gemini'),
      ).toBe('')
      expect(parseOAuthCallbackInput('code=abc&error=access_denied', 'gemini')).toBe('')
      expect(parseOAuthCallbackInput('   ', 'gemini')).toBe('')
      expect(parseOAuthCallbackInput('bad code with spaces', 'gemini')).toBe('')
      expect(parseOAuthCallbackInput('ab', 'gemini')).toBe('')
    })

    it('parses Claude callback URL and code#state, rejecting malformed inputs', () => {
      expect(
        parseOAuthCallbackInput('https://platform.claude.com/oauth/code/callback?code=c_123&state=s_456', 'claude'),
      ).toBe('c_123#s_456')
      expect(
        parseOAuthCallbackInput('https://console.anthropic.com/oauth/code/callback?code=c_123&state=s_456', 'claude'),
      ).toBe('c_123#s_456')
      expect(parseOAuthCallbackInput('c_123#s_456', 'claude')).toBe('c_123#s_456')
      expect(parseOAuthCallbackInput('c_123', 'claude')).toBe('')
      expect(parseOAuthCallbackInput('c_123#s_456#extra', 'claude')).toBe('')
      expect(
        parseOAuthCallbackInput('https://platform.claude.com/oauth/code/callback?code=c_123&error=denied&state=s_456', 'claude'),
      ).toBe('')
    })
  })

  describe('WS JSON framing & control messages', () => {
    it('builds ping, input, code submit, and resize frames', () => {
      expect(JSON.parse(TERMINAL_PING_FRAME)).toEqual({ t: 'ping' })
      expect(JSON.parse(buildTerminalInputFrame('ls\r', true))).toEqual({ t: 'd', d: 'ls\r', user: true })
      expect(JSON.parse(buildTerminalInputFrame('ls\r', false))).toEqual({ t: 'd', d: 'ls\r' })
      expect(JSON.parse(buildOAuthCodeSubmitFrame('abc123\r\n'))).toEqual({
        t: 'd',
        d: 'abc123\r',
        user: true,
      })
      expect(JSON.parse(buildTerminalResizeFrame(120, 32))).toEqual({ t: 'r', c: 120, r: 32 })
    })

    it('parses pong, login, error, and exit control messages', () => {
      expect(parseTerminalControlMessage('{"t":"pong"}')).toEqual({ t: 'pong' })
      expect(parseTerminalControlMessage('{"t":"login","environment":{"id":"env-1"}}')).toEqual({
        t: 'login',
        environment: { id: 'env-1' },
      })
      expect(parseTerminalControlMessage('{"t":"error","message":"boom"}')).toEqual({
        t: 'error',
        message: 'boom',
      })
      expect(parseTerminalControlMessage('{"t":"exit","code":0}')).toEqual({ t: 'exit', code: 0 })
      expect(parseTerminalControlMessage('not json')).toBeNull()
      expect(parseTerminalControlMessage('{"t":"unknown"}')).toBeNull()
    })
  })

  describe('stripTerminalAnsi', () => {
    it('removes CSI/OSC codes and handles carriage return overwrites', () => {
      const raw = '\x1b]0;title\x07\x1b[32mHello\x1b[0m\r\nProgress 10%\rProgress 100%\r\nDone'
      expect(stripTerminalAnsi(raw)).toBe('Hello\nProgress 100%\nDone')
    })
  })
})
