export type PerceptionProficiency = 'none' | 'proficient' | 'expertise'

export type PassivePerceptionInput = {
  wisdomModifier: number
  proficiencyBonus: number
  proficiency: PerceptionProficiency
  otherBonus?: number
  adjustment?: number
}

export function passivePerception(input: PassivePerceptionInput): number {
  const multiplier = input.proficiency === 'expertise' ? 2 : input.proficiency === 'proficient' ? 1 : 0
  return 10 + input.wisdomModifier + input.proficiencyBonus * multiplier + (input.otherBonus ?? 0) + (input.adjustment ?? 0)
}

export function readPerceptionProficiency(value: unknown): PerceptionProficiency {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 'none'
  const skill = value as Record<string, unknown>
  if (skill.proficiency === 'expertise' || skill.expertise === true) return 'expertise'
  if (skill.proficiency === 'proficient' || skill.proficient === true) return 'proficient'
  return 'none'
}

export function readPerceptionOtherBonus(value: unknown): number {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 0
  const skill = value as Record<string, unknown>
  const bonus = skill.otherBonus
  return typeof bonus === 'number' && Number.isFinite(bonus) ? bonus : 0
}
