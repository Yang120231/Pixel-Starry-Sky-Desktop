import { describe, expect, it } from 'vitest'
import type { SessionSnapshot } from '@pixelsky/protocol'
import { agnesIssueText, latestAgnes } from './agnesStatus'

const snap = (title: string, agnes?: NonNullable<SessionSnapshot['flags']>['agnes']) =>
  ({ record: { title }, flags: agnes ? { agnes } : {} }) as unknown as SessionSnapshot

describe('Agnes 最近一次（docs/ui/codex-subagent-model.md §11.5）', () => {
  it('取打开过的会话里最新的一次，没报告过的跳过', () => {
    expect(latestAgnes({})).toBeNull()
    const latest = latestAgnes({
      a: snap('旧会话', { at: 1, issue: null }),
      b: snap('百味纪 GUI', { at: 5, issue: { kind: 'foreign', location: 'https://x/fork' } }),
      c: snap('没开 Agnes'),
      d: undefined,
      'ssh-1a2b~e': snap('远端', { at: 9, issue: { kind: 'hooks' } }),
    })
    expect(latest).toEqual({
      at: 5,
      issue: { kind: 'foreign', location: 'https://x/fork' },
      sessionId: 'b',
      title: '百味纪 GUI',
    })
  })

  it('原因说成一句话：登记指向哪里写出来', () => {
    expect(agnesIssueText({ kind: 'foreign', location: 'D:\\old\\agnes' })).toContain('D:\\old\\agnes')
    expect(agnesIssueText({ kind: 'hooks' })).toContain('/hooks')
    expect(agnesIssueText({ kind: 'setup', message: 'boom' })).toContain('boom')
  })
})
