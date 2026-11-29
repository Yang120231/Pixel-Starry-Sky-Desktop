import { describe, expect, it } from 'vitest'
import type { PlatformGroup } from '@/features/account/platform'
import type { ProviderView } from '../../../../shared/types/providers'
import { codexSources, mergedModels, sourceReach } from './codexSources'

const group = (id: string, name: string, models: string[]): PlatformGroup =>
  ({
    id,
    name,
    models,
    supported_engines: ['codex'],
    rate_multiplier: 1,
    modelsError: null,
  }) as unknown as PlatformGroup
const provider = (id: string, name: string, models: string[]): ProviderView =>
  ({ id, name, protocol: 'responses', models: models.map(m => ({ id: m })) }) as unknown as ProviderView

describe('Codex 子智能体的模型在哪些来源里有（docs/ui/codex-subagent-model.md §10）', () => {
  const own = [{ id: 'gpt-6-sol', label: 'Sol' }, { id: 'gpt-6-terra' }]
  const ctx = {
    email: 'me@example.com',
    groups: [group('1', '默认分组', ['gpt-6-sol', 'gpt-6-terra']), group('2', '便宜线路', ['gpt-6-terra'])],
    providers: [provider('p1', '公司网关', ['gpt-6-terra', 'deepseek-v4'])],
  }

  it('来源：自有、登录后的平台线路、Codex 能用的接口；下拉合并、标出在哪有', () => {
    const sources = codexSources(own, ctx)
    expect(sources.map(s => `${s.kind}:${s.name}`)).toEqual([
      'self:',
      'platform:默认分组',
      'platform:便宜线路',
      'custom:公司网关',
    ])
    expect(mergedModels(own, sources)).toEqual([
      { id: 'gpt-6-sol', label: 'Sol', in: ['self', 'platform'] },
      { id: 'gpt-6-terra', label: 'gpt-6-terra', in: ['self', 'platform', '公司网关'] },
      { id: 'deepseek-v4', label: 'deepseek-v4', in: ['公司网关'] },
    ])
    // 没登录平台、自有目录没读到：只剩接口
    expect(codexSources([], { ...ctx, email: null }).map(s => s.kind)).toEqual(['custom'])
  })

  it('每个来源用不用得上：平台按线路合成一行，部分线路有时写出是哪些', () => {
    const sources = codexSources(own, ctx)
    expect(sourceReach(['gpt-6-sol'], sources)).toEqual([
      { kind: 'self', name: '', state: 'all' },
      { kind: 'platform', name: '', state: 'some', groups: ['默认分组'] },
      { kind: 'custom', name: '公司网关', state: 'none' },
    ])
    expect(sourceReach(['deepseek-v4'], sources).map(r => r.state)).toEqual(['none', 'none', 'all'])
    // Agnes 几档候选：有一个在就算
    expect(sourceReach(['gpt-6-sol', 'deepseek-v4'], sources).map(r => r.state)).toEqual(['all', 'some', 'all'])
  })
})
