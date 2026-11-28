import test from 'node:test'
import assert from 'node:assert/strict'
import {
  adjustInventoryQuantity,
  adjustMagicCharges,
  canAttuneInventoryItem,
  canPlaceInContainer,
  createCatalogInventoryItem,
  createInventoryItem,
  DEFAULT_INVENTORY,
  EQUIPMENT_CATALOG,
  EQUIPMENT_DISPLAY_CATALOG,
  MAGIC_ITEM_CATALOG,
  getAttunedItemCount,
  getCarriedWeightLb,
  getBaseEquipmentWeightLb,
  getEquipmentById,
  getEquipmentForDisplay,
  getCarryingCapacityLb,
  getCoinWeightLb,
  getEncumbranceStatus,
  getItemTotalWeightLb,
  getTotalCoinValueCp,
  getUnknownCarriedWeightCount,
  INVENTORY_CATALOG,
  isEquippableInventoryItem,
  goldToCopper,
  mergeInventory,
  normalizeInventory,
  removeInventoryItem,
  duplicateInventoryItem,
  toggleInventoryItemEquipped,
} from '../src/lib/inventory.ts'
import { equipmentStatsCoverage, getEquipmentStats } from '../src/lib/equipmentStats.ts'
import catalogManifest from '../src/data/inventory_catalog_manifest_5e_2014.json' with { type: 'json' }
import {
  getMagicItemById,
  getMagicItemForDisplay,
  MAGIC_ITEM_CATALOG_DOCUMENT,
  MAGIC_ITEM_CATALOG_ISSUES,
  MAGIC_ITEM_CATALOG_VALID_ITEMS,
  searchMagicItems,
  listMagicItems,
  filterMagicItemsByCategory,
  filterMagicItemsByRarity,
  filterMagicItemsByAttunement,
  sortMagicItemsAlphabetically,
} from '../src/lib/magicItemCatalog.ts'

const item = (id, overrides = {}) => ({ id, name: id, category: 'Other', quantity: 1, weightLb: 1, valueCp: null, equipped: false, location: 'carried', ...overrides })

test('coin denominations use integer copper and format inputs without floating point math', () => {
  assert.equal(getTotalCoinValueCp({ cp: 120, sp: 45, ep: 0, gp: 230, pp: 3 }), 26570)
  assert.equal(getTotalCoinValueCp({ cp: 10, sp: 1, ep: 1, gp: 1, pp: 1 }), 1170)
  assert.equal(goldToCopper('2,50'), 250)
  assert.equal(goldToCopper('0.01'), 1)
  assert.equal(goldToCopper(''), null)
  assert.equal(Number.isNaN(goldToCopper('-2')), true)
})

test('50 and 100 coins weigh exactly one and two pounds', () => {
  assert.equal(getCoinWeightLb({ cp: 50, sp: 0, ep: 0, gp: 0, pp: 0 }), 1)
  assert.equal(getCoinWeightLb({ cp: 20, sp: 20, ep: 20, gp: 20, pp: 20 }), 2)
})

test('carrying capacity uses Strength score and D&D size multipliers', () => {
  assert.equal(getCarryingCapacityLb(10), 150)
  assert.equal(getCarryingCapacityLb(15), 225)
  assert.equal(getCarryingCapacityLb(10, 'Tiny'), 75)
  assert.equal(getCarryingCapacityLb(10, 'Small'), 150)
  assert.equal(getCarryingCapacityLb(10, 'Medium'), 150)
  assert.equal(getCarryingCapacityLb(10, 'Large'), 300)
  assert.equal(getCarryingCapacityLb(10, 'Huge'), 600)
  assert.equal(getCarryingCapacityLb(10, 'Gargantuan'), 1200)
  assert.equal(getCarryingCapacityLb(10, 'Medium', true), 300)
  assert.equal(getCarryingCapacityLb(10, 'Large', true), 600)
  assert.equal(getCarryingCapacityLb(10, 'Medium', false, 25), 175)
})

test('item weight multiplies unit weight by quantity and includes equipped carried items', () => {
  const sword = item('sword', { quantity: 2, weightLb: 3, equipped: true })
  assert.equal(getItemTotalWeightLb(sword), 6)
  assert.equal(getCarriedWeightLb([sword], { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }), 6)
})

test('stored and elsewhere items do not count, while contents of a carried container do', () => {
  const backpack = item('bag', { category: 'Containers', weightLb: 5 })
  const rope = item('rope', { weightLb: 10, containerId: 'bag', location: 'stored' })
  const chest = item('chest', { location: 'stored', weightLb: 20 })
  const elsewhere = item('elsewhere', { location: 'elsewhere', weightLb: 30 })
  const coins = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }
  assert.equal(getCarriedWeightLb([backpack, rope, chest, elsewhere], coins), 15)
  assert.equal(getCarriedWeightLb([{ ...backpack, location: 'stored' }, rope], coins), 0)
})

test('container selection prevents self-reference and circular containment', () => {
  const bag = item('bag', { category: 'Containers' })
  const box = item('box', { category: 'Containers', containerId: 'bag' })
  const rope = item('rope')
  const items = [bag, box, rope]
  assert.equal(canPlaceInContainer(items, 'rope', 'bag'), true)
  assert.equal(canPlaceInContainer(items, 'bag', 'bag'), false)
  assert.equal(canPlaceInContainer(items, 'bag', 'box'), false)
  assert.equal(canPlaceInContainer(items, 'rope', 'missing'), false)
})

test('variant encumbrance is off by default and checks its three thresholds', () => {
  assert.equal(DEFAULT_INVENTORY.useVariantEncumbrance, false)
  const settings = { ...DEFAULT_INVENTORY, useVariantEncumbrance: true }
  assert.equal(getEncumbranceStatus(50, 10, settings), 'normal')
  assert.equal(getEncumbranceStatus(50.1, 10, settings), 'encumbered')
  assert.equal(getEncumbranceStatus(100.1, 10, settings), 'heavilyEncumbered')
  assert.equal(getEncumbranceStatus(150.1, 10, settings), 'overCapacity')
  assert.equal(getEncumbranceStatus(151, 10, DEFAULT_INVENTORY), 'overCapacity')
  assert.equal(getEncumbranceStatus(20, 10, { ...settings, sizeCategory: 'Large' }), 'normal')
})

test('catalog equipment has unique IDs, manifest categories, provenance links, and explicit unknown weights', () => {
  assert.equal(catalogManifest.ruleset, 'dnd-5e-2014')
  assert.equal(EQUIPMENT_CATALOG.length, catalogManifest.equipment.records)
  assert.equal(new Set(EQUIPMENT_CATALOG.map(entry => entry.id)).size, EQUIPMENT_CATALOG.length)
  const categoryCounts = Object.fromEntries(Object.entries(catalogManifest.equipment.categoryCounts).map(([category]) => [category, EQUIPMENT_CATALOG.filter(entry => entry.category === category).length]))
  assert.deepEqual(categoryCounts, catalogManifest.equipment.categoryCounts)
  const sourcedEntries = EQUIPMENT_CATALOG.filter(entry => entry.sourceId)
  const localEntries = EQUIPMENT_CATALOG.filter(entry => !entry.sourceId)
  assert.equal(sourcedEntries.length, catalogManifest.equipment.recordsWithSourceId)
  assert.equal(localEntries.length, catalogManifest.equipment.recordsWithoutSourceId)
  if (catalogManifest.equipment.sourceIdMustMatchRulesIndex) assert.ok(sourcedEntries.every(entry => entry.sourceId === entry.rules?.index))
  assert.ok(EQUIPMENT_CATALOG.every(entry => typeof entry.source === 'string' && entry.source.trim().length > 0))
  const unknownWeightIds = EQUIPMENT_CATALOG.filter(entry => entry.weightLb === null).map(entry => entry.id).sort()
  assert.deepEqual(unknownWeightIds, [...catalogManifest.equipment.unknownWeightIds].sort())
  assert.ok(EQUIPMENT_CATALOG.every(entry => entry.weightLb === null || (Number.isFinite(entry.weightLb) && entry.weightLb >= 0)))
  for (const category of Object.keys(catalogManifest.equipment.categoryCounts)) {
    assert.ok(EQUIPMENT_CATALOG.some(entry => entry.category === category), `missing ${category}`)
  }
  assert.ok(EQUIPMENT_CATALOG.find(entry => entry.name === 'Longsword'))
  assert.equal(EQUIPMENT_CATALOG.find(entry => entry.name === 'Potion of Healing')?.magical?.rarity, 'Common')
  assert.ok(EQUIPMENT_CATALOG.find(entry => entry.name === 'Acid (vial)')?.description)
  assert.equal(EQUIPMENT_CATALOG.find(entry => entry.id === 'srd-sling')?.weightLb, null)
})

test('selecting a complete catalog item creates a carried, unequipped instance with its catalog metadata', () => {
  const entry = EQUIPMENT_CATALOG.find(candidate => candidate.name === 'Battleaxe')
  assert.ok(entry)
  const instance = createCatalogInventoryItem(entry)
  assert.notEqual(instance.id, entry.id)
  assert.equal(instance.catalogId, entry.id)
  assert.equal(instance.name, entry.name)
  assert.equal(instance.category, entry.category)
  assert.equal(instance.weightLb, entry.weightLb)
  assert.equal(instance.valueCp, entry.valueCp)
  assert.equal(instance.quantity, 1)
  assert.equal(instance.location, 'carried')
  assert.equal(instance.equipped, false)
})

test('2014 equipment retains structured weapon and armor stats while displaying canonical weapon aliases', () => {
  const weapons = EQUIPMENT_CATALOG.filter(entry => entry.category === 'Weapons')
  const displayedWeapons = EQUIPMENT_DISPLAY_CATALOG.filter(entry => entry.category === 'Weapons')
  const armor = EQUIPMENT_CATALOG.filter(entry => entry.category === 'Armor' || entry.category === 'Shields')
  assert.equal(weapons.length, catalogManifest.equipment.categoryCounts.Weapons)
  assert.equal(displayedWeapons.length, catalogManifest.equipment.canonicalWeaponRecords)
  assert.equal(armor.length, catalogManifest.equipment.categoryCounts.Armor + catalogManifest.equipment.categoryCounts.Shields)
  assert.ok(weapons.every(entry => getEquipmentStats(entry.id)?.kind === 'weapon'), 'all listed weapons have structured stats')
  assert.ok(armor.every(entry => getEquipmentStats(entry.id)?.kind === (entry.category === 'Shields' ? 'shield' : 'armor')))
  assert.deepEqual(equipmentStatsCoverage(), { weapons: 40, armorAndShields: 14 })
  for (const [aliasId, canonicalId] of Object.entries(catalogManifest.equipment.displayAliases)) {
    const alias = getEquipmentById(aliasId)
    const canonical = getEquipmentById(canonicalId)
    assert.ok(alias && canonical, `both equipment IDs remain recognized: ${aliasId}`)
    assert.equal(getEquipmentForDisplay(aliasId)?.id, canonicalId)
    assert.equal(alias.weightLb, canonical.weightLb)
    assert.equal(alias.valueCp, canonical.valueCp)
    assert.equal(alias.category, canonical.category)
    const normalizeStats = stats => ({ ...stats, properties: [...stats.properties].map(property => property.toLowerCase()).sort() })
    assert.deepEqual(normalizeStats(alias.stats), normalizeStats(canonical.stats))
  }
  assert.ok(displayedWeapons.every(entry => entry.sourceId === entry.rules?.index))
  assert.equal(getEquipmentStats('srd-battleaxe')?.kind === 'weapon' && getEquipmentStats('srd-battleaxe').damageDice, '1d8')
  assert.equal(getEquipmentStats('srd-battleaxe')?.kind === 'weapon' && getEquipmentStats('srd-battleaxe').versatileDamageDice, '1d10')
  assert.equal(getEquipmentStats('srd-longbow')?.kind === 'weapon' && getEquipmentStats('srd-longbow').longRangeFt, 600)
  assert.equal(getEquipmentStats('srd-chain-mail')?.kind === 'armor' && getEquipmentStats('srd-chain-mail').strengthRequirement, 13)
  assert.equal(getEquipmentStats('srd-shield')?.kind === 'shield' && getEquipmentStats('srd-shield').armorClassBonus, 2)
})

test('equip controls exclude ordinary consumables and move equipped stored items to carried', () => {
  const armor = item('armor', { category: 'Armor', location: 'stored' })
  const potion = item('potion', { category: 'Consumables' })
  assert.equal(isEquippableInventoryItem(armor), true)
  assert.equal(isEquippableInventoryItem(potion), false)
  const equipped = toggleInventoryItemEquipped(armor)
  assert.equal(equipped.equipped, true)
  assert.equal(equipped.location, 'carried')
  assert.equal(equipped.quantity, armor.quantity)
  const unequipped = toggleInventoryItemEquipped(equipped)
  assert.equal(unequipped.equipped, false)
  assert.equal(unequipped.location, 'carried')
})

test('provided magic catalog imports all valid 2014 entries and validates stable unique IDs', () => {
  assert.equal(MAGIC_ITEM_CATALOG_DOCUMENT.ruleset, 'dnd-5e-2014')
  assert.equal(MAGIC_ITEM_CATALOG_DOCUMENT.isCompleteSrdCatalog, catalogManifest.magicItems.isCompleteSrdCatalog)
  assert.equal(MAGIC_ITEM_CATALOG_VALID_ITEMS.length, catalogManifest.magicItems.records)
  assert.equal(MAGIC_ITEM_CATALOG_ISSUES.length, 0)
  assert.equal(new Set(MAGIC_ITEM_CATALOG_VALID_ITEMS.map(entry => entry.id)).size, catalogManifest.magicItems.records)
  assert.equal(MAGIC_ITEM_CATALOG.length, catalogManifest.magicItems.displayRecords)
  assert.equal(listMagicItems().length, catalogManifest.magicItems.displayRecords)
  assert.equal(MAGIC_ITEM_CATALOG_VALID_ITEMS.filter(entry => entry.weightLb === null).length, catalogManifest.magicItems.unknownWeightRecords)
  assert.equal(MAGIC_ITEM_CATALOG_VALID_ITEMS.filter(entry => entry.referenceUrl === null).length, catalogManifest.magicItems.missingReferenceRecords)
  assert.equal(MAGIC_ITEM_CATALOG_VALID_ITEMS.filter(entry => entry.charges !== null).length, catalogManifest.magicItems.recordsWithCharges)
  assert.equal(MAGIC_ITEM_CATALOG_VALID_ITEMS.filter(entry => entry.properties.baseItemRequired === true).length, catalogManifest.magicItems.recordsRequiringBaseItem)
  assert.equal(MAGIC_ITEM_CATALOG_VALID_ITEMS.filter(entry => entry.sourceRecord).length, catalogManifest.magicItems.recordsWithSourceRecord)
  assert.equal(MAGIC_ITEM_CATALOG_VALID_ITEMS.filter(entry => !entry.sourceRecord).length, catalogManifest.magicItems.recordsWithoutSourceRecord)
  assert.ok(MAGIC_ITEM_CATALOG_VALID_ITEMS.filter(entry => entry.sourceRecord).every(entry => entry.sourceId === entry.sourceRecord.index))
  assert.equal(MAGIC_ITEM_CATALOG_VALID_ITEMS.filter(entry => entry.sourceRecord && entry.sourceId === entry.sourceRecord.index).length, catalogManifest.magicItems.recordsWithSourceIdMatchingSourceRecord)
  assert.equal(getMagicItemById('bag-of-holding')?.weightLb, 15)
  const wand = getMagicItemById('wand-of-magic-missiles')
  assert.equal(wand?.charges?.max, 7)
  assert.equal(wand?.charges?.recovery, '1d6+1 charges at dawn')
  assert.equal(wand?.weightLb, null)
  assert.equal(getMagicItemById('srd-potion-of-healing-common')?.id, 'srd-potion-of-healing-common')
  assert.equal(getMagicItemForDisplay('srd-potion-of-healing-common')?.id, 'potion-of-healing')
  assert.equal(getMagicItemById('srd-potion-of-healing-common')?.rarity, getMagicItemById('potion-of-healing')?.rarity)
  assert.equal(getMagicItemById('srd-potion-of-healing-common')?.requiresAttunement, getMagicItemById('potion-of-healing')?.requiresAttunement)
  assert.equal(getMagicItemById('potion-of-healing')?.properties.healing, '2d4+2')
  assert.equal(searchMagicItems('potion of healing').length, 1)
  assert.equal(INVENTORY_CATALOG.filter(entry => entry.name.toLowerCase() === 'potion of healing').length, 1)
  assert.equal(new Set(INVENTORY_CATALOG.map(entry => entry.name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, ''))).size, INVENTORY_CATALOG.length)
})

test('magic catalog supports name, category, rarity, attunement filters and alphabetical ordering', () => {
  assert.deepEqual(searchMagicItems('cloak').map(entry => entry.id), [
    'srd-cloak-of-arachnida', 'srd-cloak-of-displacement', 'cloak-of-elvenkind',
    'cloak-of-protection', 'srd-cloak-of-the-bat', 'srd-cloak-of-the-manta-ray',
  ])
  assert.ok(searchMagicItems('', { category: 'wand' }).every(entry => entry.category === 'wand'))
  assert.ok(searchMagicItems('', { rarity: 'rare' }).every(entry => entry.rarity === 'rare'))
  assert.ok(searchMagicItems('', { requiresAttunement: true }).every(entry => entry.requiresAttunement))
  const all = listMagicItems()
  assert.ok(filterMagicItemsByCategory(all, 'ring').every(entry => entry.category === 'ring'))
  assert.ok(filterMagicItemsByRarity(all, 'rare').every(entry => entry.rarity === 'rare'))
  assert.ok(filterMagicItemsByAttunement(all, false).every(entry => !entry.requiresAttunement))
  assert.deepEqual(sortMagicItemsAlphabetically(all), [...all].sort((a, b) => a.name.localeCompare(b.name)))
})

test('magic catalog entries create independent character instances linked by original catalog ID', () => {
  const definition = getMagicItemById('cloak-of-protection')
  const commonFields = { catalogId: definition.id, name: definition.name, category: definition.category, quantity: 1, weightLb: definition.weightLb, valueCp: null, equipped: false, location: 'carried', description: definition.summary, source: definition.source, magical: { rarity: definition.rarity, requiresAttunement: true, attuned: false, chargesCurrent: null, chargesMax: null } }
  const first = createInventoryItem(commonFields, 'instance-a')
  const second = createInventoryItem(commonFields, 'instance-b')
  assert.equal(first.catalogId, definition.id)
  assert.notEqual(first.id, second.id)
  assert.notStrictEqual(first.magical, second.magical)
  assert.equal(first.weightLb, null)
})

test('generic magic equipment can use its base equipment weight and bag of holding ignores stored contents weight', () => {
  assert.equal(getBaseEquipmentWeightLb('srd-longsword'), 3)
  assert.equal(getBaseEquipmentWeightLb('missing-base'), null)
  const bag = item('bag-instance', { catalogId: 'bag-of-holding', category: 'wondrous-item', weightLb: 15 })
  const heavyUnknownRelic = item('relic', { weightLb: null, containerId: 'bag-instance' })
  assert.equal(canPlaceInContainer([bag, heavyUnknownRelic], heavyUnknownRelic.id, bag.id), true)
  assert.equal(getCarriedWeightLb([bag, heavyUnknownRelic], { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }), 15)
  assert.equal(getUnknownCarriedWeightCount([bag, heavyUnknownRelic]), 0)
  const haversack = item('haversack', { catalogId: 'handy-haversack', category: 'wondrous-item', weightLb: 5 })
  assert.equal(canPlaceInContainer([haversack, heavyUnknownRelic], heavyUnknownRelic.id, haversack.id), false)
})

test('custom item creation, editing, quantity zero, and removal preserve item identity', () => {
  const custom = createInventoryItem({ name: 'Relic', category: 'Quest Item', quantity: 1, weightLb: .25, valueCp: null, equipped: false, location: 'carried' }, 'stable-relic')
  assert.equal(custom.id, 'stable-relic')
  let items = [custom]
  items = [adjustInventoryQuantity(items[0], -1)]
  assert.equal(items[0].quantity, 0)
  items = [adjustInventoryQuantity(items[0], -1)]
  assert.equal(items[0].quantity, 0)
  const result = removeInventoryItem(items, 'stable-relic')
  assert.deepEqual(result.items, [])
  assert.equal(result.detachedCount, 0)
})

test('magic items and attunement counts are explicit and charges persist', () => {
  const magical = item('wand', { magical: { rarity: 'Rare', requiresAttunement: true, attuned: true, chargesCurrent: 2, chargesMax: 7 } })
  assert.equal(getAttunedItemCount([magical]), 1)
  assert.equal(getAttunedItemCount([{ ...magical, quantity: 3 }]), 3)
  assert.equal(getAttunedItemCount([magical, { ...magical, id: 'ring', magical: { ...magical.magical, attuned: false } }]), 1)
  assert.equal(normalizeInventory({ items: [magical] }).items[0].magical.chargesCurrent, 2)
  const linked = normalizeInventory({ items: [{ ...magical, catalogId: 'wand-of-magic-missiles', magical: { ...magical.magical, chargesRecovery: '1d6+1 charges at dawn', referenceUrl: 'https://example.test/rules', attunementRequirements: 'spellcaster' } }] }).items[0]
  assert.equal(linked.magical.chargesRecovery, '1d6+1 charges at dawn')
  assert.equal(linked.magical.referenceUrl, 'https://example.test/rules')
  assert.equal(linked.magical.attunementRequirements, 'spellcaster')
  assert.equal(canAttuneInventoryItem([magical], 'ring', 1, 1), false)
  assert.equal(canAttuneInventoryItem([magical], 'ring', 1, 3), true)
  assert.equal(canAttuneInventoryItem([magical], 'wand', 3, 3), true)
  assert.equal(adjustMagicCharges(magical, -9).magical.chargesCurrent, 0)
  assert.equal(adjustMagicCharges(magical, 20).magical.chargesCurrent, 7)
  const copy = duplicateInventoryItem(magical, 'copy')
  assert.equal(copy.id, 'copy')
  assert.equal(copy.quantity, 1)
  assert.equal(copy.magical.attuned, false)
})

test('legacy empty inventory normalizes safely and invalid values are clamped', () => {
  assert.deepEqual(normalizeInventory(undefined).coins, DEFAULT_INVENTORY.coins)
  const loaded = normalizeInventory({ coins: { cp: -1, sp: 1.5, gp: 4 }, items: [{ ...item('zero'), quantity: 0 }, { ...item('invalid'), quantity: -3, weightLb: -2 }] })
  assert.deepEqual(loaded.coins, { cp: 0, sp: 0, ep: 0, gp: 4, pp: 0 })
  assert.equal(loaded.items.find(entry => entry.id === 'zero')?.quantity, 0)
  assert.equal(loaded.items.find(entry => entry.id === 'invalid')?.quantity, 1)
  assert.equal(loaded.items.find(entry => entry.id === 'invalid')?.weightLb, null)
})

test('saving inventory preserves unrelated inventory and character sheet properties', () => {
  const legacy = { coins: { cp: 8 }, oldField: 'keep', items: [] }
  const mergedInventory = mergeInventory(legacy, normalizeInventory({ coins: { cp: 8, gp: 3 }, items: [item('keepsake')] }))
  assert.equal(mergedInventory.oldField, 'keep')
  assert.equal(mergedInventory.coins.cp, 8)
  assert.equal(mergedInventory.coins.gp, 3)
  const sheet = { spells: ['preserve'], attributes: { strength: 16 }, inventory: mergedInventory }
  const reloaded = JSON.parse(JSON.stringify(sheet))
  assert.deepEqual(reloaded.spells, ['preserve'])
  assert.deepEqual(reloaded.attributes, { strength: 16 })
  assert.equal(normalizeInventory(reloaded.inventory).items[0].name, 'keepsake')
})

test('removing a container keeps child items and clears their container reference', () => {
  const bag = item('bag', { category: 'Containers', location: 'stored' })
  const rope = item('rope', { containerId: 'bag', location: 'carried', equipped: true })
  const result = removeInventoryItem([bag, rope], 'bag')
  assert.equal(result.detachedCount, 1)
  assert.equal(result.items.length, 1)
  assert.equal(result.items[0].containerId, null)
  assert.equal(result.items[0].location, 'stored')
  assert.equal(result.items[0].equipped, false)
})
