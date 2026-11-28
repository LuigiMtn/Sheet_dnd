import raceCatalog from '../data/races_5e_2014.json' with { type: 'json' }

const LEGACY_RACE_IDS: Record<string, string> = { 'lightfoot-halfling': 'srd_lightfoot' }
export const CHARACTER_RACES = (raceCatalog as { races: Array<{ id: string; index: string; name: string; namePtBr: string | null }> }).races
  .map(race => ({ key: LEGACY_RACE_IDS[race.index] ?? race.id, name: race.namePtBr ?? race.name, apiName: race.name }))

export const CHARACTER_CLASSES = [
  { key: 'srd_barbarian', name: 'Bárbaro', apiName: 'Barbarian', aliases: ['barbaro', 'bárbaro', 'barbarian'] },
  { key: 'srd_bard', name: 'Bardo', apiName: 'Bard', aliases: ['bardo', 'bard'] },
  { key: 'srd_cleric', name: 'Clérigo', apiName: 'Cleric', aliases: ['clerigo', 'clérigo', 'cleric'] },
  { key: 'srd_druid', name: 'Druida', apiName: 'Druid', aliases: ['druida', 'druid'] },
  { key: 'srd_fighter', name: 'Guerreiro', apiName: 'Fighter', aliases: ['guerreiro', 'fighter'] },
  { key: 'srd_monk', name: 'Monge', apiName: 'Monk', aliases: ['monge', 'monk'] },
  { key: 'srd_paladin', name: 'Paladino', apiName: 'Paladin', aliases: ['paladino', 'paladin'] },
  { key: 'srd_ranger', name: 'Patrulheiro', apiName: 'Ranger', aliases: ['patrulheiro', 'ranger'] },
  { key: 'srd_rogue', name: 'Ladino', apiName: 'Rogue', aliases: ['ladino', 'rogue'] },
  { key: 'srd_sorcerer', name: 'Feiticeiro', apiName: 'Sorcerer', aliases: ['feiticeiro', 'sorcerer'] },
  { key: 'srd_warlock', name: 'Bruxo', apiName: 'Warlock', aliases: ['bruxo', 'warlock'] },
  { key: 'srd_wizard', name: 'Mago', apiName: 'Wizard', aliases: ['mago', 'wizard'] },
] as const

export const SPELLCASTER_CLASS_KEYS = [
  'srd_bard', 'srd_cleric', 'srd_druid', 'srd_paladin',
  'srd_ranger', 'srd_sorcerer', 'srd_warlock', 'srd_wizard',
] as const

function normalize(value: string) {
  return value.trim().toLocaleLowerCase('pt-BR').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
}

export function characterClassByValue(value: string) {
  const normalized = normalize(value)
  return CHARACTER_CLASSES.find(item =>
    normalize(item.key) === normalized || normalize(item.name) === normalized ||
    normalize(item.apiName) === normalized || item.aliases.some(alias => normalize(alias) === normalized)
  )
}

