import { SAVING_THROW_ATTRIBUTES, savingThrowBonus, signedSavingThrowBonus, type SavingThrowKey, type SavingThrowsState } from '../lib/savingThrows'
import type { CharacterAttributes } from '../lib/skills'
import { displayText } from '../lib/displayText'

type Props = {
  attributes: CharacterAttributes
  proficiencyBonus: number
  savingThrows: SavingThrowsState
  onChange: (key: SavingThrowKey, state: SavingThrowsState[SavingThrowKey]) => void
  readOnly?: boolean
}

export default function SavingThrowsSection({ attributes, proficiencyBonus, savingThrows, onChange, readOnly = false }: Props) {
  if (readOnly) return <fieldset className="sheet-section saving-throws-section master-readonly-section">
    <legend>Testes de Resistência</legend>
    <div className="master-saving-throws-grid">
      {SAVING_THROW_ATTRIBUTES.map(({ key, name }) => {
        const state = savingThrows[key]
        return <article className="master-saving-throw-row" key={key}>
          <strong>{displayText(name)}</strong>
          {state.proficient && <span className="master-proficiency-badge">Proficiência</span>}
          {state.adjustment !== 0 && <small>Ajuste {state.adjustment > 0 ? '+' : ''}{state.adjustment}</small>}
          <b>{signedSavingThrowBonus(savingThrowBonus(key, state, attributes, proficiencyBonus))}</b>
        </article>
      })}
    </div>
  </fieldset>

  return <fieldset className="sheet-section saving-throws-section">
    <legend>Testes de Resistência</legend>
    <div className="saving-throws-grid">
      {SAVING_THROW_ATTRIBUTES.map(({ key, name, short }) => {
        const state = savingThrows[key]
        return <article className="saving-throw-card" key={key}>
          {readOnly ? <div className="saving-throw-proficiency"><span>{name}<small>{short}</small></span><small>{state.proficient ? 'Proficiência' : 'Sem proficiência'}</small></div> : <label className="saving-throw-proficiency">
            <input
              type="checkbox"
              checked={state.proficient}
              aria-label={`Proficiência em teste de resistência de ${name}`}
              onChange={event => onChange(key, { ...state, proficient: event.target.checked })}
            />
            <span>{name}<small>{short}</small></span>
          </label>}
          <strong className="saving-throw-total" aria-live="polite">{signedSavingThrowBonus(savingThrowBonus(key, state, attributes, proficiencyBonus))}</strong>
          {readOnly ? state.adjustment !== 0 && <p className="muted">Ajuste {state.adjustment > 0 ? '+' : ''}{state.adjustment}</p> : <label className="saving-throw-adjustment">Ajuste
            <input
              type="number"
              step="any"
              value={state.adjustment}
              aria-label={`Ajuste adicional do teste de resistência de ${name}`}
              onChange={event => onChange(key, { ...state, adjustment: event.target.value === '' ? 0 : Number(event.target.value) })}
            />
          </label>}
        </article>
      })}
    </div>
  </fieldset>
}
