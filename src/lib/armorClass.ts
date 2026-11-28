import { getMagicItemById } from './magicItemCatalog.ts'
import { getEquipmentStats } from './equipmentStats.ts'
import type { InventoryItem } from './inventory.ts'
import classCatalog from '../data/classes_5e_2014.json' with { type: 'json' }
import subclassCatalog from '../data/subclasses_5e_2014_phb_xanathar.json' with { type: 'json' }

const classRows = (classCatalog as { classes: Array<{ key: string; features: Array<{ key: string; gainedAt: Array<{ level: number }> }> }> }).classes
const subclassRows = (subclassCatalog as { subclasses: Array<{ id: string; features: Array<{ id: string; level: number }> }> }).subclasses

export type ArmorClassFormulaId = 'unarmored' | 'barbarian' | 'monk' | 'draconic-resilience' | 'manual' | `armor:${string}`
export type ArmorClassFormula = { id: ArmorClassFormulaId; label: string }
export type ArmorClassSettings = { formula: string; manualValue: number }
export type ArmorClassCharacterClass = { classKey: string; level: number; subclassId?: string | null }
export type ArmorClassInputs = {
  dexterity: number
  constitution: number
  wisdom: number
  classes: ArmorClassCharacterClass[]
  raceKey?: string
  items: InventoryItem[]
  settings: ArmorClassSettings
}
export type ArmorClassCalculation = {
  value: number
  formulaId: ArmorClassFormulaId
  formulaLabel: string
  unavailableSelection: boolean
}

function numericProperty(value: unknown, key: string): number {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return 0
  const amount = (value as Record<string, unknown>)[key]
  return typeof amount === 'number' && Number.isFinite(amount) ? amount : 0
}

function magicProperties(item: InventoryItem): Record<string, unknown> {
  if (!item.catalogId) return {}
  return getMagicItemById(item.catalogId)?.properties ?? {}
}

function requiresAttunement(item: InventoryItem): boolean {
  return item.magical?.requiresAttunement === true || (item.catalogId ? getMagicItemById(item.catalogId)?.requiresAttunement === true : false)
}

function canUseMagicBonus(item: InventoryItem): boolean {
  return !requiresAttunement(item) || item.magical?.attuned === true
}

function equipmentStats(item: InventoryItem) {
  return getEquipmentStats(item.baseEquipmentId ?? item.catalogId)
}

function isShield(item: InventoryItem): boolean {
  return equipmentStats(item)?.kind === 'shield' || item.category === 'Shields' || (item.catalogId ? getMagicItemById(item.catalogId)?.category === 'shield' : false)
}

function isEquipped(item: InventoryItem): boolean {
  return item.equipped && item.location === 'carried'
}

function equippedItems(items: InventoryItem[]): InventoryItem[] {
  return items.filter(isEquipped)
}

function isArmor(item: InventoryItem): boolean {
  return equipmentStats(item)?.kind === 'armor'
}

function hasAcquiredFeature(classKey: string, featureSuffix: string, level: number): boolean {
  const feature = classRows.find(item => item.key === classKey)?.features.find(item => item.key.endsWith(featureSuffix))
  return Boolean(feature?.gainedAt.some(gain => gain.level <= level))
}

function unarmoredDefenseOwner(classes: ArmorClassCharacterClass[]): ArmorClassCharacterClass | undefined {
  // The first Barbarian/Monk feature is the one retained under the 2014 multiclass rule.
  return classes.find(entry =>
    (entry.classKey === 'srd_barbarian' || entry.classKey === 'srd_monk') &&
    hasAcquiredFeature(entry.classKey, 'unarmored-defense', entry.level)
  )
}

function hasDraconicResilience(classes: ArmorClassCharacterClass[]): boolean {
  return classes.some(entry => {
    if (entry.classKey !== 'srd_sorcerer' || entry.level < 1) return false
    const subclassId = entry.subclassId ?? ''
    const isDraconicBloodline = subclassId === 'sorcerer:draconic-bloodline' || subclassId === 'srd_draconic-bloodline'
    const features = subclassRows.find(subclass => subclass.id === 'sorcerer:draconic-bloodline')?.features ?? []
    return isDraconicBloodline && features.some(feature => feature.id.endsWith(':draconic-resilience') && feature.level <= entry.level)
  })
}

function shieldItems(items: InventoryItem[]): InventoryItem[] {
  return equippedItems(items).filter(isShield)
}

function shieldArmorClassBonus(item: InventoryItem): number {
  const stats = equipmentStats(item)
  const isCatalogShield = stats?.kind === 'shield' || item.category === 'Shields' || (item.catalogId ? getMagicItemById(item.catalogId)?.category === 'shield' : false)
  const base = isCatalogShield ? (stats?.kind === 'shield' ? stats.armorClassBonus : 2) : 0
  return base + (canUseMagicBonus(item) ? numericProperty(magicProperties(item), 'armorClassBonus') : 0)
}

function totalShieldBonus(items: InventoryItem[]): number {
  return Math.max(0, ...shieldItems(items).map(shieldArmorClassBonus))
}

function armorFormulaValue(item: InventoryItem, dexterityModifier: number): number {
  const stats = equipmentStats(item)
  if (stats?.kind !== 'armor') return 0
  const dexterity = stats.dexterityBonus === 'full'
    ? dexterityModifier
    : stats.dexterityBonus === 'max2'
      ? Math.min(2, dexterityModifier)
      : 0
  return stats.armorClass + dexterity + (canUseMagicBonus(item) ? numericProperty(magicProperties(item), 'armorClassBonus') : 0)
}

function otherMagicBonuses(items: InventoryItem[]): number {
  return equippedItems(items).reduce((total, item) => {
    if (isArmor(item) || isShield(item) || !canUseMagicBonus(item)) return total
    return total + numericProperty(magicProperties(item), 'armorClassBonus')
  }, 0)
}

function conditionalMagicBonuses(items: InventoryItem[]): number {
  if (equippedItems(items).some(item => isArmor(item) || isShield(item))) return 0
  return equippedItems(items).reduce((total, item) => (
    canUseMagicBonus(item) ? total + numericProperty(magicProperties(item), 'conditionalArmorClassBonus') : total
  ), 0)
}

export function armorClassFormulaOptions(input: Omit<ArmorClassInputs, 'settings'>): ArmorClassFormula[] {
  const equipped = equippedItems(input.items)
  const armors = equipped.filter(isArmor)
  const shields = equipped.filter(isShield)
  const options: ArmorClassFormula[] = []

  if (armors.length) {
    for (const armor of armors) options.push({ id: `armor:${armor.id}`, label: `Armadura equipada — ${armor.name}` })
  } else {
    options.push({ id: 'unarmored', label: 'Sem armadura — 10 + Destreza' })
    const defenseOwner = unarmoredDefenseOwner(input.classes)
    if (defenseOwner?.classKey === 'srd_barbarian') options.push({ id: 'barbarian', label: 'Defesa sem Armadura — Bárbaro' })
    if (defenseOwner?.classKey === 'srd_monk' && shields.length === 0) options.push({ id: 'monk', label: 'Defesa sem Armadura — Monge' })
    if (hasDraconicResilience(input.classes)) options.push({ id: 'draconic-resilience', label: 'Resiliência Dracônica — Feiticeiro' })
  }

  options.push({ id: 'manual', label: 'CA manual' })
  return options
}

function calculateFormulaValue(formulaId: ArmorClassFormulaId, input: ArmorClassInputs): number {
  if (formulaId === 'manual') return Number.isFinite(input.settings.manualValue) ? input.settings.manualValue : 10

  const dexterityModifier = Math.floor((input.dexterity - 10) / 2)
  const equipped = equippedItems(input.items)
  const armor = formulaId.startsWith('armor:')
    ? equipped.find(item => item.id === formulaId.slice('armor:'.length))
    : undefined

  let base: number
  if (formulaId.startsWith('armor:')) {
    base = armor ? armorFormulaValue(armor, dexterityModifier) : 10 + dexterityModifier
  } else if (formulaId === 'barbarian') {
    base = 10 + dexterityModifier + Math.floor((input.constitution - 10) / 2)
  } else if (formulaId === 'monk') {
    base = 10 + dexterityModifier + Math.floor((input.wisdom - 10) / 2)
  } else if (formulaId === 'draconic-resilience') {
    base = 13 + dexterityModifier
  } else {
    base = 10 + dexterityModifier
  }

  const formulaAllowsShield = formulaId !== 'monk'
  const shieldBonus = formulaAllowsShield ? totalShieldBonus(input.items) : 0
  return base + shieldBonus + otherMagicBonuses(input.items) + conditionalMagicBonuses(input.items)
}

export function calculateSelectedArmorClass(input: ArmorClassInputs): ArmorClassCalculation {
  const options = armorClassFormulaOptions(input)
  const selected = options.find(option => option.id === input.settings.formula)
  const armorOptions = options.filter(option => option.id.startsWith('armor:'))
  const automaticFallback = armorOptions.length
    ? armorOptions.reduce((best, option) => calculateFormulaValue(option.id, input) > calculateFormulaValue(best.id, input) ? option : best)
    : options.find(option => option.id === 'unarmored') ?? options[0]
  const formula = selected ?? automaticFallback
  return {
    value: calculateFormulaValue(formula.id, input),
    formulaId: formula.id,
    formulaLabel: formula.label,
    unavailableSelection: Boolean(input.settings.formula && !selected),
  }
}

export function readArmorClassSettings(value: unknown): ArmorClassSettings {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return { formula: '', manualValue: 10 }
  const saved = value as Record<string, unknown>
  return {
    formula: typeof saved.formula === 'string' ? saved.formula : '',
    manualValue: typeof saved.manualValue === 'number' && Number.isFinite(saved.manualValue) ? saved.manualValue : 10,
  }
}

export function mergeArmorClassSettings(existing: unknown, settings: ArmorClassSettings): Record<string, unknown> {
  const previous = existing && typeof existing === 'object' && !Array.isArray(existing) ? existing as Record<string, unknown> : {}
  return { ...previous, formula: settings.formula, manualValue: Number.isFinite(settings.manualValue) ? settings.manualValue : 10 }
}

// Compatibility wrapper for callers and older tests that only supply Dexterity and equipment.
export function calculateArmorClass(dexterityModifier: number, items: InventoryItem[]): number {
  const equipped = equippedItems(items)
  const armors = equipped.filter(isArmor)
  const baseArmorClass = armors.length
    ? Math.max(...armors.map(item => armorFormulaValue(item, dexterityModifier)))
    : 10 + dexterityModifier
  return baseArmorClass + totalShieldBonus(items) + otherMagicBonuses(items) + conditionalMagicBonuses(items)
}
