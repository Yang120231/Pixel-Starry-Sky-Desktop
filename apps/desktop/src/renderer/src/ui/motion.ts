// 动画开关和通用的进场、展开动画（ui/ 和 features/ 都用；features/panes/motion.ts 转出给原来的调用方）。
// 动画开关：跟随 设置 → 外观 → 动画（<html data-motion="on | system | off">，docs/ui/settings.md §3.1）

/** 现在要不要做动画 */
export function motionEnabled(): boolean {
  const mode = document.documentElement.dataset.motion ?? 'on'
  if (mode === 'off') return false
  if (mode === 'system') return !window.matchMedia('(prefers-reduced-motion: reduce)').matches
  return true
}

/** 读设计变量里的时长（如 --dur-expand: 240ms）；读不到用默认值 */
export function cssDuration(name: '--dur-expand' | '--dur-collapse', fallback: number): number {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  const n = parseFloat(raw)
  if (!Number.isFinite(n)) return fallback
  return raw.endsWith('ms') ? n : raw.endsWith('s') ? n * 1000 : n
}

export const EASE_OUT = 'cubic-bezier(0.21, 0.47, 0.32, 0.98)'

/** 对话里新出现的条目、流式新到的一段（docs/ui/motion-v2.md §1、§2）：淡入，rise 不为 0 时同时上移 */
export function enterIn(el: Element, duration: number, rise: number): void {
  el.animate(
    [
      { opacity: 0, transform: rise ? `translateY(${rise}px)` : 'none' },
      { opacity: 1, transform: 'none' },
    ],
    { duration, easing: EASE_OUT },
  )
}

/** 展开时超过这么多行就不做高度过渡：一次排版几百行，逐帧改高度会掉帧 */
export const EXPAND_MAX_ROWS = 40

/**
 * 展开（docs/ui/motion-v2.md §3）：从 from 的高度长到现在的高度，from 为 0 时同时淡入。
 * 只动展开；收起直接收（收起时内容已经卸载，要延后卸载才动得了）。动的是高度，所以行多时不做
 */
export function expandFrom(el: HTMLElement, from: number): void {
  if (!motionEnabled() || el.querySelectorAll('[data-search-item]').length > EXPAND_MAX_ROWS) return
  const to = el.offsetHeight
  if (to - from < 2) return
  const overflow = el.style.overflow
  el.style.overflow = 'hidden'
  const animation = el.animate(
    [
      { height: `${from}px`, opacity: from ? 1 : 0 },
      { height: `${to}px`, opacity: 1 },
    ],
    { duration: cssDuration('--dur-expand', 240), easing: EASE_OUT },
  )
  const restore = (): void => {
    el.style.overflow = overflow
  }
  animation.onfinish = restore
  animation.oncancel = restore
}
