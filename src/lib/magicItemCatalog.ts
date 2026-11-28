import catalogJson from '../data/magicItems_5e_2014.json' with { type: 'json' }
import { canonicalMagicItemId, MAGIC_ITEM_DISPLAY_ALIASES } from './inventoryCatalogManifest.ts'

export type MagicItemDefinition = {
  id: string
  name: string
  source: string
  category: string
  rarity: string
  requiresAttunement: boolean
  attunementRequirements: string | null
  weightLb: number | null
  summary: string
  charges: { max: number; recovery: string | null } | null
  properties: Record<string, unknown>
  referenceUrl: string | null
}

export type MagicItemCatalogDocument = {
  schemaVersion: number
  ruleset: string
  catalogScope: string
  isCompleteSrdCatalog: boolean
  license: { name: string; url: string; attribution: string; changes: string }
  notes: string[]
  items: MagicItemDefinition[]
}

export type MagicItemCatalogIssue = { index: number; id: string | null; reasons: string[] }

type CatalogFilters = {
  category?: string
  rarity?: string
  requiresAttunement?: boolean
}

const documentData = catalogJson as MagicItemCatalogDocument
const isRecord = (value: unknown): value is Record<string, unknown> => Boolean(value && typeof value === 'object' && !Array.isArray(value))
const VALID_CATEGORIES = new Set(['wondrous-item', 'ring', 'rod', 'wand', 'staff', 'potion', 'weapon', 'armor', 'shield', 'scroll', 'ammunition'])
const VALID_RARITIES = new Set(['common', 'uncommon', 'rare', 'very-rare', 'legendary', 'artifact', 'varies'])

function validateItem(value: unknown, index: number): MagicItemCatalogIssue | null {
  const item = isRecord(value) ? value : {}
  const id = typeof item.id === 'string' ? item.id : null
  const reasons: string[] = []
  if (!id?.trim()) reasons.push('id ausente')
  if (typeof item.name !== 'string' || !item.name.trim()) reasons.push('name ausente')
  if (typeof item.source !== 'string' || !item.source.trim()) reasons.push('source ausente')
  if (typeof item.category !== 'string' || !VALID_CATEGORIES.has(item.category)) reasons.push('category inválida')
  if (typeof item.rarity !== 'string' || !VALID_RARITIES.has(item.rarity)) reasons.push('rarity inválida')
  if (typeof item.requiresAttunement !== 'boolean') reasons.push('requiresAttunement inválido')
  if (item.attunementRequirements !== null && typeof item.attunementRequirements !== 'string') reasons.push('attunementRequirements inválido')
  if (item.weightLb !== null && (typeof item.weightLb !== 'number' || !Number.isFinite(item.weightLb) || item.weightLb < 0)) reasons.push('weightLb inválido')
  if (typeof item.summary !== 'string' || !item.summary.trim()) reasons.push('summary ausente')
  if (item.charges !== null && (!isRecord(item.charges) || !Number.isSafeInteger(item.charges.max) || Number(item.charges.max) < 1 || (item.charges.recovery !== null && typeof item.charges.recovery !== 'string'))) reasons.push('charges inválido')
  if (!isRecord(item.properties)) reasons.push('properties inválido')
  if (item.referenceUrl !== null && (typeof item.referenceUrl !== 'string' || !/^https?:\/\//.test(item.referenceUrl))) reasons.push('referenceUrl inválida')
  return reasons.length ? { index, id, reasons } : null
}

const issues: MagicItemCatalogIssue[] = []
const validItems: MagicItemDefinition[] = []
const ids = new Set<string>()
if (documentData.schemaVersion !== 1) issues.push({ index: -1, id: null, reasons: ['schemaVersion deve ser 1'] })
if (documentData.ruleset !== 'dnd-5e-2014') issues.push({ index: -1, id: null, reasons: ['ruleset não é dnd-5e-2014'] })
if (typeof documentData.catalogScope !== 'string' || !documentData.catalogScope.trim()) issues.push({ index: -1, id: null, reasons: ['catalogScope ausente'] })
if (typeof documentData.isCompleteSrdCatalog !== 'boolean') issues.push({ index: -1, id: null, reasons: ['isCompleteSrdCatalog inválido'] })
if (!isRecord(documentData.license) || typeof documentData.license.name !== 'string' || typeof documentData.license.url !== 'string' || typeof documentData.license.attribution !== 'string' || typeof documentData.license.changes !== 'string') issues.push({ index: -1, id: null, reasons: ['license inválida'] })
if (!Array.isArray(documentData.notes) || documentData.notes.some(note => typeof note !== 'string')) issues.push({ index: -1, id: null, reasons: ['notes inválido'] })
if (!Array.isArray(documentData.items)) issues.push({ index: -1, id: null, reasons: ['items deve ser uma lista'] })
else documentData.items.forEach((item, index) => {
  const itemIssue = validateItem(item, index)
  if (itemIssue) {
    issues.push(itemIssue)
    return
  }
  if (ids.has(item.id)) {
    issues.push({ index, id: item.id, reasons: ['id duplicado'] })
    return
  }
  ids.add(item.id)
  validItems.push(item)
})

export const MAGIC_ITEM_CATALOG_DOCUMENT = documentData
export const MAGIC_ITEM_CATALOG_VALID_ITEMS: readonly MagicItemDefinition[] = validItems
export const MAGIC_ITEM_CATALOG_ISSUES: readonly MagicItemCatalogIssue[] = issues
export const MAGIC_ITEM_CATALOG_LICENSE = documentData.license

export function listMagicItems(): MagicItemDefinition[] {
  const displayAliasIds = new Set(Object.keys(MAGIC_ITEM_DISPLAY_ALIASES))
  return MAGIC_ITEM_CATALOG_VALID_ITEMS.filter(item => !displayAliasIds.has(item.id))
}

export function getMagicItemById(id: string): MagicItemDefinition | undefined {
  return MAGIC_ITEM_CATALOG_VALID_ITEMS.find(item => item.id === id)
}

export function getMagicItemForDisplay(id: string): MagicItemDefinition | undefined {
  return getMagicItemById(canonicalMagicItemId(id))
}

export function filterMagicItemsByCategory(items: MagicItemDefinition[], category?: string): MagicItemDefinition[] {
  return category ? items.filter(item => item.category === category) : [...items]
}

export function filterMagicItemsByRarity(items: MagicItemDefinition[], rarity?: string): MagicItemDefinition[] {
  return rarity ? items.filter(item => item.rarity === rarity) : [...items]
}

export function filterMagicItemsByAttunement(items: MagicItemDefinition[], requiresAttunement?: boolean): MagicItemDefinition[] {
  return requiresAttunement === undefined ? [...items] : items.filter(item => item.requiresAttunement === requiresAttunement)
}

export function sortMagicItemsAlphabetically(items: MagicItemDefinition[]): MagicItemDefinition[] {
  return [...items].sort((left, right) => left.name.localeCompare(right.name))
}

export function searchMagicItems(query = '', filters: CatalogFilters = {}): MagicItemDefinition[] {
  const normalizedQuery = query.trim().toLocaleLowerCase()
  const matchingNames = listMagicItems().filter(item => !normalizedQuery || item.name.toLocaleLowerCase().includes(normalizedQuery))
  return sortMagicItemsAlphabetically(filterMagicItemsByAttunement(filterMagicItemsByRarity(filterMagicItemsByCategory(matchingNames, filters.category), filters.rarity), filters.requiresAttunement))
}
