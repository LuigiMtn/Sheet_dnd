import { SAVING_THROW_ATTRIBUTES, savingThrowBonus, signedSavingThrowBonus, type SavingThrowKey, type SavingThrowsState } from '../lib/savingThrows'
import type { CharacterAttributes } from '../lib/skills'

type Props = {
  attributes: CharacterAttributes
  proficiencyBonus: number
  savingThrows: SavingThrowsState
  onChange: (key: SavingThrowKey, state: SavingThrowsState[SavingThrowKey]) => void
}

export default function SavingThrowsSection({ attributes, proficiencyBonus, savingThrows, onChange }: Props) {
  return <fieldset className="sheet-section saving-throws-section">
    <legend>Testes de Resistência</legend>
    <div className="saving-throws-grid">
      {SAVING_THROW_ATTRIBUTES.map(({ key, name, short }) => {
        const state = savingThrows[key]
        return <article className="saving-throw-card" key={key}>
          <label className="saving-throw-proficiency">
            <input
              type="checkbox"
              checked={state.proficient}
              aria-label={`Proficiência em teste de resistência de ${name}`}
              onChange={event => onChange(key, { ...state, proficient: event.target.checked })}
            />
            <span>{name}<small>{short}</small></span>
          </label>
          <strong className="saving-throw-total" aria-live="polite">{signedSavingThrowBonus(savingThrowBonus(key, state, attributes, proficiencyBonus))}</strong>
          <label className="saving-throw-adjustment">Ajuste
            <input
              type="number"
              step="any"
              value={state.adjustment}
              aria-label={`Ajuste adicional do teste de resistência de ${name}`}
              onChange={event => onChange(key, { ...state, adjustment: event.target.value === '' ? 0 : Number(event.target.value) })}
            />
          </label>
        </article>
      })}
    </div>
  </fieldset>
}
