import { useState, type ReactNode } from 'react'
import { DAMAGE_TYPE_COLORS, spellDamageTypes, type DamageType } from '../lib/spellDamage'
import { getLocalSpellByKey } from '../lib/spellCatalog'

type SpellCardData = {
  id: string
  name: string
  level: number | null
  school?: string
  documentName?: string
  documentKey?: string
  source?: string
  description?: string
  damageTypes?: DamageType[]
  key?: string
  castingTime?: string
  range?: string
  components?: string[]
  material?: string | null
  duration?: string
  concentration?: boolean
  ritual?: boolean
  higherLevel?: string
}

type Props = {
  spell: SpellCardData
  action: ReactNode
  classLabel?: string
  readOnly?: boolean
}

function circleLabel(level: number | null) {
  if (level === null) return '—'
  return level === 0 ? 'Truque' : `${level}º`
}

export default function SpellCard({ spell, action, classLabel, readOnly = false }: Props) {
  const [expanded, setExpanded] = useState(false)
  const catalogSpell = spell.key ? getLocalSpellByKey(spell.key) : undefined
  const fullSpell = { ...catalogSpell, ...spell }
  const damageTypes = spellDamageTypes(fullSpell)
  const detailsId = `spell-details-${spell.id.replace(/[^a-zA-Z0-9_-]/g, '-')}`
  const source = fullSpell.source ?? spell.documentName ?? spell.documentKey

  return (
    <li className={`spell-card${damageTypes.length ? ' spell-damage-card' : ''}`} style={damageTypes.length ? { borderLeftColor: DAMAGE_TYPE_COLORS[damageTypes[0]] } : undefined}>
      <article>
        <header className="spell-card-header">
          <h3>{spell.name}</h3>
          <span className="spell-card-circle">{circleLabel(spell.level)}</span>
        </header>
        {fullSpell.school && <p className="spell-card-school">{fullSpell.school}</p>}
        {classLabel && <p className="spell-card-school">{classLabel}</p>}
        {damageTypes.length > 0 && (
          <div className="spell-damage-types">
            {damageTypes.map(type => <span key={type}><i style={{ backgroundColor: DAMAGE_TYPE_COLORS[type] }} />{type}</span>)}
          </div>
        )}
        <div className="spell-card-actions">
          <button type="button" className="text-button" aria-expanded={expanded} aria-controls={detailsId} onClick={() => setExpanded(value => !value)}>
            {expanded ? 'Ocultar detalhes' : 'Detalhes'}
          </button>
          {!readOnly && action}
        </div>
        {expanded && (
          <div id={detailsId} className="spell-card-details">
            <p><strong>Círculo:</strong> {circleLabel(spell.level)}{fullSpell.school ? ` · ${fullSpell.school}` : ''}</p>
            {fullSpell.castingTime && <p><strong>Tempo de conjuração:</strong> {fullSpell.castingTime}</p>}
            {fullSpell.range && <p><strong>Alcance:</strong> {fullSpell.range}</p>}
            {fullSpell.components?.length && <p><strong>Componentes:</strong> {fullSpell.components.join(', ')}{fullSpell.material ? ` (${fullSpell.material})` : ''}</p>}
            {fullSpell.duration && <p><strong>Duração:</strong> {fullSpell.duration}{fullSpell.concentration ? ' (concentração)' : ''}</p>}
            {fullSpell.ritual && <p><strong>Ritual:</strong> Sim</p>}
            {source && <p><strong>Fonte:</strong> {source}</p>}
            {fullSpell.description
              ? <p className="spell-card-description">{fullSpell.description}</p>
              : <p className="spell-card-description">A API não forneceu descrição para esta magia.</p>}
            {fullSpell.higherLevel && <p className="spell-card-description"><strong>Em círculos superiores:</strong> {fullSpell.higherLevel}</p>}
          </div>
        )}
      </article>
    </li>
  )
}
