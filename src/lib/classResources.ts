export type ResourceRecovery = 'shortRest' | 'longRest' | 'manual' | 'special'

export type ResourceMaximumRule =
  | { type: 'fixed'; value: number }
  | { type: 'levelTable'; values: Record<number, number> }
  | { type: 'abilityModifier'; attribute: 'strength' | 'dexterity' | 'constitution' | 'intelligence' | 'wisdom' | 'charisma'; minimum?: number }
  | { type: 'proficiencyBonus' }
  | { type: 'formula'; key: 'barbarian-rage' | 'monk-ki-points' | 'sorcerer-points' | 'celestial-healing-light' | 'circle-of-dreams-balm' | 'wisdom-plus-one' }

export type ClassResourceDefinition = {
  id: string
  name: string
  origin: string
  classKey: string
  featureId: string
  featureNames?: string[]
  acquiredAt: number
  maximum: ResourceMaximumRule
  recovery: ResourceRecovery
  recoveryFromLevel?: { level: number; recovery: ResourceRecovery }
  resourceId?: string
}

export type ResourceContext = {
  level: number
  attributes: Record<string, number>
}

export function resourceRecoveryAtLevel(definition: ClassResourceDefinition, level: number): ResourceRecovery {
  return definition.recoveryFromLevel && level >= definition.recoveryFromLevel.level
    ? definition.recoveryFromLevel.recovery
    : definition.recovery
}

const PROFICIENCY_BONUS_BY_LEVEL = [2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6]

export function calculateResourceMaximum(rule: ResourceMaximumRule, context: ResourceContext): number | null {
  let result = 0
  switch (rule.type) {
    case 'fixed':
      result = rule.value
      break
    case 'levelTable': {
      const levels = Object.keys(rule.values).map(Number).filter(level => level <= context.level).sort((a, b) => b - a)
      result = levels.length ? rule.values[levels[0]] : 0
      break
    }
    case 'abilityModifier':
      result = Math.floor(((context.attributes[rule.attribute] ?? 10) - 10) / 2)
      result = Math.max(rule.minimum ?? 0, result)
      break
    case 'proficiencyBonus':
      result = PROFICIENCY_BONUS_BY_LEVEL[Math.max(1, Math.min(20, context.level)) - 1]
      break
    case 'formula':
      if (rule.key === 'barbarian-rage') {
        const level = context.level
        if (level >= 20) return null
        result = level >= 17 ? 6 : level >= 12 ? 5 : level >= 6 ? 4 : level >= 3 ? 3 : 2
      } else if (rule.key === 'monk-ki-points' || rule.key === 'sorcerer-points') result = context.level
      else if (rule.key === 'celestial-healing-light') result = context.level + Math.floor(((context.attributes.charisma ?? 10) - 10) / 2)
      else if (rule.key === 'circle-of-dreams-balm') result = context.level
      else if (rule.key === 'wisdom-plus-one') result = Math.floor(((context.attributes.wisdom ?? 10) - 10) / 2) + 1
      break
  }
  return Number.isFinite(result) ? Math.max(0, Math.floor(result)) : 0
}

export function clampResourceRemaining(value: number, maximum: number): number {
  return Math.min(Math.max(0, Math.floor(Number.isFinite(value) ? value : 0)), Math.max(0, Math.floor(maximum)))
}
