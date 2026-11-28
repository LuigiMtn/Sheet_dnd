export type DamageType =
  | 'acid' | 'bludgeoning' | 'cold' | 'fire' | 'force' | 'lightning' | 'necrotic'
  | 'piercing' | 'poison' | 'psychic' | 'radiant' | 'slashing' | 'thunder'

export const DAMAGE_TYPE_COLORS: Record<DamageType, string> = {
  fire: '#F97316', cold: '#38BDF8', lightning: '#EAB308', thunder: '#60A5FA', acid: '#84CC16',
  poison: '#22C55E', necrotic: '#A78BFA', radiant: '#FACC15', psychic: '#F472B6', force: '#818CF8',
  bludgeoning: '#A3A3A3', piercing: '#94A3B8', slashing: '#CBD5E1',
}

const VALID_TYPES = new Set<DamageType>(Object.keys(DAMAGE_TYPE_COLORS) as DamageType[])

// Supplemental classifications use only stable Open5e SRD 2014 spell keys.
export const LOCAL_SPELL_DAMAGE_TYPES: Record<string, DamageType[]> = {
  srd_fireball: ['fire'], fireball: ['fire'],
  'srd_cone-of-cold': ['cold'], 'cone-of-cold': ['cold'],
  'srd_lightning-bolt': ['lightning'], 'lightning-bolt': ['lightning'],
  'srd_magic-missile': ['force'], 'magic-missile': ['force'],
  'srd_inflict-wounds': ['necrotic'], 'inflict-wounds': ['necrotic'],
  'srd_guiding-bolt': ['radiant'], 'guiding-bolt': ['radiant'],
}

export function normalizeDamageTypes(values: unknown): DamageType[] {
  if (!Array.isArray(values)) return []
  const output: DamageType[] = []
  for (const value of values) {
    const candidate = typeof value === 'string'
      ? value.toLowerCase()
      : value && typeof value === 'object' && 'key' in value && typeof value.key === 'string'
        ? value.key.toLowerCase()
        : value && typeof value === 'object' && 'name' in value && typeof value.name === 'string'
          ? value.name.toLowerCase()
          : ''
    if (VALID_TYPES.has(candidate as DamageType) && !output.includes(candidate as DamageType)) output.push(candidate as DamageType)
  }
  return output
}

export function spellDamageTypes(spell: { key?: string; documentKey?: string; damageTypes?: unknown }): DamageType[] {
  const structured = normalizeDamageTypes(spell.damageTypes)
  if (structured.length) return structured
  if (spell.documentKey !== 'srd-2014' || !spell.key) return []
  return LOCAL_SPELL_DAMAGE_TYPES[spell.key] ?? []
}
