// 改动页「连着看」（docs/ui/changes-stacked.md）：所有改动文件一段一段往下排，文件头吸顶、能收起；
// 文件头吸顶用不透明的弹层底色：主区里面板底色是透明的（壁纸），吸顶会和下面滚过去的代码叠在一起。
// 每段用和单文件页同一个对比视图（行内、只读，自带「N 行未修改」折叠和行号），滚到附近才读这个文件的差异。
// 要改内容、暂存、看历史，点文件头的「单独查看」进现在的单文件页。
import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronDown, FileCode2 } from 'lucide-react'
import type { EditorView } from '@codemirror/view'
import { IconButton, Spinner, cn } from '@/ui'
import { useI18n } from '@/i18n/I18nProvider'
import { tr, translateMessage } from '@/i18n/core'
import { DiffEditor } from '@/features/editor/code/DiffEditor'
import type { GitArea, GitDiff, GitFileChange } from '../../../../../shared/types/project-tools'
import type { GitSection } from './gitModel'
import { splitPath } from './gitModel'

/** 离可见区还有这么远就开始读差异 */
const PRELOAD_MARGIN = '600px 0px'

export function GitStackedDiff({
  sections,
  load,
  revision,
  onBack,
  onSingle,
}: {
  sections: GitSection[]
  load: (file: GitFileChange, area: GitArea) => Promise<GitDiff>
  /** Git 状态的版本：变了就重读已经读过的段 */
  revision: unknown
  onBack: () => void
  /** 进单文件页（能改、能暂存、能看历史） */
  onSingle: (area: GitArea, path: string) => void
}) {
  useI18n()
  const count = sections.reduce((n, s) => n + s.files.length, 0)
  return (
    <div data-git-stacked className="flex min-h-0 flex-1 flex-col">
      <div className="flex h-10 shrink-0 items-center gap-1.5 px-2">
        <IconButton icon={ArrowLeft} label={tr('git.back')} size={28} iconSize={15} onClick={onBack} />
        <span className="text-list font-medium text-fg">{tr('git.stacked.title')}</span>
        <span className="text-meta text-fg-faint">{tr('git.stacked.count', { n: count })}</span>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {sections.map(section =>
          section.files.map(file => (
            <StackedFile
              key={`${section.area}:${file.path}`}
              file={file}
              area={section.area}
              areaLabel={tr(section.title)}
              load={load}
              revision={revision}
              onSingle={() => onSingle(section.area, file.path)}
            />
          )),
        )}
        <div className="h-24" />
      </div>
    </div>
  )
}

function StackedFile({
  file,
  area,
  areaLabel,
  load,
  revision,
  onSingle,
}: {
  file: GitFileChange
  area: GitArea
  areaLabel: string
  load: (file: GitFileChange, area: GitArea) => Promise<GitDiff>
  revision: unknown
  onSingle: () => void
}) {
  useI18n()
  const box = useRef<HTMLDivElement>(null)
  const nav = useRef<EditorView | null>(null)
  const [near, setNear] = useState(false)
  const [open, setOpen] = useState(true)
  const [diff, setDiff] = useState<GitDiff | null>(null)
  const [error, setError] = useState('')
  const { name, dir } = splitPath(file.path)

  // 滚到附近才读；读过一次就一直留着（来回滚不重读）
  useEffect(() => {
    const el = box.current
    if (!el || near) return
    const io = new IntersectionObserver(([e]) => e?.isIntersecting && setNear(true), { rootMargin: PRELOAD_MARGIN })
    io.observe(el)
    return () => io.disconnect()
  }, [near])
  useEffect(() => {
    if (!near || !open) return
    let gone = false
    setError('')
    load(file, area).then(
      next => !gone && setDiff(next),
      (e: Error) => !gone && setError(e.message),
    )
    return () => {
      gone = true
    }
    // 文件、区、状态版本变了才重读
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [near, open, file.path, file.code, area, revision])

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
    <div ref={box} data-git-stacked-file={file.path}>
      <div className="sticky top-0 z-10 flex h-9 items-center gap-1.5 border-b border-line-subtle bg-popover pr-1.5 pl-2">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(v => !v)}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
        >
          <ChevronDown
            size={14}
            strokeWidth={1.5}
            className={cn('shrink-0 text-fg-faint transition-transform duration-(--dur-fast)', !open && '-rotate-90')}
          />
          <span className="w-3.5 shrink-0 text-center font-mono text-label text-fg-muted">{file.code}</span>
          <span className="shrink-0 truncate text-list font-medium text-fg">{name}</span>
          {dir && <span className="min-w-0 truncate text-meta text-fg-faint">{dir}</span>}
          <span className="shrink-0 text-label text-fg-faint">· {areaLabel}</span>
        </button>
        {(file.insertions != null || file.deletions != null) && (
          <span className="shrink-0 text-meta tabular-nums">
            {!!file.insertions && <span className="text-success">+{file.insertions}</span>}
            {!!file.deletions && <span className="ml-1 text-danger">−{file.deletions}</span>}
          </span>
        )}
        <IconButton icon={FileCode2} label={tr('git.stacked.single')} size={26} iconSize={14} onClick={onSingle} />
      </div>
      {open && (
        <div className="border-b border-line-subtle">
          {error ? (
            <p className="px-3 py-2 text-meta text-danger">{translateMessage(error)}</p>
          ) : !diff ? (
            <div className="flex h-16 items-center justify-center text-fg-faint">{near && <Spinner size={14} />}</div>
          ) : note ? (
            <p className="px-3 py-2 text-meta text-fg-muted">{tr(note)}</p>
          ) : (
            <DiffEditor
              tabId={null}
              path={file.path}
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
