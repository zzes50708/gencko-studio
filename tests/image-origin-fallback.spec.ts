import { describe, expect, it } from 'vitest'
import { getCleanUrl, getDirectImageUrl } from '../utils/image'

describe('public image origin fallback', () => {
  it('recovers signed original URLs without changing encoded delimiters', () => {
    const original = 'https://images.example.com/a%23b%26c.jpg?signature=a%2Bb%3D&v=2'
    expect(getDirectImageUrl(getCleanUrl(original))).toBe(original)
    expect(getDirectImageUrl('/logo.png?v=3')).toBe('/logo.png?v=3')
    expect(
      getDirectImageUrl(getCleanUrl('https://cdn.jsdelivr.net/gh/owner/photos@v2.4/img/a.jpg'))
    ).toBe('https://raw.githubusercontent.com/owner/photos/v2.4/img/a.jpg')
  })
  it('rejects non-image schemes, credentials, private networks and recursive proxy loops', () => {
    for (const target of [
      'javascript:alert(1)',
      'file:///private',
      'https://user:pass@example.com/a.jpg',
      'http://127.0.0.1/private',
      'http://2130706433/a',
      'https://10.0.0.1/a',
      'https://192.168.0.1/a',
      'https://172.16.0.1/a',
      'https://[::1]/a',
      'http://printer.local/a'
    ]) {
      expect(getDirectImageUrl(target)).toBe('')
    }
    expect(getDirectImageUrl('https://wsrv.nl/?url=')).toBe('')
    expect(getDirectImageUrl('https://wsrv.nl/?url=%2Fapi%2Fprivate')).toBe('')
  })
})
