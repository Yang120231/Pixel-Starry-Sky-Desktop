// 运行中的图标（docs/ui/running-icons.md）：思考显示这个会话的引擎标志在动，其余的事用它自己的图标加一个小动作。
// 动作写在 globals.css（.run-engine、svg[data-run]）。说不出在做什么的地方（按钮、列表加载）仍用 ui/Spinner.tsx。
import { Bot, FilePen, FileText, Globe, Search, SquareTerminal, Terminal, type LucideIcon } from 'lucide-react'
import type { EngineId } from '@pixelsky/protocol'
import { useI18n } from '@/i18n/I18nProvider'
import { tr } from '../i18n/core'
import { cn } from './cn'
import { EngineIcon } from './EngineIcon'
import { Spinner } from './Spinner'

/** 正在做的事；think 包括思考、写回复、两步之间在等 */
export type RunKind = 'think' | 'command' | 'edit' | 'read' | 'search' | 'web' | 'agent'

const ACTION: Record<Exclude<RunKind, 'think'>, LucideIcon> = {
  command: Terminal,
  edit: FilePen,
  read: FileText,
  search: Search,
  web: Globe,
  agent: Bot,
}

// 动作按图标里形状的先后选中某一笔（光标、笔、经线），所以每个图标单独登记；没登记的不动
const MOTION = new Map<LucideIcon, string>([
  [Terminal, 'terminal'],
  [SquareTerminal, 'square-terminal'],
  [FilePen, 'pen'],
  [FileText, 'lines'],
  [Search, 'search'],
  [Globe, 'globe'],
  [Bot, 'bot'],
])

/** 这个图标运行时的动作名（给 svg 的 data-run）；没有为 undefined */
export const runMotion = (icon: LucideIcon): string | undefined => MOTION.get(icon)

export function RunIcon({
  kind,
  engine,
  size = 14,
  className,
}: {
  kind: RunKind
  /** 这个会话的引擎；不知道时思考退回 2×2 方块 */
  engine?: EngineId | null
  size?: number
  className?: string
}) {
  useI18n()
  const label = tr('session.live.agentTrace.running')
  if (kind === 'think') {
    if (!engine) return <Spinner size={size} className={className} />
    return (
      <span
        role="img"
        aria-label={label}
        data-engine={engine}
        className={cn('run-engine inline-flex shrink-0', className)}
      >
        <EngineIcon engine={engine} size={size} />
      </span>
    )
  }
  const Icon = ACTION[kind]
  return (
    <Icon
      role="img"
      aria-label={label}
      size={size + 1}
      strokeWidth={1.5}
      data-run={MOTION.get(Icon)}
      className={cn('shrink-0 text-active', className)}
    />
  )
}
