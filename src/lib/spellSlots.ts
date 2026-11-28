export type SpellSlotKind = 'spellcasting' | 'pactMagic'
export type SpellSlotState = Record<string, { remaining: number }>
export type SpellSlot = { id: string; kind: SpellSlotKind; circle: number; maximum: number }

import progressionData from '../data/progression_5e_2014.json' with { type: 'json' }

const progression = progressionData
const FULL_CASTER = progression.fullCasterSlots
const WARLOCK = progression.pactMagicSlots
const FULL_CLASSES = new Set(progression.fullCasterClasses)
const HALF_CLASSES = new Set(progression.halfCasterClasses)

function clampLevel(level: number) {
  return Math.max(1, Math.min(20, Math.floor(level)))
}

function tableForEffectiveCasterLevel(level: number): number[] {
  return FULL_CASTER[clampLevel(level)]
}

export function spellSlotProgression(classKey: string, subclassId: string | undefined, level: number): SpellSlot[] {
  const classLevel = clampLevel(level)
  if (classKey === progression.pactMagicClass) {
    const [count, circle] = WARLOCK[classLevel]
    return count ? [{ id: `pactMagic:${circle}`, kind: 'pactMagic', circle, maximum: count }] : []
  }

  let effectiveLevel = 0
  if (FULL_CLASSES.has(classKey)) effectiveLevel = classLevel
  else if (HALF_CLASSES.has(classKey) && classLevel >= 2) effectiveLevel = Math.ceil(classLevel / 2)
  else if (classLevel >= 3 && classKey === 'srd_fighter' && subclassId === 'fighter:eldritch-knight') effectiveLevel = Math.floor(classLevel / 3)
  else if (classLevel >= 3 && classKey === 'srd_rogue' && subclassId === 'rogue:arcane-trickster') effectiveLevel = Math.floor(classLevel / 3)
  if (!effectiveLevel) return []

  return tableForEffectiveCasterLevel(effectiveLevel).flatMap((maximum, index) => maximum > 0
    ? [{ id: `spellcasting:${index + 1}`, kind: 'spellcasting' as const, circle: index + 1, maximum }]
    : [])
}

export function clampSpellSlotCount(remaining: number, maximum: number): number {
  return Math.min(maximum, Math.max(0, Math.floor(Number.isFinite(remaining) ? remaining : 0)))
}

export function savedSpellSlotCount(states: SpellSlotState, slot: SpellSlot): number | undefined {
  if (slot.kind !== 'pactMagic') return states[slot.id]?.remaining
  return Object.entries(states)
    .filter(([id]) => id.startsWith('pactMagic:'))
    .sort(([left], [right]) => Number(right.split(':')[1]) - Number(left.split(':')[1]))[0]?.[1].remaining
}
