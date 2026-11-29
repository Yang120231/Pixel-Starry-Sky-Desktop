import { describe, expect, it } from 'vitest'
import { trimOldImages } from './codex-images'

const img = (n: number) => ({ type: 'input_image', image_url: 'data:image/png;base64,' + 'A'.repeat(n) })

describe('trimOldImages', () => {
  it('从最早的图片开始换成文字，放得下就停；工具输出里的图也算', () => {
    const body = {
      input: [
        { type: 'message', role: 'user', content: [{ type: 'input_text', text: 'hi' }, img(1000)] },
        { type: 'function_call_output', output: [img(1000)] },
        { type: 'message', role: 'user', content: [img(1000)] },
      ],
    }
    const size = Buffer.byteLength(JSON.stringify(body))
    expect(trimOldImages(body, size, size - 1500)).toBe(2)
    expect(Buffer.byteLength(JSON.stringify(body))).toBeLessThanOrEqual(size - 1500)
    expect(JSON.stringify(body.input[0])).not.toContain('base64')
    expect(JSON.stringify(body.input[1])).not.toContain('base64')
    expect(JSON.stringify(body.input[2])).toContain('base64')
  })
  it('全换掉还放不下返回 null；不是内嵌数据的图不动', () => {
    const body = { input: [{ type: 'message', content: [{ type: 'input_text', text: 'x'.repeat(500) }, img(100)] }] }
    expect(trimOldImages(body, Buffer.byteLength(JSON.stringify(body)), 10)).toBeNull()
    const url = { input: [{ type: 'input_image', image_url: 'https://x/y.png' }] }
    expect(trimOldImages(url, 9999, 10)).toBeNull()
  })
})

describe('shrinkImages', () => {
  it('只把超过门槛的内嵌图交给 shrink，更小才换，并算出图片合计字节', async () => {
    const { shrinkImages } = await import('./codex-images')
    const body = {
      input: [
        { type: 'message', content: [img(2000), { type: 'input_text', text: 'hi' }] },
        { type: 'function_call_output', output: [{ ...img(500), detail: 'high' }] },
        { type: 'message', content: [img(3000)] },
      ],
    }
    const seen: number[] = []
    const result = shrinkImages(
      body,
      url => {
        seen.push(url.length)
        // 第二张大图「缩完」反而更大：不换
        return url.length > 2500 ? url + 'AAAA' : 'data:image/jpeg;base64,BBBB'
      },
      1000,
    )
    expect(seen).toHaveLength(2)
    expect(result.changed).toBe(1)
    expect((body.input[0].content as { image_url?: string }[])[0].image_url).toBe('data:image/jpeg;base64,BBBB')
    expect(JSON.stringify(body.input[1])).toContain('"detail":"high"')
    expect(result.before).toBe(img(2000).image_url.length + img(500).image_url.length + img(3000).image_url.length)
    expect(result.after).toBe(27 + img(500).image_url.length + img(3000).image_url.length)
  })
})
