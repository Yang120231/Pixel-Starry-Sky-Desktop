import { useState } from 'react'
import { ArrowRightCircle } from 'lucide-react'
import { useI18n } from '@/i18n/I18nProvider'
import { tr, translateMessage } from '../../../i18n/core'
import { Button } from '@/ui'
import type { ActiveNextStep } from './asyncQuestionModel'

/**
 * 「下一步」框（docs/ui/next-step.md）：AI 这一轮结束时用 wrap_up 工具给的总结、一个问题和 1–2 个回复按钮，
 * 放在对话末尾、这一轮的改动卡片和用时后面（像 Claude 桌面版那样跟着对话走）。点按钮等于替用户发这句话；第一个按钮是 AI 推荐的。
 */
export function NextStepCard({
  active,
  onSubmit,
  onDismiss,
}: {
  active: ActiveNextStep
  onSubmit: (text: string) => Promise<void>
  onDismiss: (itemId: string) => void
}) {
  useI18n()
  const [sending, setSending] = useState(false)
  const [failure, setFailure] = useState<string | null>(null)
  const send = (text: string): void => {
    if (sending) return
    setSending(true)
    setFailure(null)
    void onSubmit(text)
      .then(() => onDismiss(active.itemId))
      .catch((err: unknown) => {
        setSending(false)
        setFailure(err instanceof Error ? err.message : String(err))
      })
  }
  return (
    <section
      aria-live="polite"
      data-next-step={active.itemId}
      // 强描边和菜单阴影留给审批卡（docs/ui/border-transitions.md §2.3）；这张卡不催人，用卡片的轻描边，免得和输入框叠成两层重边
      className="conversation-message pop-in rounded-xl border border-line-card bg-surface px-4 py-3"
    >
      <div className="flex items-center gap-1.5 text-label text-fg-muted">
        <ArrowRightCircle size={14} strokeWidth={1.5} className="shrink-0" />
        {tr('session.nextStep.title')}
      </div>
      <p className="mt-1 text-meta leading-relaxed whitespace-pre-wrap text-fg-secondary">{active.recap}</p>
      <div className="mt-2.5 flex flex-wrap items-center gap-2">
        <span className="mr-auto min-w-0 text-list font-medium text-fg">{active.ask}</span>
        {active.actions.map((label, i) => (
          <Button
            key={label}
            variant={i === 0 ? 'primary' : 'outline'}
            disabled={sending}
            className="disabled:opacity-50"
            data-next-step-action
            onClick={() => send(label)}
          >
            {label}
          </Button>
        ))}
        <Button variant="ghost" disabled={sending} onClick={() => onDismiss(active.itemId)}>
          {tr('session.live.ApprovalCard.skip')}
        </Button>
      </div>
      {failure && (
        <p role="alert" className="mt-2 text-meta text-danger">
          {tr('session.live.ApprovalCard.sendFailed', { p0: translateMessage(failure) })}
        </p>
      )}
    </section>
  )
}
