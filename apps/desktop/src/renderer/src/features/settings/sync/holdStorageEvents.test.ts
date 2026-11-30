// 同步写回和「撤销第一次同步」同时进行（#119 审查）：不抛错，两轮的事件都发出去
import { describe, expect, it, vi } from 'vitest'

describe('holdStorageEvents 两轮同时进行', () => {
  it('里面那轮并进外面那轮，外面结束时一起发', async () => {
    const sent: string[] = []
    vi.stubGlobal('window', { dispatchEvent: (e: { key: string }) => sent.push(e.key) })
    const { holdStorageEvents } = await import('./registry')
    let release: () => void = () => {}
    const outer = holdStorageEvents(() => new Promise<void>(r => (release = r)))
    const inner = holdStorageEvents(async () => {})
    await inner
    release()
    await expect(outer).resolves.toBeUndefined()
    expect(sent).toEqual([])
    vi.unstubAllGlobals()
  })
})
