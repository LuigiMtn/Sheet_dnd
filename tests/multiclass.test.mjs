import test from 'node:test'
import assert from 'node:assert/strict'
import { experienceLevelError, experienceLevelLimit, minimumXpForLevel, multiclassProficiencyGrants, multiclassSpellSlots, proficiencyBonus, readCharacterClasses, requirementsForClass, totalCharacterLevel, validateClassEntries } from '../src/lib/multiclass.ts'
import { changeHitDiceLevel, readHitDiceStates, reconcileClassHitDice, recoverSelectedClassHitDice } from '../src/lib/hitDice.ts'

const entry = (classKey, level, subclassId = null) => ({ id: classKey, classKey, level, subclassId })
const slotSummary = slots => slots.map(slot => `${slot.kind}:${slot.circle}=${slot.maximum}`).join(',')

test('proficiency bonus follows total character level breakpoints', () => {
  for (const [level, bonus] of [[1,2],[4,2],[5,3],[8,3],[9,4],[12,4],[13,5],[16,5],[17,6],[20,6]]) assert.equal(proficiencyBonus(level), bonus)
  assert.equal(proficiencyBonus(0), 0)
})

test('XP thresholds determine the maximum total level without changing class levels', () => {
  assert.equal(experienceLevelLimit(0), 1)
  assert.equal(experienceLevelLimit(299), 1)
  assert.equal(experienceLevelLimit(300), 2)
  assert.equal(experienceLevelLimit(6499), 4)
  assert.equal(experienceLevelLimit(6500), 5)
  assert.equal(experienceLevelLimit(355000), 20)
  assert.equal(minimumXpForLevel(5), 6500)
  assert.equal(experienceLevelError(5, 6499), 'XP insuficiente para alcançar o nível 5. Necessário: 6500 XP.')
  assert.equal(experienceLevelError(5, 6500), null)
  for (const distribution of [[entry('srd_bard', 5)], [entry('srd_bard', 3), entry('srd_rogue', 2)], [entry('srd_bard', 2), entry('srd_rogue', 2), entry('srd_fighter', 1)]]) {
    assert.equal(totalCharacterLevel(distribution), 5)
    assert.equal(experienceLevelError(totalCharacterLevel(distribution), 6500), null)
  }
  assert.match(experienceLevelError(6, 6500) ?? '', /nível 6\. Necessário: 14000 XP/)
})

test('class levels are unique, integral, and capped at total 20', () => {
  assert.equal(validateClassEntries([entry('srd_paladin', 5), entry('srd_warlock', 3)]), null)
  assert.equal(totalCharacterLevel([entry('srd_paladin', 5), entry('srd_warlock', 3)]), 8)
  assert.match(validateClassEntries([entry('srd_wizard', 4), entry('srd_wizard', 1)]), /mais de uma vez/)
  assert.match(validateClassEntries([entry('srd_wizard', 11), entry('srd_rogue', 10)]), /20/)
  assert.match(validateClassEntries([entry('srd_wizard', 1.5)]), /inteiro/)
})

test('legacy characters become one-class characters without changing class or level', () => {
  const legacy = entry('srd_fighter', 7, 'fighter:champion')
  assert.deepEqual(readCharacterClasses({}, legacy), [legacy])
  assert.deepEqual(readCharacterClasses([{ classKey: 'invalid', level: 4 }], legacy), [legacy])
  assert.equal(readCharacterClasses([{ classKey: 'srd_paladin', level: 5 }, { classKey: 'srd_warlock', level: 3 }], legacy).length, 2)
})

test('multiclass ability prerequisites use AND/OR requirements correctly', () => {
  assert.deepEqual(requirementsForClass('srd_fighter', { strength: 12, dexterity: 13 }), [])
  assert.deepEqual(requirementsForClass('srd_monk', { strength: 16, dexterity: 13, wisdom: 12 }), ['WISDOM 13'])
  assert.deepEqual(requirementsForClass('srd_paladin', { strength: 13, charisma: 12 }), ['CHARISMA 13'])
})

test('multiclass spell slots use combined 2014 caster progression and separate Pact Magic', () => {
  assert.equal(slotSummary(multiclassSpellSlots([entry('srd_cleric', 2), entry('srd_wizard', 3)])), 'spellcasting:1=4,spellcasting:2=3,spellcasting:3=2')
  assert.equal(slotSummary(multiclassSpellSlots([entry('srd_wizard', 5), entry('srd_paladin', 3)])), 'spellcasting:1=4,spellcasting:2=3,spellcasting:3=3')
  assert.equal(slotSummary(multiclassSpellSlots([entry('srd_paladin', 1)])), '')
  assert.equal(slotSummary(multiclassSpellSlots([entry('srd_paladin', 3)])), 'spellcasting:1=3')
  assert.equal(slotSummary(multiclassSpellSlots([entry('srd_fighter', 3, 'fighter:eldritch-knight')])), 'spellcasting:1=2')
  assert.equal(slotSummary(multiclassSpellSlots([entry('srd_rogue', 3, 'rogue:arcane-trickster')])), 'spellcasting:1=2')
  assert.equal(slotSummary(multiclassSpellSlots([entry('srd_warlock', 3)])), 'pactMagic:2=2')
  assert.equal(slotSummary(multiclassSpellSlots([entry('srd_warlock', 3), entry('srd_wizard', 3)])), 'spellcasting:1=4,spellcasting:2=2,pactMagic:2=2')
})

test('multiclass proficiency grants are not starting-class proficiency bundles', () => {
  assert.deepEqual(multiclassProficiencyGrants('srd_sorcerer'), { grants: [], choices: [] })
  assert.deepEqual(multiclassProficiencyGrants('srd_bard').choices, ['One skill', 'One musical instrument'])
  assert.deepEqual(multiclassProficiencyGrants('srd_fighter').grants, ['Light armor', 'Medium armor', 'Shields', 'Simple weapons', 'Martial weapons'])
})

test('hit dice stay per class and long-rest choices respect the total recovery cap', () => {
  let states = readHitDiceStates({ srd_paladin: { remaining: 3, maximum: 5 }, srd_warlock: { remaining: 1, maximum: 3 } })
  states = reconcileClassHitDice(states, [entry('srd_paladin', 5), entry('srd_warlock', 3)])
  assert.deepEqual(states, { srd_paladin: { remaining: 3, maximum: 5 }, srd_warlock: { remaining: 1, maximum: 3 } })
  const overCap = recoverSelectedClassHitDice(states, { srd_paladin: 5 }, [entry('srd_paladin', 5), entry('srd_warlock', 3)])
  assert.deepEqual(overCap, states)
  states = recoverSelectedClassHitDice(states, { srd_paladin: 2 }, [entry('srd_paladin', 5), entry('srd_warlock', 3)])
  assert.equal(states.srd_paladin.remaining, 5)
  assert.equal(states.srd_warlock.remaining, 1)
  assert.deepEqual(changeHitDieLevelForTests(), { remaining: 3, maximum: 4 })
})

function changeHitDieLevelForTests() {
  return changeHitDiceLevel({ srd_wizard: { remaining: 2, maximum: 3 } }, 'srd_wizard', 4).srd_wizard
}
