import type { CharacterAttributes } from './skills'

export const SAVING_THROW_ATTRIBUTES = [
  { key: 'strength', name: 'Força', short: 'FOR' },
  { key: 'dexterity', name: 'Destreza', short: 'DES' },
  { key: 'constitution', name: 'Constituição', short: 'CON' },
  { key: 'intelligence', name: 'Inteligência', short: 'INT' },
  { key: 'wisdom', name: 'Sabedoria', short: 'SAB' },
  { key: 'charisma', name: 'Carisma', short: 'CAR' },
] as const

export type SavingThrowKey = typeof SAVING_THROW_ATTRIBUTES[number]['key']
export type SavingThrowState = { proficient: boolean; adjustment: number }
export type SavingThrowsState = Record<SavingThrowKey, SavingThrowState>

const CLASS_PROFICIENCIES: Record<string, readonly SavingThrowKey[]> = {
  srd_barbarian: ['strength', 'constitution'],
  srd_bard: ['dexterity', 'charisma'],
  srd_cleric: ['wisdom', 'charisma'],
  srd_druid: ['intelligence', 'wisdom'],
  srd_fighter: ['strength', 'constitution'],
  srd_monk: ['strength', 'dexterity'],
  srd_paladin: ['wisdom', 'charisma'],
  srd_ranger: ['strength', 'dexterity'],
  srd_rogue: ['dexterity', 'intelligence'],
  srd_sorcerer: ['constitution', 'charisma'],
  srd_warlock: ['wisdom', 'charisma'],
  srd_wizard: ['intelligence', 'wisdom'],
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

export function createDefaultSavingThrows(initialClassKey: string): SavingThrowsState {
  const proficient = new Set(CLASS_PROFICIENCIES[initialClassKey] ?? [])
  return Object.fromEntries(SAVING_THROW_ATTRIBUTES.map(({ key }) => [key, { proficient: proficient.has(key), adjustment: 0 }])) as SavingThrowsState
}

export function readSavingThrows(value: unknown, initialClassKey: string): SavingThrowsState | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null
  const saved = asObject(value)
  const defaults = createDefaultSavingThrows(initialClassKey)
  return Object.fromEntries(SAVING_THROW_ATTRIBUTES.map(({ key }) => {
    const entry = asObject(saved[key])
    return [key, {
      proficient: typeof entry.proficient === 'boolean' ? entry.proficient : defaults[key].proficient,
      adjustment: typeof entry.adjustment === 'number' && Number.isFinite(entry.adjustment) ? entry.adjustment : 0,
    }]
  })) as SavingThrowsState
}

export function mergeSavingThrows(existing: unknown, updates: SavingThrowsState): Record<string, unknown> {
  const previous = asObject(existing)
  const merged: Record<string, unknown> = { ...previous }
  for (const { key } of SAVING_THROW_ATTRIBUTES) {
    merged[key] = {
      ...asObject(previous[key]),
      proficient: updates[key].proficient,
      adjustment: Number.isFinite(updates[key].adjustment) ? updates[key].adjustment : 0,
    }
  }
  return merged
}

export function savingThrowBonus(
  key: SavingThrowKey,
  state: SavingThrowState,
  attributes: CharacterAttributes,
  proficiencyBonus: number,
): number {
  return Math.floor((attributes[key] - 10) / 2) + (state.proficient ? proficiencyBonus : 0) + state.adjustment
}

export function signedSavingThrowBonus(value: number): string {
  return value >= 0 ? `+${value}` : String(value)
}
