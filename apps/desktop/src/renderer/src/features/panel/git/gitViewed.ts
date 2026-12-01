// 改动页「连着看」里按文件标「看过了」（docs/ui/changes-stacked.md §4）：记下看的时候这个文件差异的版本，
// 之后差异变了（又被改了）就不再算看过。存本机，按工作区和比较对象分开；只留最近的一批，旧的丢掉。

/** 最多记这么多条，超出时丢最早的 */
export const VIEWED_MAX = 500

export type ViewedMap = Record<string, string>

export const viewedKey = (workspace: string, mode: string, area: string, path: string): string =>
  `${workspace}|${mode}|${area}|${path}`

/** 看过了：记下的版本和现在的一样；版本还不知道（差异没读）时不算 */
export const isViewed = (map: ViewedMap, key: string, version: string | undefined): boolean =>
  version !== undefined && map[key] === version

/** 切换看过了：看过的取消；没看过（或版本变了）的记下现在的版本。返回新的表，原表不动 */
export function toggleViewed(map: ViewedMap, key: string, version: string): ViewedMap {
  const next = { ...map }
  if (next[key] === version) {
    delete next[key]
    return next
  }
  delete next[key]
  next[key] = version
  const keys = Object.keys(next)
  for (const old of keys.slice(0, Math.max(0, keys.length - VIEWED_MAX))) delete next[old]
  return next
}

/** 差异文本的指纹（这一轮的改动没有 Git 的版本号，按内容算）：djb2 */
export function textVersion(text: string): string {
  let h = 5381
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0
  return `t${text.length}:${(h >>> 0).toString(36)}`
}
