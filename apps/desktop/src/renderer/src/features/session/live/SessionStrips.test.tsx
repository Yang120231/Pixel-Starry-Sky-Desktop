import { describe, expect, it, vi } from 'vitest'
import { renderToStaticMarkup } from 'react-dom/server'
vi.hoisted(() => {
  ;(globalThis as { window?: unknown }).window ??= {
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }
})
import { I18nProvider } from '@/i18n/I18nProvider'
import { tr } from '../../../i18n/core'
import { TaskStrip } from './SessionStrips'

const tasks = [{ id: 't', kind: 'local_bash', description: 'npm run dev', message: 'ready on http://localhost:5173/' }]
const render = (props: Partial<Parameters<typeof TaskStrip>[0]>): string =>
  renderToStaticMarkup(
    <I18nProvider>
      <TaskStrip sessionId="s" tasks={tasks} {...props} />
    </I18nProvider>,
  )

describe('TaskStrip', () => {
  it('对话里的任务条：本机传了 onOpenPort 带端口打开按钮，远端没传时不带', () => {
    const remote = render({})
    expect(remote).toContain('rounded-xl')
    expect(remote).not.toContain('lucide-globe')
    const local = render({ onOpenPort: () => {} })
    expect(local).toContain('rounded-xl')
    expect(local).toContain('lucide-globe')
    expect(local).toContain(':5173')
  })
  // docs/ui/overview-tasks.md：和项目服务同一种画法
  it('概况里：不要卡片框，一个任务一块、两行；进度里写着本机地址才带端口胶囊；操作是图标按钮', () => {
    const html = render({ bare: true, onOpenPort: () => {} })
    expect(html).not.toContain('shadow-sm')
    expect(html).toContain('data-overview-task')
    expect(html).toContain('lucide-external-link')
    expect(html).toContain(':5173')
    // 输出、停止换成了带名字的图标按钮
    expect(html).toContain(`aria-label="${tr('session.live.SessionStrips.output')}"`)
    expect(html).toContain(`aria-label="${tr('session.Composer.stop')}"`)
    expect(render({ bare: true, onOpenPort: () => {}, tasks: [{ ...tasks[0], message: null }] })).not.toContain(
      'lucide-external-link',
    )
  })
})
