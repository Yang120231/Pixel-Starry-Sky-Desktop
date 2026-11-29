// 中途打开的窗口（外置的设置）接上别的窗口发起的安装（docs/ui/engine-update.md §6）
import { describe, expect, it, vi } from 'vitest'
import type { EngineJob, HostEvent } from '@pixelsky/protocol'

let push: (e: HostEvent) => void = () => {}
const job = (phase: EngineJob['phase']): EngineJob => ({
  engine: 'claude',
  action: 'install',
  phase,
  startedAt: 1000,
  line: null,
  error: null,
})
vi.mock('react', () => ({
  // 不起 React：订阅一下，直接读当前值
  useSyncExternalStore: (subscribe: (fn: () => void) => void, get: () => unknown) => (subscribe(() => {}), get()),
}))
vi.mock('@/features/engine', () => ({
  bridge: {
    onEvent: (cb: (e: HostEvent) => void) => (push = cb),
    running: async () => ({ jobs: [job('download')], logins: [] }),
  },
}))
const { useEngineUpdate } = await import('./engineUpdate')

describe('别的窗口发起的安装', () => {
  it('打开时接上进度；推来的不被查到的旧的盖；装完不卡在「安装中」', async () => {
    useEngineUpdate('claude')
    await new Promise(r => setTimeout(r, 0))
    expect(useEngineUpdate('claude')).toMatchObject({ updating: true, job: { phase: 'download' } })
    push({ kind: 'engine_job', job: job('install') })
    push({ kind: 'engine_job', job: job('done') })
    expect(useEngineUpdate('claude')).toMatchObject({ updating: false, job: { phase: 'done' } })
  })
})
