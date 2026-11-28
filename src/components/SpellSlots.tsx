import type { SpellSlot, SpellSlotState } from '../lib/spellSlots'
import { clampSpellSlotCount, savedSpellSlotCount } from '../lib/spellSlots'
import type { SpellcastingStats } from '../lib/spellcastingStats'

type Props = {
  slots: SpellSlot[]
  states: SpellSlotState
  onChange: (id: string, remaining: number) => void
  spellcastingStats: SpellcastingStats[]
  readOnly?: boolean
}

export default function SpellSlots({ slots, states, onChange, spellcastingStats, readOnly = false }: Props) {
  if (!slots.length) return null
  return <section className="panel spell-slots-panel" aria-labelledby="spell-slots-title">
    <h2 id="spell-slots-title">Espaços de magia</h2>
    {spellcastingStats.length > 0 && <div className="spellcasting-stats" aria-label="Estatísticas de conjuração">
      {spellcastingStats.flatMap(stats => [
        { className: stats.className, label: 'CD das magias', value: String(stats.saveDc), key: `${stats.classKey}:save-dc` },
        { className: stats.className, label: 'Ataque mágico', value: `${stats.attackBonus >= 0 ? '+' : ''}${stats.attackBonus}`, key: `${stats.classKey}:attack` },
      ]).map(card => <article className="spellcasting-stat-card" key={card.key}>
        <span className="spellcasting-stat-class">{card.className}</span>
        <span>{card.label}</span>
        <strong className="spellcasting-stat-value">{card.value}</strong>
      </article>)}
    </div>}
    <div className="spell-slots-grid">
      {slots.map(slot => {
        const remaining = clampSpellSlotCount(savedSpellSlotCount(states, slot) ?? slot.maximum, slot.maximum)
        const kind = slot.kind === 'pactMagic' ? 'Pact Magic' : 'Spellcasting'
        return <article className="spell-slot-card" key={slot.id}>
          <div className="spell-slot-heading"><strong>{slot.circle}º círculo</strong><span>{kind}</span></div>
          <strong className="spell-slot-count" aria-live="polite">{remaining} / {slot.maximum}</strong>
          <div className="resource-pips" aria-label={`${remaining} de ${slot.maximum} espaços disponíveis`}>
            {Array.from({ length: slot.maximum }, (_, index) => <i aria-hidden="true" className={index < remaining ? 'filled' : ''} key={index} />)}
          </div>
          {!readOnly && <div className="spell-slot-actions">
            <button type="button" onClick={() => onChange(slot.id, remaining - 1)} disabled={remaining === 0}>Usar</button>
            <button type="button" onClick={() => onChange(slot.id, slot.maximum)} disabled={remaining === slot.maximum}>Repor</button>
          </div>}
        </article>
      })}
    </div>
  </section>
}
