import catalog from '../data/spells_5e_2014.json' with { type: 'json' }
import { CHARACTER_CLASSES, SPELLCASTER_CLASS_KEYS, characterClassByValue } from './characterOptions'
import { normalizeDamageTypes, type DamageType } from './spellDamage'

export const ALLOWED_SPELL_DOCUMENTS = ['srd-2014'] as const
export const SPELLCASTER_CLASSES = CHARACTER_CLASSES.filter(item =>
  SPELLCASTER_CLASS_KEYS.includes(item.key as typeof SPELLCASTER_CLASS_KEYS[number])
)

export function spellcasterClassKey(value: string): string | undefined {
  const match = characterClassByValue(value)
  return match && SPELLCASTER_CLASS_KEYS.includes(match.key as typeof SPELLCASTER_CLASS_KEYS[number]) ? match.key : undefined
}

export type CatalogSpell = {
  id: string
  origin: 'open5e'
  documentKey: string
  key: string
  name: string
  level: number | null
  school?: string
  documentName?: string
  description?: string
  damageTypes?: DamageType[]
  classKey?: string
  castingTime?: string
  range?: string
  components?: string[]
  material?: string | null
  duration?: string
  concentration?: boolean
  ritual?: boolean
  higherLevel?: string
  damage?: unknown[]
  save?: unknown
  source?: string
}

export type CharacterSpell = CatalogSpell | {
  id: string
  origin: 'manual'
  name: string
  level: number
  source?: string
  classKey?: string
}

type SpellCatalogRecord = Omit<CatalogSpell, 'origin' | 'id'> & { classes: string[] }
const records = (catalog as { spells: SpellCatalogRecord[] }).spells
const pageSize = 20

export function getLocalSpellByKey(key: string): SpellCatalogRecord | undefined {
  return records.find(spell => spell.key === key)
}

export type SpellSearchPage = {
  spells: CatalogSpell[]
  next: string | null
  filteredCount: number
  rejectedCount: number
}

export type SpellSearchFilters = { classKey: string; level?: number; name?: string }

function pageAt(filtered: SpellCatalogRecord[], offset: number): SpellSearchPage {
  return {
    spells: filtered.slice(offset, offset + pageSize).map(spell => ({
      ...spell,
      origin: 'open5e' as const,
      id: `open5e:${spell.documentKey}:${spell.key}`,
      damageTypes: normalizeDamageTypes(spell.damageTypes),
    })),
    next: offset + pageSize < filtered.length ? String(offset + pageSize) : null,
    filteredCount: filtered.length,
    rejectedCount: 0,
  }
}

export async function searchLocalSpells(filters: SpellSearchFilters): Promise<SpellSearchPage> {
  if (!SPELLCASTER_CLASSES.some(item => item.key === filters.classKey)) throw new Error('Selecione uma classe conjuradora válida.')
  if (filters.level !== undefined && (!Number.isInteger(filters.level) || filters.level < 0 || filters.level > 9)) throw new Error('O círculo deve estar entre 0 e 9.')
  const classIndex = filters.classKey.replace(/^srd_/, '').replaceAll('_', '-')
  const query = filters.name?.trim().toLocaleLowerCase('en') ?? ''
  recordsForCurrentQuery = records.filter(spell => spell.documentKey === 'srd-2014' && spell.classes.includes(classIndex) &&
    (filters.level === undefined || spell.level === filters.level) && (!query || spell.name.toLocaleLowerCase('en').includes(query)))
  return pageAt(recordsForCurrentQuery, 0)
}

export async function loadMoreLocalSpells(next: string): Promise<SpellSearchPage> {
  const offset = Number(next)
  if (!Number.isSafeInteger(offset) || offset < 0) throw new Error('A referência da próxima página local é inválida.')
  // This cursor is an offset into the same filtered result set. SpellSearch calls
  // this only after the filter state remains unchanged.
  return pageAt(recordsForCurrentQuery, offset)
}

let recordsForCurrentQuery: SpellCatalogRecord[] = []
