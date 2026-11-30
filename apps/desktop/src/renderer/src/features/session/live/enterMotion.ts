// 对话里新出现的条目淡入并上移一点（docs/ui/motion-v2.md §2）。
// 按条目 id 判断「新」：打开会话时已有的、往上翻补出来的、展开执行块露出来的都是旧 id，不动；
// 只有这次看着它出现的才动。一次来太多（切查看模式、重连补了一批）不动
import { useLayoutEffect, useRef, type RefObject } from 'react'
import type { Item } from '@pixelsky/protocol'
import { enterIn, motionEnabled } from '@/features/panes/motion'

/** 一次新出现超过这么多条就不动 */
export const ENTER_MAX = 6
export const ENTER_MS = 160
export const ENTER_RISE = 6

/** 这次接在末尾新出现的条目 id：上次最后一条已知条目之后的；上次是 null（刚打开）时没有新的。往前补的更早的不算 */
export function newItemIds(prev: ReadonlySet<string> | null, items: readonly Item[]): string[] {
  if (!prev) return []
  const last = items.findLastIndex(i => prev.has(i.id))
  // 一条都对不上（整批换掉了，比如同一个视图换了会话）：不是接着出现的
  if (last < 0 && prev.size > 0) return []
  return items.slice(last + 1).map(i => i.id)
}

/** items 为 null：会话还没读出来（读出来的第一批都算已有的，不动）；scope 变了（换了会话）从头算 */
export function useEnterNewItems(
  root: RefObject<HTMLElement | null>,
  items: readonly Item[] | null,
  scope: string | null,
): void {
  const seen = useRef<Set<string> | null>(null)
  const seenScope = useRef(scope)
  useLayoutEffect(() => {
    if (seenScope.current !== scope) {
      seenScope.current = scope
      seen.current = null
    }
    if (!items) return
    const fresh = newItemIds(seen.current, items)
    seen.current = new Set(items.map(i => i.id))
    const el = root.current
    if (!el || !fresh.length || fresh.length > ENTER_MAX || document.hidden || !motionEnabled()) return
    for (const id of fresh) {
      const row = el.querySelector(`[data-search-item="${CSS.escape(id)}"]`)
      if (row && typeof row.animate === 'function') enterIn(row, ENTER_MS, ENTER_RISE)
    }
    // 条目数变了才比（流式时同一条的文字在变，不用每次都比）
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items?.length, scope])
}
