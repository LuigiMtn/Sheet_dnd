import test from 'node:test'
import assert from 'node:assert/strict'
import { armorClassFormulaOptions, calculateArmorClass, calculateSelectedArmorClass, mergeArmorClassSettings, readArmorClassSettings } from '../src/lib/armorClass.ts'
import { toggleInventoryItemInList } from '../src/lib/inventory.ts'

const item = (id, overrides = {}) => ({ id, name: id, category: 'Other', quantity: 1, weightLb: 1, equipped: false, location: 'carried', ...overrides })

test('unarmored AC is 10 plus Dexterity modifier, including negative modifiers', () => {
  assert.equal(calculateArmorClass(2, []), 12)
  assert.equal(calculateArmorClass(-1, []), 9)
})

test('light, medium, and heavy armor apply their 2014 Dexterity rules', () => {
  assert.equal(calculateArmorClass(2, [item('leather', { category: 'Armor', catalogId: 'srd-leather-armor', equipped: true })]), 13)
  assert.equal(calculateArmorClass(4, [item('scale', { category: 'Armor', catalogId: 'srd-scale-mail', equipped: true })]), 16)
  assert.equal(calculateArmorClass(-1, [item('chain', { category: 'Armor', catalogId: 'srd-chain-mail', equipped: true })]), 16)
})

test('a shield stacks with armor and magic armor or shield bonuses apply when equipped', () => {
  const chain = item('chain', { category: 'Armor', catalogId: 'srd-chain-mail', equipped: true })
  const shield = item('shield', { category: 'Shields', catalogId: 'srd-shield', equipped: true })
  assert.equal(calculateArmorClass(1, [chain, shield]), 18)
  const enchantedArmor = item('armor-plus-one', { catalogId: 'armor-1', baseEquipmentId: 'srd-chain-mail', equipped: true, magical: { requiresAttunement: false } })
  const enchantedShield = item('shield-plus-one', { catalogId: 'shield-1', baseEquipmentId: 'srd-shield', equipped: true, magical: { requiresAttunement: false } })
  assert.equal(calculateArmorClass(1, [enchantedArmor, enchantedShield]), 20)
})

test('attunement bonuses and unarmored conditional bonuses respect their conditions', () => {
  const bracers = item('bracers', { catalogId: 'bracers-of-defense', equipped: true, magical: { requiresAttunement: true, attuned: false } })
  assert.equal(calculateArmorClass(2, [bracers]), 12)
  bracers.magical.attuned = true
  assert.equal(calculateArmorClass(2, [bracers]), 14)
  const leather = item('leather', { category: 'Armor', catalogId: 'srd-leather-armor', equipped: true })
  assert.equal(calculateArmorClass(2, [bracers, leather]), 13)
})

test('equipping another armor replaces the equipped armor but leaves the shield equipped', () => {
  const firstArmor = item('leather', { category: 'Armor', catalogId: 'srd-leather-armor', equipped: true })
  const secondArmor = item('chain', { category: 'Armor', catalogId: 'srd-chain-mail' })
  const shield = item('shield', { category: 'Shields', catalogId: 'srd-shield', equipped: true })
  const next = toggleInventoryItemInList([firstArmor, secondArmor, shield], 'chain')
  assert.equal(next[0].equipped, false)
  assert.equal(next[1].equipped, true)
  assert.equal(next[2].equipped, true)
})

test('unequipped items and items stored away do not affect AC', () => {
  const armor = item('armor', { category: 'Armor', catalogId: 'srd-plate-armor', equipped: true, location: 'stored' })
  assert.equal(calculateArmorClass(1, [armor]), 11)
})

const character = (overrides = {}) => ({
  dexterity: 16,
  constitution: 18,
  wisdom: 18,
  classes: [],
  items: [],
  settings: { formula: '', manualValue: 10 },
  ...overrides,
})

test('formula selection supports standard, Barbarian, Monk, and Draconic Resilience calculations', () => {
  assert.equal(calculateSelectedArmorClass(character()).value, 13)
  const barbarian = character({ classes: [{ classKey: 'srd_barbarian', level: 1 }] })
  assert.equal(calculateSelectedArmorClass({ ...barbarian, settings: { formula: 'barbarian', manualValue: 10 } }).value, 17)
  const shield = item('shield', { category: 'Shields', catalogId: 'srd-shield', equipped: true })
  assert.equal(calculateSelectedArmorClass({ ...barbarian, items: [shield], settings: { formula: 'barbarian', manualValue: 10 } }).value, 19)
  const monk = character({ classes: [{ classKey: 'srd_monk', level: 1 }] })
  assert.equal(calculateSelectedArmorClass({ ...monk, settings: { formula: 'monk', manualValue: 10 } }).value, 17)
  assert.equal(armorClassFormulaOptions({ ...monk, items: [shield] }).some(option => option.id === 'monk'), false)
  const draconic = character({ classes: [{ classKey: 'srd_sorcerer', level: 1, subclassId: 'sorcerer:draconic-bloodline' }] })
  assert.equal(calculateSelectedArmorClass({ ...draconic, settings: { formula: 'draconic-resilience', manualValue: 10 } }).value, 16)
})

test('class formulas require their acquired feature and do not stack across multiclass entries', () => {
  assert.equal(armorClassFormulaOptions({ ...character(), classes: [{ classKey: 'srd_barbarian', level: 0 }] }).some(option => option.id === 'barbarian'), false)
  const multiclass = character({ classes: [
    { classKey: 'srd_monk', level: 3 },
    { classKey: 'srd_barbarian', level: 2 },
  ] })
  const ids = armorClassFormulaOptions(multiclass).map(option => option.id)
  assert.equal(ids.includes('monk'), true)
  assert.equal(ids.includes('barbarian'), false)
})

test('equipped armor invalidates unarmored formulas and invalid preferences use a safe fallback', () => {
  const chain = item('chain', { category: 'Armor', catalogId: 'srd-chain-mail', equipped: true })
  const invalid = calculateSelectedArmorClass(character({
    classes: [{ classKey: 'srd_barbarian', level: 1 }],
    items: [chain],
    settings: { formula: 'barbarian', manualValue: 10 },
  }))
  assert.equal(invalid.value, 16)
  assert.equal(invalid.formulaId, 'armor:chain')
  assert.equal(invalid.unavailableSelection, true)
})

test('manual AC is final and settings survive merge with legacy properties', () => {
  const manual = calculateSelectedArmorClass(character({
    items: [item('shield', { category: 'Shields', catalogId: 'srd-shield', equipped: true })],
    settings: { formula: 'manual', manualValue: 21 },
  }))
  assert.equal(manual.value, 21)
  const oldSettings = { legacyNote: 'preservar', ...readArmorClassSettings({ formula: 'manual', manualValue: 18 }) }
  assert.deepEqual(mergeArmorClassSettings({ legacyNote: 'preservar' }, oldSettings), { legacyNote: 'preservar', formula: 'manual', manualValue: 18 })
})
