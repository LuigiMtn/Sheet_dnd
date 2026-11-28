export type FeatureChoiceState = { selection?: string; selections?: string[] }

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

export function readFeatureChoices(value: unknown): Record<string, FeatureChoiceState> {
  const saved = objectValue(value)
  const result: Record<string, FeatureChoiceState> = {}
  for (const [key, entry] of Object.entries(saved)) {
    const choice = objectValue(entry)
    if (typeof choice.selection === 'string') result[key] = { selection: choice.selection }
    else if (Array.isArray(choice.selections) && choice.selections.every(item => typeof item === 'string')) result[key] = { selections: choice.selections }
  }
  return result
}

export function mergeFeatureChoices(existing: unknown, updates: Record<string, FeatureChoiceState>) {
  return { ...objectValue(existing), ...updates }
}
