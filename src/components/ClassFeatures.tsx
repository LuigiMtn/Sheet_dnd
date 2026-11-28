import { useState } from 'react'
import { classFeatureChoiceId, type ClassFeatureCatalogRecord } from '../lib/classCatalog'
import { calculateResourceMaximum, resourceRecoveryAtLevel, type ResourceRecovery } from '../lib/classResources'
import { CLASS_RESOURCES } from '../lib/resourceCatalog'
import type { LocalSubclass } from '../lib/subclassCatalog'
import { spellGrantsAvailableAtLevel } from '../lib/subclassFeatures'
import type { FeatureChoiceState } from '../lib/featureChoices'
import ClassIcon from './ClassIcon'

type Props = {
  classRecord: ClassFeatureCatalogRecord | null
  subclassRecord: ClassFeatureCatalogRecord | null
  localSubclass: LocalSubclass | null
  classTitle?: string
  showRestActions?: boolean
  level: number
  loading: boolean
  error: string
  choices: Record<string, FeatureChoiceState>
  onChoiceChange: (id: string, state: FeatureChoiceState) => void
  selectedSubclassUnavailable: boolean
  resourceStates: Record<string, { remaining: number }>
  onResourceChange: (id: string, remaining: number) => void
  onRest: (rest: 'shortRest' | 'longRest') => void
  attributes: Record<string, number>
  readOnly?: boolean
}

const recoveryLabels: Record<ResourceRecovery, string> = {
  shortRest: 'descanso curto ou longo',
  longRest: 'descanso longo',
  manual: 'reposição manual',
  special: 'regra especial',
}

function acquiredFeatures(record: ClassFeatureCatalogRecord | null, level: number) {
  if (!record) return []
  return record.features
    .filter(feature => feature.featureType === 'CLASS_LEVEL_FEATURE')
    .map(feature => ({ feature, gains: feature.gainedAt.filter(gain => gain.level <= level) }))
    .filter(item => item.gains.length > 0)
    .sort((a, b) => a.gains[0].level - b.gains[0].level || a.feature.name.localeCompare(b.feature.name))
}

function FeatureGroup({
  title,
  record,
  level,
  choices,
  onChoiceChange,
  resourceStates,
  onResourceChange,
  attributes,
  readOnly,
}: {
  title: string
  record: ClassFeatureCatalogRecord | null
  level: number
  choices: Props['choices']
  onChoiceChange: (id: string, selection: string) => void
  resourceStates: Props['resourceStates']
  onResourceChange: Props['onResourceChange']
  attributes: Props['attributes']
  readOnly: boolean
}) {
  const [expanded, setExpanded] = useState<string[]>([])
  if (!record) return null
  const items = acquiredFeatures(record, level)
  const expandable = (key: string) => expanded.includes(key)
  const toggle = (key: string) => setExpanded(current => current.includes(key)
    ? current.filter(item => item !== key)
    : [...current, key])

  return <div className="class-feature-group">
    <h3 className="class-feature-group-title"><ClassIcon classId={record.subclassOfKey ?? record.key} size={17} />{title}</h3>
    {items.length === 0
      ? <p className="muted class-feature-status">O catálogo local não possui características adquiridas até o nível {level}.</p>
      : <ol className="class-feature-list">
        {items.map(({ feature, gains }) => {
          const id = classFeatureChoiceId(record.key, feature.key)
          const isExpanded = expandable(id)
          const summary = feature.description?.split(/(?<=[.!?])\s+/)[0]?.trim()
          const sourceClassKey = record.subclassOfKey ?? record.key
          const resource = CLASS_RESOURCES.find(item => item.classKey === sourceClassKey && item.acquiredAt <= level && (
            item.featureId === feature.key || item.featureNames?.includes(feature.name) || (item.name === 'Channel Divinity' && feature.name.startsWith('Channel Divinity'))
          ))
          const resourceId = resource?.resourceId ?? resource?.id
          const maximum = resource ? calculateResourceMaximum(resource.maximum, { level, attributes }) : null
          const recovery = resource ? resourceRecoveryAtLevel(resource, level) : null
          const remaining = resource && maximum !== null
            ? Math.min(resourceStates[resourceId!]?.remaining ?? maximum, maximum)
            : null
          return <li className="class-feature-item" key={id}>
            <article className="class-feature-card">
              <div className="class-feature-meta">
                <span className="class-feature-level">Nível {gains[0].level}</span>
                <span className="class-feature-origin">{title}</span>
              </div>
              <h4 className="class-feature-name">{feature.name}</h4>
              {summary && <p className="class-feature-summary">{summary}</p>}
              {gains.length > 1 && <p className="class-feature-progression">Progressão: {gains.map(gain => `${gain.level}${gain.detail ? ` (${gain.detail})` : ''}`).join(', ')}</p>}
              {resource && maximum !== null && remaining !== null && recovery && <div className="feature-resource" aria-label={`${remaining} de ${maximum} usos; recupera em ${recoveryLabels[recovery]}`}>
                <strong>{remaining} / {maximum} usos</strong>
                {maximum <= 10 && <span className="resource-pips" aria-hidden="true">{Array.from({ length: maximum }, (_, index) => <i className={index < remaining ? 'filled' : ''} key={index} />)}</span>}
                {!readOnly && <div className="resource-actions">
                  <button type="button" onClick={() => onResourceChange(resourceId!, remaining - 1)} disabled={remaining <= 0}>Usar</button>
                  <button type="button" onClick={() => onResourceChange(resourceId!, maximum)} disabled={remaining >= maximum}>Repor</button>
                </div>}
                <span className="resource-recovery">Recupera: {recoveryLabels[recovery]}</span>
              </div>}
              <button type="button" className="class-feature-toggle" aria-expanded={isExpanded} onClick={() => toggle(id)}>
                {isExpanded ? 'Ocultar detalhes' : 'Ver detalhes'}
              </button>
            {isExpanded && <div className="class-feature-details">
              {feature.description
                ? <p className="class-feature-description">{feature.description}</p>
                : <p className="muted">O catálogo local não fornece descrição para esta característica.</p>}
              {!readOnly ? <label className="class-feature-choice">
                Escolha do jogador (opcional)
                <input
                  value={choices[id]?.selection ?? ''}
                  onChange={event => onChoiceChange(id, event.target.value)}
                  maxLength={200}
                  placeholder="Registre uma opção pelo nome"
                />
              </label> : choices[id]?.selection && <p className="class-feature-choice-readonly">Escolha: {choices[id].selection}</p>}
            </div>}
            </article>
          </li>
        })}
      </ol>}
  </div>
}

function LocalSubclassFeatures({
  subclass,
  level,
  choices,
  onChoiceChange,
  resourceStates,
  onResourceChange,
  attributes,
  readOnly,
}: {
  subclass: LocalSubclass
  level: number
  choices: Props['choices']
  onChoiceChange: Props['onChoiceChange']
  resourceStates: Props['resourceStates']
  onResourceChange: Props['onResourceChange']
  attributes: Props['attributes']
  readOnly: boolean
}) {
  const [expanded, setExpanded] = useState<string[]>([])
  const features = subclass.features.filter(feature => feature.level <= level)
  const toggle = (id: string) => setExpanded(current => current.includes(id) ? current.filter(item => item !== id) : [...current, id])

  return <div className="class-feature-group">
    <h3 className="class-feature-group-title"><ClassIcon classId={subclass.classKey} size={17} />Subclasse: {subclass.name} <span className="class-feature-source">{subclass.source}</span></h3>
    {!features.length
      ? <p className="muted class-feature-status">Nenhuma habilidade desta subclasse foi adquirida até o nível {level}.</p>
      : <ol className="class-feature-list">
        {features.map(feature => {
          const expandedCard = expanded.includes(feature.id)
          const landTerrain = choices[`${feature.id}:land-terrain`]?.selection
          const visibleSpellGrants = spellGrantsAvailableAtLevel(feature, level, { 'land-terrain': landTerrain ?? '' })
          const resource = feature.resourceId ? CLASS_RESOURCES.find(item => item.id === feature.resourceId || item.resourceId === feature.resourceId) : undefined
          const maximum = resource ? calculateResourceMaximum(resource.maximum, { level, attributes }) : null
          const recovery = resource ? resourceRecoveryAtLevel(resource, level) : null
          const resourceId = resource?.resourceId ?? resource?.id
          const remaining = resource && maximum !== null ? Math.min(resourceStates[resourceId!]?.remaining ?? maximum, maximum) : null
          return <li className="class-feature-item" key={feature.id}>
            <article className="class-feature-card">
              <div className="class-feature-meta"><span className="class-feature-level">Nível {feature.level}</span><span className="class-feature-origin">{subclass.name}</span></div>
              <h4 className="class-feature-name">{feature.name}</h4>
              <p className="class-feature-summary">{feature.summary}</p>
              {feature.scaling?.filter(entry => entry.level <= level).map(entry => <p className="class-feature-progression" key={entry.level}>Nível {entry.level}: {entry.summary}</p>)}
              {resource && maximum !== null && remaining !== null && recovery && <div className="feature-resource" aria-label={`${remaining} de ${maximum} usos; recupera em ${recoveryLabels[recovery]}`}>
                <strong>{resource.name}: {remaining} / {maximum}</strong>
                {maximum <= 10 && <span className="resource-pips" aria-hidden="true">{Array.from({ length: maximum }, (_, index) => <i className={index < remaining ? 'filled' : ''} key={index} />)}</span>}
                {!readOnly && <div className="resource-actions">
                  <button type="button" onClick={() => onResourceChange(resourceId!, remaining - 1)} disabled={remaining <= 0}>Usar</button>
                  <button type="button" onClick={() => onResourceChange(resourceId!, maximum)} disabled={remaining >= maximum}>Repor</button>
                </div>}
                <span className="resource-recovery">Recupera: {recoveryLabels[recovery]}</span>
              </div>}
              <button type="button" className="class-feature-toggle" aria-expanded={expandedCard} onClick={() => toggle(feature.id)}>{expandedCard ? 'Ocultar detalhes' : 'Ver detalhes'}</button>
              {expandedCard && <div className="class-feature-details">
                <p className="class-feature-description">{feature.description ?? feature.summary}</p>
                {feature.descriptionSource && <p><a href={feature.descriptionSource} target="_blank" rel="noreferrer">Consultar regra completa no Wikidot</a></p>}
                {feature.prerequisites?.length ? <p>Requisitos: {feature.prerequisites.join('; ')}</p> : null}
                {feature.grantedSpells?.length ? <div className="class-feature-spells"><strong>Magias relacionadas</strong>
                  {feature.grantedSpells.some(spell => spell.choiceId) && !landTerrain && <p className="muted">Escolha o terreno para ver as magias correspondentes.</p>}
                  {visibleSpellGrants.length > 0 && <ul>{visibleSpellGrants.map(spell => <li key={`${spell.name}-${spell.classLevel}-${spell.choiceValue ?? ''}`}>{spell.name} — nível {spell.classLevel} ({spell.grantType})</li>)}</ul>}
                </div> : null}
                {(feature.choices ?? []).map(choice => {
                  const key = `${feature.id}:${choice.id}`
                  const saved = choices[key]
                  const unlockedAdditional = choice.additionalChoices?.filter(item => item.level <= level).reduce((total, item) => total + item.count, 0) ?? 0
                  const allowedChoices = choice.maximum + unlockedAdditional
                  if (readOnly) return <p className="class-feature-choice-readonly" key={choice.id}>{choice.label}: {(saved?.selections ?? (saved?.selection ? [saved.selection] : [])).join(', ') || 'Nenhuma escolha registrada.'}</p>
                  if (!choice.options.length) return <label className="class-feature-choice" key={choice.id}>{choice.label} (registre pelo nome)
                    <input value={choice.maximum > 1 ? saved?.selections?.join(', ') ?? saved?.selection ?? '' : saved?.selection ?? ''} onChange={event => {
                      if (choice.maximum > 1) onChoiceChange(key, { selections: event.target.value.split(',').map(item => item.trim()).filter(Boolean).slice(0, allowedChoices) })
                      else onChoiceChange(key, { selection: event.target.value })
                    }} maxLength={200} placeholder={choice.maximum > 1 ? 'Separe as opções por vírgulas' : 'Registre a opção escolhida'} />
                  </label>
                  if (allowedChoices === 1) return <label className="class-feature-choice" key={choice.id}>{choice.label}
                    <select value={saved?.selection ?? ''} onChange={event => onChoiceChange(key, { selection: event.target.value })}><option value="">Selecione uma opção</option>{choice.options.map(option => <option value={option} key={option}>{option}</option>)}</select>
                  </label>
                  const selected = saved?.selections ?? []
                  return <fieldset className="class-feature-multi-choice" key={choice.id}><legend>{choice.label} ({selected.length}/{allowedChoices})</legend>{choice.options.map(option => {
                    const checked = selected.includes(option)
                    return <label key={option}><input type="checkbox" checked={checked} disabled={!checked && selected.length >= allowedChoices} onChange={() => onChoiceChange(key, { selections: checked ? selected.filter(item => item !== option) : [...selected, option] })} />{option}</label>
                  })}</fieldset>
                })}
                <a href={feature.referenceUrl} target="_blank" rel="noreferrer">Consultar regras completas (Wikidot)</a>
                <p className="muted class-feature-source-note">Fonte: {feature.source}; resumo próprio, não substitui o texto das regras.</p>
              </div>}
            </article>
          </li>
        })}
      </ol>}
  </div>
}

export default function ClassFeatures(props: Props) {
  const { classRecord, subclassRecord, localSubclass, classTitle, showRestActions = true, level, loading, error, choices, onChoiceChange, selectedSubclassUnavailable, resourceStates, onResourceChange, onRest, attributes, readOnly = false } = props
  return <section className="panel class-features-panel" aria-labelledby="class-features-title">
    <h2 id="class-features-title">Habilidades de Classe</h2>
    {!readOnly && showRestActions && (classRecord || localSubclass) && <div className="feature-rest-actions" aria-label="Recuperar recursos">
      <button type="button" onClick={() => onRest('shortRest')}>Descanso curto</button>
      <button type="button" onClick={() => onRest('longRest')}>Descanso longo</button>
    </div>}
    {loading && <p className="muted" role="status">Carregando características locais…</p>}
    {error && <p className="notice" role="alert">{error}</p>}
    {classRecord && !error && <FeatureGroup title={classTitle ? `Classe: ${classTitle}` : 'Classe principal'} record={classRecord} level={level} choices={choices} onChoiceChange={(id, selection) => onChoiceChange(id, { selection })} resourceStates={resourceStates} onResourceChange={onResourceChange} attributes={attributes} readOnly={readOnly} />}
    {localSubclass && <LocalSubclassFeatures subclass={localSubclass} level={level} choices={choices} onChoiceChange={onChoiceChange} resourceStates={resourceStates} onResourceChange={onResourceChange} attributes={attributes} readOnly={readOnly} />}
    {!localSubclass && subclassRecord && !error && <FeatureGroup title={`Subclasse: ${subclassRecord.name}`} record={subclassRecord} level={level} choices={choices} onChoiceChange={(id, selection) => onChoiceChange(id, { selection })} resourceStates={resourceStates} onResourceChange={onResourceChange} attributes={attributes} readOnly={readOnly} />}
    {selectedSubclassUnavailable && <p className="muted class-feature-status">O catálogo local não possui as habilidades da subclasse selecionada. As habilidades gerais da classe continuam disponíveis.</p>}
    {!loading && !error && !classRecord && !localSubclass && <p className="muted">Selecione uma classe compatível para consultar as habilidades.</p>}
  </section>
}
