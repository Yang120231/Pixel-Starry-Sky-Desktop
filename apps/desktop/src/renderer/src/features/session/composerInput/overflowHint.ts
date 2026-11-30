// 输入框内容超过高度上限、在框里滚动时的提示（docs/ui/composer-height.md §2）：
// 上面 / 下面还有内容时那一边渐隐（composerInput.css 按 data-more-up / data-more-down 画），右下角写光标在第几行、共几行。

export interface OverflowState {
  up: boolean
  down: boolean
  /** 内容放不下、正在框里滚动 */
  over: boolean
}

/** 差 1px 以内算到头：缩放比例不是整数时滚动位置会有小数 */
const EDGE = 1

export function overflowState(scroller: {
  scrollTop: number
  scrollHeight: number
  clientHeight: number
}): OverflowState {
  const over = scroller.scrollHeight > scroller.clientHeight + EDGE
  return {
    over,
    up: over && scroller.scrollTop > EDGE,
    down: over && scroller.scrollTop + scroller.clientHeight < scroller.scrollHeight - EDGE,
  }
}
