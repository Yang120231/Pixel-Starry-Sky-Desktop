// 让 AI 用内置浏览器（docs/ui/browser-mcp.md）：在一个网页（WebContents）上读内容、点击、输入。
// 这里只碰传进来的 WebContents，不认识工作区和会话：哪个会话能用哪一页由 browser.ts 的 aiApi 和 engine/browser-mcp.ts 管。
import type { WebContents } from 'electron'
import type { BrowserCapture, BrowserIssueEntry } from '../../shared/types/project-browser'
import { fileURLToPath } from 'node:url'
import { isAbsolute, relative } from 'node:path'

/** browser.ts 给 engine/browser-mcp.ts 用的那几件事（挂在 AppContext.browserAi 上）；sessionId 决定是哪个工作区 */
export interface BrowserAi {
  /** 在这个会话的工作区里打开本机地址（AI 用同一个网页标签，再打开就是换地址 / 刷新），等加载完 */
  open(sessionId: string, url: string): Promise<{ url: string; title: string; error: string | null }>
  read(sessionId: string): Promise<PageContent>
  issues(sessionId: string): BrowserIssueEntry[]
  capture(sessionId: string, full: boolean): Promise<BrowserCapture>
  click(sessionId: string, ref: unknown): Promise<{ url: string; title: string }>
  type(sessionId: string, ref: unknown, text: unknown, submit: boolean): Promise<{ url: string; title: string }>
}

export const READ_TEXT_MAX = 12_000
export const READ_ELEMENTS_MAX = 60
export const TYPE_MAX = 2000

/**
 * 只让 AI 碰本机的页面：localhost / 127.0.0.1 / [::1] 上的 http(s)，和项目目录里的 file://。
 * 内置浏览器里可能有用户登录过的别的网站，那些一律不读、不操作（第一版不做「别的网站先问」）。
 */
export function isLocalPage(url: string, root: string | null): boolean {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return false
  }
  if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
    const host = parsed.hostname.toLowerCase()
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.localhost')
  }
  if (parsed.protocol !== 'file:' || !root) return false
  try {
    const inside = relative(root, fileURLToPath(parsed))
    return !!inside && !inside.startsWith('..') && !isAbsolute(inside)
  } catch {
    return false
  }
}

export interface PageElement {
  /** 这次读取里的编号，click / type 用它指元素（页面变了要重新读） */
  ref: number
  /** button / link / input / select / textarea */
  kind: string
  text: string
}

export interface PageContent {
  url: string
  title: string
  text: string
  /** 文字太长截断了 */
  truncated: boolean
  elements: PageElement[]
}

// 页面里跑的脚本：读可见文字，给能点、能填的元素编号（编号记在页面的 window 上，click / type 按编号找回元素）。
// 密码框的内容不读；元素的文字取可见文字、aria-label、placeholder、value（密码除外）里第一个有的。
const READ_SCRIPT = `(() => {
  const visible = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el); return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' }
  const label = el => {
    const own = (el.innerText || '').replace(/\\s+/g, ' ').trim()
    if (own) return own
    const aria = el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder') || el.getAttribute('name') || ''
    if (aria) return aria.trim()
    return el.type === 'password' ? '' : String(el.value || '').trim()
  }
  const kind = el => {
    const tag = el.tagName.toLowerCase()
    if (tag === 'a') return 'link'
    if (tag === 'input') return ['button', 'submit', 'reset'].includes(el.type) ? 'button' : el.type === 'checkbox' || el.type === 'radio' ? el.type : 'input'
    if (tag === 'select' || tag === 'textarea' || tag === 'button') return tag
    return el.getAttribute('role') || 'button'
  }
  const found = [...document.querySelectorAll('a[href], button, input:not([type=hidden]), select, textarea, [role=button], [role=link], [role=tab], [role=menuitem], [role=checkbox]')]
    .filter(el => visible(el) && !el.disabled)
    .slice(0, ${READ_ELEMENTS_MAX})
  window.__pixelskyAiRefs = found
  const text = (document.body ? document.body.innerText : '').replace(/\\n{3,}/g, '\\n\\n').trim()
  return {
    url: location.href,
    title: document.title,
    text: text.slice(0, ${READ_TEXT_MAX}),
    truncated: text.length > ${READ_TEXT_MAX},
    elements: found.map((el, i) => ({ ref: i + 1, kind: kind(el), text: label(el).slice(0, 80) })),
  }
})()`

export async function readPage(wc: WebContents): Promise<PageContent> {
  return (await wc.executeJavaScript(READ_SCRIPT, true)) as PageContent
}

/** 按编号找回元素，滚到看得见的地方，返回它中心点在视口里的位置；找不到（页面变过、没读过）时为 null */
const locate = (ref: number): string => `(() => {
  const el = (window.__pixelskyAiRefs || [])[${ref - 1}]
  if (!el || !el.isConnected) return null
  el.scrollIntoView({ block: 'center', inline: 'center' })
  const r = el.getBoundingClientRect()
  if (r.width <= 0 || r.height <= 0) return null
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), tag: el.tagName.toLowerCase(), type: el.type || '', editable: el.isContentEditable }
})()`

interface Located {
  x: number
  y: number
  tag: string
  type: string
  editable: boolean
}

const STALE = '找不到这个编号的元素：页面可能变过了，先用 browser_read 重新读一遍。'

function checkRef(ref: unknown): number {
  if (typeof ref !== 'number' || !Number.isInteger(ref) || ref < 1 || ref > READ_ELEMENTS_MAX)
    throw new Error('ref 要是 browser_read 给出的元素编号')
  return ref
}

/** 用真实的鼠标事件点元素的中心（和用户点一样会触发悬停、聚焦、表单提交） */
export async function clickElement(wc: WebContents, rawRef: unknown): Promise<void> {
  const at = (await wc.executeJavaScript(locate(checkRef(rawRef)), true)) as Located | null
  if (!at) throw new Error(STALE)
  // 刚滚过去：等合成器跟上再发鼠标事件，不然按的是滚动前的位置
  await new Promise(r => setTimeout(r, 60))
  const point = { x: at.x, y: at.y, button: 'left' as const, clickCount: 1 }
  wc.sendInputEvent({ type: 'mouseMove', x: at.x, y: at.y })
  wc.sendInputEvent({ type: 'mouseDown', ...point })
  wc.sendInputEvent({ type: 'mouseUp', ...point })
}

/** 点进输入框，清掉原来的内容再输入；submit 时最后按一下回车 */
export async function typeInto(wc: WebContents, rawRef: unknown, rawText: unknown, submit: boolean): Promise<void> {
  if (typeof rawText !== 'string') throw new Error('缺少参数 text（要输入的文字）')
  if (rawText.length > TYPE_MAX) throw new Error(`text 太长（最多 ${TYPE_MAX} 字）`)
  const ref = checkRef(rawRef)
  const at = (await wc.executeJavaScript(locate(ref), true)) as Located | null
  if (!at) throw new Error(STALE)
  const fillable =
    at.editable ||
    at.tag === 'textarea' ||
    (at.tag === 'input' && !['button', 'submit', 'reset', 'checkbox', 'radio', 'file'].includes(at.type))
  if (!fillable) throw new Error('这个元素不能输入文字（要是输入框或文本框）')
  await clickElement(wc, ref)
  // 点了以后光标不在这个输入框里（被别的东西盖住了）：直接聚焦；还不行就不输，免得字打到别处
  const focused = (await wc.executeJavaScript(
    `(() => { const el = (window.__pixelskyAiRefs || [])[${ref - 1}]; if (el && document.activeElement !== el) el.focus(); return !!el && document.activeElement === el })()`,
    true,
  )) as boolean
  if (!focused) throw new Error('没能把光标放进这个输入框，没有输入。')
  // 全选再输入：替换原来的内容，和用户「点进去、全选、打字」一样
  wc.selectAll()
  await wc.insertText(rawText)
  if (submit) {
    wc.sendInputEvent({ type: 'keyDown', keyCode: 'Return' })
    wc.sendInputEvent({ type: 'char', keyCode: '\r' })
    wc.sendInputEvent({ type: 'keyUp', keyCode: 'Return' })
  }
}

/** 等这一页加载完（最多等 ms 毫秒）：打开、点击之后读页面前用 */
export async function settle(wc: WebContents, ms = 8000): Promise<void> {
  const deadline = Date.now() + ms
  // 点击引起的跳转不是马上开始：先给页面一点时间
  await new Promise(r => setTimeout(r, 150))
  while (!wc.isDestroyed() && wc.isLoadingMainFrame() && Date.now() < deadline)
    await new Promise(r => setTimeout(r, 100))
}
