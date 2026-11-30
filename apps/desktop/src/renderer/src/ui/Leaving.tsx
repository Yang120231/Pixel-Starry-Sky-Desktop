import { useLayoutEffect, useReducer, useRef, type ReactNode } from 'react'
import { cssDuration, EASE_OUT, motionEnabled } from '@/ui/motion'

/**
 * 卡片离场（docs/ui/motion-v2.md §5）：children 从有变成没有时，把最后一次的内容多留一会儿，
 * 淡出、下沉一点、把占的高度收掉再卸载；这期间不能点（inert）。children 又有了就立刻换成新的。
 * 动画关闭时直接卸载，和以前一样
 */
export function Leaving({ children }: { children: ReactNode }) {
  const present = !!children
  const last = useRef<ReactNode>(null)
  const box = useRef<HTMLDivElement>(null)
  const running = useRef<Animation | null>(null)
  const leaving = !present && last.current !== null
  const [, refresh] = useReducer((n: number) => n + 1, 0)
  if (present) last.current = children

  useLayoutEffect(() => {
    if (present) {
      running.current?.cancel()
      running.current = null
      return
    }
    const el = box.current
    if (!last.current || !el) return
    const done = (): void => {
      last.current = null
      refresh()
    }
    if (!motionEnabled() || typeof el.animate !== 'function') return done()
    const animation = el.animate(
      [
        { height: `${el.offsetHeight}px`, opacity: 1, transform: 'none' },
        { height: '0px', opacity: 0, transform: 'translateY(4px) scale(0.985)' },
      ],
      // forwards：结束后停在收起的样子，直到内容卸载；不然结束那一帧会先弹回原高度再消失。下次有内容时取消
      { duration: cssDuration('--dur-collapse', 170), easing: EASE_OUT, fill: 'forwards' },
    )
    running.current = animation
    animation.onfinish = done
  }, [present])

  if (!present && !leaving) return null
  return (
    // flow-root：卡片的下外边距算进高度，收高度时一起收掉
    <div ref={box} className={leaving ? 'flow-root overflow-hidden' : 'flow-root'} inert={leaving || undefined}>
      {present ? children : leaving ? last.current : null}
    </div>
  )
}
