// 进度卡片开着时，对话里同一份计划的「待办」行不再重复显示（docs/ui/progress-card.md §13）。
// 卡片和待办行隔着好几层组件，用一个按计划 id 记数的小 store 连起来；同一个会话开在两个窗格时，任一边开着卡片两边都收。
import { useSyncExternalStore } from 'react'

const open = new Map<string, number>()
const listeners = new Set<() => void>()
const emit = (): void => listeners.forEach(fn => fn())

/** 卡片展开着（对话区里的，不含停靠在概况里的）：返回取消登记的函数 */
export function markProgressOpen(planId: string): () => void {
  open.set(planId, (open.get(planId) ?? 0) + 1)
  emit()
  return () => {
    const left = (open.get(planId) ?? 1) - 1
    if (left > 0) open.set(planId, left)
    else open.delete(planId)
    emit()
  }
}

export const isProgressOpen = (planId: string): boolean => open.has(planId)

export function useProgressOpen(planId: string): boolean {
  return useSyncExternalStore(
    fn => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    },
    () => open.has(planId),
    () => false,
  )
}
