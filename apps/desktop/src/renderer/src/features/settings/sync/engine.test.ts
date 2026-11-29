import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { CloudSettings } from '../../../../../shared/types/settings-sync'

// 两台电脑共用一个假云端（docs/ui/settings-sync.md §6 S2）：每台电脑一份 localStorage、一份同步模块

// 每台电脑一个类：同步模块会包一层 Storage.prototype 的 setItem，两台不能共用
const storageClass = () =>
  class FakeStorage {
    private map = new Map<string, string>()
    getItem(k: string): string | null {
      return this.map.has(k) ? this.map.get(k)! : null
    }
    setItem(k: string, v: string): void {
      this.map.set(k, String(v))
    }
    removeItem(k: string): void {
      this.map.delete(k)
    }
  }
class FakeStorageEvent {
  constructor(
    public type: string,
    init: Record<string, unknown>,
  ) {
    Object.assign(this, init)
  }
}

function fakeCloud() {
  const settings: CloudSettings = {}
  let clock = 1000
  return {
    settings,
    pull: async () => ({ account: 'alice@example.com', settings: structuredClone(settings) }),
    push: async (changes: Record<string, unknown>) => {
      clock++
      for (const [k, v] of Object.entries(changes)) {
        if (v === null) delete settings[k]
        else settings[k] = { value: v, updatedAt: clock }
      }
      return { account: 'alice@example.com', settings: structuredClone(settings) }
    },
  }
}

async function computer(cloud: ReturnType<typeof fakeCloud>, preset: Record<string, string>) {
  const FakeStorage = storageClass()
  const storage = new FakeStorage()
  // 发出的 storage 事件：发的时候记下本机已经写好的配色和强调色
  const dispatched: { key: string; palette: string | null; accent: string | null }[] = []
  const logs: { message: string; data: unknown }[] = []
  for (const [k, v] of Object.entries(preset)) storage.setItem(k, v)
  // 扣费用的 Key 存在主进程（docs/ui/platform-key-mode.md）
  let keyMode = 'auto'
  const activate = () => {
    vi.stubGlobal('Storage', FakeStorage)
    vi.stubGlobal('StorageEvent', FakeStorageEvent)
    vi.stubGlobal('localStorage', storage)
    vi.stubGlobal('navigator', {})
    vi.stubGlobal('window', {
      addEventListener() {},
      dispatchEvent(e: { key: string }) {
        dispatched.push({
          key: e.key,
          palette: storage.getItem('pixelsky.palette'),
          accent: storage.getItem('pixelsky.accent'),
        })
      },
      pixelsky: {
        demo: false,
        log: { write: (_level: string, message: string, data: unknown) => logs.push({ message, data }) },
        settingsSync: { pull: cloud.pull, push: cloud.push, engine: async () => null, applyEngine: async () => null },
        account: {
          getState: async () => ({ status: 'signed-in', account: { email: 'alice@example.com' } }),
          onChange: () => () => {},
        },
        engine: { onEvent: () => () => {} },
        editor: { state: async () => ({ window: 'reuse' }), preferences: async () => ({}) },
        platformCatalog: { keyMode: async () => keyMode, setKeyMode: async (m: string) => (keyMode = m) },
      },
    })
  }
  activate()
  vi.resetModules()
  const sync = await import('./engine')
  sync.startSettingsSync()
  // 定时器是假的：启动后的自动同步不会自己跑，下面都显式 run()；只等账号状态回来
  for (let i = 0; i < 5; i++) await Promise.resolve()
  const run = async () => {
    activate()
    await sync.syncNow()
  }
  return {
    storage,
    dispatched,
    logs,
    sync,
    run,
    activate,
    keyMode: () => keyMode,
    setKeyMode: (m: string) => void (keyMode = m),
  }
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] })
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('两台电脑之间同步设置', () => {
  it('第一台上传、第二台恢复并能撤销，之后改动互相带过去；勿扰到某时不同步', async () => {
    const cloud = fakeCloud()
    const a = await computer(cloud, {
      'pixelsky.palette': 'dark',
      'pixelsky.notifications.v1': JSON.stringify({ enabled: true, dndUntil: 999 }),
      'pixelsky.window-size': 'local-only',
    })
    await a.run()
    expect(cloud.settings['desktop.palette']?.value).toBe('dark')
    expect(JSON.parse(cloud.settings['desktop.notifications']!.value as string)).toEqual({
      enabled: true,
      dndUntil: null,
    })
    // 不在白名单里的不传
    expect(Object.keys(cloud.settings).every(k => k.startsWith('desktop.'))).toBe(true)
    expect(JSON.stringify(cloud.settings)).not.toContain('local-only')

    const b = await computer(cloud, {
      'pixelsky.palette': 'light',
      'pixelsky.notifications.v1': JSON.stringify({ enabled: false, dndUntil: 555 }),
    })
    await b.run()
    expect(b.storage.getItem('pixelsky.palette')).toBe('dark')
    // 勿扰到某时保留本机的
    expect(JSON.parse(b.storage.getItem('pixelsky.notifications.v1')!)).toEqual({ enabled: true, dndUntil: 555 })
    // 撤销第一次恢复：写回同步前本机的值并上传
    b.activate()
    await b.sync.undoRestore()
    expect(b.storage.getItem('pixelsky.palette')).toBe('light')
    expect(cloud.settings['desktop.palette']?.value).toBe('light')

    // 第一台下次同步时跟着变
    await a.run()
    expect(a.storage.getItem('pixelsky.palette')).toBe('light')

    // 第一台改了强调色，第二台下次拉取时跟着变；恢复默认（删掉本机的值）也会带过去
    a.storage.setItem('pixelsky.accent', 'rose')
    await a.run()
    await b.run()
    expect(b.storage.getItem('pixelsky.accent')).toBe('rose')
    a.storage.removeItem('pixelsky.accent')
    await a.run()
    expect(cloud.settings['desktop.accent']).toBeUndefined()
    await b.run()
    expect(b.storage.getItem('pixelsky.accent')).toBeNull()

    // 扣费用的 Key：默认的自动不传；改成我的 Key 带过去，改回自动也带过去
    expect(cloud.settings['desktop.platform.keyMode']).toBeUndefined()
    a.setKeyMode('own')
    await a.run()
    await b.run()
    expect(b.keyMode()).toBe('own')
    a.setKeyMode('auto')
    await a.run()
    await b.run()
    expect(b.keyMode()).toBe('auto')
  })

  it('关掉某个分类后既不上传也不接收', async () => {
    const cloud = fakeCloud()
    const a = await computer(cloud, {
      'pixelsky.palette': 'dark',
      'pixelsky.keybindings': '{"x":1}',
      'pixelsky.settings-sync': JSON.stringify({ enabled: true, off: ['appearance'] }),
    })
    await a.run()
    expect(cloud.settings['desktop.palette']).toBeUndefined()
    expect(cloud.settings['desktop.keybindings']?.value).toBe('{"x":1}')
  })
})

describe('浅色 / 深色和动画只在本机', () => {
  it('不上传；云端旧版留下的值也不写回本机', async () => {
    const cloud = fakeCloud()
    cloud.settings['desktop.theme'] = { value: 'system', updatedAt: 1 }
    cloud.settings['desktop.motion'] = { value: 'off', updatedAt: 1 }
    cloud.settings['desktop.accent'] = { value: 'rose', updatedAt: 1 }
    const a = await computer(cloud, { 'pixelsky.theme': 'dark', 'pixelsky.motion': 'on' })
    await a.run()
    expect(a.storage.getItem('pixelsky.theme')).toBe('dark')
    expect(a.storage.getItem('pixelsky.motion')).toBe('on')
    expect(a.storage.getItem('pixelsky.accent')).toBe('rose')
    expect(cloud.settings['desktop.theme']?.value).toBe('system')

    // 之后本机改了也不传
    a.storage.setItem('pixelsky.theme', 'light')
    await a.run()
    expect(cloud.settings['desktop.theme']?.value).toBe('system')
  })
})

describe('写回本机', () => {
  it('几项都写完才发 storage 事件（界面只换一次），并记一行日志（只有键名）', async () => {
    const cloud = fakeCloud()
    const a = await computer(cloud, { 'pixelsky.palette': 'warm', 'pixelsky.accent': 'blue' })
    await a.run()
    const b = await computer(cloud, {})
    await b.run()
    a.storage.setItem('pixelsky.palette', 'cool')
    a.storage.setItem('pixelsky.accent', 'rose')
    await a.run()
    b.dispatched.length = 0
    b.logs.length = 0
    await b.run()
    expect(b.dispatched.map(d => d.key).sort()).toEqual(['pixelsky.accent', 'pixelsky.palette'])
    expect(b.dispatched.every(d => d.palette === 'cool')).toBe(true)
    expect(b.dispatched.every(d => d.accent === 'rose')).toBe(true)
    expect(b.logs).toEqual([
      {
        message: '设置云同步：用了云端的设置',
        data: { keys: expect.arrayContaining(['desktop.palette', 'desktop.accent']), restored: false },
      },
    ])
    expect(JSON.stringify(b.logs)).not.toContain('rose')

    // 云端没有变化：不写、不记
    b.logs.length = 0
    await b.run()
    expect(b.logs).toEqual([])
  })
})

describe('在别的窗口里开启同步', () => {
  it('负责同步的窗口收到「开启」后马上同步一次，不等下一次定时拉取', async () => {
    const cloud = fakeCloud()
    const FakeStorage = storageClass()
    const storage = new FakeStorage()
    storage.setItem('pixelsky.palette', 'dark')
    storage.setItem('pixelsky.settings-sync', JSON.stringify({ enabled: false, off: [] }))
    const listeners: Record<string, ((e: unknown) => void)[]> = {}
    vi.stubGlobal('Storage', FakeStorage)
    vi.stubGlobal('StorageEvent', FakeStorageEvent)
    vi.stubGlobal('localStorage', storage)
    vi.stubGlobal('navigator', {})
    vi.stubGlobal('window', {
      addEventListener(type: string, fn: (e: unknown) => void) {
        ;(listeners[type] ??= []).push(fn)
      },
      dispatchEvent() {},
      pixelsky: {
        demo: false,
        settingsSync: { pull: cloud.pull, push: cloud.push, engine: async () => null, applyEngine: async () => null },
        account: {
          getState: async () => ({ status: 'signed-in', account: { email: 'alice@example.com' } }),
          onChange: () => () => {},
        },
        engine: { onEvent: () => () => {} },
        editor: { state: async () => ({ window: 'reuse' }), preferences: async () => ({}) },
        platformCatalog: { keyMode: async () => 'auto', setKeyMode: async (m: string) => m },
      },
    })
    vi.resetModules()
    const sync = await import('./engine')
    sync.startSettingsSync()
    for (let i = 0; i < 5; i++) await Promise.resolve()
    // 启动时的那次：同步关着，什么都不传
    await vi.advanceTimersByTimeAsync(10)
    expect(cloud.settings['desktop.palette']).toBeUndefined()

    // 另一个窗口把同步打开了：这个窗口只收到 storage 事件
    storage.setItem('pixelsky.settings-sync', JSON.stringify({ enabled: true, off: [] }))
    for (const fn of listeners.storage ?? [])
      fn(new FakeStorageEvent('storage', { key: 'pixelsky.settings-sync', storageArea: storage, isTrusted: true }))
    await vi.waitFor(() => expect(cloud.settings['desktop.palette']?.value).toBe('dark'))
  })
})
