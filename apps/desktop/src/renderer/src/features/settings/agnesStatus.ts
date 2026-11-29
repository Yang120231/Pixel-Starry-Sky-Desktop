// Agnes 派遣最近一次的检查结果（docs/ui/codex-subagent-model.md §11.5）：引擎放在会话 flags.agnes 里，
// 「建议」档没用上时不进对话，输入框旁小灰标和设置卡状态行都按这里的说法
import type { AgnesIssue, SessionSnapshot } from '@pixelsky/protocol'
import { tr } from '@/i18n/core'

// 同 features/machines/store 的 machineOf（那个文件一导入就要 window，这里要能单测）
const REMOTE_ID = /^(ssh|wsl)-[a-f0-9-]+~/

export function agnesIssueText(issue: AgnesIssue): string {
  switch (issue.kind) {
    case 'foreign':
      return tr('agnesStatus.foreign', { p0: issue.location ?? '?' })
    case 'hooks':
      return tr('agnesStatus.hooks')
    case 'settings':
      return tr('agnesStatus.settings')
    case 'route':
      return tr('agnesStatus.route')
    default:
      return tr('agnesStatus.setup', { p0: issue.message ?? '' })
  }
}

export interface LatestAgnes {
  at: number
  issue: AgnesIssue | null
  sessionId: string
  title: string
}

/**
 * 本机打开过的会话里最近一次检查（会话 flags 不落盘：重启后要等下一次开 Codex 会话才有）。
 * SSH / WSL 机器的会话不算：这张卡改的是本机设置，「改用像素星空自带的」管不到那边
 */
export function latestAgnes(snapshots: Record<string, SessionSnapshot | undefined>): LatestAgnes | null {
  let latest: LatestAgnes | null = null
  for (const [sessionId, snapshot] of Object.entries(snapshots)) {
    if (!snapshot || REMOTE_ID.test(sessionId)) continue
    const agnes = snapshot.flags?.agnes
    if (agnes && (!latest || agnes.at > latest.at))
      latest = { at: agnes.at, issue: agnes.issue, sessionId, title: snapshot.record.title || '' }
  }
  return latest
}

/** 自己处理时在终端里运行的命令 */
export const AGNES_REMOVE_COMMAND = 'codex plugin marketplace remove pixelsky-agnes-builtin'
