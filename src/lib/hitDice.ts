export type HitDieType = 'd6' | 'd8' | 'd10' | 'd12'

export type HitDicePool = {
  remaining: number
  maximum: number
}

// Key pools by class so a future multiclass character can keep different die types separate.
export type HitDiceStates = Record<string, HitDicePool>

import classCatalog from '../data/classes_5e_2014.json' with { type: 'json' }

export const HIT_DIE_BY_CLASS = Object.fromEntries(
  (classCatalog as { classes: Array<{ key: string; hitDie: number }> }).classes.map(item => [item.key, `d${item.hitDie}` as HitDieType])
) as Record<string, HitDieType>

export function hitDieForClass(classKey: string): HitDieType | undefined {
  return HIT_DIE_BY_CLASS[classKey]
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

function validCount(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0
    ? value
    : undefined
}

export function readHitDiceStates(value: unknown): HitDiceStates {
  if (!isRecord(value)) return {}
  const states: HitDiceStates = {}
  for (const [classKey, rawPool] of Object.entries(value)) {
    if (!isRecord(rawPool)) continue
    const remaining = validCount(rawPool.remaining)
    const maximum = validCount(rawPool.maximum)
    if (remaining === undefined || maximum === undefined || maximum < 1) continue
    states[classKey] = { remaining: Math.min(remaining, maximum), maximum }
  }
  return states
}

export function ensureHitDicePool(states: HitDiceStates, classKey: string, level: number): HitDiceStates {
  if (!hitDieForClass(classKey) || states[classKey]) return states
  const maximum = Math.max(1, Math.floor(level))
  return { ...states, [classKey]: { remaining: maximum, maximum } }
}

export function changeHitDiceLevel(states: HitDiceStates, classKey: string, level: number): HitDiceStates {
  if (!hitDieForClass(classKey) || !Number.isInteger(level) || level < 1) return states
  const current = states[classKey] ?? { remaining: level, maximum: level }
  const remaining = level > current.maximum
    ? current.remaining + (level - current.maximum)
    : Math.min(current.remaining, level)
  return { ...states, [classKey]: { remaining: Math.min(remaining, level), maximum: level } }
}

export function spendHitDie(pool: HitDicePool): HitDicePool {
  return { ...pool, remaining: Math.max(0, pool.remaining - 1) }
}

export function restoreHitDice(pool: HitDicePool): HitDicePool {
  return { ...pool, remaining: pool.maximum }
}

export function recoverHitDiceAfterLongRest(pool: HitDicePool): HitDicePool {
  const recovered = Math.max(1, Math.floor(pool.maximum / 2))
  return { ...pool, remaining: Math.min(pool.maximum, pool.remaining + recovered) }
}

export function mergeSavedHitDice(
  existing: unknown,
  states: HitDiceStates,
  classKey: string,
  level: number,
): Record<string, unknown> {
  const previous = isRecord(existing) ? existing : {}
  const completeStates = ensureHitDicePool(states, classKey, level)
  const merged: Record<string, unknown> = { ...previous }
  for (const [key, pool] of Object.entries(completeStates)) {
    const previousPool = isRecord(previous[key]) ? previous[key] : {}
    merged[key] = { ...previousPool, ...pool }
  }
  return merged
}

export function reconcileClassHitDice(states: HitDiceStates, classes: Array<{ classKey: string; level: number }>): HitDiceStates {
  return classes.reduce((current, entry) => {
    const initialized = ensureHitDicePool(current, entry.classKey, entry.level)
    return changeHitDiceLevel(initialized, entry.classKey, entry.level)
  }, states)
}

export function mergeSavedClassHitDice(existing: unknown, states: HitDiceStates, classes: Array<{ classKey: string; level: number }>): Record<string, unknown> {
  const previous = isRecord(existing) ? existing : {}
  const complete = reconcileClassHitDice(states, classes)
  const merged: Record<string, unknown> = { ...previous }
  for (const [key, pool] of Object.entries(complete)) {
    const old = isRecord(previous[key]) ? previous[key] : {}
    merged[key] = { ...old, ...pool }
  }
  return merged
}

export function recoverSelectedClassHitDice(states: HitDiceStates, selection: Record<string, number>, classes: Array<{ classKey: string; level: number }>): HitDiceStates {
  const maxRecovery = Math.max(1, Math.floor(classes.reduce((total, item) => total + item.level, 0) / 2))
  const requested = Object.values(selection).reduce((total, value) => total + Math.max(0, Math.floor(value)), 0)
  if (requested > maxRecovery) return states
  const next = { ...states }
  for (const [classKey, amount] of Object.entries(selection)) {
    const pool = next[classKey]
    if (!pool) continue
    next[classKey] = { ...pool, remaining: Math.min(pool.maximum, pool.remaining + Math.min(Math.max(0, Math.floor(amount)), pool.maximum - pool.remaining)) }
  }
  return next
}
