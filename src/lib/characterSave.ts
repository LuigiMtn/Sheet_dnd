export function characterDraftFingerprint(value: unknown): string {
  return JSON.stringify(value)
}

/**
 * updated_at is used as an opaque revision token for compare-and-swap, not as
 * trusted client time. Make every client write differ from the revision it read.
 */
export function nextCharacterRevision(previous: string | null, now = Date.now()): string {
  const previousMs = previous === null ? Number.NaN : Date.parse(previous)
  const nextMs = Number.isFinite(previousMs)
    ? Math.max(now, previousMs + 1)
    : now
  return new Date(nextMs).toISOString()
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(canonicalize)
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, entry]) => [key, canonicalize(entry)])
    )
  }
  return value
}

export function sameCharacterSave(left: unknown, right: unknown): boolean {
  return JSON.stringify(canonicalize(left)) === JSON.stringify(canonicalize(right))
}

export class CharacterSaveConflictError extends Error {
  constructor() {
    super('Esta ficha foi alterada em outra sessão. Suas alterações locais foram mantidas.')
    this.name = 'CharacterSaveConflictError'
  }
}
