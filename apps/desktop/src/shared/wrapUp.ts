// 「下一步」框（docs/ui/next-step.md）：AI 每轮结束时调 wrap_up 工具，主进程校验后把内容编进工具结果，
// 界面从这条工具条目的 output 里取回来画框。不新增事件和 IPC：四个引擎都会把工具结果原样带到条目上。
// 编成 base64：Codex 的 output 是 JSON.stringify 过的结果，引号会被转义，base64 不受影响。

export interface WrapUp {
  /** 这一轮做成了什么、没做和没验证的 */
  recap: string
  /** 要用户定的一件事 */
  ask: string
  /** 1–2 个回复按钮，第一个是 AI 推荐的；点了当作用户发这句话 */
  actions: string[]
}

export const RECAP_MAX = 300
export const ASK_MAX = 100
export const ACTION_MAX = 24
export const ACTIONS_MAX = 2

const MARK = /\[pixelsky:wrap_up:([A-Za-z0-9+/=]+)\]/

const clip = (s: string, max: number): string => (s.length > max ? s.slice(0, max - 1) + '…' : s)

/** 校验并整理工具参数；不合规抛出写明原因的错误（给 AI 看）。没有 ask 时返回 null：没有要用户定的事，不画框 */
export function cleanWrapUp(args: Record<string, unknown>): WrapUp | null {
  const recap = typeof args.recap === 'string' ? args.recap.trim() : ''
  if (!recap) throw new Error('缺少参数 recap（两三句话：做成了什么、没做和没验证的）')
  const ask = typeof args.ask === 'string' ? args.ask.trim() : ''
  if (!ask) return null
  const raw = Array.isArray(args.actions) ? args.actions : []
  const actions = raw.map(a => (typeof a === 'string' ? a.trim() : '')).filter(Boolean)
  if (actions.length < 1 || actions.length > ACTIONS_MAX)
    throw new Error(`有 ask 时要给 1–${ACTIONS_MAX} 个 actions（回复按钮的文字，第一个是你推荐的）`)
  // 按钮点了当作用户消息发出去：斜杠命令、shell 前缀不能让 AI 代写
  if (actions.some(a => /^[/!]/.test(a))) throw new Error('actions 不能以 / 或 ! 开头')
  if (new Set(actions).size !== actions.length) throw new Error('actions 不能重复')
  return { recap: clip(recap, RECAP_MAX), ask: clip(ask, ASK_MAX), actions: actions.map(a => clip(a, ACTION_MAX)) }
}

export function encodeWrapUp(value: WrapUp): string {
  const bytes = new TextEncoder().encode(JSON.stringify(value))
  return `[pixelsky:wrap_up:${btoa(String.fromCharCode(...bytes))}]`
}

/**
 * 是不是应用自己的 wrap_up：各引擎的叫法不同（mcp__pixelsky_turn__wrap_up、mcp_pixelsky_turn_wrap_up、
 * 「pixelsky_turn / wrap_up」），都带服务名和工具名。别的 MCP 服务碰巧有同名工具不算
 */
export const isWrapUp = (name: string): boolean => name.includes('pixelsky_turn') && name.includes('wrap_up')

/** 从工具条目里取回内容；不是 wrap_up、或内容对不上时为 null */
export function decodeWrapUp(name: string, output: string): WrapUp | null {
  if (!isWrapUp(name)) return null
  const found = MARK.exec(output)
  if (!found) return null
  try {
    const bytes = Uint8Array.from(atob(found[1]!), c => c.charCodeAt(0))
    // 再过一遍校验：条目内容来自引擎进程，不当它可信
    return cleanWrapUp(JSON.parse(new TextDecoder().decode(bytes)) as Record<string, unknown>)
  } catch {
    return null
  }
}
