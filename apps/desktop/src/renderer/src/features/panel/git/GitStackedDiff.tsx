// 改动页「连着看」（docs/ui/changes-stacked.md）：所有改动文件一段一段往下排，文件头吸顶、能收起；
// 文件头吸顶用不透明的弹层底色：主区里面板底色是透明的（壁纸），吸顶会和下面滚过去的代码叠在一起。
// 每段用和单文件页同一个对比视图（行内、只读，自带「N 行未修改」折叠和行号），滚到附近才读这个文件的差异。
// 要改内容、暂存、看历史，点文件头的「单独查看」进现在的单文件页。
// 第二批（§4、§5）：顶部选比较对象（全部改动 / 暂存区 / 这一轮）；每个文件能标「看过了」，按差异的版本记，又改了就失效。
import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ChevronDown, Circle, CircleCheck, FileCode2 } from 'lucide-react'
import type { EditorView } from '@codemirror/view'
import { IconButton, Segmented, Spinner, cn } from '@/ui'
import { useI18n } from '@/i18n/I18nProvider'
import { tr, translateMessage } from '@/i18n/core'
import { DiffEditor } from '@/features/editor/code/DiffEditor'
import { DiffView } from '@/ui/code/DiffView'
import { useTurnChanges } from '@/features/coding/ai/useTurnChanges'
import { usePaneState } from '@/features/panes/store'
import { focusedTab } from '@/features/panes/tree'
import { sessionTab } from '../connectors/ConnectorsPanel'
import { useRemember } from '../ToolsUi'
import type { GitArea, GitDiff, GitFileChange } from '../../../../../shared/types/project-tools'
import type { GitSection } from './gitModel'
import { splitPath } from './gitModel'
import { isViewed, textVersion, toggleViewed, viewedKey, type ViewedMap } from './gitViewed'

/** 离可见区还有这么远就开始读差异 */
const PRELOAD_MARGIN = '600px 0px'

export type StackedMode = 'all' | 'staged' | 'turn'

/** 一段：Git 的一个文件（按需读差异），或这一轮 AI 改的一个文件（差异就在会话记录里） */
interface Entry {
  key: string
  path: string
  code: string
  label: string
  insertions?: number | null
  deletions?: number | null
  git?: { file: GitFileChange; area: GitArea }
  /** 这一轮这个文件的每次改动（各是一段 unified diff，照对话里的改动卡片一段一段画） */
  turnDiffs?: string[]
}

export function GitStackedDiff({
  sections,
  load,
  revision,
  workspaceKey,
  onBack,
  onSingle,
}: {
  sections: GitSection[]
  load: (file: GitFileChange, area: GitArea) => Promise<GitDiff>
  /** Git 状态的版本：变了就重读已经读过的段 */
  revision: unknown
  /** 「看过了」按工作区分开记 */
  workspaceKey: string
  onBack: () => void
  /** 进单文件页（能改、能暂存、能看历史） */
  onSingle: (area: GitArea, path: string) => void
}) {
  useI18n()
  const [mode, setMode] = useRemember<StackedMode>('pixelsky.git.stackedMode', 'all')
  const [viewed, setViewed] = useRemember<ViewedMap>('pixelsky.git.viewed', {})
  const [versions, setVersions] = useState<Record<string, string>>({})

  // 这一轮：当前窗格那个会话最近一轮改的文件（和「概况」的改动、代码模式「这一轮」同一份）
  const sessionId = sessionTab(usePaneState(s => focusedTab(s.layout)))
  const turn = useTurnChanges(sessionId)

  const entries = useMemo((): Entry[] => {
    if (mode === 'turn')
      return (turn?.files ?? []).map(f => ({
        key: viewedKey(workspaceKey, 'turn', turn!.turnKey, f.path),
        path: f.path,
        code: f.kind === 'add' ? 'A' : f.kind === 'delete' ? 'D' : 'M',
        label: tr('git.stacked.mode.turn'),
        insertions: f.added,
        deletions: f.removed,
        turnDiffs: f.diffs,
      }))
    return sections
      .filter(s => mode === 'all' || s.area === 'staged')
      .flatMap(s =>
        s.files.map(file => ({
          key: viewedKey(workspaceKey, 'git', s.area, file.path),
          path: file.path,
          code: file.code,
          label: tr(s.title),
          insertions: file.insertions,
          deletions: file.deletions,
          git: { file, area: s.area },
        })),
      )
  }, [mode, turn, sections, workspaceKey])

  const seen = entries.filter(e => isViewed(viewed, e.key, versions[e.key])).length
  const empty =
    mode === 'turn'
      ? tr(sessionId ? 'git.stacked.turnEmpty' : 'git.stacked.turnNoSession')
      : tr(mode === 'staged' ? 'git.stacked.stagedEmpty' : 'git.stacked.allEmpty')

  return (
    <div data-git-stacked className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-10 shrink-0 flex-wrap items-center gap-x-1.5 gap-y-1 px-2 py-1">
        <IconButton icon={ArrowLeft} label={tr('git.back')} size={28} iconSize={15} onClick={onBack} />
        <Segmented<StackedMode>
          label={tr('git.stacked.modeLabel')}
          value={mode}
          onChange={setMode}
          options={[
            { value: 'all', label: tr('git.stacked.mode.all') },
            { value: 'staged', label: tr('git.stacked.mode.staged') },
            { value: 'turn', label: tr('git.stacked.mode.turn') },
          ]}
        />
        <span data-git-stacked-progress className="ml-auto text-meta whitespace-nowrap text-fg-faint tabular-nums">
          {tr('git.stacked.progress', { n: seen, total: entries.length })}
        </span>
      </div>
      <div className="h-0.5 shrink-0 bg-subtle">
        <div
          className="h-full bg-accent transition-[width] duration-(--dur-base)"
          style={{ width: entries.length ? `${(seen / entries.length) * 100}%` : 0 }}
        />
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {entries.length === 0 && <p className="px-3 py-6 text-center text-meta text-fg-muted">{empty}</p>}
        {entries.map(entry => (
          <StackedFile
            key={entry.key}
            entry={entry}
            load={load}
            revision={revision}
            viewed={isViewed(viewed, entry.key, versions[entry.key])}
            eager={entry.key in viewed}
            version={versions[entry.key]}
            onVersion={v => setVersions(prev => (prev[entry.key] === v ? prev : { ...prev, [entry.key]: v }))}
            onToggleViewed={v => setViewed(toggleViewed(viewed, entry.key, v))}
            onSingle={entry.git ? () => onSingle(entry.git!.area, entry.path) : undefined}
          />
        ))}
        <div className="h-24" />
      </div>
    </div>
  )
}

function StackedFile({
  entry,
  load,
  revision,
  viewed,
  eager,
  version,
  onVersion,
  onToggleViewed,
  onSingle,
}: {
  entry: Entry
  load: (file: GitFileChange, area: GitArea) => Promise<GitDiff>
  revision: unknown
  viewed: boolean
  /** 记过看过了：马上读差异核对版本，进度才准、也不会先展开再收起 */
  eager: boolean
  version: string | undefined
  onVersion: (version: string) => void
  onToggleViewed: (version: string) => void
  onSingle?: () => void
}) {
  useI18n()
  const box = useRef<HTMLDivElement>(null)
  const nav = useRef<EditorView | null>(null)
  const [near, setNear] = useState(eager)
  const [open, setOpen] = useState(true)
  const [diff, setDiff] = useState<GitDiff | null>(null)
  const [error, setError] = useState('')
  const { name, dir } = splitPath(entry.path)
  const { git, turnDiffs } = entry
  const turnText = turnDiffs?.join('\u0000')

  // 滚到附近才读；读过一次就一直留着（来回滚不重读）
  useEffect(() => {
    const el = box.current
    if (!el || near) return
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setNear(true), { rootMargin: PRELOAD_MARGIN })
    io.observe(el)
    return () => io.disconnect()
  }, [near])
  // 收起、看过了的也读：要拿差异的版本判断「看过了」还算不算（又改了就不算）
  useEffect(() => {
    if (!near || !git) return
    let gone = false
    setError('')
    load(git.file, git.area).then(
      next => {
        if (gone) return
        setDiff(next)
        onVersion(next.version ?? textVersion(`${next.original ?? ''}\u0000${next.modified ?? ''}`))
      },
      (e: Error) => !gone && setError(e.message),
    )
    return () => {
      gone = true
    }
    // 文件、区、状态版本变了才重读
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, git?.file.path, git?.file.code, git?.area, revision])
  // 这一轮的差异就在会话记录里，版本按内容算
  useEffect(() => {
    if (turnText !== undefined) onVersion(textVersion(turnText))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turnText])

  const shown = open && !viewed
  const note =
    diff &&
    (diff.binary
      ? 'git.stacked.binary'
      : diff.tooLarge
        ? 'git.stacked.tooLarge'
        : diff.image
          ? 'git.stacked.image'
          : null)
  return (
    <div ref={box} data-git-stacked-file={entry.path} data-viewed={viewed || undefined}>
      <div className="sticky top-0 z-10 flex h-9 items-center gap-1.5 border-b border-line-subtle bg-popover pr-1.5 pl-2">
        <button
          type="button"
          aria-expanded={shown}
          onClick={() => {
            // 看过了的收着：点文件头是取消看过了、展开
            if (viewed && version) {
              onToggleViewed(version)
              setOpen(true)
            } else setOpen(v => !v)
          }}
          className={cn('flex min-w-0 flex-1 items-center gap-1.5 text-left', viewed && 'opacity-60')}
        >
          <ChevronDown
            size={14}
            strokeWidth={1.5}
            className={cn('shrink-0 text-fg-faint transition-transform duration-(--dur-fast)', !shown && '-rotate-90')}
          />
          <span className="w-3.5 shrink-0 text-center font-mono text-label text-fg-muted">{entry.code}</span>
          <span className="shrink-0 truncate text-list font-medium text-fg">{name}</span>
          {dir && <span className="min-w-0 truncate text-meta text-fg-faint">{dir}</span>}
          <span className="shrink-0 text-label text-fg-faint">· {entry.label}</span>
        </button>
        {(entry.insertions != null || entry.deletions != null) && (
          <span className="shrink-0 text-meta tabular-nums">
            {!!entry.insertions && <span className="text-success">+{entry.insertions}</span>}
            {!!entry.deletions && <span className="ml-1 text-danger">−{entry.deletions}</span>}
          </span>
        )}
        <IconButton
          icon={viewed ? CircleCheck : Circle}
          data-git-viewed=""
          aria-pressed={viewed}
          label={tr(viewed ? 'git.stacked.unview' : 'git.stacked.view')}
          size={26}
          iconSize={14}
          disabled={!version}
          className={viewed ? 'text-success' : undefined}
          onClick={() => version && onToggleViewed(version)}
        />
        {onSingle && (
          <IconButton icon={FileCode2} label={tr('git.stacked.single')} size={26} iconSize={14} onClick={onSingle} />
        )}
      </div>
      {shown && (
        <div className="border-b border-line-subtle">
          {turnDiffs ? (
            <div className="py-1">
              {turnDiffs.map((d, i) => (
                <DiffView
                  key={i}
                  diff={d}
                  path={entry.path}
                  commentable={false}
                  className={i > 0 ? 'mt-1.5 border-t border-line-subtle pt-1.5' : undefined}
                />
              ))}
            </div>
          ) : error ? (
            <p className="px-3 py-2 text-meta text-danger">{translateMessage(error)}</p>
          ) : !diff ? (
            <div className="flex h-16 items-center justify-center text-fg-faint">{near && <Spinner size={14} />}</div>
          ) : note ? (
            <p className="px-3 py-2 text-meta text-fg-muted">{tr(note)}</p>
          ) : (
            <DiffEditor
              tabId={null}
              path={entry.path}
              original={diff.original ?? ''}
              modified={diff.modified ?? ''}
              mode="inline"
              readOnly
              navRef={nav}
              marker="git-diff"
              autoHeight
            />
          )}
        </div>
      )}
    </div>
  )
}
