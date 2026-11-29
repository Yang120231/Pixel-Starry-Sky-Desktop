// 设置 › 子智能体 › Agnes 卡上「最近一次」状态行（docs/ui/codex-subagent-model.md §11.5）：
// 「建议」档没用上时不进对话，原因和修法放这里
import { useMemo, useState } from 'react'
import type { SubagentAdvisor } from '@pixelsky/protocol'
import { bridge, useEngineState } from '@/features/engine'
import { formatShortTime } from '@/features/channels/format'
import { useI18n } from '@/i18n/I18nProvider'
import { tr } from '@/i18n/core'
import { ConfirmDialog } from '@/ui/ConfirmDialog'
import { cn } from '@/ui'
import { AGNES_REMOVE_COMMAND, agnesIssueText, latestAgnes } from './agnesStatus'

export function AgnesStatusRow({
  advisor,
  onError,
}: {
  advisor: SubagentAdvisor
  onError: (e: string | null) => void
}) {
  useI18n()
  const snapshots = useEngineState(s => s.snapshots)
  const latest = useMemo(() => latestAgnes(snapshots), [snapshots])
  const [confirming, setConfirming] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)
  if (!latest) return null
  const issue = latest.issue
  const when = tr('agnesStatus.when', { p0: formatShortTime(latest.at), p1: latest.title })
  const copy = (text: string) =>
    void navigator.clipboard.writeText(text).then(
      () => setCopied(text),
      () => setCopied(null),
    )
  const location = issue?.kind === 'foreign' ? (issue.location ?? null) : null
  const approved = !!location && advisor.replaceRegistration === location
  const act = 'press rounded-md border border-line bg-surface px-2 py-0.5 text-meta text-fg hover:bg-hover'
  return (
    <div
      data-agnes-status={issue ? issue.kind : 'ok'}
      className={cn('px-4 py-2.5 text-label', issue ? 'bg-warn/10 text-warn' : 'text-success')}
    >
      {issue ? (
        <>
          <div>⚠ {tr('agnesStatus.lastIssue', { p0: agnesIssueText(issue) })}</div>
          <div className="mt-0.5 text-meta text-fg-muted">{when}</div>
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {location &&
              (approved ? (
                <span className="text-meta text-fg-muted">{tr('agnesStatus.replacePending')}</span>
              ) : (
                <button
                  type="button"
                  className={cn(act, 'border-transparent bg-accent text-accent-on hover:bg-accent')}
                  onClick={() => setConfirming(true)}
                >
                  {tr('agnesStatus.replace')}
                </button>
              ))}
            {location && (
              <button type="button" className={act} onClick={() => copy(AGNES_REMOVE_COMMAND)}>
                {copied === AGNES_REMOVE_COMMAND ? tr('agnesStatus.copied') : tr('agnesStatus.copyCommand')}
              </button>
            )}
            {issue.kind === 'hooks' && (
              <button type="button" className={act} onClick={() => copy('/hooks')}>
                {copied === '/hooks' ? tr('agnesStatus.copied') : tr('agnesStatus.copyHooks')}
              </button>
            )}
          </div>
        </>
      ) : (
        <div>
          ✓ {tr('agnesStatus.lastOk')} <span className="text-meta text-fg-muted">· {when}</span>
        </div>
      )}
      {confirming && location && (
        <ConfirmDialog
          busy={false}
          warn
          title={tr('agnesStatus.replaceTitle')}
          description={tr('agnesStatus.replaceBody', { p0: location })}
          confirmLabel={tr('agnesStatus.replaceConfirm')}
          cancelLabel={tr('agnesStatus.cancel')}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false)
            onError(null)
            void bridge
              ?.setConfig('codex', { subagentAdvisor: { ...advisor, replaceRegistration: location } })
              .catch((e: Error) => onError(tr('subagentRoute.saveFailed', { error: e.message })))
          }}
        />
      )}
    </div>
  )
}
