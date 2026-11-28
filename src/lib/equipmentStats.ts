import equipmentCatalog from '../data/equipment_5e_2014.json' with { type: 'json' }

export type WeaponCategory = 'simple' | 'martial'
export type WeaponStats = {
  kind: 'weapon'
  weaponCategory: WeaponCategory
  attackType: 'melee' | 'ranged'
  damageDice: string | null
  damageType: 'bludgeoning' | 'piercing' | 'slashing' | null
  reachFt?: number
  normalRangeFt?: number
  longRangeFt?: number
  properties: string[]
  versatileDamageDice?: string
}
export type ArmorStats = {
  kind: 'armor'
  armorCategory: 'light' | 'medium' | 'heavy'
  armorClass: number
  dexterityBonus: 'full' | 'max2' | 'none'
  strengthRequirement?: number
  stealthDisadvantage: boolean
}
export type ShieldStats = { kind: 'shield'; armorClassBonus: number }
export type EquipmentStats = WeaponStats | ArmorStats | ShieldStats

type EquipmentRow = { id: string; stats?: EquipmentStats | null }
const equipmentRows = (equipmentCatalog as { equipment: EquipmentRow[] }).equipment

export function getEquipmentStats(catalogId: string | null | undefined): EquipmentStats | undefined {
  if (!catalogId) return undefined
  return equipmentRows.find(item => item.id === catalogId)?.stats ?? undefined
}

export function equipmentStatsCoverage(): { weapons: number; armorAndShields: number } {
  return equipmentRows.reduce((coverage, entry) => {
    if (entry.stats?.kind === 'weapon') coverage.weapons += 1
    else if (entry.stats) coverage.armorAndShields += 1
    return coverage
  }, { weapons: 0, armorAndShields: 0 })
}
