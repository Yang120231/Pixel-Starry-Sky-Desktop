// Codex 请求里的图片：大图缩小（§8.2，shrinkImages）；超过网关上限时删旧图（docs/ui/pixel-request-size.md P2）：历史里的截图每轮原样 base64 重发，
// Codex 只按 token 判断压缩，字节先超；收到上下文超限后它也不一定能缩回来，会话就一直卡住。
// 从最早的图片开始换成一行文字，直到请求放得下。纯函数，改的是传进来的对象

const PLACEHOLDER = '[An earlier image was omitted to keep the request under the size limit]'

interface ImagePart {
  type: 'input_image'
  image_url: string
}

const isImage = (v: unknown): v is ImagePart =>
  !!v &&
  typeof v === 'object' &&
  (v as { type?: unknown }).type === 'input_image' &&
  typeof (v as { image_url?: unknown }).image_url === 'string'

/** 按出现顺序找出所有带内嵌数据的图片（消息内容、工具输出里的都算），记下所在的数组和位置 */
function collect(value: unknown, out: { list: unknown[]; index: number; bytes: number }[]): void {
  if (!Array.isArray(value)) {
    if (value && typeof value === 'object') for (const v of Object.values(value)) collect(v, out)
    return
  }
  value.forEach((item, index) => {
    if (isImage(item) && item.image_url.startsWith('data:'))
      out.push({ list: value, index, bytes: Buffer.byteLength(item.image_url) })
    else collect(item, out)
  })
}

/**
 * 请求里 data URL 超过 from 字节的图交给 shrink 换成更小的（docs/ui/pixel-request-size.md §8.2）；shrink 回 null 或不更小就不换。
 * 返回换了几张、所有内嵌图片换之前和之后合计多少字节（报错时写图片占多少）
 */
export function shrinkImages(
  body: { input?: unknown },
  shrink: (dataUrl: string) => string | null,
  from: number,
): { changed: number; before: number; after: number } {
  const images: { list: unknown[]; index: number; bytes: number }[] = []
  collect(body.input, images)
  let changed = 0,
    before = 0,
    after = 0
  for (const img of images) {
    before += img.bytes
    const part = img.list[img.index] as ImagePart
    const next = img.bytes > from ? shrink(part.image_url) : null
    if (next && next.length < part.image_url.length) {
      img.list[img.index] = { ...part, image_url: next }
      after += Buffer.byteLength(next)
      changed++
    } else after += img.bytes
  }
  return { changed, before, after }
}

/**
 * 把 body.input 里最早的图片换成文字，直到 JSON 不超过 limit 字节。
 * 返回换掉了几张；全部换掉还放不下返回 null（调用方照旧回上下文超限）
 */
export function trimOldImages(body: { input?: unknown }, size: number, limit: number): number | null {
  const images: { list: unknown[]; index: number; bytes: number }[] = []
  collect(body.input, images)
  const text = Buffer.byteLength(JSON.stringify({ type: 'input_text', text: PLACEHOLDER }))
  let left = size,
    dropped = 0
  for (const img of images) {
    if (left <= limit) break
    img.list[img.index] = { type: 'input_text', text: PLACEHOLDER }
    left -= img.bytes - text
    dropped++
  }
  return left <= limit ? dropped : null
}
