import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
import { I18nProvider } from '@/i18n/I18nProvider'
import { setCurrentLocale } from '@/i18n/core'

let snapshots: Record<string, unknown> = {}
vi.mock('@/features/engine', () => ({
  bridge: { setConfig: vi.fn() },
  useEngineState: (sel: (s: unknown) => unknown) => sel({ snapshots }),
}))

import { AgnesStatusRow } from './AgnesStatusRow'

const advisor = {
  evaluator: null,
  dispatchMode: 'suggest' as const,
  models: [null, null, null, null] as [null, null, null, null],
}
const render = (extra: Record<string, unknown> = {}): string => {
  vi.stubGlobal('localStorage', { getItem: () => 'zh-CN', setItem: () => undefined })
  return renderToStaticMarkup(
    <I18nProvider>
      <AgnesStatusRow advisor={{ ...advisor, ...extra }} onError={() => {}} />
    </I18nProvider>,
  )
}
afterEach(() => {
  vi.unstubAllGlobals()
  setCurrentLocale('zh-CN')
  snapshots = {}
})

describe('Agnes 卡上的「最近一次」（docs/ui/codex-subagent-model.md §11.5）', () => {
  it('没开过 Codex 会话：不显示', () => {
    expect(render()).toBe('')
  })

  it('登记指向别处：写出位置，给替换和复制命令；同意过就改成等重开', () => {
    snapshots = {
      s: {
        record: { title: '百味纪 GUI' },
        flags: { agnes: { at: Date.now(), issue: { kind: 'foreign', location: 'https://x/fork' } } },
      },
    }
    const html = render()
    expect(html).toContain('data-agnes-status="foreign"')
    expect(html).toContain('https://x/fork')
    expect(html).toContain('百味纪 GUI')
    expect(html).toContain('改用像素星空自带的')
    expect(html).toContain('复制命令')
    const approved = render({ replaceRegistration: 'https://x/fork' })
    expect(approved).not.toContain('改用像素星空自带的')
    expect(approved).toContain('重新打开 Codex 会话后生效')
  })

  it('正常：一行绿字', () => {
    snapshots = { s: { record: { title: 'A' }, flags: { agnes: { at: Date.now(), issue: null } } } }
    expect(render()).toContain('最近一次正常')
  })
})
