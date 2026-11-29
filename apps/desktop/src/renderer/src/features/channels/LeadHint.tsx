import { useI18n } from '@/i18n/I18nProvider'
import { tr, translateMessage } from '../../i18n/core'
import { useToast } from '@/ui'
import type { Channel, ChannelMember } from '@/data/types'
import { DEFAULT_LEAD_AUTO } from '../../../../shared/types/channels'
import { channelActions, useChannels } from './store'

/**
 * 设了牵头、还没设过自动放行的频道（升级前建的）：输入框上方问一次要不要打开（docs/ui/channels-lead-auto-approve.md §2.2）。
 * 原来这里还有一句「@ 和不 @ 分别会怎样」的说明，换成了输入框里的「交给：」（RouteLine，docs/ui/channels-simplify.md §5.1）
 */
export function LeadHint({ channel, members }: { channel: Channel; members: readonly ChannelMember[] }) {
  useI18n()
  const toast = useToast()
  const locked = useChannels(s => s.leadAutoPolicy) === 'locked'
  if (!members.some(m => m.kind === 'agent')) return null
  const lead = channel.lead ? members.find(m => m.id === channel.lead) : undefined
  const offer = !!lead && !channel.leadAutoSet && !locked && !channel.archivedAt
  const decide = (on: boolean) =>
    void channelActions
      .updateChannel(channel.id, { leadAuto: { ...(channel.leadAuto ?? DEFAULT_LEAD_AUTO), on } })
      .catch(e => toast(translateMessage((e as Error).message)))
  if (!offer) return null
  return (
    <p
      data-lead-auto-offer
      className="conversation-inset conversation-reading flex shrink-0 items-center gap-2 pb-1 text-meta text-fg-muted"
    >
      <span className="min-w-0 truncate">{tr('channels.leadAuto.offer')}</span>
      <button
        type="button"
        onClick={() => decide(true)}
        className="press shrink-0 rounded px-1 text-accent-fg hover:bg-hover"
      >
        {tr('channels.leadAuto.offerOpen')}
      </button>
      <button
        type="button"
        onClick={() => decide(false)}
        className="press shrink-0 rounded px-1 text-fg-muted hover:bg-hover"
      >
        {tr('channels.leadAuto.offerNo')}
      </button>
    </p>
  )
}
