import rulesCatalog from '../data/rules_reference_5e_2014.json' with { type: 'json' }
import { readPerceptionOtherBonus, readPerceptionProficiency, type PerceptionProficiency } from './passivePerception.ts'

export const SKILL_IDS = [
  'acrobatics', 'animal-handling', 'arcana', 'athletics', 'deception', 'history',
  'insight', 'intimidation', 'investigation', 'medicine', 'nature', 'perception',
  'performance', 'persuasion', 'religion', 'sleight-of-hand', 'stealth', 'survival',
] as const

export type SkillId = typeof SKILL_IDS[number]
export type SkillState = { proficiency: PerceptionProficiency; otherBonus: number }
export type SkillsState = Record<SkillId, SkillState>
export type CharacterAttributes = Record<'strength' | 'dexterity' | 'constitution' | 'intelligence' | 'wisdom' | 'charisma', number>
export type SkillAttribute = keyof CharacterAttributes
export type SkillDefinition = { id: SkillId; name: string; englishName: string; attribute: SkillAttribute; shortAttribute: string }

const PORTUGUESE_NAMES: Record<SkillId, string> = {
  acrobatics: 'Acrobacia',
  'animal-handling': 'Lidar com Animais',
  arcana: 'Arcanismo',
  athletics: 'Atletismo',
  deception: 'Enganação',
  history: 'História',
  insight: 'Intuição',
  intimidation: 'Intimidação',
  investigation: 'Investigação',
  medicine: 'Medicina',
  nature: 'Natureza',
  perception: 'Percepção',
  performance: 'Atuação',
  persuasion: 'Persuasão',
  religion: 'Religião',
  'sleight-of-hand': 'Prestidigitação',
  stealth: 'Furtividade',
  survival: 'Sobrevivência',
}

const ABILITY_KEYS: Record<string, SkillAttribute> = {
  str: 'strength', dex: 'dexterity', con: 'constitution', int: 'intelligence', wis: 'wisdom', cha: 'charisma',
}
const ABILITY_SHORT: Record<SkillAttribute, string> = {
  strength: 'FOR', dexterity: 'DES', constitution: 'CON', intelligence: 'INT', wisdom: 'SAB', charisma: 'CAR',
}

const referenceSkills = (rulesCatalog as { skills: Array<{ index: string; name: string; ability_score?: { index?: string } }> }).skills

export const SKILLS: SkillDefinition[] = SKILL_IDS.flatMap(id => {
  const record = referenceSkills.find(skill => skill.index === id)
  const attribute = record?.ability_score?.index ? ABILITY_KEYS[record.ability_score.index] : undefined
  return record && attribute
    ? [{ id, name: PORTUGUESE_NAMES[id], englishName: record.name, attribute, shortAttribute: ABILITY_SHORT[attribute] }]
    : []
})

const DEFAULT_SKILL_STATE: SkillState = { proficiency: 'none', otherBonus: 0 }

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

export function createDefaultSkills(): SkillsState {
  return Object.fromEntries(SKILL_IDS.map(id => [id, { ...DEFAULT_SKILL_STATE }])) as SkillsState
}

export function readSkills(value: unknown): SkillsState {
  const saved = objectValue(value)
  return Object.fromEntries(SKILL_IDS.map(id => {
    const entry = objectValue(saved[id])
    return [id, {
      proficiency: readPerceptionProficiency(entry),
      otherBonus: readPerceptionOtherBonus(entry),
    }]
  })) as SkillsState
}

export function mergeSkills(existing: unknown, updates: SkillsState): Record<string, unknown> {
  const previous = objectValue(existing)
  const merged: Record<string, unknown> = { ...previous }
  for (const id of SKILL_IDS) {
    merged[id] = {
      ...objectValue(previous[id]),
      proficiency: updates[id].proficiency,
      otherBonus: Number.isFinite(updates[id].otherBonus) ? updates[id].otherBonus : 0,
    }
  }
  return merged
}

export function skillBonus(
  skill: SkillDefinition,
  state: SkillState,
  attributes: CharacterAttributes,
  proficiencyBonus: number,
): number {
  const abilityModifier = Math.floor((attributes[skill.attribute] - 10) / 2)
  const proficiencyMultiplier = state.proficiency === 'expertise' ? 2 : state.proficiency === 'proficient' ? 1 : 0
  return abilityModifier + proficiencyBonus * proficiencyMultiplier + state.otherBonus
}

export function signedSkillBonus(value: number): string {
  return value >= 0 ? `+${value}` : String(value)
}
