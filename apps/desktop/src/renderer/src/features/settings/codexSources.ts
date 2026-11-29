// Codex 子智能体 / Agnes 的模型在哪些来源里有（docs/ui/codex-subagent-model.md §10）：自有登录、平台线路、自定义接口。
// 设置卡的模型下拉合并各来源、标出在哪有；卡片下写每个来源用不用得上。纯函数
import { providersFor } from '@/features/account/providers'
import { platformRoutesFor, routeModelsFor, type SourceContext } from '@/features/channels/agentSource'

export interface CodexSource {
  kind: 'self' | 'platform' | 'custom'
  /** 平台是分组 id，自定义接口是接口 id，自有是 self */
  id: string
  /** 平台是分组名，自定义接口是接口名；自有是空串（界面写「自有账号」） */
  name: string
  models: string[]
}

export interface MergedModel {
  id: string
  label: string
  /** 在哪些来源里有：self / platform / 自定义接口的名字；平台不管几条线路只记一次 */
  in: string[]
}

/** 来源：自有目录（读到了才算）、登录了的平台上 Codex 能用的线路、Codex 能用的自定义接口 */
export function codexSources(own: readonly { id: string }[], ctx: SourceContext): CodexSource[] {
  return [
    ...(own.length ? [{ kind: 'self' as const, id: 'self', name: '', models: own.map(m => m.id) }] : []),
    ...(ctx.email
      ? platformRoutesFor('codex', ctx.groups).map(g => ({
          kind: 'platform' as const,
          id: g.id,
          name: g.name,
          models: routeModelsFor('codex', g),
        }))
      : []),
    ...providersFor(ctx.providers, 'codex').map(p => ({
      kind: 'custom' as const,
      id: p.id,
      name: p.name,
      models: p.models.map(m => m.id),
    })),
  ]
}

/** 下拉里的模型：自有目录的在前（带它的显示名），再按来源顺序补上别处才有的 */
export function mergedModels(own: readonly { id: string; label?: string }[], sources: CodexSource[]): MergedModel[] {
  const out = new Map<string, MergedModel>()
  for (const m of own) out.set(m.id, { id: m.id, label: m.label || m.id, in: [] })
  for (const s of sources)
    for (const id of s.models) {
      const entry = out.get(id) ?? { id, label: id, in: [] }
      const tag = s.kind === 'custom' ? s.name : s.kind
      if (!entry.in.includes(tag)) entry.in.push(tag)
      out.set(id, entry)
    }
  return [...out.values()]
}

/** 一个来源（平台的几条线路合成一行）用不用得上：all 都有，some 平台里部分线路有，none 没有 */
export interface SourceReach {
  kind: CodexSource['kind']
  name: string
  state: 'all' | 'some' | 'none'
  /** 平台：有这个模型的线路名 */
  groups?: string[]
}

/** models 里至少一个在来源里就算有（Agnes 各档候选）；子智能体模型只传一个 */
export function sourceReach(models: readonly string[], sources: CodexSource[]): SourceReach[] {
  const has = (s: CodexSource) => models.some(m => s.models.includes(m))
  const platform = sources.filter(s => s.kind === 'platform')
  const hit = platform.filter(has)
  return [
    ...sources
      .filter(s => s.kind === 'self')
      .map(s => ({ kind: s.kind, name: s.name, state: has(s) ? ('all' as const) : ('none' as const) })),
    ...(platform.length
      ? [
          {
            kind: 'platform' as const,
            name: '',
            state:
              hit.length === platform.length ? ('all' as const) : hit.length ? ('some' as const) : ('none' as const),
            groups: hit.map(s => s.name),
          },
        ]
      : []),
    ...sources
      .filter(s => s.kind === 'custom')
      .map(s => ({ kind: s.kind, name: s.name, state: has(s) ? ('all' as const) : ('none' as const) })),
  ]
}
