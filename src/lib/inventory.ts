import { getMagicItemById, listMagicItems } from './magicItemCatalog.ts'
import { getEquipmentStats } from './equipmentStats.ts'
import equipmentCatalogJson from '../data/equipment_5e_2014.json' with { type: 'json' }
import { canonicalEquipmentId, EQUIPMENT_DISPLAY_ALIASES } from './inventoryCatalogManifest.ts'

export type CoinBalances = { cp: number; sp: number; ep: number; gp: number; pp: number }
export type InventoryLocation = 'carried' | 'stored' | 'elsewhere'
export type InventoryCategory = 'Weapons' | 'Armor' | 'Shields' | 'Adventuring Gear' | 'Tools' | 'Ammunition' | 'Consumables' | 'Containers' | 'Clothing' | 'Treasure' | 'Magic Items' | 'Other' | string
export type InventoryItem = {
  id: string
  catalogId?: string | null
  baseEquipmentId?: string | null
  name: string
  category: InventoryCategory
  quantity: number
  weightLb: number | null
  valueCp?: number | null
  equipped: boolean
  location: InventoryLocation
  containerId?: string | null
  description?: string
  properties?: string
  source?: string
  notes?: string
  magical?: {
    rarity?: string
    requiresAttunement?: boolean
    attuned?: boolean
    chargesCurrent?: number | null
    chargesMax?: number | null
    chargesRecovery?: string | null
    attunementRequirements?: string | null
    referenceUrl?: string | null
  }
}
export type SizeCategory = 'Tiny' | 'Small' | 'Medium' | 'Large' | 'Huge' | 'Gargantuan'
export type InventorySheet = {
  coins: CoinBalances
  items: InventoryItem[]
  useVariantEncumbrance: boolean
  sizeCategory: SizeCategory
  powerfulBuild: boolean
  carryingCapacityAdjustmentLb: number
  attunementLimit: number
  attunementLimitReason: string
}
export type CatalogEquipment = {
  id: string
  name: string
  category: InventoryCategory
  weightLb: number | null
  valueCp?: number
  description?: string
  properties?: string
  magical?: InventoryItem['magical']
  source: string
}

export const INVENTORY_CATEGORIES = ['Weapons', 'Armor', 'Shields', 'Adventuring Gear', 'Tools', 'Ammunition', 'Consumables', 'Containers', 'Clothing', 'Treasure', 'Magic Items', 'Other'] as const
export const SIZE_CATEGORIES: SizeCategory[] = ['Tiny', 'Small', 'Medium', 'Large', 'Huge', 'Gargantuan']
export const DEFAULT_COINS: CoinBalances = { cp: 0, sp: 0, ep: 0, gp: 0, pp: 0 }
export const DEFAULT_INVENTORY: InventorySheet = {
  coins: DEFAULT_COINS,
  items: [],
  useVariantEncumbrance: false,
  sizeCategory: 'Medium',
  powerfulBuild: false,
  carryingCapacityAdjustmentLb: 0,
  attunementLimit: 3,
  attunementLimitReason: '',
}

const equipmentDocument = equipmentCatalogJson as { equipment: CatalogEquipment[] }
export const EQUIPMENT_CATALOG: CatalogEquipment[] = equipmentDocument.equipment
const equipmentAliasIds = new Set(Object.keys(EQUIPMENT_DISPLAY_ALIASES))
export const EQUIPMENT_DISPLAY_CATALOG: CatalogEquipment[] = EQUIPMENT_CATALOG.filter(item => !equipmentAliasIds.has(item.id))
export const MAGIC_ITEM_CATALOG: CatalogEquipment[] = listMagicItems().map(item => ({
  id: item.id,
  name: item.name,
  category: item.category,
  weightLb: item.weightLb,
  description: item.summary,
  properties: Object.keys(item.properties).length ? JSON.stringify(item.properties, null, 2) : '',
  magical: {
    rarity: item.rarity,
    requiresAttunement: item.requiresAttunement,
    attuned: false,
    chargesCurrent: item.charges?.max ?? null,
    chargesMax: item.charges?.max ?? null,
    chargesRecovery: item.charges?.recovery ?? null,
    attunementRequirements: item.attunementRequirements,
    referenceUrl: item.referenceUrl,
  },
  source: item.source,
}))

function normalizeCatalogName(value: string): string {
  return value.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase().replace(/[^a-z0-9]/g, '')
}

const magicNames = new Set(MAGIC_ITEM_CATALOG.map(item => normalizeCatalogName(item.name)))
export const INVENTORY_CATALOG: CatalogEquipment[] = [
  ...EQUIPMENT_DISPLAY_CATALOG.filter(item => !magicNames.has(normalizeCatalogName(item.name))),
  ...MAGIC_ITEM_CATALOG,
]

export function getEquipmentById(id: string | null | undefined): CatalogEquipment | undefined {
  if (!id) return undefined
  return EQUIPMENT_CATALOG.find(item => item.id === id) ?? EQUIPMENT_CATALOG.find(item => item.id === canonicalEquipmentId(id))
}

export function getEquipmentForDisplay(id: string | null | undefined): CatalogEquipment | undefined {
  if (!id) return undefined
  return EQUIPMENT_CATALOG.find(item => item.id === canonicalEquipmentId(id))
}

export function getBaseEquipmentWeightLb(baseEquipmentId: string | null | undefined): number | null {
  if (!baseEquipmentId) return null
  return EQUIPMENT_CATALOG.find(item => item.id === baseEquipmentId)?.weightLb ?? null
}

export function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {}
}

export function normalizeInventory(value: unknown): InventorySheet {
  const raw = record(value)
  const rawCoins = record(raw.coins)
  const coins = Object.fromEntries(Object.keys(DEFAULT_COINS).map(key => [key, isNonNegativeInteger(rawCoins[key]) ? rawCoins[key] : 0])) as CoinBalances
  const items = Array.isArray(raw.items) ? raw.items.flatMap((entry): InventoryItem[] => {
    const item = record(entry)
    const location = item.location === 'stored' || item.location === 'elsewhere' ? item.location : 'carried'
    if (typeof item.id !== 'string' || !item.id || typeof item.name !== 'string' || !item.name.trim()) return []
    const quantity = isNonNegativeInteger(item.quantity) ? item.quantity : 1
    const weightLb = typeof item.weightLb === 'number' && Number.isFinite(item.weightLb) && item.weightLb >= 0 ? item.weightLb : null
    const magicalRaw = record(item.magical)
    const requiresAttunement = magicalRaw.requiresAttunement === true
    const chargesMax = isNonNegativeInteger(magicalRaw.chargesMax) ? magicalRaw.chargesMax : null
    const storedCharges = isNonNegativeInteger(magicalRaw.chargesCurrent) ? magicalRaw.chargesCurrent : null
    const chargesCurrent = storedCharges === null ? null : chargesMax === null ? storedCharges : Math.min(storedCharges, chargesMax)
    const magical = item.magical && typeof item.magical === 'object' ? {
      ...(typeof magicalRaw.rarity === 'string' ? { rarity: magicalRaw.rarity } : {}),
      requiresAttunement,
      attuned: requiresAttunement && magicalRaw.attuned === true,
      chargesCurrent,
      chargesMax,
      ...(typeof magicalRaw.chargesRecovery === 'string' ? { chargesRecovery: magicalRaw.chargesRecovery } : {}),
      ...(typeof magicalRaw.attunementRequirements === 'string' ? { attunementRequirements: magicalRaw.attunementRequirements } : {}),
      ...(typeof magicalRaw.referenceUrl === 'string' ? { referenceUrl: magicalRaw.referenceUrl } : {}),
    } : undefined
    return [{
      ...item,
      id: item.id,
      ...(typeof item.catalogId === 'string' ? { catalogId: item.catalogId } : {}),
      ...(typeof item.baseEquipmentId === 'string' ? { baseEquipmentId: item.baseEquipmentId } : {}),
      name: item.name.trim(),
      category: typeof item.category === 'string' && item.category.trim() ? item.category : 'Other',
      quantity,
      weightLb,
      valueCp: isNonNegativeInteger(item.valueCp) ? item.valueCp : null,
      equipped: location === 'carried' && item.equipped === true,
      location,
      ...(typeof item.containerId === 'string' ? { containerId: item.containerId } : { containerId: null }),
      ...(typeof item.description === 'string' ? { description: item.description } : {}),
      ...(typeof item.properties === 'string' ? { properties: item.properties } : {}),
      ...(typeof item.source === 'string' ? { source: item.source } : {}),
      ...(typeof item.notes === 'string' ? { notes: item.notes } : {}),
      ...(magical ? { magical } : {}),
    } as InventoryItem]
  }) : []
  return {
    ...DEFAULT_INVENTORY,
    ...raw,
    coins,
    items,
    useVariantEncumbrance: raw.useVariantEncumbrance === true,
    sizeCategory: SIZE_CATEGORIES.includes(raw.sizeCategory as SizeCategory) ? raw.sizeCategory as SizeCategory : 'Medium',
    powerfulBuild: raw.powerfulBuild === true,
    carryingCapacityAdjustmentLb: typeof raw.carryingCapacityAdjustmentLb === 'number' && Number.isFinite(raw.carryingCapacityAdjustmentLb) ? raw.carryingCapacityAdjustmentLb : 0,
    attunementLimit: isNonNegativeInteger(raw.attunementLimit) ? raw.attunementLimit : 3,
    attunementLimitReason: typeof raw.attunementLimitReason === 'string' ? raw.attunementLimitReason : '',
  }
}

export function mergeInventory(existing: unknown, inventory: InventorySheet): Record<string, unknown> {
  return { ...record(existing), ...inventory, coins: { ...record(record(existing).coins), ...inventory.coins }, items: inventory.items }
}

export function getTotalCoinValueCp(coins: CoinBalances): number {
  return coins.cp + coins.sp * 10 + coins.ep * 50 + coins.gp * 100 + coins.pp * 1000
}

export function getCoinWeightLb(coins: CoinBalances): number {
  return (coins.cp + coins.sp + coins.ep + coins.gp + coins.pp) / 50
}

export function getItemTotalWeightLb(item: Pick<InventoryItem, 'quantity' | 'weightLb'>): number | null {
  return item.weightLb === null ? null : Math.max(0, item.quantity) * Math.max(0, item.weightLb)
}

export function itemIsCarried(item: InventoryItem, items: InventoryItem[], visiting = new Set<string>()): boolean {
  return getEffectiveItemLocation(item, items, visiting) === 'carried'
}

export function isInventoryContainer(item: InventoryItem): boolean {
  if (item.category === 'Containers') return true
  if (item.catalogId !== 'bag-of-holding') return false
  const definition = getMagicItemById(item.catalogId)
  return definition?.properties.extradimensional === true && typeof definition.properties.contentsWeightCapacityLb === 'number'
}

export function getEffectiveItemLocation(item: InventoryItem, items: InventoryItem[], visiting = new Set<string>()): InventoryLocation {
  if (visiting.has(item.id)) return 'elsewhere'
  if (item.containerId) {
    const container = items.find(candidate => candidate.id === item.containerId)
    if (!container) return item.location
    const next = new Set(visiting).add(item.id)
    return getEffectiveItemLocation(container, items, next)
  }
  return item.location
}

export function getCarriedWeightLb(items: InventoryItem[], coins: CoinBalances): number {
  const itemWeight = items.filter(item => itemIsCarried(item, items) && !isInsideFixedWeightExtradimensionalContainer(item, items)).reduce((total, item) => total + (getItemTotalWeightLb(item) ?? 0), 0)
  return itemWeight + getCoinWeightLb(coins)
}

function isInsideFixedWeightExtradimensionalContainer(item: InventoryItem, items: InventoryItem[]): boolean {
  const visited = new Set<string>([item.id])
  let containerId = item.containerId
  while (containerId) {
    if (visited.has(containerId)) return false
    visited.add(containerId)
    const container = items.find(candidate => candidate.id === containerId)
    if (!container) return false
    const magicItem = container.catalogId ? getMagicItemById(container.catalogId) : undefined
    if (magicItem?.properties.extradimensional === true && typeof magicItem.properties.fixedExternalWeightLb === 'number') return true
    containerId = container.containerId ?? null
  }
  return false
}

export function getUnknownCarriedWeightCount(items: InventoryItem[]): number {
  return items.filter(item => itemIsCarried(item, items) && !isInsideFixedWeightExtradimensionalContainer(item, items) && item.weightLb === null && item.quantity > 0).length
}

const SIZE_MULTIPLIER: Record<SizeCategory, number> = { Tiny: .5, Small: 1, Medium: 1, Large: 2, Huge: 4, Gargantuan: 8 }

export function getCarryingCapacityLb(strength: number, size: SizeCategory = 'Medium', powerfulBuild = false, adjustment = 0): number {
  const sizeMultiplier = SIZE_MULTIPLIER[size] ?? 1
  const powerfulBuildMultiplier = powerfulBuild ? 2 : 1
  return Math.max(0, strength * 15 * sizeMultiplier * powerfulBuildMultiplier + adjustment)
}

export type EncumbranceStatus = 'normal' | 'encumbered' | 'heavilyEncumbered' | 'overCapacity'

export function getEncumbranceStatus(weightLb: number, strength: number, inventory: Pick<InventorySheet, 'useVariantEncumbrance' | 'sizeCategory' | 'powerfulBuild' | 'carryingCapacityAdjustmentLb'>): EncumbranceStatus {
  const capacity = getCarryingCapacityLb(strength, inventory.sizeCategory, inventory.powerfulBuild, inventory.carryingCapacityAdjustmentLb)
  if (weightLb > capacity) return 'overCapacity'
  if (!inventory.useVariantEncumbrance) return 'normal'
  const multiplier = SIZE_MULTIPLIER[inventory.sizeCategory] * (inventory.powerfulBuild ? 2 : 1)
  if (weightLb > strength * 10 * multiplier) return 'heavilyEncumbered'
  if (weightLb > strength * 5 * multiplier) return 'encumbered'
  return 'normal'
}

export function canPlaceInContainer(items: InventoryItem[], itemId: string, containerId: string | null): boolean {
  if (!containerId) return true
  if (containerId === itemId) return false
  const container = items.find(item => item.id === containerId)
  if (!container || !isInventoryContainer(container)) return false
  const visited = new Set<string>([itemId])
  let current: InventoryItem | undefined = container
  while (current) {
    if (visited.has(current.id)) return false
    visited.add(current.id)
    current = current.containerId ? items.find(item => item.id === current!.containerId) : undefined
  }
  return true
}

export function canAttuneInventoryItem(items: InventoryItem[], itemId: string | null, quantity: number, limit: number): boolean {
  const alreadyAttuned = items.reduce((count, item) => count + (item.id !== itemId && item.magical?.requiresAttunement && item.magical.attuned ? item.quantity : 0), 0)
  return alreadyAttuned + Math.max(0, Math.floor(quantity)) <= Math.max(0, Math.floor(limit))
}

export function adjustMagicCharges(item: InventoryItem, delta: number): InventoryItem {
  if (!item.magical) return item
  const maximum = item.magical.chargesMax
  const current = item.magical.chargesCurrent ?? 0
  const next = Math.max(0, Math.floor(current + delta))
  return { ...item, magical: { ...item.magical, chargesCurrent: maximum === null || maximum === undefined ? (delta < 0 ? next : current) : Math.min(maximum, next) } }
}

export function getAttunedItemCount(items: InventoryItem[]): number {
  return items.reduce((total, item) => total + (item.magical?.requiresAttunement && item.magical.attuned ? item.quantity : 0), 0)
}

export function upsertInventoryItem(items: InventoryItem[], item: InventoryItem): InventoryItem[] {
  return items.some(existing => existing.id === item.id)
    ? items.map(existing => existing.id === item.id ? item : existing)
    : [...items, item]
}

export function adjustInventoryQuantity(item: InventoryItem, delta: number): InventoryItem {
  return { ...item, quantity: Math.max(0, Math.floor(item.quantity + delta)) }
}

export function removeInventoryItem(items: InventoryItem[], itemId: string): { items: InventoryItem[]; detachedCount: number } {
  const removed = items.find(item => item.id === itemId)
  if (!removed) return { items, detachedCount: 0 }
  const children = items.filter(item => item.containerId === itemId)
  return {
    items: items.filter(item => item.id !== itemId).map(item => item.containerId === itemId
      ? { ...item, containerId: null, location: removed.location, equipped: removed.location === 'carried' && item.equipped }
      : item),
    detachedCount: children.length,
  }
}

export function goldToCopper(value: string): number | null {
  if (!value.trim()) return null
  if (!/^\d+(?:[.,]\d{1,2})?$/.test(value.trim())) return Number.NaN
  const [whole, fraction = ''] = value.trim().replace(',', '.').split('.')
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
}

export function createInventoryItem(input: Omit<InventoryItem, 'id'>, id: string = globalThis.crypto?.randomUUID?.() ?? `item-${Date.now()}-${Math.random().toString(36).slice(2)}`): InventoryItem {
  return normalizeInventory({ coins: DEFAULT_COINS, items: [{ ...input, id }] }).items[0]
}

export function createCatalogInventoryItem(entry: CatalogEquipment): InventoryItem {
  return createInventoryItem({
    catalogId: entry.id,
    name: entry.name,
    category: entry.category,
    quantity: 1,
    weightLb: entry.weightLb,
    valueCp: entry.valueCp ?? null,
    equipped: false,
    location: 'carried',
    description: entry.description ?? '',
    properties: entry.properties ?? '',
    source: entry.source,
    ...(entry.magical ? { magical: { ...entry.magical, attuned: false } } : {}),
  })
}

export function isEquippableInventoryItem(item: Pick<InventoryItem, 'category' | 'magical'>): boolean {
  if (['Weapons', 'Armor', 'Shields', 'Clothing', 'weapon', 'armor', 'shield', 'ring', 'wand', 'rod', 'staff', 'wondrous-item'].includes(item.category)) return true
  return Boolean(item.magical && item.category === 'Magic Items')
}

export function toggleInventoryItemEquipped(item: InventoryItem): InventoryItem {
  return item.equipped
    ? { ...item, equipped: false }
    : { ...item, equipped: true, location: 'carried', containerId: null }
}

function armorSlot(item: InventoryItem): 'armor' | 'shield' | null {
  const stats = getEquipmentStats(item.baseEquipmentId ?? item.catalogId)
  if (stats?.kind === 'armor' || item.category === 'Armor' || (item.catalogId ? getMagicItemById(item.catalogId)?.category === 'armor' : false)) return 'armor'
  if (stats?.kind === 'shield' || item.category === 'Shields' || (item.catalogId ? getMagicItemById(item.catalogId)?.category === 'shield' : false)) return 'shield'
  return null
}

export function toggleInventoryItemInList(items: InventoryItem[], itemId: string): InventoryItem[] {
  const target = items.find(item => item.id === itemId)
  if (!target) return items
  const updatedTarget = toggleInventoryItemEquipped(target)
  const slot = armorSlot(target)
  return items.map(item => {
    if (item.id === itemId) return updatedTarget
    if (!target.equipped && slot && item.equipped && armorSlot(item) === slot) return { ...item, equipped: false }
    return item
  })
}

export function duplicateInventoryItem(item: InventoryItem, id?: string): InventoryItem {
  return createInventoryItem({ ...item, quantity: 1, ...(item.magical ? { magical: { ...item.magical, attuned: false } } : {}) }, id)
}

export function formatWeightLb(value: number): string {
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(value)} lb`
}

export function formatGoldFromCp(valueCp: number): string {
  return `${new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: 2 }).format(valueCp / 100)} PO`
}

