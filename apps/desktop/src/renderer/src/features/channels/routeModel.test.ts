import { describe, expect, it } from 'vitest'
import type { ChannelMember } from '@/data/types'
import { demoRoute, replyToValue, routePickable, routeText } from './routeModel'

const members = [
  { id: 'me', kind: 'human', name: '林夏' },
  { id: 'lead', kind: 'agent', name: '小林' },
  { id: 'fe', kind: 'agent', name: '阿码' },
] as unknown as ChannelMember[]
const nameOf = (id: string) => members.find(m => m.id === id)?.name ?? '?'

describe('输入框上方「交给：」（docs/ui/channels-simplify.md §5.1）', () => {
  it('写法：牵头、默认成员、没人接带原因', () => {
    expect(routeText({ kind: 'lead', memberId: 'lead' }, nameOf)).toMatchObject({ chip: '牵头 小林', tone: 'lead' })
    expect(routeText({ kind: 'member', memberId: 'fe', plan: true }, nameOf)).toMatchObject({
      chip: '阿码（频道默认）',
      hint: '先出计划，你点开工才动手',
    })
    expect(routeText({ kind: 'none', why: 'short' }, nameOf)).toMatchObject({ chip: '没人接', tone: 'none' })
    expect(routeText({ kind: 'members', memberIds: ['lead', 'fe'], plan: false }, nameOf).chip).toBe('小林、阿码')
  })

  it('能改的：交给牵头 / 默认成员 / 提案、太短 / 只接 @ / 没设牵头没人接、改过的；@ 到的、斜杠、串里不能改', () => {
    expect(routePickable({ kind: 'lead', memberId: 'lead' })).toBe(true)
    expect(routePickable({ kind: 'none', why: 'short' })).toBe(true)
    expect(routePickable({ kind: 'none', why: 'slash' })).toBe(false)
    expect(routePickable({ kind: 'none', why: 'thread' })).toBe(false)
    expect(routePickable({ kind: 'members', memberIds: ['fe'], plan: false })).toBe(false)
    expect(routePickable({ kind: 'members', memberIds: ['fe'], plan: false, picked: true })).toBe(true)
  })

  it('演示模式粗算；默认谁接的选择器值', () => {
    const ch = { lead: 'lead', replyTo: null }
    expect(demoRoute(ch, members, '登录页加一个记住我的选项', null, false)).toEqual({ kind: 'lead', memberId: 'lead' })
    expect(demoRoute(ch, members, '好的', null, false)).toEqual({ kind: 'none', why: 'short' })
    expect(demoRoute(ch, members, '@阿码 改按钮', null, false)).toMatchObject({ kind: 'members', memberIds: ['fe'] })
    expect(demoRoute(ch, members, '好的', 'fe', false)).toMatchObject({ kind: 'members', picked: true })
    expect(demoRoute({ lead: null, replyTo: { kind: 'mention' } }, members, '登录页加一个记住我', null, false)).toEqual(
      {
        kind: 'none',
        why: 'mention',
      },
    )
    expect(replyToValue({ replyTo: null })).toBe('lead')
    expect(replyToValue({ replyTo: { kind: 'member', memberId: 'fe' } })).toBe('fe')
  })
})
