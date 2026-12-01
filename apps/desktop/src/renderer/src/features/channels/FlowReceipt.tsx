// 流程里一步的交付回执（时间线上）：成员做完一步发回的结果不整段贴出来，只写一句导语、要点、要定的事和检查结果；
// 文件、原话收在底部一行，点开才看
import { useLayoutEffect, useRef, useState } from 'react'
import { AlertTriangle, Check, ChevronRight, FileText, MessageSquare, X } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import { tr } from '../../i18n/core'
import { cn, DiffStat, Spinner } from '@/ui'
import type { ChannelMember, ChannelTask, ChannelTextMessage } from '@/data/types'
import { AuthorLine, MemberAvatar, MessageBody } from './ChannelMessage'
import { taskElapsed } from './taskActivity'
import { durText } from './format'
import { inlineParts, receiptText } from './receiptText'

/** 要点区折叠后的高度（px），超出才出「展开」 */
const CLAMP = 168

/** 一行字：反引号里的、像类名方法名的显示成行内代码 */
function Inline({ text }: { text: string }) {
  return (
    <>
      {inlineParts(text).map((p, i) =>
        p.code ? (
          <code key={i} className="rounded bg-subtle px-1 py-px font-mono text-[0.88em] break-all text-fg-secondary">
            {p.text}
          </code>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  )
}

export function FlowReceipt({
  message,
  task,
  flow,
  membersById,
  highlight,
  onOpenSession,
}: {
  /** 成员发回的结果消息 */
  message: ChannelTextMessage
  /** 这一步的任务卡 */
  task: ChannelTask
  /** 流程卡消息 */
  flow: ChannelTextMessage
  membersById: ReadonlyMap<string, ChannelMember>
  highlight: boolean
  onOpenSession?: (sessionId: string) => void
}) {
  useI18n()
  const [raw, setRaw] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [overflow, setOverflow] = useState(false)
  const [filesOpen, setFilesOpen] = useState(false)
  const pointsRef = useRef<HTMLOListElement>(null)
  const member = membersById.get(message.authorId)
  const steps = flow.flow?.steps ?? []
  const index = steps.findIndex(s => s.id === task.flow?.stepId)
  const step = index >= 0 ? steps[index] : undefined
  const target = step?.target ? steps.findIndex(s => s.id === step.target) : -1
  const result = step?.result
  const review = step?.kind === 'review'
  const verdict = review ? result?.verdict : undefined
  // 回执的标签：交付 / 审核通过 / 打回；还没交付（这一轮是在问、在说明）就只写「回复第几步」
  const label = !result
    ? tr('channels.receipt.reply', { n: index + 1 })
    : verdict === 'reject'
      ? tr('channels.receipt.reject', { n: target + 1 })
      : verdict === 'pass'
        ? tr('channels.receipt.pass')
        : tr('channels.receipt.delivered', { n: index + 1 })
  const tone = !result ? 'muted' : verdict === 'reject' ? 'warn' : 'ok'
  // 打回时问题就是要点
  const { lead, points } =
    verdict === 'reject' && result?.issues?.length
      ? { lead: result.summary.trim(), points: result.issues }
      : receiptText(result?.summary ?? '', result?.points)
  const files = result?.files ?? []
  // 调研、写说明的步骤交的 files 是阅读清单，不是改了的文件
  const readOnly = step?.role === 'research' || step?.role === 'brief'
  const elapsed = taskElapsed(task, Date.now())
  const checks = task.checks?.items.filter(i => i.kind === 'command') ?? []
  const decide = result?.decide?.filter(Boolean) ?? []
  const open_ = result?.open?.filter(Boolean) ?? []

  useLayoutEffect(() => {
    const el = pointsRef.current
    setOverflow(!!el && el.scrollHeight > CLAMP + 8)
  }, [points.length, lead])

  return (
    <div
      className="conversation-message mt-3 flex gap-2.5"
      data-channel-message={message.id}
      data-flow-receipt={task.flow?.stepId}
    >
      <div className="w-7 shrink-0 pt-0.5">
        <MemberAvatar member={member} />
      </div>
      <div className="flex max-w-[calc(100%_-_38px)] min-w-0 flex-1 flex-col items-start gap-1">
        <AuthorLine member={member} at={message.at} />
        <div
          className={cn(
            'w-[760px] max-w-full overflow-hidden rounded-xl rounded-tl-md border border-line-card bg-surface text-left shadow-sm',
            highlight && 'search-hit',
          )}
        >
          <div className="flex min-w-0 items-center gap-2 px-3 py-2 text-meta text-fg-muted">
            <span
              className={cn(
                'inline-flex shrink-0 items-center gap-1 rounded-full px-2 font-medium',
                tone === 'ok' && 'bg-success/10 text-success',
                tone === 'warn' && 'bg-warn/12 text-warn-fg',
                tone === 'muted' && 'bg-subtle text-fg-secondary',
              )}
            >
              {tone === 'ok' && <Check size={12} strokeWidth={2.25} />}
              {label}
            </span>
            <span className="min-w-0 flex-1 truncate font-medium text-fg" title={step?.title}>
              {step?.title}
            </span>
            {task.diff ? (
              <DiffStat added={task.diff.added} removed={task.diff.removed} className="font-mono text-label" />
            ) : (
              result && readOnly && <span className="shrink-0">{tr('channels.receipt.noChange')}</span>
            )}
            {elapsed !== null && <span className="shrink-0 tabular-nums">{durText(elapsed)}</span>}
          </div>
          {lead || points.length ? (
            <>
              {lead && (
                <p className="px-3 pb-2 text-prose leading-relaxed break-words text-fg">
                  <Inline text={lead} />
                </p>
              )}
              {points.length > 0 && (
                <div
                  className={cn('relative px-3', !expanded && overflow && 'overflow-hidden')}
                  style={!expanded && overflow ? { maxHeight: CLAMP } : undefined}
                >
                  <ol ref={pointsRef} className="flex flex-col">
                    {points.map((p, i) => (
                      <li
                        key={i}
                        className="flex gap-2 border-t border-dashed border-line-subtle py-1.5 text-list leading-relaxed break-words text-fg-secondary"
                      >
                        <span className="mt-0.5 inline-flex size-4.5 shrink-0 items-center justify-center rounded-full bg-subtle text-label font-semibold text-fg-muted tabular-nums">
                          {i + 1}
                        </span>
                        <span className="min-w-0">
                          <Inline text={p} />
                        </span>
                      </li>
                    ))}
                  </ol>
                  {!expanded && overflow && (
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-linear-to-b from-transparent to-surface" />
                  )}
                </div>
              )}
              {overflow && (
                <button
                  type="button"
                  aria-expanded={expanded}
                  onClick={() => setExpanded(v => !v)}
                  className="mx-3 mt-0.5 text-meta text-accent hover:underline"
                >
                  {expanded ? tr('channels.receipt.less') : tr('channels.receipt.more', { n: points.length })}
                </button>
              )}
              <div className="h-2" />
            </>
          ) : (
            // 没交付摘要（成员中途的回复）：原话直接显示，照常折叠长回复
            <div className="px-3 pb-2.5 text-prose">
              <MessageBody message={message} task={task} membersById={membersById} />
            </div>
          )}
          {(task.checks?.status === 'running' || checks.length > 0) && (
            <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2.5">
              {task.checks?.status === 'running' && (
                <span className="inline-flex items-center gap-1 rounded-md bg-subtle px-1.5 text-label text-fg-muted">
                  <Spinner size={10} />
                  {tr('channels.receipt.checkRunning')}
                </span>
              )}
              {checks.map((c, i) =>
                c.kind === 'command' ? (
                  <span
                    key={i}
                    title={c.command}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-md px-1.5 text-label',
                      c.status === 'pass' ? 'bg-success/9 text-success' : 'bg-danger/9 text-danger',
                    )}
                  >
                    {c.status === 'pass' ? <Check size={11} strokeWidth={2.25} /> : <X size={11} strokeWidth={2.25} />}
                    {c.label}
                  </span>
                ) : null,
              )}
            </div>
          )}
          {decide.length + open_.length > 0 && (
            <div className="mx-3 mb-2.5 rounded-lg bg-warn/12 px-2.5 py-2">
              <div className="mb-1 flex items-center gap-1.5 text-meta font-semibold text-warn-fg">
                <AlertTriangle size={12} strokeWidth={2} />
                {tr('channels.receipt.openList', { n: decide.length + open_.length })}
              </div>
              <ul className="flex list-disc flex-col gap-0.5 pl-4.5 text-list leading-relaxed break-words text-warn-fg">
                {decide.map((o, i) => (
                  <li key={`d${i}`}>
                    <span className="mr-1 rounded border border-warn/40 px-1 text-label">
                      {tr('channels.receipt.decide')}
                    </span>
                    <Inline text={o} />
                  </li>
                ))}
                {open_.map((o, i) => (
                  <li key={`o${i}`}>
                    <Inline text={o} />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {(files.length > 0 || lead || points.length > 0 || (onOpenSession && task.sessionId)) && (
            <div className="flex items-center gap-1 border-t border-line-subtle px-2 py-1 text-meta text-fg-secondary">
              {files.length > 0 && (
                <button
                  type="button"
                  aria-expanded={filesOpen}
                  onClick={() => setFilesOpen(v => !v)}
                  className="press inline-flex h-6 items-center gap-1 rounded-md px-2 hover:bg-hover hover:text-fg"
                >
                  <FileText size={13} strokeWidth={1.75} />
                  {tr(readOnly ? 'channels.receipt.refs' : 'channels.receipt.files', { n: files.length })}
                  <ChevronRight
                    size={12}
                    strokeWidth={1.75}
                    className={cn('transition-transform', filesOpen && 'rotate-90')}
                  />
                </button>
              )}
              <span className="flex-1" />
              {(lead || points.length > 0) && (
                <button
                  type="button"
                  aria-expanded={raw}
                  aria-label={tr('channels.receipt.full.label', { name: member?.name ?? '?' })}
                  onClick={() => setRaw(v => !v)}
                  className="press inline-flex h-6 items-center gap-1 rounded-md px-2 hover:bg-hover hover:text-fg"
                >
                  <ChevronRight
                    size={12}
                    strokeWidth={1.75}
                    className={cn('transition-transform', raw && 'rotate-90')}
                  />
                  {tr('channels.receipt.full')}
                </button>
              )}
              {onOpenSession && task.sessionId && (
                <button
                  type="button"
                  aria-label={tr('channels.receipt.open.label', { name: member?.name ?? '?' })}
                  onClick={() => onOpenSession(task.sessionId!)}
                  className="press inline-flex h-6 items-center gap-1 rounded-md px-2 hover:bg-hover hover:text-fg"
                >
                  <MessageSquare size={13} strokeWidth={1.75} />
                  {tr('channels.receipt.open')}
                </button>
              )}
            </div>
          )}
          {filesOpen && files.length > 0 && (
            <ul className="max-h-56 overflow-auto border-t border-line-subtle px-3 py-1.5">
              {files.map(f => (
                <li key={f} title={f} className="truncate py-0.5 font-mono text-label text-fg-secondary">
                  {f}
                </li>
              ))}
            </ul>
          )}
          {raw && (
            <div className="border-t border-line-subtle px-3 pt-2 pb-3 pl-7 text-list">
              <MessageBody message={message} task={task} membersById={membersById} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
