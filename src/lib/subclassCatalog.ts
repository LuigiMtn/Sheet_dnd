import catalog from '../data/subclasses_5e_2014_phb_xanathar.json'
import { CHARACTER_CLASSES } from './characterOptions'
import { featuresForSubclass, type SubclassFeature } from './subclassFeatures'

export type LocalSubclass = {
  id: string
  classKey: string
  name: string
  source: 'PHB' | 'XGE'
  minLevel: number
  features: SubclassFeature[]
}

const rawCatalog = catalog as { schemaVersion: number; ruleset: string; subclasses: unknown[] }
if (rawCatalog.schemaVersion !== 1 || rawCatalog.ruleset !== 'D&D 5e 2014' || !Array.isArray(rawCatalog.subclasses)) {
  throw new Error('Catálogo de subclasses incompatível.')
}

function isSubclass(value: unknown): value is LocalSubclass {
  if (!value || typeof value !== 'object') return false
  const item = value as Record<string, unknown>
  return typeof item.id === 'string' && typeof item.classKey === 'string' &&
    typeof item.name === 'string' && (item.source === 'PHB' || item.source === 'XGE') &&
    typeof item.minLevel === 'number' && Number.isInteger(item.minLevel) &&
    item.minLevel >= 1 && item.minLevel <= 20 && Array.isArray(item.features)
}

export const LOCAL_SUBCLASSES: LocalSubclass[] = rawCatalog.subclasses
  .filter(isSubclass)
  .filter((item, index, items) => items.findIndex(other => other.id === item.id) === index)
  .map(item => ({ ...item, features: featuresForSubclass(item.id) }))

export function localClassKey(classId: string): string | null {
  const entry = CHARACTER_CLASSES.find(item => item.key === classId)
  return entry?.apiName.toLowerCase() ?? null
}

export function subclassesForClass(classId: string): LocalSubclass[] {
  const key = localClassKey(classId)
  return key ? LOCAL_SUBCLASSES.filter(item => item.classKey === key) : []
}

const LEGACY_OPEN5E_TO_LOCAL: Record<string, string> = {
  'srd_champion': 'fighter:champion',
  'srd_circle-of-the-land': 'druid:circle-of-the-land',
  'srd_college-of-lore': 'bard:college-of-lore',
  'srd_draconic-bloodline': 'sorcerer:draconic-bloodline',
  'srd_hunter': 'ranger:hunter',
  'srd_life-domain': 'cleric:life-domain',
  'srd_oath-of-devotion': 'paladin:oath-of-devotion',
  'srd_path-of-the-berserker': 'barbarian:path-of-the-berserker',
  'srd_school-of-evocation': 'wizard:school-of-evocation',
  'srd_thief': 'rogue:thief',
  'srd_the-fiend': 'warlock:the-fiend',
  'srd_way-of-the-open-hand': 'monk:way-of-the-open-hand',
}

export function normalizeStoredSubclass<T extends { key: string; name: string; source: string; parentClassKey?: string }>(value: T): T {
  const localId = LEGACY_OPEN5E_TO_LOCAL[value.key]
  const local = localId ? LOCAL_SUBCLASSES.find(item => item.id === localId) : undefined
  if (!local) return value
  return { ...value, key: local.id, name: local.name, source: local.source }
}

export function legacyOpen5eKeyForLocalId(id: string): string | null {
  return Object.entries(LEGACY_OPEN5E_TO_LOCAL).find(([, localId]) => localId === id)?.[0] ?? null
}
