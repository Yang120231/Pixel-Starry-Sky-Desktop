import { describe, expect, it } from 'vitest'
import { overflowState } from './overflowHint'

describe('输入框超出高度时的提示', () => {
  it('内容放得下：两边都不提示', () => {
    expect(overflowState({ scrollTop: 0, scrollHeight: 200, clientHeight: 200 })).toEqual({
      over: false,
      up: false,
      down: false,
    })
    // 差 1px 以内不算超出
    expect(overflowState({ scrollTop: 0, scrollHeight: 201, clientHeight: 200 }).over).toBe(false)
  })

  it('在顶部只提示下面，在底部只提示上面，中间两边都提示', () => {
    const box = { scrollHeight: 600, clientHeight: 200 }
    expect(overflowState({ ...box, scrollTop: 0 })).toEqual({ over: true, up: false, down: true })
    expect(overflowState({ ...box, scrollTop: 400 })).toEqual({ over: true, up: true, down: false })
    expect(overflowState({ ...box, scrollTop: 399.6 })).toEqual({ over: true, up: true, down: false })
    expect(overflowState({ ...box, scrollTop: 150 })).toEqual({ over: true, up: true, down: true })
  })
})
