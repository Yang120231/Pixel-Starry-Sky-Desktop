import { describe, expect, it } from 'vitest'
import { pathToFileURL } from 'node:url'
import { join, resolve } from 'node:path'
import { isLocalPage } from './browser-ai'

describe('AI 只能碰本机的页面', () => {
  it('本机的 http(s) 地址算，长得像的不算', () => {
    for (const url of [
      'http://localhost:5173/a',
      'https://127.0.0.1:3000',
      'http://[::1]:3000',
      'http://app.localhost/',
    ])
      expect(isLocalPage(url, null), url).toBe(true)
    for (const url of [
      'https://github.com',
      'http://localhost.evil.com',
      'http://localhost@evil.com/',
      'http://127.0.0.1.evil.com',
      'chrome://settings',
      'javascript:alert(1)',
      '不是地址',
    ])
      expect(isLocalPage(url, null), url).toBe(false)
  })

  it('file:// 只算项目目录里面的', () => {
    const root = resolve('proj')
    expect(isLocalPage(pathToFileURL(join(root, 'dist', 'index.html')).href, root)).toBe(true)
    expect(isLocalPage(pathToFileURL(join(root, '..', 'other', 'a.html')).href, root)).toBe(false)
    expect(isLocalPage(pathToFileURL(root).href, root)).toBe(false)
    expect(isLocalPage(pathToFileURL(join(root, 'a.html')).href, null)).toBe(false)
  })
})
