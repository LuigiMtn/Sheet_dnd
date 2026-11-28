import manifest from '../data/inventory_catalog_manifest_5e_2014.json' with { type: 'json' }

type CatalogManifest = {
  schemaVersion: number
  ruleset: string
  equipment: { displayAliases: Record<string, string> }
  magicItems: { displayAliases: Record<string, string> }
}

export const INVENTORY_CATALOG_MANIFEST = manifest as CatalogManifest
export const EQUIPMENT_DISPLAY_ALIASES = INVENTORY_CATALOG_MANIFEST.equipment.displayAliases
export const MAGIC_ITEM_DISPLAY_ALIASES = INVENTORY_CATALOG_MANIFEST.magicItems.displayAliases

export function canonicalEquipmentId(id: string): string {
  return EQUIPMENT_DISPLAY_ALIASES[id] ?? id
}

export function canonicalMagicItemId(id: string): string {
  return MAGIC_ITEM_DISPLAY_ALIASES[id] ?? id
}
