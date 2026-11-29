import { describe, expect, it } from 'vitest'
import { shrinkSize } from './images'

describe('shrinkSize（docs/ui/pixel-request-size.md §8.2）', () => {
  it('长边缩到 2048、按比例，小图不放大', () => {
    expect(shrinkSize(3840, 2160)).toEqual({ width: 2048, height: 1152 })
    expect(shrinkSize(1080, 4000)).toEqual({ width: 553, height: 2048 })
    expect(shrinkSize(1920, 1080)).toEqual({ width: 1920, height: 1080 })
    expect(shrinkSize(100000, 1)).toEqual({ width: 2048, height: 1 })
  })
})
