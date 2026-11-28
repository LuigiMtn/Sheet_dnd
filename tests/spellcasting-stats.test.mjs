import test from 'node:test'
import assert from 'node:assert/strict'
import { spellcastingStatsForClasses } from '../src/lib/spellcastingStats.ts'

const attributes = { strength: 10, dexterity: 10, constitution: 10, intelligence: 16, wisdom: 14, charisma: 18 }
const entry = (classKey, level, subclassId = null) => ({ id: classKey, classKey, level, subclassId })

test('spell save DC and attack bonus use class ability and total proficiency', () => {
  const [wizard] = spellcastingStatsForClasses([entry('srd_wizard', 5)], attributes, 3)
  assert.deepEqual([wizard.saveDc, wizard.attackBonus, wizard.ability], [14, 6, 'intelligence'])
})

test('multiclass spellcasting displays distinct values for each casting class', () => {
  const stats = spellcastingStatsForClasses([entry('srd_wizard', 5), entry('srd_cleric', 3)], attributes, 4)
  assert.deepEqual(stats.map(item => [item.classKey, item.saveDc, item.attackBonus]), [
    ['srd_wizard', 15, 7],
    ['srd_cleric', 14, 6],
  ])
})

test('Eldritch Knight and Arcane Trickster use Intelligence; noncasting subclasses are omitted', () => {
  assert.equal(spellcastingStatsForClasses([entry('srd_fighter', 3, 'fighter:eldritch-knight')], attributes, 2)[0].ability, 'intelligence')
  assert.equal(spellcastingStatsForClasses([entry('srd_rogue', 3, 'rogue:arcane-trickster')], attributes, 2)[0].ability, 'intelligence')
  assert.deepEqual(spellcastingStatsForClasses([entry('srd_rogue', 3, 'rogue:thief')], attributes, 2), [])
})

test('half casters without spellcasting levels do not show spellcasting statistics', () => {
  assert.deepEqual(spellcastingStatsForClasses([entry('srd_paladin', 1)], attributes, 2), [])
})
