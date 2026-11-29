// 输入框旁「Agnes 没用上」小灰标（docs/ui/codex-subagent-model.md §11.5）：「建议」档没用上时不进对话，
// 只在这里提一下；点开「设置 › 子智能体」看原因和修法。「强制」档没起来照样报错停下，这里也亮
import { useEngineState } from '@/features/engine'
import { useSettings } from '@/features/settings/SettingsProvider'
import { agnesIssueText } from '@/features/settings/agnesStatus'
import { useI18n } from '@/i18n/I18nProvider'
import { tr } from '@/i18n/core'

export function AgnesChip({ sessionId }: { sessionId: string | null }) {
  useI18n()
  const settings = useSettings()
  const issue = useEngineState(s => (sessionId ? s.snapshots[sessionId]?.flags?.agnes?.issue : null) ?? null)
  if (!issue) return null
  return (
    <button
      type="button"
      data-agnes-chip={issue.kind}
      title={tr('agnesStatus.chipTitle', { p0: agnesIssueText(issue) })}
      onClick={() => settings.openSettings('subagents')}
      className="press no-drag inline-flex h-6 shrink-0 items-center gap-1 rounded-full bg-hover px-2 text-meta text-fg-muted hover:text-fg"
    >
      <span aria-hidden className="size-1.5 rounded-full bg-warn" />
      {tr('agnesStatus.chip')}
    </button>
  )
}
