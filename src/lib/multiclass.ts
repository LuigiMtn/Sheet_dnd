import { CHARACTER_CLASSES } from './characterOptions.ts'
import type { SpellSlot } from './spellSlots'
import progressionData from '../data/progression_5e_2014.json' with { type: 'json' }

export type CharacterClassEntry = {
  id: string
  classKey: string
  level: number
  subclassId: string | null
  proficiencies?: string[]
  proficiencyChoices?: Record<string, string>
}

export type ClassLevels = Pick<CharacterClassEntry, 'classKey' | 'level' | 'subclassId'>[]

const progressionRules = progressionData as unknown as {
  multiclassRequirements: Record<string, Array<{ attributes: string[]; any?: boolean }>>
  fullCasterClasses: string[]
  halfCasterClasses: string[]
  fullCasterSlots: number[][]
  pactMagicSlots: Array<[number, number]>
  pactMagicClass: string
  xpThresholds: number[]
  thirdCasters: Array<{ classKey: string; subclassId: string }>
}
const REQUIREMENTS = progressionRules.multiclassRequirements
const FULL_CASTERS = new Set(progressionRules.fullCasterClasses)
const HALF_CASTERS = new Set(progressionRules.halfCasterClasses)
const FULL_CASTER_SLOTS = progressionRules.fullCasterSlots
const PACT_SLOTS = progressionRules.pactMagicSlots
const THIRD_CASTER_KEYS = new Set(progressionRules.thirdCasters.map(entry => `${entry.classKey}:${entry.subclassId}`))
export const XP_THRESHOLDS = progressionRules.xpThresholds

export function experienceLevelLimit(xp: number): number {
  if (!Number.isFinite(xp) || xp < 0) return 0
  let level = 1
  for (let index = 1; index < XP_THRESHOLDS.length; index++) {
    if (xp < XP_THRESHOLDS[index]) break
    level = index + 1
  }
  return level
}

export function minimumXpForLevel(level: number): number | null {
  return Number.isInteger(level) && level >= 1 && level <= 20 ? XP_THRESHOLDS[level - 1] : null
}

export function experienceLevelError(totalLevel: number, xp: number): string | null {
  if (totalLevel <= experienceLevelLimit(xp)) return null
  const required = minimumXpForLevel(totalLevel)
  return required === null ? null : `XP insuficiente para alcançar o nível ${totalLevel}. Necessário: ${required} XP.`
}

export function totalCharacterLevel(classes: ClassLevels): number {
  return classes.reduce((total, entry) => total + entry.level, 0)
}

export function proficiencyBonus(totalLevel: number): number {
  return totalLevel >= 1 && totalLevel <= 20 ? 2 + Math.floor((totalLevel - 1) / 4) : 0
}

export function requirementsForClass(classKey: string, attributes: Record<string, number>): string[] {
  return (REQUIREMENTS[classKey] ?? []).flatMap(requirement => {
    const met = requirement.any
      ? requirement.attributes.some(key => (attributes[key] ?? 0) >= 13)
      : requirement.attributes.every(key => (attributes[key] ?? 0) >= 13)
    return met ? [] : [requirement.attributes.map(key => key.toUpperCase()).join(requirement.any ? ' or ' : ' and ') + ' 13']
  })
}

export function validateClassEntries(classes: ClassLevels): string | null {
  if (!classes.length) return 'O personagem precisa ter pelo menos uma classe.'
  if (classes.some(entry => !CHARACTER_CLASSES.some(item => item.key === entry.classKey))) return 'Há uma classe desconhecida na progressão.'
  if (new Set(classes.map(entry => entry.classKey)).size !== classes.length) return 'Uma classe não pode aparecer mais de uma vez.'
  if (classes.some(entry => !Number.isInteger(entry.level) || entry.level < 1 || entry.level > 20)) return 'Cada nível de classe deve ser um inteiro entre 1 e 20.'
  if (totalCharacterLevel(classes) > 20) return 'A soma dos níveis de classe não pode passar de 20.'
  return null
}

export function readCharacterClasses(value: unknown, legacy: CharacterClassEntry): CharacterClassEntry[] {
  if (!Array.isArray(value)) return [legacy]
  const parsed = value.flatMap((item): CharacterClassEntry[] => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return []
    const row = item as Record<string, unknown>
    if (typeof row.classKey !== 'string' || !CHARACTER_CLASSES.some(cls => cls.key === row.classKey) || !Number.isInteger(row.level) || (row.level as number) < 1 || (row.level as number) > 20) return []
    const choices = row.proficiencyChoices && typeof row.proficiencyChoices === 'object' && !Array.isArray(row.proficiencyChoices)
      ? Object.fromEntries(Object.entries(row.proficiencyChoices).filter(([, choice]) => typeof choice === 'string')) as Record<string, string>
      : undefined
    const proficiencies = Array.isArray(row.proficiencies) ? row.proficiencies.filter((entry): entry is string => typeof entry === 'string') : undefined
    return [{ id: typeof row.id === 'string' ? row.id : row.classKey, classKey: row.classKey, level: row.level as number, subclassId: typeof row.subclassId === 'string' ? row.subclassId : null, ...(proficiencies ? { proficiencies } : {}), ...(choices ? { proficiencyChoices: choices } : {}) }]
  })
  if (!parsed.length || validateClassEntries(parsed)) return [legacy]
  return parsed
}

export function multiclassSpellSlots(classes: ClassLevels): SpellSlot[] {
  let casterLevel = 0
  let warlockLevel = 0
  if (classes.length === 1) {
    const entry = classes[0]
    if (FULL_CASTERS.has(entry.classKey)) casterLevel = entry.level
    else if (HALF_CASTERS.has(entry.classKey) && entry.level >= 2) casterLevel = Math.ceil(entry.level / 2)
    else if (entry.level >= 3 && THIRD_CASTER_KEYS.has(`${entry.classKey}:${entry.subclassId}`)) casterLevel = Math.floor(entry.level / 3)
    else if (entry.classKey === progressionRules.pactMagicClass) warlockLevel = entry.level
  } else {
    for (const entry of classes) {
      if (FULL_CASTERS.has(entry.classKey)) casterLevel += entry.level
      else if (HALF_CASTERS.has(entry.classKey)) casterLevel += Math.floor(entry.level / 2)
      else if (entry.level >= 3 && THIRD_CASTER_KEYS.has(`${entry.classKey}:${entry.subclassId}`)) casterLevel += Math.floor(entry.level / 3)
      else if (entry.classKey === progressionRules.pactMagicClass) warlockLevel = entry.level
    }
  }
  const slots: SpellSlot[] = []
  if (casterLevel > 0) {
    const progression = FULL_CASTER_SLOTS[Math.min(20, casterLevel)]
    progression.forEach((maximum, index) => { if (maximum > 0) slots.push({ id: `spellcasting:${index + 1}`, kind: 'spellcasting', circle: index + 1, maximum }) })
  }
  if (warlockLevel > 0) {
    const [maximum, circle] = PACT_SLOTS[warlockLevel]
    if (maximum > 0) slots.push({ id: `pactMagic:${circle}`, kind: 'pactMagic', circle, maximum })
  }
  return slots
}

export function multiclassProficiencyGrants(classKey: string): { grants: string[]; choices: string[] } {
  const rules: Record<string, { grants: string[]; choices?: string[] }> = {
    srd_barbarian: { grants: ['Shields', 'Simple weapons', 'Martial weapons'] },
    srd_bard: { grants: ['Light armor'], choices: ['One skill', 'One musical instrument'] },
    srd_cleric: { grants: ['Light armor', 'Medium armor', 'Shields'] },
    srd_druid: { grants: ['Light armor', 'Medium armor', 'Shields'] },
    srd_fighter: { grants: ['Light armor', 'Medium armor', 'Shields', 'Simple weapons', 'Martial weapons'] },
    srd_monk: { grants: ['Simple weapons', 'Shortswords'] },
    srd_paladin: { grants: ['Light armor', 'Medium armor', 'Shields', 'Simple weapons', 'Martial weapons'] },
    srd_ranger: { grants: ['Light armor', 'Medium armor', 'Shields', 'Simple weapons', 'Martial weapons'], choices: ['One skill'] },
    srd_rogue: { grants: ['Light armor', "Thieves' tools"], choices: ['One skill'] },
    srd_warlock: { grants: ['Light armor', 'Simple weapons'] },
    srd_sorcerer: { grants: [] }, srd_wizard: { grants: [] },
  }
  const result = rules[classKey] ?? { grants: [] }
  return { grants: result.grants, choices: result.choices ?? [] }
}
