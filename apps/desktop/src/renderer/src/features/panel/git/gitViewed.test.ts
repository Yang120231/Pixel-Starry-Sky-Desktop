import { describe, expect, it } from 'vitest'
import { isViewed, textVersion, toggleViewed, VIEWED_MAX, viewedKey } from './gitViewed'

describe('看过了', () => {
  const key = viewedKey('ws', 'all', 'unstaged', 'src/a.ts')

  it('记下版本；同一版本算看过，版本变了、还没读到版本都不算', () => {
    const map = toggleViewed({}, key, 'v1')
    expect(isViewed(map, key, 'v1')).toBe(true)
    expect(isViewed(map, key, 'v2')).toBe(false)
    expect(isViewed(map, key, undefined)).toBe(false)
  })

  it('再点一次取消；版本变了再点是重新记下', () => {
    const once = toggleViewed({}, key, 'v1')
    expect(toggleViewed(once, key, 'v1')).toEqual({})
    expect(toggleViewed(once, key, 'v2')).toEqual({ [key]: 'v2' })
  })

  it('超过上限丢最早的', () => {
    let map = {}
    for (let i = 0; i <= VIEWED_MAX; i++) map = toggleViewed(map, `k${i}`, 'v')
    expect(Object.keys(map)).toHaveLength(VIEWED_MAX)
    expect(map).not.toHaveProperty('k0')
    expect(map).toHaveProperty(`k${VIEWED_MAX}`)
  })

  it('文本指纹：内容一样就一样', () => {
    expect(textVersion('@@ -1 +1 @@\n-a\n+b')).toBe(textVersion('@@ -1 +1 @@\n-a\n+b'))
    expect(textVersion('a')).not.toBe(textVersion('b'))
  })
})
