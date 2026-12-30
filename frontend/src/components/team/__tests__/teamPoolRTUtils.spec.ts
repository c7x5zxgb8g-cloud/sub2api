import { describe, expect, it } from 'vitest'
import {
  detectSingleCredentialKind,
  parseDelimitedTokenLine,
  previewBatchRTInput,
} from '../teamPoolRTUtils'

describe('teamPoolRTUtils', () => {
  it('parses delimited RT lines across formats', () => {
    expect(parseDelimitedTokenLine('rt_abc123')).toEqual({ email: '', token: 'rt_abc123' })
    expect(parseDelimitedTokenLine('a@x.com----rt_abc123')).toEqual({
      email: 'a@x.com',
      token: 'rt_abc123',
    })
    expect(parseDelimitedTokenLine('a@x.com----pw----sk-ant-ort01-xyz')).toEqual({
      email: 'a@x.com',
      token: 'sk-ant-ort01-xyz',
    })
    expect(parseDelimitedTokenLine('g@gmail.com|1//0gTEST')).toEqual({
      email: 'g@gmail.com',
      token: '1//0gTEST',
    })
  })

  it('previews mixed codex batch input with dedup and invalid detection', () => {
    const summary = previewBatchRTInput(
      'openai',
      [
        '# comment',
        'u1@x.com----rt_one',
        'rt_one',
        'sk-proj-invalid',
        '{"tokens":{"refresh_token":"rt_two"},"email":"u2@x.com"}',
      ].join('\n'),
      [{ name: 'batch.json', text: '{"accounts":[{"refresh_token":"rt_three"}]}' }],
    )
    expect(summary.total).toBe(5)
    expect(summary.validCount).toBe(3)
    expect(summary.duplicateCount).toBe(1)
    expect(summary.invalidCount).toBe(1)
  })

  it('warns on unsupported or mismatched single credentials', () => {
    expect(detectSingleCredentialKind('openai', 'sk-proj-123')?.warning).toBeTruthy()
    expect(detectSingleCredentialKind('openai', 'rt_valid_123')?.warning).toBeUndefined()
    expect(detectSingleCredentialKind('anthropic', 'sk-ant-ort01-xyz')?.warning).toBeTruthy()
    expect(
      detectSingleCredentialKind(
        'anthropic',
        '{"access_token":"sk-ant-oat01-x","refresh_token":"sk-ant-ort01-y"}',
      )?.warning,
    ).toBeUndefined()
    expect(detectSingleCredentialKind('anthropic', 'rt_wrong')?.warning).toBeTruthy()
    expect(detectSingleCredentialKind('gemini', 'g@gmail.com----1//0gABC')?.warning).toBeUndefined()
    expect(
      previewBatchRTInput('anthropic', 'sk-ant-ort01-bare\n{"access_token":"sk-ant-oat01-a","refresh_token":"sk-ant-ort01-b"}'),
    ).toMatchObject({ total: 2, validCount: 1, invalidCount: 1 })
  })
})
