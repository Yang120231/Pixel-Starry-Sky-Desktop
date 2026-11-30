import { useLayoutEffect, useRef } from 'react'
import { expandFrom } from '@/ui/motion'

/**
 * 展开时的高度过渡（docs/ui/motion-v2.md §3）：ref 挂在展开后才有内容的那个容器上。
 * 点开之前调一下 capture() 记下容器当时的高度（没挂载是 0）。没调过的（搜索跳转、状态行把它打开）不动：
 * 搜索要滚到里面的条目，高度还在变会滚错位置
 */
export function useExpandMotion<T extends HTMLElement>(open: boolean) {
  const ref = useRef<T>(null)
  const from = useRef<number | null>(null)
  const was = useRef(open)
  useLayoutEffect(() => {
    const opened = open && !was.current
    was.current = open
    const start = from.current
    from.current = null
    if (opened && start !== null && ref.current) expandFrom(ref.current, start)
  }, [open])
  return {
    ref,
    capture: (): void => {
      from.current = ref.current?.offsetHeight ?? 0
    },
  }
}
