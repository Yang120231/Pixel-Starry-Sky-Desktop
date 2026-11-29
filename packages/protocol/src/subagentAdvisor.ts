export const MAX_ADVISOR_EXTRA_MODELS = 8
export const ADVISOR_DIFFICULTIES = ['light', 'medium', 'difficult', 'expert'] as const
export type AdvisorDifficulty = (typeof ADVISOR_DIFFICULTIES)[number]

/** Does not change the main model or initiate delegated work. */
export interface SubagentAdvisor {
  evaluator: string | null
  /** Use the native PreToolUse plugin instead of pre-turn evaluation when set. */
  dispatchMode?: 'suggest' | 'force'
  /** Opt in to sharing the configured candidates with the remote evaluator. */
  evaluatorPicksModel?: true
  /** Explicit additions to the opt-in evaluator pool, without a fixed tier. */
  extraModels?: string[]
  /**
   * 用户在设置卡上同意替换的 Codex 里 Agnes 登记位置（docs/ui/codex-subagent-model.md §11）：
   * 下次开会话时，现在登记的位置和它完全一样才替换成像素星空自带的
   */
  replaceRegistration?: string
  /** Light, medium, difficult, expert. The fourth slot may be absent in older settings. */
  models: [string | null, string | null, string | null, (string | null)?]
}

/**
 * Codex 子智能体可能用到的模型（docs/ui/codex-subagent-model.md §10）：设置里指定的模型、Agnes 各档和额外候选。
 * 经平台线路 / 自定义接口时，网关按它放行子智能体的请求，启动时也按它把线路里有的补进模型目录
 */
export function codexSubagentModels(o: {
  subagentModel?: string | null
  subagentAdvisor?: SubagentAdvisor | null
}): string[] {
  const a = o.subagentAdvisor
  return [
    ...new Set([o.subagentModel, ...(a?.models ?? []), ...(a?.extraModels ?? [])].filter((m): m is string => !!m)),
  ]
}

export function parseSubagentAdvisor(value: unknown): SubagentAdvisor | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const { evaluator, models, evaluatorPicksModel, extraModels, dispatchMode, replaceRegistration } = value as Record<
    string,
    unknown
  >
  const model = (id: unknown): id is string | null =>
    id === null || (typeof id === 'string' && /^[A-Za-z0-9][A-Za-z0-9._:/-]{0,199}$/.test(id))
  if (!model(evaluator) || !Array.isArray(models) || ![3, 4].includes(models.length) || !models.every(model))
    return null
  if (dispatchMode !== undefined && dispatchMode !== 'suggest' && dispatchMode !== 'force') return null
  if (evaluatorPicksModel !== undefined && typeof evaluatorPicksModel !== 'boolean') return null
  if (
    replaceRegistration !== undefined &&
    (typeof replaceRegistration !== 'string' || !replaceRegistration || replaceRegistration.length > 2000)
  )
    return null
  if (
    extraModels !== undefined &&
    (!Array.isArray(extraModels) ||
      extraModels.length > MAX_ADVISOR_EXTRA_MODELS ||
      !extraModels.every((id): id is string => id !== null && model(id)))
  )
    return null
  return {
    evaluator,
    ...(dispatchMode ? { dispatchMode } : {}),
    ...(typeof replaceRegistration === 'string' ? { replaceRegistration } : {}),
    models: models.length === 4 ? [models[0], models[1], models[2], models[3]] : [models[0], models[1], models[2]],
    ...(Array.isArray(extraModels) && extraModels.length ? { extraModels: [...new Set(extraModels)] } : {}),
    ...(evaluator && evaluatorPicksModel === true ? { evaluatorPicksModel: true as const } : {}),
  }
}
