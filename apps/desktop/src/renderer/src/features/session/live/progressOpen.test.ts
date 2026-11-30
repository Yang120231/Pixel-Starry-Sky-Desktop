import { describe, expect, it } from 'vitest'
import { isProgressOpen, markProgressOpen } from './progressOpen'

describe('进度卡片开着的登记', () => {
  it('两个窗格都开着同一份计划：都关了才算关', () => {
    expect(isProgressOpen('p1')).toBe(false)
    const a = markProgressOpen('p1')
    const b = markProgressOpen('p1')
    a()
    expect(isProgressOpen('p1')).toBe(true)
    expect(isProgressOpen('p2')).toBe(false)
    b()
    expect(isProgressOpen('p1')).toBe(false)
  })
})
