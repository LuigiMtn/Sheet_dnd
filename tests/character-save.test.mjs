import test from 'node:test'
import assert from 'node:assert/strict'
import { characterDraftFingerprint, nextCharacterRevision, sameCharacterSave } from '../src/lib/characterSave.ts'

test('character revision always advances beyond the loaded persisted timestamp', () => {
  assert.equal(nextCharacterRevision('2026-01-01T00:00:00.000Z', 0), '2026-01-01T00:00:00.001Z')
  assert.equal(nextCharacterRevision(null, 1767225600000), '2026-01-01T00:00:00.000Z')
})

test('draft fingerprint and save comparison include nested editable data', () => {
  const first = { attributes: { strength: 10 }, inventory: { items: [{ id: 'x', quantity: 1 }] } }
  const updated = { attributes: { strength: 11 }, inventory: { items: [{ id: 'x', quantity: 1 }] } }
  assert.notEqual(characterDraftFingerprint(first), characterDraftFingerprint(updated))
  assert.equal(sameCharacterSave(first, { inventory: first.inventory, attributes: first.attributes }), true)
  assert.equal(sameCharacterSave(first, updated), false)
})
