import { describe, expect, it } from 'vitest'
import { runnableCommand } from './runCommand'

describe('runnableCommand', () => {
  it('一行的 shell 命令能跑，首尾空行不算', () => {
    expect(runnableCommand('bash', 'pnpm dev:demo\n')).toBe('pnpm dev:demo')
    expect(runnableCommand('PowerShell', '\n  npm run dev:demo  \n\n')).toBe('npm run dev:demo')
  })

  it('去掉行首的提示符', () => {
    expect(runnableCommand('sh', '$ git status')).toBe('git status')
    expect(runnableCommand('powershell', 'PS D:\\PixelSky> pnpm dev')).toBe('pnpm dev')
    expect(runnableCommand('cmd', 'D:\\PixelSky> dir')).toBe('dir')
  })

  it('多行、不是 shell、没标语言、只有提示符的不给', () => {
    expect(runnableCommand('bash', 'cd apps/desktop\nnpm run dev:demo')).toBeNull()
    expect(runnableCommand('ts', 'run()')).toBeNull()
    expect(runnableCommand(null, 'pnpm dev')).toBeNull()
    expect(runnableCommand('bash', '$ ')).toBeNull()
    expect(runnableCommand('bash', '   \n')).toBeNull()
  })
  it('带看不见的控制字符的不给：单独的 CR 进终端就是回车，ESC 能改写显示', () => {
    expect(runnableCommand('bash', 'echo hi\rrm -rf ~')).toBeNull()
    expect(runnableCommand('bash', 'echo \u001b[2Jhi')).toBeNull()
    expect(runnableCommand('bash', 'echo a\u2028b')).toBeNull()
    // Tab 照常
    expect(runnableCommand('powershell', 'Get-ChildItem\tC:\\')).toBe('Get-ChildItem\tC:\\')
  })
})
