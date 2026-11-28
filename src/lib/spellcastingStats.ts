import { CHARACTER_CLASSES } from './characterOptions.ts'
import { spellSlotProgression } from './spellSlots.ts'
import type { CharacterClassEntry } from './multiclass.ts'

const CLASS_ABILITIES: Record<string, keyof SpellcastingAttributes> = {
  srd_bard: 'charisma',
  srd_cleric: 'wisdom',
  srd_druid: 'wisdom',
  srd_paladin: 'charisma',
  srd_ranger: 'wisdom',
  srd_sorcerer: 'charisma',
  srd_warlock: 'charisma',
  srd_wizard: 'intelligence',
}

export type SpellcastingAttributes = Record<'charisma' | 'wisdom' | 'intelligence', number>
export type SpellcastingStats = {
  classKey: string
  className: string
  ability: keyof SpellcastingAttributes
  abilityModifier: number
  saveDc: number
  attackBonus: number
}

export function spellcastingStatsForClasses(
  classes: Pick<CharacterClassEntry, 'classKey' | 'level' | 'subclassId'>[],
  attributes: SpellcastingAttributes,
  proficiencyBonus: number,
): SpellcastingStats[] {
  return classes.flatMap(entry => {
    const ability = (entry.classKey === 'srd_fighter' && entry.subclassId === 'fighter:eldritch-knight')
      || (entry.classKey === 'srd_rogue' && entry.subclassId === 'rogue:arcane-trickster')
      ? 'intelligence'
      : CLASS_ABILITIES[entry.classKey]

    if (!ability || spellSlotProgression(entry.classKey, entry.subclassId ?? undefined, entry.level).length === 0) return []

    const abilityModifier = Math.floor((attributes[ability] - 10) / 2)
    return [{
      classKey: entry.classKey,
      className: CHARACTER_CLASSES.find(item => item.key === entry.classKey)?.name ?? entry.classKey,
      ability,
      abilityModifier,
      saveDc: 8 + proficiencyBonus + abilityModifier,
      attackBonus: proficiencyBonus + abilityModifier,
    }]
  })
}
