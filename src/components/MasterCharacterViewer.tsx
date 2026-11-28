import { useState } from 'react'
import { Backpack, BookOpen, Sparkles, UserRound } from 'lucide-react'
import ClassFeatures from './ClassFeatures'
import ClassIcon from './ClassIcon'
import InventorySection from './InventorySection'
import SavingThrowsSection from './SavingThrowsSection'
import SkillsSection from './SkillsSection'
import SpellCard from './SpellCard'
import SpellSlots from './SpellSlots'
import { CHARACTER_CLASSES, CHARACTER_RACES, characterClassByValue } from '../lib/characterOptions'
import { getClassRecord } from '../lib/classCatalog'
import { ALLOWED_SPELL_DOCUMENTS, getLocalSpellByKey, type CharacterSpell } from '../lib/spellCatalog'
import { LOCAL_SUBCLASSES, normalizeStoredSubclass, subclassesForClass } from '../lib/subclassCatalog'
import { readFeatureChoices } from '../lib/featureChoices'
import { readHitDiceStates, hitDieForClass } from '../lib/hitDice'
import { normalizeInventory } from '../lib/inventory'
import { multiclassSpellSlots, proficiencyBonus, readCharacterClasses, totalCharacterLevel } from '../lib/multiclass'
import { passivePerception } from '../lib/passivePerception'
import { createDefaultSavingThrows, readSavingThrows } from '../lib/savingThrows'
import { readSkills, type CharacterAttributes } from '../lib/skills'
import { spellcastingStatsForClasses } from '../lib/spellcastingStats'
import { armorClassFormulaOptions, calculateSelectedArmorClass, readArmorClassSettings } from '../lib/armorClass'
import { type SpellSlotState } from '../lib/spellSlots'
import { displayText } from '../lib/displayText'

export type MasterCharacter = { id: string; user_id: string; name: string; class_name: string; level: number; sheet?: unknown; updated_at?: string | null }
type Props = { character: MasterCharacter; onBack: () => void }
type Tab = 'sheet' | 'spells' | 'features' | 'inventory'

const ATTRIBUTES: Array<{ key: keyof CharacterAttributes; label: string; short: string }> = [
  { key: 'strength', label: 'Força', short: 'FOR' }, { key: 'dexterity', label: 'Destreza', short: 'DES' },
  { key: 'constitution', label: 'Constituição', short: 'CON' }, { key: 'intelligence', label: 'Inteligência', short: 'INT' },
  { key: 'wisdom', label: 'Sabedoria', short: 'SAB' }, { key: 'charisma', label: 'Carisma', short: 'CAR' },
]
const DEFAULT_ATTRIBUTES: CharacterAttributes = { strength: 10, dexterity: 10, constitution: 10, intelligence: 10, wisdom: 10, charisma: 10 }
function objectValue(value: unknown): Record<string, unknown> { return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {} }
function savedAttributes(value: unknown): CharacterAttributes {
  const raw = objectValue(value)
  return Object.fromEntries(ATTRIBUTES.map(({ key }) => [key, typeof raw[key] === 'number' && Number.isFinite(raw[key]) ? raw[key] : DEFAULT_ATTRIBUTES[key]])) as CharacterAttributes
}
function savedSpells(value: unknown): CharacterSpell[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((entry): CharacterSpell[] => {
    const raw = objectValue(entry)
    if (typeof raw.id !== 'string' || typeof raw.name !== 'string') return []
    if (raw.origin === 'manual' && typeof raw.level === 'number') return [{ id: raw.id, origin: 'manual', name: raw.name, level: raw.level, ...(typeof raw.source === 'string' ? { source: raw.source } : {}), ...(typeof raw.classKey === 'string' ? { classKey: raw.classKey } : {}) }]
    if (raw.origin !== 'open5e' || typeof raw.key !== 'string' || !ALLOWED_SPELL_DOCUMENTS.includes(raw.documentKey as typeof ALLOWED_SPELL_DOCUMENTS[number])) return []
    const local = getLocalSpellByKey(raw.key)
    return [{ ...(local ?? {}), id: raw.id, origin: 'open5e', documentKey: typeof raw.documentKey === 'string' ? raw.documentKey : 'srd-2014', key: raw.key, name: typeof raw.name === 'string' ? raw.name : local?.name ?? raw.key, level: typeof raw.level === 'number' ? raw.level : local?.level ?? null, ...(typeof raw.school === 'string' ? { school: raw.school } : {}), ...(typeof raw.documentName === 'string' ? { documentName: raw.documentName } : {}), ...(typeof raw.classKey === 'string' ? { classKey: raw.classKey } : {}) }]
  })
}
function savedResources(value: unknown): Record<string, { remaining: number }> {
  return Object.fromEntries(Object.entries(objectValue(value)).flatMap(([key, entry]) => {
    const remaining = objectValue(entry).remaining
    return typeof remaining === 'number' && Number.isFinite(remaining) ? [[key, { remaining: Math.max(0, Math.floor(remaining)) }]] : []
  })) as Record<string, { remaining: number }>
}
function savedSlotStates(value: unknown): SpellSlotState {
  return savedResources(value) as SpellSlotState
}

export default function MasterCharacterViewer({ character, onBack }: Props) {
  const [tab, setTab] = useState<Tab>('sheet')
  const sheet = objectValue(character.sheet)
  const legacyClass = characterClassByValue(character.class_name) ?? CHARACTER_CLASSES[0]
  const entries = readCharacterClasses(sheet.classes, { id: legacyClass.key, classKey: legacyClass.key, level: character.level, subclassId: null })
  const legacySubclass = objectValue(sheet.subclass)
  const classes = entries.map((entry, index) => {
    const legacyId = index === 0 && typeof legacySubclass.key === 'string' ? legacySubclass.key : null
    const selectedId = entry.subclassId ?? legacyId
    if (!selectedId) return entry
    const normalized = normalizeStoredSubclass({ key: selectedId, name: '', source: '' })
    return { ...entry, subclassId: normalized.key }
  })
  const totalLevel = totalCharacterLevel(classes)
  const bonus = proficiencyBonus(totalLevel)
  const attributes = savedAttributes(sheet.attributes)
  const skills = readSkills(sheet.skills)
  const initialClassKey = classes[0]?.classKey ?? legacyClass.key
  const savingThrows = readSavingThrows(sheet.savingThrows, initialClassKey) ?? createDefaultSavingThrows(initialClassKey)
  const inventory = normalizeInventory(sheet.inventory)
  const classesForArmor = classes.map(({ classKey, level, subclassId }) => ({ classKey, level, subclassId }))
  const armorSettings = readArmorClassSettings(sheet.armorClass)
  const armorInput = { dexterity: attributes.dexterity, constitution: attributes.constitution, wisdom: attributes.wisdom, classes: classesForArmor, raceKey: typeof sheet.race === 'string' ? sheet.race : undefined, items: inventory.items, settings: armorSettings }
  const armorOptions = armorClassFormulaOptions(armorInput)
  const armorClass = calculateSelectedArmorClass(armorInput)
  const hp = objectValue(sheet.hp)
  const hpCurrent = typeof hp.current === 'number' ? hp.current : 0
  const hpMax = typeof hp.max === 'number' ? hp.max : 1
  const xp = typeof sheet.xp === 'number' ? sheet.xp : 0
  const spells = savedSpells(sheet.spells)
  const resources = savedResources(sheet.resources)
  const choices = readFeatureChoices(sheet.classFeatureChoices)
  const slots = multiclassSpellSlots(classes)
  const slotStates = savedSlotStates(sheet.spellSlots)
  const stats = spellcastingStatsForClasses(classes, attributes, bonus)
  const passive = passivePerception({ wisdomModifier: Math.floor((attributes.wisdom - 10) / 2), proficiencyBonus: bonus, proficiency: skills.perception.proficiency, otherBonus: skills.perception.otherBonus, adjustment: typeof sheet.passivePerceptionAdjustment === 'number' ? sheet.passivePerceptionAdjustment : 0 })
  const hitDice = readHitDiceStates(sheet.hitDice)
  const race = displayText(CHARACTER_RACES.find(item => item.key === sheet.race || item.apiName === sheet.race)?.name ?? (typeof sheet.race === 'string' ? sheet.race : '—'))

  return <section className="panel master-character-viewer">
    <div className="master-character-identification"><span>Raça: {race}</span><span>Nível total {totalLevel}</span>{classes.map((entry, index) => <span className="master-character-class-meta" key={entry.id}><ClassIcon classId={entry.classKey} size={15} /><strong>{displayText(CHARACTER_CLASSES.find(item => item.key === entry.classKey)?.name ?? entry.classKey)} {entry.level}</strong><small>{index === 0 ? 'Classe inicial' : 'Multiclasse'} · {displayText(subclassesForClass(entry.classKey).find(item => item.id === entry.subclassId)?.name ?? (index === 0 && typeof legacySubclass.name === 'string' ? legacySubclass.name : 'Sem subclasse'))}</small></span>)}</div>
    <div className="master-viewer-heading"><div><p className="eyebrow">FICHA · SOMENTE LEITURA</p><h2>{character.name}</h2><p className="muted">{classes.map(entry => `${CHARACTER_CLASSES.find(item => item.key === entry.classKey)?.name ?? entry.classKey} ${entry.level}`).join(' / ')} · Nível total {totalLevel}</p></div><button type="button" className="secondary" onClick={onBack}>Voltar aos personagens</button></div>
    <nav className="player-section-tabs" role="tablist" aria-label={`Seções da ficha de ${character.name}`}>
      <button type="button" role="tab" aria-selected={tab === 'sheet'} className={tab === 'sheet' ? 'active' : ''} onClick={() => setTab('sheet')}><UserRound size={16} />Ficha / Atributos</button>
      <button type="button" role="tab" aria-selected={tab === 'spells'} className={tab === 'spells' ? 'active' : ''} onClick={() => setTab('spells')}><BookOpen size={16} />Magias</button>
      <button type="button" role="tab" aria-selected={tab === 'features'} className={tab === 'features' ? 'active' : ''} onClick={() => setTab('features')}><Sparkles size={16} />Habilidades de Classe</button>
      <button type="button" role="tab" aria-selected={tab === 'inventory'} className={tab === 'inventory' ? 'active' : ''} onClick={() => setTab('inventory')}><Backpack size={16} />Inventário</button>
    </nav>
    {tab === 'sheet' && <div className="master-readonly-sheet">
      <section className="master-readonly-metrics" aria-label="Resumo de combate e progressão">
        <article><small>Pontos de vida</small><strong>{hpCurrent} <span>/ {hpMax}</span></strong><em>Atual / máximo</em></article>
        <article><small>Classe de Armadura</small><strong>{armorClass.value}</strong><em>{armorOptions.find(option => option.id === armorClass.formulaId)?.label ?? armorClass.formulaLabel}</em></article>
        <article><small>Percepção Passiva</small><strong>{passive}</strong></article>
        <article><small>Bônus de Proficiência</small><strong>+{bonus}</strong></article>
        <article><small>XP total</small><strong>{xp.toLocaleString('pt-BR')}</strong></article>
      </section>
      <section className="sheet-section"><h3>Identificação e combate</h3><div className="master-readonly-identity">
        {classes.map((entry, index) => <div className="master-readonly-class" key={entry.id}><ClassIcon classId={entry.classKey} size={20} /><strong>{index === 0 ? 'Classe inicial' : 'Multiclasse'}:</strong><span>{displayText(CHARACTER_CLASSES.find(item => item.key === entry.classKey)?.name ?? entry.classKey)}</span><span>Nível {entry.level}</span><span>Subclasse: {displayText(subclassesForClass(entry.classKey).find(item => item.id === entry.subclassId)?.name ?? (index === 0 && typeof legacySubclass.name === 'string' ? legacySubclass.name : '—'))}</span></div>)}
        <div className="master-readonly-summary-grid"><div><small>Raça</small><strong>{race}</strong></div><div><small>XP</small><strong>{xp.toLocaleString('pt-BR')}</strong></div><div><small>PV</small><strong>{hpCurrent} / {hpMax}</strong></div><div><small>Proficiência</small><strong>+{bonus}</strong></div><div><small>Classe de Armadura</small><strong>{armorClass.value}</strong><span className="muted">{armorOptions.find(option => option.id === armorClass.formulaId)?.label ?? armorClass.formulaLabel}</span></div><div><small>Percepção Passiva</small><strong>{passive}</strong></div></div>
      </div></section>
      <section className="sheet-section"><h3>Atributos</h3><div className="attributes-grid">{ATTRIBUTES.map(({ key, label, short }) => <article className="attribute-card" key={key}><span className="attribute-label">{short}<small>{label}</small></span><strong className="attribute-modifier">{Math.floor((attributes[key] - 10) / 2) >= 0 ? '+' : ''}{Math.floor((attributes[key] - 10) / 2)}</strong><span className="attribute-readonly-value">{attributes[key]}</span></article>)}</div></section>
      <SkillsSection attributes={attributes} proficiencyBonus={bonus} skills={skills} onChange={() => undefined} readOnly />
      <SavingThrowsSection attributes={attributes} proficiencyBonus={bonus} savingThrows={savingThrows} onChange={() => undefined} readOnly />
      <section className="sheet-section"><h3>Dados de Vida</h3><div className="master-readonly-hitdice">{classes.map(entry => { const die = hitDieForClass(entry.classKey); const state = hitDice[entry.classKey]; const maximum = entry.level; const remaining = Math.min(state?.remaining ?? maximum, maximum); return <div key={entry.id}><ClassIcon classId={entry.classKey} size={16} />{displayText(CHARACTER_CLASSES.find(item => item.key === entry.classKey)?.name ?? entry.classKey)}: {die ?? '—'} · {remaining} / {maximum}</div> })}</div></section>
    </div>}
    {tab === 'spells' && <div className="master-readonly-spells"><SpellSlots slots={slots} states={slotStates} onChange={() => undefined} spellcastingStats={stats} readOnly /><section className="panel"><h3>Magias selecionadas</h3>{spells.length ? <ul className="spell-grid">{spells.map(spell => { const classLabel = spell.classKey ? CHARACTER_CLASSES.find(item => item.key === spell.classKey)?.name : undefined; return <SpellCard key={`${spell.id}:${spell.classKey ?? ''}`} spell={spell} action={null} classLabel={classLabel} readOnly /> })}</ul> : <p className="muted">Nenhuma magia salva na ficha.</p>}</section></div>}
    {tab === 'features' && <div className="master-readonly-features">{classes.map(entry => { const localSubclass = entry.subclassId ? LOCAL_SUBCLASSES.find(item => item.id === entry.subclassId) ?? null : null; const classRecord = getClassRecord(entry.classKey); return <ClassFeatures key={entry.id} classRecord={classRecord} subclassRecord={null} localSubclass={localSubclass} classTitle={CHARACTER_CLASSES.find(item => item.key === entry.classKey)?.name} showRestActions={false} level={entry.level} loading={false} error="" choices={choices} onChoiceChange={() => undefined} selectedSubclassUnavailable={Boolean(entry.subclassId && !localSubclass)} resourceStates={resources} onResourceChange={() => undefined} onRest={() => undefined} attributes={attributes} readOnly /> })}</div>}
    {tab === 'inventory' && <InventorySection inventory={inventory} onChange={() => undefined} strength={attributes.strength} readOnly />}
  </section>
}
