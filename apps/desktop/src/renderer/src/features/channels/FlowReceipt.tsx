// 流程里一步的交付回执（时间线上）：成员做完一步发回的结果不整段贴出来，只写一句总结、改了哪些文件、检查结果；
// 原话折叠在回执底下，点开才看
import { useState } from 'react'
import { Check, ChevronRight, FileText, MessageSquare, X } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import { tr } from '../../i18n/core'
import { cn, DiffStat, Spinner } from '@/ui'
import type { ChannelMember, ChannelTask, ChannelTextMessage } from '@/data/types'
import { AuthorLine, MemberAvatar, MessageBody } from './ChannelMessage'
import { taskElapsed } from './taskActivity'
import { durText } from './format'

const MAX_FILES = 3
const base = (path: string) => path.split(/[\\/]/).pop() || path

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
  const [open, setOpen] = useState(false)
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
  const summary = (
    verdict === 'reject' && result?.issues?.length
      ? result.issues.join(tr('channels.composer.nameSep'))
      : result?.summary
  )?.trim()
  const files = result?.files ?? []
  const elapsed = taskElapsed(task, Date.now())
  const checks = task.checks?.items.filter(i => i.kind === 'command') ?? []
  const open_ = result?.open?.filter(Boolean) ?? []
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
            {task.diff && (
              <DiffStat added={task.diff.added} removed={task.diff.removed} className="font-mono text-label" />
            )}
            {elapsed !== null && <span className="shrink-0 tabular-nums">{durText(elapsed)}</span>}
          </div>
          {summary ? (
            <p className="px-3 pb-2.5 text-prose leading-relaxed break-words text-fg-body">{summary}</p>
          ) : (
            // 没交付摘要（成员中途的回复）：原话直接显示，照常折叠长回复
            <div className="px-3 pb-2.5 text-prose">
              <MessageBody message={message} task={task} membersById={membersById} />
            </div>
          )}
          {(files.length > 0 || checks.length > 0 || open_.length > 0 || task.checks?.status === 'running') && (
            <div className="flex flex-wrap items-center gap-1.5 px-3 pb-2.5">
              {files.slice(0, MAX_FILES).map(f => (
                <span
                  key={f}
                  title={f}
                  className="inline-flex max-w-56 items-center gap-1 rounded-md border border-line px-1.5 font-mono text-label text-fg-secondary"
                >
                  <FileText size={11} strokeWidth={1.75} className="shrink-0" />
                  <span className="truncate">{base(f)}</span>
                </span>
              ))}
              {files.length > MAX_FILES && (
                <span className="text-label text-fg-faint" title={files.slice(MAX_FILES).join('\n')}>
                  {tr('channels.receipt.moreFiles', { n: files.length - MAX_FILES })}
                </span>
              )}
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
              {open_.map((o, i) => (
                <span
                  key={`o${i}`}
                  className="inline-flex max-w-full rounded-md bg-warn/12 px-1.5 text-label text-warn-fg"
                >
                  <span className="truncate" title={o}>
                    {tr('channels.receipt.unverified', { text: o })}
                  </span>
                </span>
              ))}
            </div>
          )}
          {onOpenSession && task.sessionId && (
            <div className="flex gap-1 px-2 pb-2">
              <button
                type="button"
                aria-label={tr('channels.receipt.open.label', { name: member?.name ?? '?' })}
                onClick={() => onOpenSession(task.sessionId!)}
                className="press inline-flex h-6 items-center gap-1 rounded-md px-2 text-meta text-fg-secondary hover:bg-hover hover:text-fg"
              >
                <MessageSquare size={13} strokeWidth={1.75} />
                {tr('channels.receipt.open')}
              </button>
            </div>
          )}
          {summary && (
            <div className="border-t border-line-subtle">
              <button
                type="button"
                aria-expanded={open}
                onClick={() => setOpen(v => !v)}
                className="flex w-full items-center gap-1.5 px-3 py-1.5 text-left text-meta text-fg-muted hover:bg-hover hover:text-fg"
              >
                <ChevronRight
                  size={12}
                  strokeWidth={1.75}
                  className={cn('shrink-0 transition-transform', open && 'rotate-90')}
                />
                {tr('channels.receipt.full', { name: member?.name ?? '?' })}
              </button>
              {open && (
                <div className="px-3 pt-1 pb-3 pl-7 text-list">
                  <MessageBody message={message} task={task} membersById={membersById} />
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
