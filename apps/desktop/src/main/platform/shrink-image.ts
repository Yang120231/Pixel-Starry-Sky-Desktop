// 网关转发 Codex 请求前把大图缩小（docs/ui/pixel-request-size.md §8.2）：Codex 自己缩到 2048 但 PNG 还是 PNG，
// 游戏 / 界面截图一张几 MB，每轮原样重发。这里缩到长边 ≤ 2048，不透明的转 JPEG。
// Codex 每次请求都带着同样的历史图片：按内容缓存，同一张图每次结果一样（提示缓存不会一直断）
import { createHash } from 'node:crypto'
import { nativeImage } from 'electron'
import { SHRINK_JPEG_QUALITY, shrinkSize } from '@pixelsky/protocol'

// 只缩 PNG：截图都是 PNG；JPEG（手机照片）带 EXIF 方向，nativeImage 解码不一定转正，重新编码会丢掉方向
const DATA_URL = /^data:image\/png;base64,/
/**
 * 缓存按缩完的总字节算，最近用过的留下：一个请求最多 64 MB，缩完的图合起来放得下，
 * 历史图片再多也不会每次请求都重缩一遍（每张几百毫秒，卡主进程）
 */
const CACHE_BYTES = 64 * 1024 * 1024
const cache = new Map<string, string | null>()
let cached = 0

/** BGRA 位图里有没有不透明以外的像素 */
export function opaque(bitmap: Buffer): boolean {
  for (let i = 3; i < bitmap.length; i += 4) if (bitmap[i] !== 255) return false
  return true
}

function shrink(dataUrl: string, prefix: string): string | null {
  const source = Buffer.from(dataUrl.slice(prefix.length), 'base64')
  const image = nativeImage.createFromBuffer(source)
  if (image.isEmpty()) return null
  const { width, height } = image.getSize()
  const size = shrinkSize(width, height)
  const resized = size.width === width ? image : image.resize({ ...size, quality: 'best' })
  // 有透明的仍存 PNG（转 JPEG 透明处会变黑），只靠缩尺寸省
  const jpeg = opaque(resized.toBitmap())
  const out = jpeg ? resized.toJPEG(SHRINK_JPEG_QUALITY) : resized.toPNG()
  return out.length < source.length ? `data:image/${jpeg ? 'jpeg' : 'png'};base64,${out.toString('base64')}` : null
}

/** 缩不了（不是 PNG、解不开、缩完不更小）返回 null */
export function shrinkDataUrl(dataUrl: string): string | null {
  const prefix = DATA_URL.exec(dataUrl)?.[0]
  if (!prefix) return null
  const key = createHash('sha1').update(dataUrl).digest('hex')
  if (cache.has(key)) {
    const hit = cache.get(key)!
    cache.delete(key)
    cache.set(key, hit)
    return hit
  }
  let result: string | null
  try {
    result = shrink(dataUrl, prefix)
  } catch {
    result = null
  }
  cache.set(key, result)
  cached += result?.length ?? 0
  for (const [oldest, value] of cache) {
    if (cached <= CACHE_BYTES) break
    cache.delete(oldest)
    cached -= value?.length ?? 0
  }
  return result
}
