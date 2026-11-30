import { describe, expect, it } from 'vitest'
import { cleanWrapUp, decodeWrapUp, encodeWrapUp, RECAP_MAX } from './wrapUp'

const ok = { recap: '超时改成 30 秒；没提交。', ask: '要提交吗？', actions: ['提交', '先别提交'] }

describe('wrapUp', () => {
  it('编码后能从各引擎的工具结果里取回（含 Codex 的 JSON 转义）', () => {
    const text = `已显示给用户。\n${encodeWrapUp(ok)}`
    expect(decodeWrapUp('mcp__pixelsky_turn__wrap_up', text)).toEqual(ok)
    expect(decodeWrapUp('pixelsky_turn / wrap_up', JSON.stringify({ content: [{ type: 'text', text }] }))).toEqual(ok)
  })

  it('别的工具、没有标记、内容被改坏时不认', () => {
    expect(decodeWrapUp('mcp__x__search', encodeWrapUp(ok))).toBeNull()
    expect(decodeWrapUp('mcp__pixelsky_turn__wrap_up', '已显示给用户。')).toBeNull()
    expect(decodeWrapUp('mcp__other__wrap_up', encodeWrapUp(ok))).toBeNull()
    expect(
      decodeWrapUp(
        'mcp_pixelsky_turn_wrap_up',
        `[pixelsky:wrap_up:${btoa('{"recap":"a","ask":"b","actions":["/clear"]}')}]`,
      ),
    ).toBeNull()
  })

  it('没有 ask 不画框；有 ask 必须带 1–2 个按钮', () => {
    expect(cleanWrapUp({ recap: '做完了' })).toBeNull()
    expect(() => cleanWrapUp({ recap: '' })).toThrow('recap')
    expect(() => cleanWrapUp({ recap: 'a', ask: 'b' })).toThrow('actions')
    expect(() => cleanWrapUp({ recap: 'a', ask: 'b', actions: ['1', '2', '3'] })).toThrow('actions')
    expect(() => cleanWrapUp({ recap: 'a', ask: 'b', actions: ['好', '好'] })).toThrow('重复')
  })

  it('按钮不能是斜杠命令；超长的截断', () => {
    expect(() => cleanWrapUp({ recap: 'a', ask: 'b', actions: ['/compact'] })).toThrow('/')
    expect(() => cleanWrapUp({ recap: 'a', ask: 'b', actions: ['!rm -rf'] })).toThrow('/')
    const long = cleanWrapUp({ recap: '长'.repeat(RECAP_MAX + 50), ask: 'b', actions: ['好'] })
    expect(long?.recap).toHaveLength(RECAP_MAX)
  })
})
