// 代码块的「在终端里运行」（docs/ui/code-run-button.md）：只给一行的 shell 命令。
// 运行本身由会话页通过 RunCommandContext 提供（ui/ 不碰终端），没有提供的地方（文件预览、设置页）不显示按钮
import { createContext } from 'react'

/** enter 为 false：只把命令填进终端、不回车（Shift+点） */
export type RunCommand = (command: string, enter: boolean) => Promise<void>

export const RunCommandContext = createContext<RunCommand | null>(null)

/** 认作 shell 的语言标注（```bash 里的 bash），小写比 */
const SHELL_LANGS = new Set([
  'bash',
  'sh',
  'zsh',
  'shell',
  'console',
  'powershell',
  'pwsh',
  'ps1',
  'cmd',
  'bat',
  'batch',
])

/** 行首的提示符：$ 、> 、PS D:\x> 、C:\x> */
const PROMPT = /^(?:\$|>|PS [^>\n]*>|[A-Za-z]:\\[^>\n]*>)(?:\s+|$)/

/** 这个代码块能运行时返回要跑的命令（去掉提示符），否则 null：不是 shell、去掉首尾空行后不止一行、是空的 */
export function runnableCommand(lang: string | null, code: string): string | null {
  if (!lang || !SHELL_LANGS.has(lang.toLowerCase())) return null
  const lines = code.split(/\r?\n/).filter(line => line.trim() !== '')
  if (lines.length !== 1) return null
  const command = lines[0]!.trim().replace(PROMPT, '').trim()
  return command || null
}
