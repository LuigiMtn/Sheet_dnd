import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { SUBCLASS_FEATURES, featuresAvailableAtLevel, featuresForSubclass, spellGrantsAvailableAtLevel } from '../src/lib/subclassFeatures.ts'
import { CLASS_RESOURCES } from '../src/lib/resourceCatalog.ts'
import { mergeFeatureChoices, readFeatureChoices } from '../src/lib/featureChoices.ts'

const catalog = JSON.parse(await readFile(new URL('../src/data/subclasses_5e_2014_phb_xanathar.json', import.meta.url), 'utf8'))
const subclassById = new Map(catalog.subclasses.map(subclass => [subclass.id, subclass]))

test('catalog contains exactly 71 subclasses and every subclass has local features', () => {
  assert.equal(catalog.ruleset, 'D&D 5e 2014')
  assert.equal(catalog.subclasses.length, 71)
  assert.equal(new Set(catalog.subclasses.map(item => item.id)).size, 71)
  for (const subclass of catalog.subclasses) assert.ok(featuresForSubclass(subclass.id).length > 0, `${subclass.id} has no features`)
  assert.equal(new Set(SUBCLASS_FEATURES.map(feature => feature.subclassId)).size, 71)
})

test('feature IDs are unique and levels, sources, and references match the catalog', () => {
  const ids = SUBCLASS_FEATURES.map(feature => feature.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const feature of SUBCLASS_FEATURES) {
    const subclass = subclassById.get(feature.subclassId)
    assert.ok(subclass, `unknown subclass ${feature.subclassId}`)
    assert.ok(Number.isInteger(feature.level) && feature.level >= 1 && feature.level <= 20, `${feature.id} invalid level`)
    assert.equal(feature.source, subclass.source, `${feature.id} wrong source`)
    assert.ok(feature.referenceUrl.startsWith('https://dnd5e.wikidot.com/'))
    for (const choice of feature.choices ?? []) {
      assert.ok(choice.minimum >= 0 && choice.maximum >= choice.minimum)
      assert.ok(choice.options.length === 0 || choice.maximum <= choice.options.length)
    }
  }
})

test('level filtering does not expose later subclass features early', () => {
  for (const subclass of catalog.subclasses) {
    for (let level = 1; level <= 20; level += 1) {
      const visible = featuresAvailableAtLevel(subclass.id, level)
      assert.ok(visible.every(feature => feature.level <= level))
      assert.equal(visible.length, featuresForSubclass(subclass.id).filter(feature => feature.level <= level).length)
    }
  }
})

test('special subclass progressions have expected feature milestones', () => {
  const expected = {
    'barbarian:path-of-the-totem-warrior': [['Totem Spirit', 3], ['Aspect of the Beast', 6], ['Spirit Walker', 10], ['Totemic Attunement', 14]],
    'fighter:battle-master': [['Combat Superiority', 3], ['Know Your Enemy', 7], ['Improved Combat Superiority', 10]],
    'fighter:eldritch-knight': [['Spellcasting', 3], ['War Magic', 7], ['Improved War Magic', 18]],
    'fighter:arcane-archer': [['Arcane Shot', 3], ['Curving Shot', 7], ['Ever-Ready Shot', 15]],
    'cleric:war-domain': [['War Priest', 1], ['Channel Divinity: Guided Strike', 2], ['Avatar of Battle', 17]],
    'paladin:oath-of-conquest': [['Channel Divinity: Conquering Presence', 3], ['Aura of Conquest', 7], ['Invincible Conqueror', 20]],
    'druid:circle-of-the-land': [['Natural Recovery', 2], ['Circle Spells', 2], ['Nature’s Sanctuary', 14]],
    'monk:way-of-the-four-elements': [['Disciple of the Elements', 3], ['Elemental Disciplines (6th level)', 6], ['Elemental Disciplines (17th level)', 17]],
    'warlock:the-hexblade': [['Hexblade’s Curse', 1], ['Accursed Specter', 6], ['Master of Hexes', 14]],
  }
  for (const [subclassId, milestones] of Object.entries(expected)) {
    const features = featuresForSubclass(subclassId)
    for (const [name, level] of milestones) assert.ok(features.some(feature => feature.name === name && feature.level === level), `${subclassId}: ${name} at ${level}`)
  }
})

test('resource references resolve to a shared, typed resource definition', () => {
  const resourceIds = new Set(CLASS_RESOURCES.flatMap(resource => [resource.id, resource.resourceId].filter(Boolean)))
  for (const feature of SUBCLASS_FEATURES) {
    if (feature.resourceId) assert.ok(resourceIds.has(feature.resourceId), `${feature.id} references an unregistered resource`)
  }
})

test('spell grants retain their rule category and level gates', () => {
  const spells = (subclassId, featureName) => featuresForSubclass(subclassId).find(feature => feature.name === featureName)
  const warSpells = spells('cleric:war-domain', 'Domain Spells')
  assert.equal(warSpells.grantedSpells[0].grantType, 'alwaysPrepared')
  assert.equal(spellGrantsAvailableAtLevel(warSpells, 1).length, 2)
  assert.equal(spellGrantsAvailableAtLevel(warSpells, 4).length, 4)
  const expanded = spells('warlock:the-hexblade', 'Expanded Spell List')
  assert.ok(expanded.grantedSpells.every(spell => spell.grantType === 'classListOption'))
  const ranger = spells('ranger:gloom-stalker', 'Gloom Stalker Magic')
  assert.ok(ranger.grantedSpells.every(spell => spell.grantType === 'automaticallyKnown'))
  assert.equal(spellGrantsAvailableAtLevel(ranger, 9).length, 3)
  const land = spells('druid:circle-of-the-land', 'Circle Spells')
  assert.equal(spellGrantsAvailableAtLevel(land, 4, { 'land-terrain': 'Coast' }).length, 2)
  assert.equal(spellGrantsAvailableAtLevel(land, 5, { 'land-terrain': 'Coast' }).length, 4)
  assert.equal(spellGrantsAvailableAtLevel(land, 20, {}).length, 0)
})

test('legacy single choices and new multi-choices survive load and merge without erasing saved fields', () => {
  const existing = { oldFeature: { selection: 'Bear' }, oldUnparsedField: { custom: true }, untouched: 3 }
  const loaded = readFeatureChoices(existing)
  assert.deepEqual(loaded.oldFeature, { selection: 'Bear' })
  const saved = mergeFeatureChoices(existing, { 'new-feature:choices': { selections: ['Option A', 'Option B'] } })
  assert.deepEqual(readFeatureChoices(saved)['new-feature:choices'], { selections: ['Option A', 'Option B'] })
  assert.deepEqual(saved.oldUnparsedField, { custom: true })
  assert.equal(saved.untouched, 3)
})
