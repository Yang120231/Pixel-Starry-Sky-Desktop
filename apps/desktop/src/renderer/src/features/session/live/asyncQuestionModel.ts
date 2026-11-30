// Codex 异步提问（request_user_input_async）的前端纯状态推导与答复拼装（docs/ui/codex-async-user-input.md）：
// 异步提问挂在 assistant 条目的 questions 上，不随 turn_completed 清空；
// 一旦后续出现新的用户消息（含手打或卡片提交）或用户点「跳过」，立即自动收起。
import type { Item, Question, QueuedMessage } from '@pixelsky/protocol'
import { decodeWrapUp, isWrapUp, type WrapUp } from '../../../../../shared/wrapUp'

export interface ActiveAsyncQuestion {
  itemId: string
  questions: Question[]
}

// 注意：status === 'running' 是开启当前这一轮的那条用户消息（已在 items 里排在提问之前），不能算作对本轮提问的回答
const PENDING_REPLY_STATUS = new Set<QueuedMessage['status']>(['queued', 'dispatching', 'delivering'])

/**
 * 找出当前会话需要展示在输入框上方的未作答异步提问：
 * - 队列里已有待发送 / 引导交付中的非重连用户消息时先收起（撤回排队项后会自动恢复）；
 * - 从末尾往前扫，遇到真实用户消息（非自动重连、非已丢弃失败项）即停止，只取已完成或运行中的提问条目。
 */
export function findActiveAsyncQuestion(
  items: readonly Item[] | undefined,
  dismissedIds: ReadonlySet<string>,
  queue?: readonly QueuedMessage[],
): ActiveAsyncQuestion | null {
  return sinceLastUser(items, queue, item =>
    item.kind === 'assistant' &&
    (item.status === 'completed' || item.status === 'running') &&
    item.questions?.length &&
    !dismissedIds.has(item.id)
      ? { itemId: item.id, questions: item.questions }
      : null,
  )
}

/** 从末尾往前找到上一条真实用户消息为止，返回 pick 认出的第一条；队列里有待发的回复时不找 */
function sinceLastUser<T>(
  items: readonly Item[] | undefined,
  queue: readonly QueuedMessage[] | undefined,
  pick: (item: Item) => T | null,
): T | null {
  if (!items?.length) return null
  if (queue?.some(q => !q.reconnect && !q.held && PENDING_REPLY_STATUS.has(q.status))) return null
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i]!
    if (item.kind === 'user' && item.reconnect === undefined && !item.dismissed) return null
    const found = pick(item)
    if (found) return found
  }
  return null
}

export interface ActiveNextStep extends WrapUp {
  itemId: string
}

/**
 * 「下一步」框（docs/ui/next-step.md）：这一轮里 AI 最后一次 wrap_up 带了问题时显示在输入框上方；
 * 收起的时机和异步提问一样（用户发了新消息、队列里有待发的、点了「跳过」）。
 */
export function findNextStep(
  items: readonly Item[] | undefined,
  dismissedIds: ReadonlySet<string>,
  queue?: readonly QueuedMessage[],
): ActiveNextStep | null {
  // 只看最后一次：后来又调了一次不带问题的，前面那次的问题就不算了
  let seen = false
  return sinceLastUser(items, queue, item => {
    // 子智能体也拿得到这个工具：它调的不算，卡片只给主智能体对用户说的话
    if (seen || item.kind !== 'tool' || item.status !== 'completed' || item.subagent || !isWrapUp(item.name))
      return null
    seen = true
    const value = dismissedIds.has(item.id) ? null : decodeWrapUp(item.name, item.output)
    return value && { itemId: item.id, ...value }
  })
}

/** 把用户的选择 / 输入拼成发给 Codex 的自然语言用户消息（单题直发答案，多题带题面防串行） */
export function formatAsyncAnswer(questions: readonly Question[], answers: Record<string, string>): string {
  if (questions.length === 1) {
    const q = questions[0]!
    return (answers[q.question] ?? '').trim()
  }
  return questions
    .map(q => `${q.question}\n${(answers[q.question] ?? '').trim()}`)
    .filter(block => block.trim().length > 0)
    .join('\n\n')
}
