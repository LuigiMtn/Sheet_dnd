import test from 'node:test'
import assert from 'node:assert/strict'
import { passivePerception, readPerceptionOtherBonus, readPerceptionProficiency } from '../src/lib/passivePerception.ts'

test('passive Perception uses Wisdom without proficiency when the skill is untrained', () => {
  assert.equal(passivePerception({ wisdomModifier: 2, proficiencyBonus: 3, proficiency: 'none' }), 12)
})

test('passive Perception adds proficiency once and doubles it for Expertise', () => {
  assert.equal(passivePerception({ wisdomModifier: 2, proficiencyBonus: 3, proficiency: 'proficient' }), 15)
  assert.equal(passivePerception({ wisdomModifier: 2, proficiencyBonus: 3, proficiency: 'expertise' }), 18)
})

test('passive Perception includes separate skill modifiers and manual adjustment', () => {
  assert.equal(passivePerception({ wisdomModifier: -1, proficiencyBonus: 2, proficiency: 'proficient', otherBonus: 2, adjustment: -1 }), 12)
})

test('saved Perception proficiency data loads with Expertise precedence and additive modifiers', () => {
  assert.equal(readPerceptionProficiency({ proficient: true }), 'proficient')
  assert.equal(readPerceptionProficiency({ proficient: true, expertise: true }), 'expertise')
  assert.equal(readPerceptionOtherBonus({ otherBonus: 2, bonus: 7 }), 2)
  assert.equal(readPerceptionOtherBonus({ bonus: 7 }), 0)
})
