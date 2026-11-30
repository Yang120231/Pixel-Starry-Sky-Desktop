// 「下一步」框的 MCP 服务（docs/ui/next-step.md）：AI 每轮结束时调 wrap_up，填总结、一个问题和 1–2 个回复按钮。
// 这里只校验并把内容编进工具结果（shared/wrapUp.ts），界面从工具条目里取回来画框；不改任何状态，所以免批准。
// 跟着引擎设置里的「任务进行中允许提问」：关掉就不挂。HTTP 部分在 local-mcp.ts。
import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js'
import type { EngineConfig, SessionRecord } from '@pixelsky/protocol'
import { ACTION_MAX, ACTIONS_MAX, ASK_MAX, RECAP_MAX, cleanWrapUp, encodeWrapUp } from '../../shared/wrapUp'
import { machineOf } from '../machines/identity'
import { READ_ONLY, localMcpHttp, toolText as text, type LocalMcpEntry, type ToolArgs } from './local-mcp'

export const TURN_SERVER_NAME = 'pixelsky_turn'

export interface TurnContext {
  engine: { engineConfig(): EngineConfig } | null
}

export interface TurnServer {
  entry(record: SessionRecord): Promise<LocalMcpEntry | null>
  close(): void
}

const WHEN =
  '这一轮改了文件、跑了命令或做完多步工作时，在写最后一段回复之前调用一次 wrap_up；只是回答问题、闲聊时不用。'

const TOOL = {
  name: 'wrap_up',
  description:
    WHEN +
    'recap 写两三句：现在什么变了，还有什么没做、没验证。' +
    '只有下一步要用户拿主意时（选方案、要不要提交 / 推送 / 继续修）才填 ask 和 actions，界面会在输入框上方显示这个问题和按钮；' +
    '没有要用户定的事就只填 recap，界面什么也不显示。调用之后照常写完你的回复，回复里不要再问一遍同一个问题。',
  inputSchema: {
    type: 'object',
    properties: {
      recap: { type: 'string', minLength: 1, maxLength: RECAP_MAX, description: '两三句总结，说给用户听' },
      ask: {
        type: 'string',
        maxLength: ASK_MAX,
        description: '要用户定的一件事，一句话；不写理由，不列选项（选项在 actions 里）',
      },
      actions: {
        type: 'array',
        minItems: 1,
        maxItems: ACTIONS_MAX,
        items: { type: 'string', minLength: 1, maxLength: ACTION_MAX },
        description: '1–2 个按钮的文字（几个字），是用户对 ask 的回答，点了就当作用户发这句话；第一个是你推荐的',
      },
    },
    required: ['recap'],
  },
  annotations: { title: 'wrap_up', ...READ_ONLY },
}

/** 这个会话挂不挂：本机会话，且所用引擎开着「任务进行中允许提问」 */
export function turnEnabled(record: SessionRecord, config: EngineConfig | null | undefined): boolean {
  if (!config || machineOf(record.id) !== 'local') return false
  return (config[record.engine] as { askQuestions?: boolean } | undefined)?.askQuestions !== false
}

function mcpServer(): Server {
  const server = new Server(
    { name: TURN_SERVER_NAME, version: '1.0.0' },
    { capabilities: { tools: {} }, instructions: WHEN },
  )
  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [TOOL] }))
  server.setRequestHandler(CallToolRequestSchema, async request => {
    if (request.params.name !== TOOL.name) return text(`没有这个工具：${request.params.name}`, true)
    try {
      const value = cleanWrapUp((request.params.arguments ?? {}) as ToolArgs)
      return text(value ? `已显示给用户。\n${encodeWrapUp(value)}` : '已记下；没有要用户定的事，界面不显示。')
    } catch (error) {
      return text(error instanceof Error ? error.message : String(error), true)
    }
  })
  return server
}

export function turnServer(ctx: TurnContext): TurnServer {
  const http = localMcpHttp(() => mcpServer())
  return {
    entry: async record => (turnEnabled(record, ctx.engine?.engineConfig()) ? http.entry(record.id) : null),
    close: () => http.close(),
  }
}
