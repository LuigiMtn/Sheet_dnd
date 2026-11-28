
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Backpack, BookOpen, Copy, MessageSquare, Settings, Sparkles, UserRound, Users } from 'lucide-react'
import type { User } from '@supabase/supabase-js'
import { supabase } from './lib/supabase'
import './App.css'
import SpellSearch from './components/SpellSearch'
import ClassFeatures from './components/ClassFeatures'
import ClassIcon from './components/ClassIcon'
import SpellSlots from './components/SpellSlots'
import { spellcastingStatsForClasses } from './lib/spellcastingStats'
import SkillsSection from './components/SkillsSection'
import SavingThrowsSection from './components/SavingThrowsSection'
import InventorySection from './components/InventorySection'
import MasterCharacterViewer, { type MasterCharacter } from './components/MasterCharacterViewer'
import CampaignUpdates from './components/CampaignUpdates'
import { ALLOWED_SPELL_DOCUMENTS, type CharacterSpell } from './lib/spellCatalog'
import { CHARACTER_CLASSES, CHARACTER_RACES, characterClassByValue } from './lib/characterOptions'
import { getClassRecord, type StoredSubclass } from './lib/classCatalog'
import { normalizeStoredSubclass, subclassesForClass } from './lib/subclassCatalog'
import { calculateResourceMaximum, clampResourceRemaining, resourceRecoveryAtLevel } from './lib/classResources'
import { CLASS_RESOURCES } from './lib/resourceCatalog'
import { clampSpellSlotCount, savedSpellSlotCount, type SpellSlot, type SpellSlotState } from './lib/spellSlots'
import { normalizeDamageTypes } from './lib/spellDamage'
import { passivePerception } from './lib/passivePerception'
import { createDefaultSkills, mergeSkills, readSkills, SKILLS, type SkillsState } from './lib/skills'
import { createDefaultSavingThrows, mergeSavingThrows, readSavingThrows, type SavingThrowsState } from './lib/savingThrows'
import { armorClassFormulaOptions, calculateSelectedArmorClass, mergeArmorClassSettings, readArmorClassSettings, type ArmorClassSettings } from './lib/armorClass'
import { mergeFeatureChoices, readFeatureChoices, type FeatureChoiceState } from './lib/featureChoices'
import {
  changeHitDiceLevel,
  ensureHitDicePool,
  hitDieForClass,
  mergeSavedClassHitDice,
  reconcileClassHitDice,
  recoverSelectedClassHitDice,
  readHitDiceStates,
  restoreHitDice,
  spendHitDie,
  type HitDiceStates,
} from './lib/hitDice'
import { experienceLevelError, experienceLevelLimit, minimumXpForLevel, multiclassProficiencyGrants, multiclassSpellSlots, proficiencyBonus, readCharacterClasses, requirementsForClass, totalCharacterLevel, validateClassEntries, type CharacterClassEntry } from './lib/multiclass'
import { DEFAULT_INVENTORY, mergeInventory, normalizeInventory, type InventorySheet } from './lib/inventory'
import { CharacterSaveConflictError, characterDraftFingerprint, nextCharacterRevision, sameCharacterSave } from './lib/characterSave'

type Campaign = {
  id: string
  name: string
  invite_code: string
  role: 'master' | 'player'
}

type Character = {
  id: string
  user_id: string
  name: string
  class_name: string
  level: number
  sheet?: unknown
  updated_at?: string | null
}

type PlayerSectionTab = 'spells' | 'sheet' | 'features' | 'inventory' | 'updates'
type MasterSectionTab = 'characters' | 'updates' | 'settings'

const ATTRIBUTES = [
  { key: 'strength', label: 'Força', short: 'FOR' },
  { key: 'dexterity', label: 'Destreza', short: 'DES' },
  { key: 'constitution', label: 'Constituição', short: 'CON' },
  { key: 'intelligence', label: 'Inteligência', short: 'INT' },
  { key: 'wisdom', label: 'Sabedoria', short: 'SAB' },
  { key: 'charisma', label: 'Carisma', short: 'CAR' },
] as const

type AttributeKey = typeof ATTRIBUTES[number]['key']
type CharacterAttributes = Record<AttributeKey, number>

const DEFAULT_ATTRIBUTES: CharacterAttributes = {
  strength: 10,
  dexterity: 10,
  constitution: 10,
  intelligence: 10,
  wisdom: 10,
  charisma: 10,
}

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

function storedSpellId(value: unknown): string | null {
  if (!value || typeof value !== 'object') return null
  const spell = value as Record<string, unknown>
  if (spell.origin === 'open5e' && typeof spell.documentKey === 'string' && typeof spell.key === 'string') {
    return `open5e:${spell.documentKey}:${spell.key}`
  }
  if (typeof spell.id === 'string') return spell.id
  return null
}

function isManagedSpell(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false
  const spell = value as Record<string, unknown>
  if (spell.origin === 'manual') return typeof spell.id === 'string'
  return spell.origin === 'open5e' && typeof spell.key === 'string' &&
    ALLOWED_SPELL_DOCUMENTS.includes(spell.documentKey as typeof ALLOWED_SPELL_DOCUMENTS[number])
}

function mergeSavedSpells(existingValue: unknown, selected: CharacterSpell[]): unknown[] {
  const existing = Array.isArray(existingValue) ? existingValue : []
  const selectionKey = (spell: { id: string; classKey?: string }) => `${spell.id}:${spell.classKey ?? ''}`
  const selectedIds = new Set(selected.map(selectionKey))
  const preserved = existing.filter(spell => {
    const id = storedSpellId(spell)
    const classKey = objectValue(spell).classKey
    return id === null || !isManagedSpell(spell) || selectedIds.has(selectionKey({ id, ...(typeof classKey === 'string' ? { classKey } : {}) }))
  }).map(savedSpell => {
    const id = storedSpellId(savedSpell)
    const classKey = objectValue(savedSpell).classKey
    const chosen = selected.find(spell => spell.id === id && spell.origin === 'open5e' && spell.classKey === classKey)
    return chosen?.origin === 'open5e' && chosen.damageTypes?.length
      ? { ...objectValue(savedSpell), damageTypes: chosen.damageTypes }
      : savedSpell
  })
  const existingIds = new Set(preserved.flatMap(spell => {
    const id = storedSpellId(spell)
    if (id === null) return []
    const classKey = objectValue(spell).classKey
    return [selectionKey({ id, ...(typeof classKey === 'string' ? { classKey } : {}) })]
  }))
  const added = selected.filter(spell => !existingIds.has(selectionKey(spell))).map(spell => {
    if (spell.origin === 'manual') {
      return { id: spell.id, origin: spell.origin, name: spell.name, level: spell.level, ...(spell.source ? { source: spell.source } : {}), ...(spell.classKey ? { classKey: spell.classKey } : {}) }
    }
    return {
      id: spell.id,
      origin: spell.origin,
      documentKey: spell.documentKey,
      key: spell.key,
      name: spell.name,
      level: spell.level,
      ...(spell.school ? { school: spell.school } : {}),
      ...(spell.documentName ? { documentName: spell.documentName } : {}),
      ...(spell.damageTypes?.length ? { damageTypes: spell.damageTypes } : {}),
      ...(spell.classKey ? { classKey: spell.classKey } : {}),
    }
  })
  return [...preserved, ...added]
}

function readAttributes(value: unknown): CharacterAttributes {
  const saved = objectValue(value)
  return Object.fromEntries(ATTRIBUTES.map(({ key }) => [
    key,
    typeof saved[key] === 'number' && Number.isFinite(saved[key]) ? saved[key] : DEFAULT_ATTRIBUTES[key],
  ])) as CharacterAttributes
}

function readCharacterSpells(sheet: unknown): CharacterSpell[] {
  const value = objectValue(sheet).spells
  if (!Array.isArray(value)) return []
  return value.flatMap((item): CharacterSpell[] => {
    if (!item || typeof item !== 'object') return []
    const spell = item as Partial<CharacterSpell>
    if (typeof spell.id !== 'string' || typeof spell.name !== 'string') return []
    if (spell.origin === 'manual' && typeof spell.level === 'number') {
      return [{ id: spell.id, origin: 'manual', name: spell.name, level: spell.level, ...(typeof spell.source === 'string' ? { source: spell.source } : {}), ...(typeof spell.classKey === 'string' ? { classKey: spell.classKey } : {}) }]
    }
    if (spell.origin === 'open5e' && typeof spell.key === 'string' &&
      ALLOWED_SPELL_DOCUMENTS.includes(spell.documentKey as typeof ALLOWED_SPELL_DOCUMENTS[number])) {
      return [{
        id: `open5e:${spell.documentKey}:${spell.key}`,
        origin: 'open5e',
        documentKey: spell.documentKey!,
        key: spell.key,
        name: spell.name,
        level: typeof spell.level === 'number' ? spell.level : null,
        ...(typeof spell.school === 'string' ? { school: spell.school } : {}),
        ...(typeof spell.documentName === 'string' ? { documentName: spell.documentName } : {}),
        ...(normalizeDamageTypes(spell.damageTypes).length ? { damageTypes: normalizeDamageTypes(spell.damageTypes) } : {}),
        ...(typeof spell.classKey === 'string' ? { classKey: spell.classKey } : {}),
      }]
    }
    return []
  })
}

function readStoredSubclass(value: unknown): StoredSubclass | null {
  const saved = objectValue(value)
  if (typeof saved.key !== 'string' || typeof saved.name !== 'string') return null
  return {
    key: saved.key,
    name: saved.name,
    source: typeof saved.source === 'string' ? saved.source : 'legacy',
    ...(typeof saved.parentClassKey === 'string' ? { parentClassKey: saved.parentClassKey } : {}),
  }
}

function readResourceStates(value: unknown): Record<string, { remaining: number }> {
  const saved = objectValue(value)
  const parsed = Object.fromEntries(Object.entries(saved).flatMap(([key, entry]) => {
    const remaining = objectValue(entry).remaining
    return typeof remaining === 'number' && Number.isFinite(remaining)
      ? [[key, { remaining: Math.max(0, Math.floor(remaining)) }]]
      : []
  })) as Record<string, { remaining: number }>
  if (!parsed['channel-divinity']) {
    const previous = [parsed['cleric-channel-divinity']?.remaining, parsed['paladin-channel-divinity']?.remaining].filter((count): count is number => typeof count === 'number')
    if (previous.length) parsed['channel-divinity'] = { remaining: Math.min(...previous) }
  }
  return parsed
}

function mergeResourceStates(existingValue: unknown, updates: Record<string, { remaining: number }>, classes: CharacterClassEntry[], attributes: CharacterAttributes) {
  const merged = { ...objectValue(existingValue) }
  for (const [id, state] of Object.entries(updates)) merged[id] = state
  const maximumByResource = new Map<string, number>()
  for (const entry of classes) {
    for (const definition of CLASS_RESOURCES.filter(item => item.classKey === entry.classKey && item.acquiredAt <= entry.level)) {
      const id = definition.resourceId ?? definition.id
      const maximum = calculateResourceMaximum(definition.maximum, { level: entry.level, attributes })
      if (maximum === null) continue
      maximumByResource.set(id, Math.max(maximumByResource.get(id) ?? 0, maximum))
    }
  }
  for (const [id, maximum] of maximumByResource) {
    const oldSharedState = id === 'channel-divinity'
      ? [objectValue(merged['cleric-channel-divinity']).remaining, objectValue(merged['paladin-channel-divinity']).remaining].filter((value): value is number => typeof value === 'number')
      : []
    const current = objectValue(merged[id]).remaining ?? (oldSharedState.length ? Math.min(...oldSharedState) : undefined)
    merged[id] = { remaining: current === undefined ? maximum : clampResourceRemaining(Number(current), maximum) }
  }
  return merged
}

function mergeSpellSlotStates(existingValue: unknown, updates: SpellSlotState, slots: SpellSlot[]): SpellSlotState {
  const merged = { ...objectValue(existingValue), ...updates } as SpellSlotState
  for (const slot of slots) {
    const current = savedSpellSlotCount(merged, slot)
    merged[slot.id] = { remaining: current === undefined ? slot.maximum : clampSpellSlotCount(current, slot.maximum) }
    if (slot.kind === 'pactMagic') {
      for (const id of Object.keys(merged)) if (id.startsWith('pactMagic:') && id !== slot.id) delete merged[id]
    }
  }
  return merged
}

export default function App() {
  const [user, setUser] = useState<User | null>(null)
  const [checking, setChecking] = useState(true)
  const [register, setRegister] = useState(false)

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')

  const [campaignName, setCampaignName] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [campaigns, setCampaigns] = useState<Campaign[]>([])

  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [saveConflict, setSaveConflict] = useState(false)
  const [savedDraftSnapshot, setSavedDraftSnapshot] = useState<string | null>(null)
  const [draftHydrationVersion, setDraftHydrationVersion] = useState(0)
  const captureDraftBaselineRef = useRef(false)
  const saveInFlightRef = useRef(false)

  const [selectedCampaignId, setSelectedCampaignId] = useState<string | null>(null)
  const [activePlayerTab, setActivePlayerTab] = useState<PlayerSectionTab>('sheet')
  const [characters, setCharacters] = useState<Character[]>([])
  const [characterName, setCharacterName] = useState('')
  const [characterClass, setCharacterClass] = useState('')
  const [characterClassId, setCharacterClassId] = useState('')
  const [characterRace, setCharacterRace] = useState('')
  const [characterLevel, setCharacterLevel] = useState(1)
  const [characterXp, setCharacterXp] = useState(0)
  const [skillStates, setSkillStates] = useState<SkillsState>(() => createDefaultSkills())
  const [savingThrowStates, setSavingThrowStates] = useState<SavingThrowsState | null>(null)
  const [passivePerceptionAdjustment, setPassivePerceptionAdjustment] = useState(0)
  const [hpCurrent, setHpCurrent] = useState(0)
  const [hpMax, setHpMax] = useState(1)
  const [hitDiceStates, setHitDiceStates] = useState<HitDiceStates>({})
  const [attributes, setAttributes] = useState<CharacterAttributes>(DEFAULT_ATTRIBUTES)
  const [armorClassSettings, setArmorClassSettings] = useState<ArmorClassSettings>({ formula: '', manualValue: 10 })
  const [inventory, setInventory] = useState<InventorySheet>(DEFAULT_INVENTORY)
  const [characterSpells, setCharacterSpells] = useState<CharacterSpell[]>([])
  const [characterSpellsDirty, setCharacterSpellsDirty] = useState(false)
  const [characterSubclass, setCharacterSubclass] = useState<StoredSubclass | null>(null)
  const [additionalClasses, setAdditionalClasses] = useState<CharacterClassEntry[]>([])
  const [newClassKey, setNewClassKey] = useState('')
  const [hitDiceRecoverySelection, setHitDiceRecoverySelection] = useState<Record<string, number>>({})
  const [subclassDirty, setSubclassDirty] = useState(false)
  const [classFeatureChoices, setClassFeatureChoices] = useState<Record<string, FeatureChoiceState>>({})
  const [classFeatureChoicesDirty, setClassFeatureChoicesDirty] = useState(false)
  const [resourceStates, setResourceStates] = useState<Record<string, { remaining: number }>>({})
  const [spellSlotStates, setSpellSlotStates] = useState<SpellSlotState>({})
  const [loadingCharacters, setLoadingCharacters] = useState(false)
  const [activeMasterTab, setActiveMasterTab] = useState<MasterSectionTab>('characters')
  const [viewedCharacter, setViewedCharacter] = useState<MasterCharacter | null>(null)
  const [loadingViewedCharacter, setLoadingViewedCharacter] = useState(false)
  const [viewCharacterError, setViewCharacterError] = useState('')
  const [inviteCopyMessage, setInviteCopyMessage] = useState('')

  const selectedCampaign = campaigns.find(
    campaign => campaign.id === selectedCampaignId
  )

  async function openMasterCharacter(characterId: string) {
    if (!selectedCampaign || selectedCampaign.role !== 'master') return
    setViewedCharacter(null)
    setViewCharacterError('')
    setLoadingViewedCharacter(true)
    try {
      const { data, error } = await supabase
        .from('characters')
        .select('id, user_id, name, class_name, level, sheet, updated_at')
        .eq('id', characterId)
        .eq('campaign_id', selectedCampaign.id)
        .maybeSingle()
      if (error) throw error
      if (!data) throw new Error('A ficha não está disponível para esta conta ou campanha. Verifique o vínculo e as permissões de leitura do Supabase.')
      setViewedCharacter(data as MasterCharacter)
    } catch (error) {
      setViewCharacterError(error instanceof Error ? error.message : 'Não foi possível carregar a ficha. Verifique as permissões de leitura do Supabase.')
    } finally {
      setLoadingViewedCharacter(false)
    }
  }

  async function copyCampaignInviteCode() {
    try {
      await navigator.clipboard.writeText(selectedCampaign?.invite_code ?? '')
      setInviteCopyMessage('Código de convite copiado.')
    } catch {
      setInviteCopyMessage('Não foi possível copiar automaticamente. Selecione e copie o código exibido.')
    }
  }
  const characterClasses: CharacterClassEntry[] = characterClassId
    ? [{ id: characterClassId, classKey: characterClassId, level: characterLevel, subclassId: characterSubclass?.key ?? null }, ...additionalClasses]
    : [...additionalClasses]
  const totalLevel = totalCharacterLevel(characterClasses)
  const xpLevelLimit = experienceLevelLimit(characterXp)
  const xpLevelMismatch = totalLevel > xpLevelLimit
  const nextLevelXp = xpLevelLimit < 20 ? minimumXpForLevel(xpLevelLimit + 1) : null
  const characterProficiencyBonus = proficiencyBonus(totalLevel)
  const passivePerceptionScore = passivePerception({
    wisdomModifier: Math.floor((attributes.wisdom - 10) / 2),
    proficiencyBonus: characterProficiencyBonus,
    proficiency: skillStates.perception.proficiency,
    otherBonus: skillStates.perception.otherBonus,
    adjustment: passivePerceptionAdjustment,
  })
  const armorClassInputs = { dexterity: attributes.dexterity, constitution: attributes.constitution, wisdom: attributes.wisdom, classes: characterClasses, raceKey: characterRace, items: inventory.items, settings: armorClassSettings }
  const armorClassOptions = armorClassFormulaOptions(armorClassInputs)
  const armorClassCalculation = calculateSelectedArmorClass(armorClassInputs)
  const armorClassScore = armorClassCalculation.value
  const subclassOptions = subclassesForClass(characterClassId)
  const selectedLocalSubclass = characterSubclass
    ? subclassOptions.find(option => option.id === characterSubclass.key)
    : undefined
  const currentSpellSlots = multiclassSpellSlots(characterClasses)
  const hitDiceClasses = characterClasses.filter(entry => hitDieForClass(entry.classKey))
  const totalHitDiceRemaining = hitDiceClasses.reduce((sum, entry) => sum + (hitDiceStates[entry.classKey]?.remaining ?? entry.level), 0)
  const selectedRecoveryTotal = Object.values(hitDiceRecoverySelection).reduce((sum, count) => sum + count, 0)
  const maxHitDiceRecovery = Math.max(1, Math.floor(totalLevel / 2))
  const requiredSubclassLevel = selectedLocalSubclass?.minLevel ?? subclassOptions[0]?.minLevel ?? null
  const subclassUnavailable = !subclassOptions.length || requiredSubclassLevel === null || characterLevel < requiredSubclassLevel
  const subclassParentMismatch = Boolean(characterSubclass?.parentClassKey && characterSubclass.parentClassKey !== characterClassId)
  const subclassLevelMismatch = Boolean(characterSubclass && !subclassParentMismatch && requiredSubclassLevel !== null && characterLevel < requiredSubclassLevel)
  const draftSnapshot = characterDraftFingerprint({
    characterName,
    characterClass,
    characterClassId,
    characterRace,
    characterClasses,
    characterXp,
    skillStates,
    savingThrowStates,
    passivePerceptionAdjustment,
    hpCurrent,
    hpMax,
    hitDiceStates,
    attributes,
    armorClassSettings,
    inventory,
    characterSpells,
    characterSubclass,
    classFeatureChoices,
    resourceStates,
    spellSlotStates,
  })
  const hasUnsavedChanges = savedDraftSnapshot !== null && savedDraftSnapshot !== draftSnapshot
  const visibleCharacterMessage = hasUnsavedChanges && message.startsWith('Ficha salva') ? '' : message

  useEffect(() => {
    if (draftHydrationVersion === 0 || !captureDraftBaselineRef.current) return
    captureDraftBaselineRef.current = false
    setSavedDraftSnapshot(draftSnapshot)
    setSaveConflict(false)
  }, [draftHydrationVersion, draftSnapshot])

  useEffect(() => {
    if (!hasUnsavedChanges) return
    const protectPendingChanges = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', protectPendingChanges)
    return () => window.removeEventListener('beforeunload', protectPendingChanges)
  }, [hasUnsavedChanges])

  useEffect(() => {
    if (!user || !selectedCampaign || selectedCampaign.role !== 'player') {
      return
    }

    setSavedDraftSnapshot(null)
    setSaveConflict(false)

    const myCharacter = characters.find(
      character => character.user_id === user.id
    )

    if (!myCharacter) {
      setCharacterName('')
      setCharacterClass('')
      setCharacterClassId('')
      setCharacterRace('')
      setCharacterLevel(1)
      setAdditionalClasses([])
      setNewClassKey('')
      setHitDiceRecoverySelection({})
      setCharacterXp(0)
      setSkillStates(createDefaultSkills())
      setSavingThrowStates(null)
      setPassivePerceptionAdjustment(0)
      setHpCurrent(0)
      setHpMax(1)
      setHitDiceStates({})
      setAttributes(DEFAULT_ATTRIBUTES)
      setArmorClassSettings({ formula: '', manualValue: 10 })
      setInventory(DEFAULT_INVENTORY)
      setCharacterSpells([])
      setCharacterSpellsDirty(false)
      setCharacterSubclass(null)
      setSubclassDirty(false)
      setClassFeatureChoices({})
      setClassFeatureChoicesDirty(false)
      setResourceStates({})
      setSpellSlotStates({})
      captureDraftBaselineRef.current = true
      setDraftHydrationVersion(version => version + 1)
      return
    }

    const sheet = objectValue(myCharacter.sheet)
    const mappedClass = characterClassByValue(myCharacter.class_name)
    const storedClassId = typeof sheet.classId === 'string' ? sheet.classId : ''
    setCharacterName(myCharacter.name)
    const legacyClassKey = storedClassId || mappedClass?.key || ''
    const legacyEntry: CharacterClassEntry = { id: legacyClassKey, classKey: legacyClassKey, level: myCharacter.level, subclassId: null }
    const loadedClasses = legacyClassKey ? readCharacterClasses(sheet.classes, legacyEntry) : []
    const primaryEntry = loadedClasses[0]
    const primaryClass = CHARACTER_CLASSES.find(item => item.key === primaryEntry?.classKey)
    setCharacterClass(primaryClass?.name ?? mappedClass?.name ?? myCharacter.class_name)
    setCharacterClassId(primaryEntry?.classKey ?? legacyClassKey)
    setCharacterLevel(primaryEntry?.level ?? myCharacter.level)
    setAdditionalClasses(loadedClasses.slice(1))
    setNewClassKey('')
    setHitDiceRecoverySelection({})
    setCharacterRace(typeof sheet.race === 'string' ? sheet.race : '')
    setCharacterXp(typeof sheet.xp === 'number' && Number.isFinite(sheet.xp) ? sheet.xp : 0)
    setSkillStates(readSkills(sheet.skills))
    setSavingThrowStates(readSavingThrows(sheet.savingThrows, primaryEntry?.classKey ?? legacyClassKey))
    setPassivePerceptionAdjustment(typeof sheet.passivePerceptionAdjustment === 'number' && Number.isFinite(sheet.passivePerceptionAdjustment) ? sheet.passivePerceptionAdjustment : 0)
    const savedHp = objectValue(sheet.hp)
    setHpCurrent(typeof savedHp.current === 'number' && Number.isFinite(savedHp.current) ? savedHp.current : 0)
    setHpMax(typeof savedHp.max === 'number' && Number.isFinite(savedHp.max) ? savedHp.max : 1)
    const loadedHitDice = readHitDiceStates(sheet.hitDice)
    setHitDiceStates(reconcileClassHitDice(loadedHitDice, loadedClasses))
    setAttributes(readAttributes(sheet.attributes))
    setArmorClassSettings(readArmorClassSettings(sheet.armorClassSettings))
    setInventory(normalizeInventory(sheet.inventory))
    setCharacterSpells(readCharacterSpells(myCharacter.sheet))
    setCharacterSpellsDirty(false)
    const savedSubclass = readStoredSubclass(sheet.subclass)
    const primaryLocalSubclass = primaryEntry?.subclassId
      ? subclassesForClass(primaryEntry.classKey).find(option => option.id === primaryEntry.subclassId)
      : undefined
    setCharacterSubclass(primaryLocalSubclass
      ? { key: primaryLocalSubclass.id, name: primaryLocalSubclass.name, source: primaryLocalSubclass.source, parentClassKey: primaryEntry.classKey }
      : savedSubclass ? normalizeStoredSubclass(savedSubclass) : null)
    setSubclassDirty(false)
    setClassFeatureChoices(readFeatureChoices(sheet.classFeatureChoices))
    setClassFeatureChoicesDirty(false)
    setResourceStates(readResourceStates(sheet.resources))
    setSpellSlotStates(readResourceStates(sheet.spellSlots))
    captureDraftBaselineRef.current = true
    setDraftHydrationVersion(version => version + 1)
  }, [characters, selectedCampaignId, selectedCampaign, user])

  useEffect(() => {
    supabase.auth
      .getUser()
      .then(({ data, error }) => {
        if (error) setMessage(error.message)
        setUser(data.user)
        setChecking(false)
      })
      .catch(() => {
        setChecking(false)
        setMessage('Não foi possível verificar a sessão.')
      })

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null)
    })

    return () => subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (!user) {
      setCampaigns([])
      return
    }

    let active = true

    async function loadCampaigns() {
      const { data: members, error } = await supabase
        .from('campaign_members')
        .select('campaign_id, role')

      if (!active) return

      if (error) {
        setMessage(error.message)
        return
      }

      if (!members?.length) {
        setCampaigns([])
        return
      }

      const ids = members.map(member => member.campaign_id)

      const { data: rows, error: campaignError } = await supabase
        .from('campaigns')
        .select('id, name, invite_code')
        .in('id', ids)

      if (!active) return

      if (campaignError) {
        setMessage(campaignError.message)
        return
      }

      const result: Campaign[] = (rows ?? []).map(row => ({
        ...row,
        role: members.find(member => member.campaign_id === row.id)!
          .role as 'master' | 'player',
      }))

      setCampaigns(result)
    }

    void loadCampaigns()

    return () => {
      active = false
    }
}, [user])

  async function refreshCampaigns() {
    const { data: members, error } = await supabase
      .from('campaign_members')
      .select('campaign_id, role')

    if (error) throw error

    if (!members?.length) {
      setCampaigns([])
      return
    }

    const { data: rows, error: campaignError } = await supabase
      .from('campaigns')
      .select('id, name, invite_code')
      .in('id', members.map(member => member.campaign_id))

    if (campaignError) throw campaignError

    const result: Campaign[] = (rows ?? []).map(row => ({
      ...row,
      role: members.find(member => member.campaign_id === row.id)!
        .role as 'master' | 'player',
    }))

    setCampaigns(result)
  }

  async function loadCharacters(campaignId: string) {
    const includeSheet = selectedCampaign?.id === campaignId && selectedCampaign.role === 'player'
    const response = includeSheet
      ? await supabase.from('characters').select('id, user_id, name, class_name, level, sheet, updated_at').eq('campaign_id', campaignId).order('name')
      : await supabase.from('characters').select('id, user_id, name, class_name, level').eq('campaign_id', campaignId).order('name')
    const { data, error } = response

    if (error) throw error

    setCharacters(data ?? [])
  }

  useEffect(() => {
    if (!selectedCampaignId || !user) {
      return
    }

  let active = true
  const campaignId = selectedCampaignId

  async function load() {
    setLoadingCharacters(true)
    try {
      const response = selectedCampaign?.role === 'player'
        ? await supabase.from('characters').select('id, user_id, name, class_name, level, sheet, updated_at').eq('campaign_id', campaignId).order('name')
        : await supabase.from('characters').select('id, user_id, name, class_name, level').eq('campaign_id', campaignId).order('name')
      const { data, error } = response

      if (error) throw error
      if (active) setCharacters(data ?? [])
    } catch (error) {
      if (active) {
        setMessage(
          error instanceof Error ? error.message : 'Erro ao carregar fichas.'
        )
      }
    } finally {
      if (active) setLoadingCharacters(false)
    }
  }

  void load()

  return () => {
    active = false
  }
}, [selectedCampaignId, user, selectedCampaign, selectedCampaign?.role])

  async function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')

    try {
      if (register) {
        if (!name.trim()) {
          throw new Error('Informe seu nome.')
        }

        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              display_name: name.trim(),
            },
          },
        })

        if (error) throw error

        setMessage(
          data.session
            ? 'Conta criada com sucesso!'
            : 'Cadastro solicitado. Verifique a confirmação da conta.'
        )
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email,
          password,
        })

        if (error) throw error

        setMessage('Login realizado com sucesso!')
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Ocorreu um erro na autenticação.'
      )
    } finally {
      setBusy(false)
    }
  }

  async function createCampaign(event: FormEvent<HTMLFormElement>) {
  event.preventDefault()
  setBusy(true)
  setMessage('')

  try {
    const { error } = await supabase.rpc('create_campaign', {
      p_name: campaignName.trim(),
    })

    if (error) throw error

    setCampaignName('')
    await refreshCampaigns()
    setMessage('Campanha criada com sucesso!')
  } catch (error) {
    console.error('Erro ao criar campanha:', error)

    if (error && typeof error === 'object' && 'message' in error) {
      setMessage(String(error.message))
    } else {
      setMessage('Erro desconhecido ao criar campanha.')
    }
  } finally {
    setBusy(false)
  }
}

  async function joinCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')

    try {
      const { error } = await supabase.rpc('join_campaign', {
        p_code: inviteCode.trim(),
      })

      if (error) throw error

      setInviteCode('')
      await refreshCampaigns()
      setMessage('Você entrou na campanha!')
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : 'Não foi possível entrar na campanha.'
      )
    } finally {
      setBusy(false)
    }
  }

  async function saveCharacter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!user || !selectedCampaign) return

    if (!characterRace) {
      setMessage('Selecione uma raça para o personagem.')
      return
    }
    if (!characterClass.trim()) {
      setMessage('Selecione ou informe uma classe para o personagem.')
      return
    }
    if (!Number.isInteger(characterLevel) || characterLevel < 1 || characterLevel > 20) {
      setMessage('O nível deve ser um número inteiro entre 1 e 20.')
      return
    }
    const classValidation = validateClassEntries(characterClasses)
    if (classValidation) {
      setMessage(classValidation)
      return
    }
    if (!Number.isInteger(characterXp) || characterXp < 0) {
      setMessage('O XP total deve ser um número inteiro igual ou maior que zero.')
      return
    }
    if (!Number.isSafeInteger(passivePerceptionAdjustment)) {
      setMessage('O ajuste da Percepção Passiva deve ser um número inteiro.')
      return
    }
    const invalidSkillAdjustment = SKILLS.find(skill => !Number.isFinite(skillStates[skill.id].otherBonus))
    if (invalidSkillAdjustment) {
      setMessage(`O ajuste adicional de ${invalidSkillAdjustment.name} deve ser numérico.`)
      return
    }
    if (!Number.isInteger(hpCurrent) || hpCurrent < 0 || !Number.isInteger(hpMax) || hpMax < 1) {
      setMessage('PV atual deve ser um inteiro igual ou maior que zero; PV máximo deve ser um inteiro igual ou maior que um.')
      return
    }
    if (hpCurrent > hpMax) {
      setMessage('PV atual excede PV máximo. Revise os valores antes de salvar.')
      return
    }
    if (characterSubclass?.parentClassKey && characterSubclass.parentClassKey !== characterClassId) {
      setMessage('A subclasse salva pertence a outra classe. Escolha uma subclasse válida ou limpe o campo antes de salvar; o registro atual foi preservado.')
      return
    }
    if (selectedLocalSubclass && characterLevel < selectedLocalSubclass.minLevel) {
      setMessage(`A subclasse só pode ser escolhida a partir do nível ${requiredSubclassLevel}. Ajuste o nível ou escolha outra opção antes de salvar.`)
      return
    }
    const invalidAdditionalSubclass = additionalClasses.flatMap(entry => {
      const selected = subclassesForClass(entry.classKey).find(item => item.id === entry.subclassId)
      return selected && entry.level < selected.minLevel ? [{ name: selected.name, level: selected.minLevel }] : []
    })[0]
    if (invalidAdditionalSubclass) {
      setMessage(`A subclasse ${invalidAdditionalSubclass.name} exige nível ${invalidAdditionalSubclass.level} naquela classe. A escolha foi preservada; revise os níveis ou a subclasse.`)
      return
    }
    const invalidAttribute = ATTRIBUTES.find(({ key }) => !Number.isInteger(attributes[key]) || attributes[key] < 1 || attributes[key] > 30)
    if (invalidAttribute) {
      setMessage(`${invalidAttribute.label} deve ser um número inteiro entre 1 e 30.`)
      return
    }

    if (saveInFlightRef.current) return
    saveInFlightRef.current = true
    const submittedDraftSnapshot = draftSnapshot
    let confirmedCharacter: Character | null = null
    let serverConfirmedSave = false
    let pendingSaveCheck: {
      kind: 'update' | 'insert'
      id?: string
      campaignId: string
      expectedUpdatedAt?: string | null
      intended: Pick<Character, 'name' | 'class_name' | 'level' | 'sheet'>
    } | null = null

    setBusy(true)
    setMessage('')
    setSaveConflict(false)

    try {
      const myCharacter = characters.find(
        character => character.user_id === user.id
      )
      const selectedClass = CHARACTER_CLASSES.find(item => item.key === characterClassId)
      const classNameForSave = selectedClass?.name ?? characterClass.trim()

      if (myCharacter) {
        if (myCharacter.updated_at === undefined) throw new CharacterSaveConflictError()
        const { data: currentRow, error: readError } = await supabase
          .from('characters')
          .select('sheet, updated_at, name, class_name, level')
          .eq('id', myCharacter.id)
          .single()

        if (readError) throw readError
        if (
          currentRow.updated_at !== myCharacter.updated_at ||
          !sameCharacterSave(currentRow.sheet, myCharacter.sheet) ||
          currentRow.name !== myCharacter.name ||
          currentRow.class_name !== myCharacter.class_name ||
          currentRow.level !== myCharacter.level
        ) throw new CharacterSaveConflictError()

        const existingSheet = objectValue(currentRow.sheet)
        const nextSheet = {
          ...existingSheet,
          race: characterRace,
          ...(selectedClass ? { classId: selectedClass.key } : {}),
          xp: characterXp,
          skills: mergeSkills(existingSheet.skills, skillStates),
          savingThrows: mergeSavingThrows(existingSheet.savingThrows, savingThrowStates ?? createDefaultSavingThrows(characterClasses[0]?.classKey ?? '')),
          passivePerceptionAdjustment,
          hp: { current: hpCurrent, max: hpMax },
          classes: characterClasses,
          hitDice: mergeSavedClassHitDice(existingSheet.hitDice, hitDiceStates, characterClasses),
          attributes,
          armorClassSettings: mergeArmorClassSettings(existingSheet.armorClassSettings, armorClassSettings),
          spells: characterSpellsDirty
            ? mergeSavedSpells(existingSheet.spells, characterSpells)
            : existingSheet.spells,
          ...(subclassDirty && characterSubclass ? { subclass: characterSubclass } : {}),
          classFeatureChoices: classFeatureChoicesDirty
            ? mergeFeatureChoices(existingSheet.classFeatureChoices, classFeatureChoices)
            : existingSheet.classFeatureChoices,
          resources: mergeResourceStates(existingSheet.resources, resourceStates, characterClasses, attributes),
          spellSlots: mergeSpellSlotStates(existingSheet.spellSlots, spellSlotStates, currentSpellSlots),
          inventory: mergeInventory(existingSheet.inventory, inventory),
        }
        if (subclassDirty && !characterSubclass) delete nextSheet.subclass
        const nextRevision = nextCharacterRevision(myCharacter.updated_at)
        const updatePayload = {
          name: characterName.trim(),
          class_name: classNameForSave,
          level: totalLevel,
          sheet: nextSheet,
          updated_at: nextRevision,
        }
        pendingSaveCheck = {
          kind: 'update',
          id: myCharacter.id,
          campaignId: selectedCampaign.id,
          expectedUpdatedAt: myCharacter.updated_at,
          intended: {
            name: updatePayload.name,
            class_name: updatePayload.class_name,
            level: updatePayload.level,
            sheet: updatePayload.sheet,
          },
        }
        let updateQuery = supabase
          .from('characters')
          .update(updatePayload)
          .eq('id', myCharacter.id)
        updateQuery = myCharacter.updated_at === null
          ? updateQuery.is('updated_at', null)
          : updateQuery.eq('updated_at', myCharacter.updated_at)
        const { data: updatedRow, error } = await updateQuery
          .select('id, user_id, name, class_name, level, sheet, updated_at')
          .maybeSingle()

        if (error) throw error
        if (!updatedRow) throw new CharacterSaveConflictError()
        confirmedCharacter = updatedRow as Character
        serverConfirmedSave = true
      } else {
        // Criar novo personagem
        const insertPayload = {
          campaign_id: selectedCampaign.id,
          user_id: user.id,
          name: characterName.trim(),
          class_name: classNameForSave,
          level: totalLevel,
          sheet: {
            race: characterRace,
            ...(selectedClass ? { classId: selectedClass.key } : {}),
            skills: mergeSkills({}, skillStates),
            savingThrows: mergeSavingThrows({}, savingThrowStates ?? createDefaultSavingThrows(characterClasses[0]?.classKey ?? '')),
            passivePerceptionAdjustment,
            classes: characterClasses,
            xp: characterXp,
            hp: { current: hpCurrent, max: hpMax },
            hitDice: mergeSavedClassHitDice({}, hitDiceStates, characterClasses),
            attributes,
            armorClassSettings: mergeArmorClassSettings({}, armorClassSettings),
            spells: mergeSavedSpells([], characterSpells),
            ...(characterSubclass ? { subclass: characterSubclass } : {}),
            classFeatureChoices,
            resources: mergeResourceStates({}, resourceStates, characterClasses, attributes),
            spellSlots: mergeSpellSlotStates({}, spellSlotStates, currentSpellSlots),
            inventory: mergeInventory({}, inventory),
          },
        }
        pendingSaveCheck = {
          kind: 'insert',
          campaignId: selectedCampaign.id,
          intended: {
            name: insertPayload.name,
            class_name: insertPayload.class_name,
            level: insertPayload.level,
            sheet: insertPayload.sheet,
          },
        }
        const { data: insertedRow, error } = await supabase
          .from('characters')
          .insert(insertPayload)
          .select('id, user_id, name, class_name, level, sheet, updated_at')
          .single()

        if (error) throw error
        confirmedCharacter = insertedRow as Character
        serverConfirmedSave = true
      }

      if (confirmedCharacter) {
        setCharacters(current => {
          const existingIndex = current.findIndex(character => character.id === confirmedCharacter?.id)
          if (existingIndex < 0) return [...current, confirmedCharacter!]
          return current.map(character => character.id === confirmedCharacter?.id ? confirmedCharacter! : character)
        })
        setSavedDraftSnapshot(submittedDraftSnapshot)
      }
      await loadCharacters(selectedCampaign.id)
      setCharacterSpells(characterSpells)
      setSavingThrowStates(current => current ?? createDefaultSavingThrows(characterClasses[0]?.classKey ?? ''))
      setCharacterSpellsDirty(false)
      setSubclassDirty(false)
      setClassFeatureChoicesDirty(false)
      setMessage('Ficha salva com sucesso!')
    } catch (error) {
      const verification = !serverConfirmedSave && pendingSaveCheck
        ? await (async () => {
          try {
            let verificationQuery = supabase
              .from('characters')
              .select('id, user_id, name, class_name, level, sheet, updated_at')
            verificationQuery = pendingSaveCheck.kind === 'update'
              ? verificationQuery.eq('id', pendingSaveCheck.id!)
              : verificationQuery.eq('campaign_id', pendingSaveCheck.campaignId).eq('user_id', user.id)
            const { data: remoteRow, error: verificationError } = await verificationQuery.maybeSingle()
            if (verificationError || !remoteRow) return { kind: 'unknown' as const }
            const remoteMatchesDraft = sameCharacterSave({
              name: remoteRow.name,
              class_name: remoteRow.class_name,
              level: remoteRow.level,
              sheet: remoteRow.sheet,
            }, pendingSaveCheck.intended)
            if (remoteMatchesDraft) return { kind: 'saved' as const, row: remoteRow as Character }
            if (pendingSaveCheck.kind === 'insert' || remoteRow.updated_at !== pendingSaveCheck.expectedUpdatedAt) {
              return { kind: 'conflict' as const }
            }
            return { kind: 'unknown' as const }
          } catch {
            // A falha na verificação não altera nem descarta o rascunho local.
            return { kind: 'unknown' as const }
          }
        })()
        : { kind: 'unknown' as const }
      const recoveredCharacter = verification.kind === 'saved' ? verification.row : null
      const finalConfirmedCharacter = confirmedCharacter ?? recoveredCharacter
      const finalSaveConfirmed = serverConfirmedSave || Boolean(recoveredCharacter)
      const conflictDetected = error instanceof CharacterSaveConflictError || verification.kind === 'conflict'

      if (finalSaveConfirmed && finalConfirmedCharacter) {
        setCharacters(current => {
          const existingIndex = current.findIndex(character => character.id === finalConfirmedCharacter.id)
          if (existingIndex < 0) return [...current, finalConfirmedCharacter]
          return current.map(character => character.id === finalConfirmedCharacter.id ? finalConfirmedCharacter : character)
        })
        setSavedDraftSnapshot(submittedDraftSnapshot)
        setCharacterSpellsDirty(false)
        setSubclassDirty(false)
        setClassFeatureChoicesDirty(false)
        setMessage('Ficha salva. Não foi possível atualizar a lista agora; suas alterações foram confirmadas no servidor.')
      } else if (conflictDetected) {
        setSaveConflict(true)
        setMessage('Esta ficha foi alterada em outra sessão. Suas alterações locais foram mantidas.')
      } else {
        setMessage(
          'Não foi possível confirmar o salvamento. Suas alterações foram mantidas; verifique a conexão antes de tentar novamente.'
        )
      }
    } finally {
      saveInFlightRef.current = false
      setBusy(false)
    }
  }

  function addMulticlass() {
    if (!newClassKey) return
    const requirements = [...characterClasses, { classKey: newClassKey }].flatMap(entry => requirementsForClass(entry.classKey, attributes).map(requirement => `${CHARACTER_CLASSES.find(item => item.key === entry.classKey)?.name}: ${requirement}`))
    if (requirements.length) {
      setMessage(`Atributos insuficientes para multiclasse: ${requirements.join('; ')}.`)
      return
    }
    const nextClass = CHARACTER_CLASSES.find(item => item.key === newClassKey)
    if (!nextClass || characterClasses.some(entry => entry.classKey === newClassKey)) return
    const grants = multiclassProficiencyGrants(newClassKey)
    const entry: CharacterClassEntry = {
      id: newClassKey,
      classKey: newClassKey,
      level: 1,
      subclassId: null,
      proficiencies: grants.grants,
      ...(grants.choices.length ? { proficiencyChoices: Object.fromEntries(grants.choices.map(choice => [choice, ''])) } : {}),
    }
    const validation = validateClassEntries([...characterClasses, entry])
    if (validation) {
      setMessage(validation)
      return
    }
    const xpError = experienceLevelError(totalLevel + 1, characterXp)
    if (xpError) {
      setMessage(xpError)
      return
    }
    setAdditionalClasses(current => [...current, entry])
    setHitDiceStates(current => changeHitDiceLevel(ensureHitDicePool(current, newClassKey, 1), newClassKey, 1))
    setNewClassKey('')
    setMessage('')
  }

  function updateAdditionalClass(classKey: string, updater: (entry: CharacterClassEntry) => CharacterClassEntry) {
    setAdditionalClasses(current => {
      const updated = current.map(entry => entry.classKey === classKey ? updater(entry) : entry)
      const validation = validateClassEntries([{ classKey: characterClassId, level: characterLevel, subclassId: characterSubclass?.key ?? null }, ...updated])
      if (validation) {
        setMessage(validation)
        return current
      }
      return updated
    })
  }

  function changeAdditionalClass(currentKey: string, nextKey: string) {
    if (!nextKey || nextKey === currentKey || characterClasses.some(entry => entry.classKey === nextKey)) return
    const current = additionalClasses.find(entry => entry.classKey === currentKey)
    const nextClass = CHARACTER_CLASSES.find(item => item.key === nextKey)
    if (!current || !nextClass) return
    const unmet = requirementsForClass(nextKey, attributes)
    if (unmet.length) {
      setMessage(`Atributos insuficientes para ${nextClass.name}: ${unmet.join('; ')}.`)
      return
    }
    if (current.subclassId && !window.confirm('Trocar a classe também removerá a subclasse atual deste bloco. Deseja continuar?')) return
    const grants = multiclassProficiencyGrants(nextKey)
    const replacement: CharacterClassEntry = {
      ...current,
      id: nextKey,
      classKey: nextKey,
      subclassId: null,
      proficiencies: grants.grants,
      ...(grants.choices.length ? { proficiencyChoices: Object.fromEntries(grants.choices.map(choice => [choice, ''])) } : { proficiencyChoices: undefined }),
    }
    const updated = additionalClasses.map(entry => entry.classKey === currentKey ? replacement : entry)
    const validation = validateClassEntries([{ classKey: characterClassId, level: characterLevel, subclassId: characterSubclass?.key ?? null }, ...updated])
    if (validation) {
      setMessage(validation)
      return
    }
    setAdditionalClasses(updated)
    setHitDiceStates(states => changeHitDiceLevel(ensureHitDicePool(states, nextKey, current.level), nextKey, current.level))
    setMessage('')
  }

  function changePrimaryClass(nextKey: string) {
    const selected = CHARACTER_CLASSES.find(item => item.key === nextKey)
    if (!selected) {
      setCharacterClassId('')
      setCharacterClass('')
      return
    }
    if (additionalClasses.some(entry => entry.classKey === selected.key)) {
      setMessage('Essa classe já faz parte da progressão. A classe inicial não foi alterada.')
      return
    }
    if (characterSubclass && !window.confirm('Trocar a classe inicial também removerá a subclasse atual dela. Deseja continuar?')) return
    setCharacterClassId(selected.key)
    setCharacterClass(selected.name)
    setCharacterSubclass(null)
    setSubclassDirty(true)
    setHitDiceStates(current => changeHitDiceLevel(ensureHitDicePool(current, selected.key, characterLevel), selected.key, characterLevel))
  }

  function changeClassLevel(isInitialClass: boolean, entry: CharacterClassEntry, nextLevel: number) {
    const candidate = characterClasses.map(item => item.classKey === entry.classKey ? { ...item, level: nextLevel } : item)
    const validation = validateClassEntries(candidate)
    if (validation) {
      setMessage(validation)
      return
    }
    const xpError = experienceLevelError(totalCharacterLevel(candidate), characterXp)
    if (xpError) {
      setMessage(xpError)
      return
    }
    if (isInitialClass) setCharacterLevel(nextLevel)
    else setAdditionalClasses(current => current.map(item => item.classKey === entry.classKey ? { ...item, level: nextLevel } : item))
    if (Number.isInteger(nextLevel) && nextLevel >= 1 && nextLevel <= 20) {
      setHitDiceStates(current => changeHitDiceLevel(current, entry.classKey, nextLevel))
    }
    setMessage('')
  }

  function removeAdditionalClass(classKey: string) {
    const entry = additionalClasses.find(item => item.classKey === classKey)
    const name = CHARACTER_CLASSES.find(item => item.key === classKey)?.name ?? classKey
    if (!entry || !window.confirm(`Remover ${name} da progressão desta ficha? Os estados salvos de recursos e Dados de Vida serão preservados.`)) return
    setAdditionalClasses(current => current.filter(item => item.classKey !== classKey))
  }

  function confirmPendingDraftExit(): boolean {
    if (busy) {
      setMessage('Aguarde a conclusão do salvamento antes de sair.')
      return false
    }
    if (!hasUnsavedChanges) return true
    return window.confirm('Há alterações não salvas nesta ficha. Sair agora e descartá-las?')
  }

  async function reloadRemoteCharacter() {
    if (!selectedCampaign || !window.confirm('Recarregar a versão remota substituirá o rascunho local. Deseja continuar?')) return
    setBusy(true)
    try {
      await loadCharacters(selectedCampaign.id)
      setSaveConflict(false)
      setMessage('Versão remota carregada. O rascunho local foi descartado conforme confirmado.')
    } catch {
      setMessage('Não foi possível carregar a versão remota. Suas alterações locais foram mantidas.')
    } finally {
      setBusy(false)
    }
  }

  async function logout() {
    if (!confirmPendingDraftExit()) return
    const { error } = await supabase.auth.signOut()

    if (error) {
      setMessage(error.message)
    }
  }

  if (checking) {
    return <main className="loading">Carregando...</main>
  }

  if (!user) {
    return (
      <main className="auth-layout">
        <section className="auth-intro">
          <div className="brand">
            SHEET <span>D&D</span>
          </div>

        </section>

        <section className="auth-panel">
          <form className="auth-form" onSubmit={authenticate}>
            <p className="eyebrow">BEM-VINDO</p>

            <h2>{register ? 'Criar conta' : 'Entrar'}</h2>

            <p className="muted">
              {register
                ? 'Cadastre-se para começar sua aventura.'
                : 'Acesse suas campanhas e personagens.'}
            </p>

            {register && (
              <label>
                Nome
                <input
                  type="text"
                  value={name}
                  onChange={event => setName(event.target.value)}
                  placeholder="Seu nome"
                  maxLength={100}
                  required
                />
              </label>
            )}

            <label>
              E-mail
              <input
                type="email"
                value={email}
                onChange={event => setEmail(event.target.value)}
                placeholder="voce@exemplo.com"
                autoComplete="email"
                required
              />
            </label>

            <label>
              Senha
              <input
                type="password"
                value={password}
                onChange={event => setPassword(event.target.value)}
                placeholder="Sua senha"
                autoComplete={
                  register ? 'new-password' : 'current-password'
                }
                minLength={6}
                required
              />
            </label>

            <button className="primary" disabled={busy}>
              {busy
                ? 'Aguarde...'
                : register
                  ? 'Criar conta'
                  : 'Entrar'}
            </button>

            <button
              className="text-button"
              type="button"
              onClick={() => {
                setRegister(!register)
                setMessage('')
              }}
            >
              {register
                ? 'Já possui uma conta? Entrar'
                : 'Não possui uma conta? Criar conta'}
            </button>

            {message && (
              <p className="notice" role="status">
                {message}
              </p>
            )}
          </form>
        </section>
      </main>
    )
  }

  if (selectedCampaign && user) {
    const isMaster = selectedCampaign.role === 'master'
    const myCharacter = characters.find(
      character => character.user_id === user.id
    )

    return (
      <main className="app">
        <header className="header">
          <div className="brand">
            SHEET <span>D&D</span>
          </div>

          <button
            className="secondary"
            onClick={() => {
              if (!confirmPendingDraftExit()) return
              setActivePlayerTab('sheet')
              setActiveMasterTab('characters')
              setViewedCharacter(null)
              setViewCharacterError('')
              setInviteCopyMessage('')
              setSelectedCampaignId(null)
              setMessage('')
            }}
          >
            Voltar às campanhas
          </button>
        </header>

        <div className="content">
          <p className="eyebrow">CAMPANHA</p>

          <h1>{selectedCampaign.name}</h1>

          <p className="muted">
            {isMaster ? 'Painel do mestre' : 'Área do jogador'}
          </p>

          {visibleCharacterMessage && (
            <p className="notice" role="status">
              {visibleCharacterMessage}
            </p>
          )}

          {loadingCharacters ? (
            <p className="muted">Carregando personagens...</p>
          ) : isMaster ? viewedCharacter ? (
            <>
              {viewCharacterError && <p className="notice" role="alert">{viewCharacterError}</p>}
              <MasterCharacterViewer character={viewedCharacter} onBack={() => setViewedCharacter(null)} />
            </>
          ) : (
            <>
              <nav className="master-section-tabs" role="tablist" aria-label="Seções do painel do mestre">
                <button type="button" role="tab" aria-selected={activeMasterTab === 'characters'} className={activeMasterTab === 'characters' ? 'active' : ''} onClick={() => setActiveMasterTab('characters')}><Users size={16} />Personagens</button>
                <button type="button" role="tab" aria-selected={activeMasterTab === 'updates'} className={activeMasterTab === 'updates' ? 'active' : ''} onClick={() => setActiveMasterTab('updates')}><MessageSquare size={16} />Atualizações</button>
                <button type="button" role="tab" aria-selected={activeMasterTab === 'settings'} className={activeMasterTab === 'settings' ? 'active' : ''} onClick={() => setActiveMasterTab('settings')}><Settings size={16} />Configurações</button>
              </nav>
              {activeMasterTab === 'characters' && <section className="panel master-characters-panel">
                <div className="master-panel-heading"><div><h2>Personagens</h2><p className="muted">Fichas registradas nesta campanha. Abra uma ficha para consultar seus detalhes.</p></div><span>{characters.length}</span></div>
                <div className="master-character-grid">
                  {characters.length === 0 ? <p className="muted">Nenhum personagem cadastrado.</p> : characters.map(character => <article className="master-character-card" key={character.id}>
                    <div className="master-character-card-title"><ClassIcon classId={character.class_name} size={21} /><div><h3>{character.name}</h3><p>{character.class_name} · Nível {character.level}</p></div></div>
                    <button type="button" className="secondary" onClick={() => void openMasterCharacter(character.id)} disabled={loadingViewedCharacter}><UserRound size={15} /> Ver ficha</button>
                  </article>)}
                </div>
                {loadingViewedCharacter && <p className="muted" role="status">Carregando ficha…</p>}
                {viewCharacterError && <p className="notice" role="alert">{viewCharacterError}</p>}
                <p className="master-panel-footnote">O cadastro atual não possui um campo de estado vivo/morto confirmado. Nenhum personagem é removido ou ocultado automaticamente.</p>
              </section>}
              {activeMasterTab === 'updates' && <CampaignUpdates key={selectedCampaign.id} campaignId={selectedCampaign.id} authorId={user.id} canManage />}
              {activeMasterTab === 'settings' && <section className="panel master-settings-panel"><h2>Configurações da campanha</h2><div className="master-setting-row"><div><small>Nome da campanha</small><strong>{selectedCampaign.name}</strong></div></div><div className="master-setting-row"><div><small>Código de convite</small><strong className="invite-code-value">{selectedCampaign.invite_code}</strong></div><button type="button" className="secondary" onClick={() => void copyCampaignInviteCode()}><Copy size={15} />Copiar código</button></div>{inviteCopyMessage && <p className="muted" role="status">{inviteCopyMessage}</p>}</section>}
            </>
          ) : (
            <>
              <nav className="player-section-tabs" role="tablist" aria-label="Seções da ficha">
                <button type="button" role="tab" id="player-tab-spells" aria-controls="player-panel-spells" aria-selected={activePlayerTab === 'spells'} tabIndex={0} className={activePlayerTab === 'spells' ? 'active' : ''} onClick={() => setActivePlayerTab('spells')}>
                  <BookOpen size={16} aria-hidden="true" /> Magias
                </button>
                <button type="button" role="tab" id="player-tab-sheet" aria-controls="player-panel-sheet" aria-selected={activePlayerTab === 'sheet'} tabIndex={0} className={activePlayerTab === 'sheet' ? 'active' : ''} onClick={() => setActivePlayerTab('sheet')}>
                  <UserRound size={16} aria-hidden="true" /> Ficha / Atributos
                </button>
                <button type="button" role="tab" id="player-tab-features" aria-controls="player-panel-features" aria-selected={activePlayerTab === 'features'} tabIndex={0} className={activePlayerTab === 'features' ? 'active' : ''} onClick={() => setActivePlayerTab('features')}>
                  <Sparkles size={16} aria-hidden="true" /> Habilidades de Classe
                </button>
                <button type="button" role="tab" id="player-tab-inventory" aria-controls="player-panel-inventory" aria-selected={activePlayerTab === 'inventory'} tabIndex={0} className={activePlayerTab === 'inventory' ? 'active' : ''} onClick={() => setActivePlayerTab('inventory')}>
                  <Backpack size={16} aria-hidden="true" /> Inventário
                </button>
                <button type="button" role="tab" id="player-tab-updates" aria-controls="player-panel-updates" aria-selected={activePlayerTab === 'updates'} tabIndex={0} className={activePlayerTab === 'updates' ? 'active' : ''} onClick={() => setActivePlayerTab('updates')}>
                  <MessageSquare size={16} aria-hidden="true" /> Atualizações
                </button>
              </nav>
              <section className="panel character-form">
                <h2>{myCharacter ? 'Minha ficha' : 'Criar personagem'}</h2>
                <p className="muted">Defina níveis por classe, XP e PV. O XP limita o nível total permitido.</p>

                <form id="character-sheet-form" onSubmit={saveCharacter} onInvalidCapture={() => setActivePlayerTab('sheet')}>
                  <fieldset className="character-edit-fields" disabled={busy}>
                  <div id="player-panel-sheet" role="tabpanel" aria-labelledby="player-tab-sheet" hidden={activePlayerTab !== 'sheet'}>
                  <fieldset className="sheet-section identity-combat-section">
                    <legend>Identificação e combate</legend>
                    <div className="identity-combat-grid">
                      <div className="class-emblem-card" role="img" aria-label={`Classe: ${CHARACTER_CLASSES.find(item => item.key === characterClassId)?.name ?? characterClass ?? 'não selecionada'}`}>
                        <ClassIcon classId={characterClassId || characterClass} size={52} />
                      </div>
                      <div className="identity-fields">
                        <label className="identity-name">Nome do personagem
                          <input value={characterName} onChange={event => setCharacterName(event.target.value)} placeholder="Ex.: Gilbert" maxLength={100} required />
                        </label>
                        <label className="identity-race">Raça
                          <select value={characterRace} onChange={event => setCharacterRace(event.target.value)} required>
                            <option value="">Selecione uma raça</option>
                            {characterRace && !CHARACTER_RACES.some(race => race.key === characterRace) && <option value={characterRace}>{characterRace} (atual)</option>}
                            {CHARACTER_RACES.map(race => <option key={race.key} value={race.key}>{race.name}</option>)}
                          </select>
                        </label>
                        {characterClasses.length === 0 && <div className="identity-class-subclass">
                          <label className="identity-class-field">Classe
                            <select aria-label="Classe" value={characterClassId} onChange={event => changePrimaryClass(event.target.value)} required>
                              {!characterClassId && <option value="">{characterClass || 'Selecione uma classe'}</option>}
                              {characterClass && characterClassId && !CHARACTER_CLASSES.some(item => item.key === characterClassId) && <option value={characterClassId}>{characterClass} (atual)</option>}
                              {CHARACTER_CLASSES.map(item => <option key={item.key} value={item.key}>{item.name}</option>)}
                            </select>
                          </label>
                          <label className={`subclass-field${subclassUnavailable ? ' is-unavailable' : ''}`}>Subclasse
                        <select
                          value={characterSubclass?.key ?? ''}
                          onChange={event => {
                            const option = subclassOptions.find(item => item.id === event.target.value)
                            setCharacterSubclass(option
                              ? { key: option.id, name: option.name, source: option.source, parentClassKey: characterClassId }
                              : null)
                            setSubclassDirty(true)
                          }}
                          disabled={!characterClassId || (requiredSubclassLevel === null && !characterSubclass) || (requiredSubclassLevel !== null && characterLevel < requiredSubclassLevel && !characterSubclass)}
                          aria-describedby="subclass-status"
                        >
                          <option value="">{characterClassId ? 'Nenhuma selecionada' : 'Selecione uma classe'}</option>
                          {characterSubclass && !subclassOptions.some(item => item.id === characterSubclass.key) && (
                            <option value={characterSubclass.key}>{characterSubclass.name} (registro preservado)</option>
                          )}
                          {subclassOptions.map(option => <option
                            key={option.id}
                            value={option.id}
                            disabled={characterLevel < option.minLevel}
                          >{option.name} — {option.source}{characterLevel < option.minLevel ? ` (disponível no nível ${option.minLevel})` : ''}</option>)}
                        </select>
                          </label>
                        </div>}
                        {characterClasses.length > 0 && <div className="multiclass-rows" aria-label="Progressão por classe">
                          {characterClasses.map((entry, classIndex) => {
                            const isInitialClass = classIndex === 0
                            const option = CHARACTER_CLASSES.find(item => item.key === entry.classKey)
                            const localOptions = subclassesForClass(entry.classKey)
                            const selectedSubclass = localOptions.find(item => item.id === (isInitialClass ? characterSubclass?.key : entry.subclassId))
                            const grants = multiclassProficiencyGrants(entry.classKey)
                            const availableSubclasses = isInitialClass ? subclassOptions : localOptions
                            const required = (isInitialClass ? subclassOptions.find(item => item.id === characterSubclass?.key)?.minLevel : selectedSubclass?.minLevel) ?? availableSubclasses[0]?.minLevel
                            const rowLevel = isInitialClass ? characterLevel : entry.level
                            return <div className="multiclass-row" key={entry.id}>
                              <div className="multiclass-row-heading"><ClassIcon classId={entry.classKey} size={18} /><strong>{isInitialClass ? 'Classe inicial' : `Classe ${classIndex + 1}`}</strong>{!isInitialClass && <button type="button" className="remove-class-button" aria-label={`Remover ${option?.name ?? entry.classKey}`} onClick={() => removeAdditionalClass(entry.classKey)}>Remover</button>}</div>
                              <label>Classe
                                <select aria-label={`${isInitialClass ? 'Classe inicial' : `Classe ${classIndex + 1}`}`} value={entry.classKey} onChange={event => isInitialClass ? changePrimaryClass(event.target.value) : changeAdditionalClass(entry.classKey, event.target.value)}>
                                  {CHARACTER_CLASSES.filter(item => item.key === entry.classKey || !characterClasses.some(other => other.classKey === item.key)).map(item => <option key={item.key} value={item.key}>{item.name}</option>)}
                                </select>
                              </label>
                              <label className={selectedSubclass && rowLevel < selectedSubclass.minLevel ? 'subclass-field is-unavailable' : 'subclass-field'}>Subclasse
                                <select
                                  value={isInitialClass ? characterSubclass?.key ?? '' : entry.subclassId ?? ''}
                                  onChange={event => {
                                    if (isInitialClass) {
                                      const selected = subclassOptions.find(item => item.id === event.target.value)
                                      setCharacterSubclass(selected ? { key: selected.id, name: selected.name, source: selected.source, parentClassKey: entry.classKey } : null)
                                      setSubclassDirty(true)
                                    } else {
                                      updateAdditionalClass(entry.classKey, current => ({ ...current, subclassId: event.target.value || null }))
                                    }
                                  }}
                                  disabled={isInitialClass ? (!entry.classKey || (required === undefined && !characterSubclass) || (required !== undefined && rowLevel < required && !characterSubclass)) : false}
                                >
                                  <option value="">Nenhuma selecionada</option>
                                  {isInitialClass && characterSubclass && !subclassOptions.some(item => item.id === characterSubclass.key) && <option value={characterSubclass.key}>{characterSubclass.name} (registro preservado)</option>}
                                  {!isInitialClass && entry.subclassId && !localOptions.some(item => item.id === entry.subclassId) && <option value={entry.subclassId}>Registro preservado</option>}
                                  {(isInitialClass ? subclassOptions : localOptions).map(subclass => <option key={subclass.id} value={subclass.id} disabled={rowLevel < subclass.minLevel}>{subclass.name} — {subclass.source}{rowLevel < subclass.minLevel ? ` (nível ${subclass.minLevel})` : ''}</option>)}
                                </select>
                              </label>
                              <label>Nível<input aria-label={`Nível da classe ${option?.name ?? entry.classKey}`} type="number" min={1} max={20} step={1} value={rowLevel} onChange={event => changeClassLevel(isInitialClass, entry, Number(event.target.value))} required /></label>
                              {selectedSubclass && required && rowLevel < required && <p className="notice multiclass-row-notice">Subclasse preservada; exige nível {required} nesta classe.</p>}
                              {!isInitialClass && <div className="multiclass-proficiencies"><span>Proficiências ao ingressar</span><small>{grants.grants.length ? grants.grants.join(', ') : 'Nenhuma proficiência adicional automática.'}</small>
                                {grants.choices.map(choice => <label key={choice}>{choice} (registre a escolha)<input value={entry.proficiencyChoices?.[choice] ?? ''} onChange={event => updateAdditionalClass(entry.classKey, current => ({ ...current, proficiencyChoices: { ...current.proficiencyChoices, [choice]: event.target.value } }))} placeholder="Nome da perícia ou instrumento" required /></label>)}
                              </div>}
                            </div>
                          })}
                        </div>}
                        <div className="add-class-row">
                          <label>Adicionar classe
                            <select value={newClassKey} onChange={event => setNewClassKey(event.target.value)}>
                              <option value="">Selecione uma classe</option>
                              {CHARACTER_CLASSES.filter(item => !characterClasses.some(entry => entry.classKey === item.key)).map(item => {
                                const unmet = [...characterClasses, { classKey: item.key }].flatMap(entry => requirementsForClass(entry.classKey, attributes))
                                return <option key={item.key} value={item.key} disabled={Boolean(validateClassEntries([...characterClasses, { classKey: item.key, level: 1, subclassId: null }])) || Boolean(unmet.length)}>{item.name}{unmet.length ? ` — requer ${unmet.join('; ')}` : ''}</option>
                              })}
                            </select>
                          </label>
                          <button type="button" className="secondary" onClick={addMulticlass} disabled={!newClassKey}>+ Adicionar classe</button>
                        </div>
                        {characterClasses.length > 0 && <div className="total-level-inline" aria-live="polite"><strong>Nível total {totalLevel}</strong>{xpLevelMismatch && <span className="notice" role="alert">XP atual permite nível {xpLevelLimit}; a progressão existente foi preservada.</span>}</div>}
                      </div>
                      <div className="combat-metric-column xp-metric-column">
                        <div className="level-xp-panel">
                          <label className="xp-block"><span>XP total</span><input aria-label="Experiência total (XP)" type="number" min={0} step={1} value={characterXp} onChange={event => setCharacterXp(Number(event.target.value))} required />
                            <small>Permite até nível {xpLevelLimit || 1}</small>
                            {nextLevelXp !== null && <small>Próximo nível: {nextLevelXp.toLocaleString('pt-BR')} XP</small>}
                          </label>
                        </div>
                        <div className="armor-class-card"><span>Classe de Armadura</span><strong aria-live="polite">{armorClassScore}</strong><small>Fórmula: {armorClassCalculation.formulaLabel}</small>
                          <details className="armor-class-settings"><summary>Configurar CA</summary>
                            {armorClassCalculation.unavailableSelection && <p className="notice" role="status">A fórmula salva não está disponível nas condições atuais. A preferência foi preservada; a CA exibida usa uma fórmula válida até que ela volte a ser aplicável ou você escolha outra.</p>}
                            <label>Fórmula de CA
                              <select value={armorClassOptions.some(option => option.id === armorClassSettings.formula) ? armorClassSettings.formula : ''} onChange={event => setArmorClassSettings(current => ({ ...current, formula: event.target.value, ...(event.target.value === 'manual' ? { manualValue: armorClassScore } : {}) }))}>
                                <option value="">Automática — armadura equipada ou sem armadura</option>
                                {armorClassOptions.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
                              </select>
                            </label>
                            {armorClassSettings.formula === 'manual' && <label>CA manual final
                              <input type="number" step={1} value={armorClassSettings.manualValue} onChange={event => setArmorClassSettings(current => ({ ...current, manualValue: event.target.value === '' ? 0 : Number(event.target.value) }))} />
                            </label>}
                          </details>
                        </div>
                      </div>
                      <div className="combat-metric-column proficiency-metric-column">
                        <div className="proficiency-card" aria-label={`Bônus de proficiência +${characterProficiencyBonus}`}><span>PROFIC.</span><strong>+{characterProficiencyBonus}</strong><small>Nível total {totalLevel}</small></div>
                        <div className="passive-perception-card"><div className="passive-perception-block"><span>Percepção Passiva</span><strong aria-live="polite">{passivePerceptionScore}</strong>
                          <details className="passive-perception-settings"><summary>Ajustes</summary>
                            <label>Ajuste específico da Percepção Passiva<input aria-label="Ajuste específico da Percepção Passiva" type="number" step={1} value={passivePerceptionAdjustment} onChange={event => setPassivePerceptionAdjustment(Number(event.target.value) || 0)} /></label>
                          </details>
                        </div></div>
                      </div>
                      <div className="hp-group">
                        <span className="field-group-title">Pontos de vida</span>
                        <div className="hp-counter">
                          <input aria-label="PV atual" type="number" min={0} step={1} value={hpCurrent} onChange={event => setHpCurrent(Number(event.target.value))} required />
                          <span aria-hidden="true">/</span>
                          <input aria-label="PV máximo" type="number" min={1} step={1} value={hpMax} onChange={event => setHpMax(Number(event.target.value))} required />
                        </div>
                        <span className="hp-caption">Atual / Máx.</span>
                        {hitDiceClasses.length > 0 && <div className="hit-dice-section">
                          <details className="hit-dice-details">
                            <summary className="hit-dice-title">Dados de Vida <span>{hitDiceClasses.reduce((sum, entry) => sum + (hitDiceStates[entry.classKey]?.remaining ?? entry.level), 0)} disponíveis</span></summary>
                            <span className="hit-dice-recovery-hint">Descanso longo: escolha até {maxHitDiceRecovery} dado(s) para recuperar.</span>
                            {hitDiceClasses.map(entry => {
                            const die = hitDieForClass(entry.classKey)!
                            const pool = hitDiceStates[entry.classKey] ?? { remaining: entry.level, maximum: entry.level }
                            const className = CHARACTER_CLASSES.find(item => item.key === entry.classKey)?.name ?? entry.classKey
                            const spent = pool.maximum - pool.remaining
                            return <div className="hit-dice-class-row" key={entry.classKey}>
                              <div className="hit-dice-summary"><strong>{die}</strong><span>{pool.remaining} / {pool.maximum}</span><small>{className} {entry.level}</small></div>
                              <div className="hit-dice-actions">
                                <button type="button" onClick={() => setHitDiceStates(current => {
                                  const initialized = ensureHitDicePool(current, entry.classKey, entry.level)
                                  return { ...initialized, [entry.classKey]: spendHitDie(initialized[entry.classKey]) }
                                })} disabled={pool.remaining <= 0}>Usar dado</button>
                                <button type="button" onClick={() => setHitDiceStates(current => {
                                  const initialized = ensureHitDicePool(current, entry.classKey, entry.level)
                                  return { ...initialized, [entry.classKey]: restoreHitDice(initialized[entry.classKey]) }
                                })} disabled={pool.remaining >= pool.maximum}>Repor</button>
                              </div>
                              <label className="hit-dice-recovery-choice">Recuperar no descanso longo
                                <input type="number" min={0} max={spent} step={1} value={hitDiceRecoverySelection[entry.classKey] ?? 0} onChange={event => setHitDiceRecoverySelection(current => ({ ...current, [entry.classKey]: Math.min(spent, Math.max(0, Number(event.target.value))) }))} />
                              </label>
                            </div>
                            })}
                            <small className={selectedRecoveryTotal > maxHitDiceRecovery ? 'notice' : 'muted'}>Selecionados: {selectedRecoveryTotal} / {maxHitDiceRecovery}</small>
                          </details>
                        </div>}
                      </div>
                    </div>
                    {hpCurrent > hpMax && <p className="notice hp-warning" role="alert">PV atual excede PV máximo. Revise os valores antes de salvar.</p>}
                    <div id="subclass-status" className="subclass-status" aria-live="polite">
                      {characterSubclass && subclassParentMismatch && <p className="notice" role="alert">A subclasse registrada pertence a outra classe. Escolha uma opção válida ou limpe o campo; ela não será apagada automaticamente.</p>}
                      {characterSubclass && subclassLevelMismatch && <p className="notice" role="alert">Esta subclasse só pode ser escolhida a partir do nível {requiredSubclassLevel}. A escolha foi preservada; ajuste o nível ou selecione outra subclasse.</p>}
                      {characterClasses.length > 1 && characterClasses.flatMap(entry => requirementsForClass(entry.classKey, attributes)).length > 0 && <p className="notice" role="alert">Os atributos atuais não atendem aos pré-requisitos de uma ou mais classes multiclassadas. A progressão foi preservada; revise os atributos ou as classes.</p>}
                      {characterClasses.filter(entry => entry.classKey === 'srd_barbarian' || entry.classKey === 'srd_monk').length > 1 && <p className="notice">Barbarian e Monk têm versões diferentes de Unarmored Defense; a multiclasse não concede uma segunda versão.</p>}
                      {characterClasses.filter(entry => ['srd_barbarian','srd_bard','srd_fighter','srd_monk','srd_paladin','srd_ranger'].includes(entry.classKey)).length > 1 && <p className="notice">Extra Attack de classes diferentes não acumula. ASI e outras características continuam vinculadas ao nível individual de cada classe.</p>}
                    </div>
                  </fieldset>

                  <fieldset className="sheet-section">
                    <legend>Atributos</legend>
                    <div className="attributes-grid">
                      {ATTRIBUTES.map(({ key, label, short }) => {
                        const modifier = Math.floor((attributes[key] - 10) / 2)
                        return <label className="attribute-card" key={key}>
                          <span className="attribute-short" title={label}>{short}</span>
                          <input aria-label={label} type="number" min={1} max={30} step={1} value={attributes[key]} onChange={event => setAttributes(current => ({ ...current, [key]: Number(event.target.value) }))} required />
                          <span className="attribute-modifier">{modifier >= 0 ? `+${modifier}` : modifier}</span>
                        </label>
                      })}
                    </div>
                  </fieldset>
                  <SkillsSection
                    attributes={attributes}
                    proficiencyBonus={characterProficiencyBonus}
                    skills={skillStates}
                    onChange={(id, state) => setSkillStates(current => ({ ...current, [id]: state }))}
                  />
                  <SavingThrowsSection
                    attributes={attributes}
                    proficiencyBonus={characterProficiencyBonus}
                    savingThrows={savingThrowStates ?? createDefaultSavingThrows(characterClassId)}
                    onChange={(key, state) => setSavingThrowStates(current => ({ ...(current ?? createDefaultSavingThrows(characterClassId)), [key]: state }))}
                  />
                  </div>

                  <div id="player-panel-inventory" role="tabpanel" aria-labelledby="player-tab-inventory" hidden={activePlayerTab !== 'inventory'}>
                  <InventorySection key={myCharacter?.id ?? selectedCampaign?.id ?? 'new-character'} inventory={inventory} onChange={setInventory} strength={attributes.strength} />
                  </div>
                  <div id="player-panel-updates" role="tabpanel" aria-labelledby="player-tab-updates" hidden={activePlayerTab !== 'updates'}>
                    <CampaignUpdates key={selectedCampaign.id} campaignId={selectedCampaign.id} authorId={user.id} canManage={selectedCampaign.role === 'master'} />
                  </div>

                  <div id="player-panel-features" role="tabpanel" aria-labelledby="player-tab-features" hidden={activePlayerTab !== 'features'}>
                  {characterClasses.map((entry, index) => {
                    const isPrimary = index === 0
                    const entrySubclass = subclassesForClass(entry.classKey).find(option => option.id === entry.subclassId)
                    const entryRecord = getClassRecord(entry.classKey)
                    const entryError = ''
                    const entryLoading = false
                    const entryName = CHARACTER_CLASSES.find(item => item.key === entry.classKey)?.name ?? entry.classKey
                    const entrySubclassUnlocked = entrySubclass && entry.level >= entrySubclass.minLevel ? entrySubclass : null
                    return <ClassFeatures
                    key={entry.id}
                    classTitle={entryName}
                    showRestActions={isPrimary}
                    classRecord={entryRecord}
                    subclassRecord={null}
                    localSubclass={entrySubclassUnlocked ?? null}
                    level={entry.level}
                    loading={entryLoading}
                    error={entryError}
                    choices={classFeatureChoices}
                    onChoiceChange={(id, state) => {
                      setClassFeatureChoices(current => ({ ...current, [id]: state }))
                      setClassFeatureChoicesDirty(true)
                    }}
                    selectedSubclassUnavailable={Boolean(entry.subclassId && !entrySubclass)}
                    resourceStates={resourceStates}
                    attributes={attributes}
                    onResourceChange={(id, remaining) => {
                      setResourceStates(current => ({ ...current, [id]: { remaining: Math.max(0, Math.floor(remaining)) } }))
                    }}
                    onRest={rest => {
                      if (rest === 'longRest' && totalHitDiceRemaining < hitDiceClasses.reduce((sum, entry) => sum + entry.level, 0)) {
                        const spent = hitDiceClasses.reduce((sum, entry) => sum + (hitDiceStates[entry.classKey]?.maximum ?? entry.level) - (hitDiceStates[entry.classKey]?.remaining ?? entry.level), 0)
                        if (selectedRecoveryTotal < 1 || selectedRecoveryTotal > maxHitDiceRecovery || selectedRecoveryTotal > spent) {
                          setMessage(`Escolha de 1 a ${Math.min(maxHitDiceRecovery, spent)} Dados de Vida para recuperar neste descanso longo.`)
                        } else {
                          setHitDiceStates(current => recoverSelectedClassHitDice(reconcileClassHitDice(current, characterClasses), hitDiceRecoverySelection, characterClasses))
                          setHitDiceRecoverySelection({})
                          setMessage('Dados de Vida recuperados conforme a seleção.')
                        }
                      }
                      setResourceStates(current => {
                        const next = { ...current }
                        const recoverable = new Map<string, number>()
                        for (const entry of characterClasses) {
                          for (const resource of CLASS_RESOURCES.filter(item => item.classKey === entry.classKey && item.acquiredAt <= entry.level)) {
                            const recovery = resourceRecoveryAtLevel(resource, entry.level)
                            if (recovery === 'manual' || recovery === 'special' || (rest === 'shortRest' && recovery !== 'shortRest')) continue
                            const maximum = calculateResourceMaximum(resource.maximum, { level: entry.level, attributes })
                            if (maximum === null) continue
                            const id = resource.resourceId ?? resource.id
                            recoverable.set(id, Math.max(recoverable.get(id) ?? 0, maximum))
                          }
                        }
                        for (const [id, maximum] of recoverable) next[id] = { remaining: maximum }
                        return next
                      })
                      setSpellSlotStates(current => {
                        const next = { ...current }
                        for (const slot of currentSpellSlots) {
                          if (rest === 'shortRest' && slot.kind !== 'pactMagic') continue
                          if (slot.kind === 'pactMagic') {
                            for (const id of Object.keys(next)) if (id.startsWith('pactMagic:')) delete next[id]
                          }
                          next[slot.id] = { remaining: slot.maximum }
                        }
                        return next
                      })
                    }}
                  />
                  })}
                  </div>

                  </fieldset>
                </form>

                <fieldset className="spell-edit-fields" disabled={busy}>
                <div id="player-panel-spells" role="tabpanel" aria-labelledby="player-tab-spells" hidden={activePlayerTab !== 'spells'}>
              <SpellSlots
                slots={currentSpellSlots}
                states={spellSlotStates}
                spellcastingStats={spellcastingStatsForClasses(characterClasses, attributes, characterProficiencyBonus)}
                onChange={(id, remaining) => setSpellSlotStates(current => {
                  const next = { ...current }
                  if (id.startsWith('pactMagic:')) {
                    for (const existingId of Object.keys(next)) if (existingId.startsWith('pactMagic:')) delete next[existingId]
                  }
                  next[id] = { remaining: Math.max(0, Math.floor(remaining)) }
                  return next
                })}
              />
              <SpellSearch
                key={selectedCampaign.id}
                spells={characterSpells}
                onChange={spells => {
                  setCharacterSpells(spells)
                  setCharacterSpellsDirty(true)
                }}
                hasCharacter={Boolean(myCharacter)}
                characterClass={characterClass}
                availableClasses={characterClasses.map(entry => ({
                  key: entry.classKey,
                  name: CHARACTER_CLASSES.find(item => item.key === entry.classKey)?.name ?? entry.classKey,
                }))}
              />
                </div>
                </fieldset>
                <div className="character-save-feedback" aria-live="polite">
                  <p className={saveConflict ? 'save-status is-conflict' : hasUnsavedChanges ? 'save-status is-pending' : 'save-status'}>
                    {busy ? 'Salvando...' : saveConflict ? 'Conflito com outra sessão' : hasUnsavedChanges ? 'Alterações não salvas' : message === 'Ficha salva com sucesso!' ? 'Ficha salva' : ''}
                  </p>
                  {saveConflict && <div className="save-conflict-actions">
                    <button type="button" className="secondary" onClick={() => {
                      setSaveConflict(false)
                      setMessage('Rascunho local mantido. Ele não será salvo enquanto a versão remota estiver diferente.')
                    }}>Manter alterações locais</button>
                    <button type="button" className="secondary" onClick={reloadRemoteCharacter} disabled={busy}>Recarregar versão remota</button>
                  </div>}
                </div>
                <button type="submit" form="character-sheet-form" className="primary" disabled={busy}>
                  {busy ? 'Salvando...' : 'Salvar ficha'}
                </button>
              </section>
            </>
          )}
        </div>
      </main>
    )
  }

  return (
    <main className="app">
      <header className="header">
        <div className="brand">
          SHEET <span>D&D</span>
        </div>

        <button className="secondary" onClick={logout}>
          Sair
        </button>
      </header>

      <div className="content">
        <p className="eyebrow">PAINEL DO USUÁRIO</p>

        <h1>Suas campanhas</h1>

        <p className="muted">
          {user.user_metadata?.display_name || user.email}
        </p>

        {message && (
          <p className="notice" role="status">
            {message}
          </p>
        )}

        <div className="actions">
          <form className="panel" onSubmit={createCampaign}>
            <div className="panel-icon">+</div>

            <h2>Criar campanha</h2>

            <p className="muted">
              Crie uma campanha como mestre e receba um código
              para convidar seus jogadores.
            </p>

            <label>
              Nome da campanha
              <input
                type="text"
                value={campaignName}
                onChange={event =>
                  setCampaignName(event.target.value)
                }
                placeholder="Ex.: Tricruz"
                minLength={2}
                maxLength={100}
                required
              />
            </label>

            <button className="primary" disabled={busy}>
              Criar campanha
            </button>
          </form>

          <form className="panel" onSubmit={joinCampaign}>
            <div className="panel-icon">→</div>

            <h2>Entrar em campanha</h2>

            <p className="muted">
              Utilize o código de convite fornecido pelo mestre
              para participar de uma campanha.
            </p>

            <label>
              Código de convite
              <input
                type="text"
                value={inviteCode}
                onChange={event =>
                  setInviteCode(event.target.value.toUpperCase())
                }
                placeholder="Ex.: A1B2C3D4E5"
                maxLength={10}
                required
              />
            </label>

            <button className="primary" disabled={busy}>
              Entrar na campanha
            </button>
          </form>
        </div>

        <h2 className="section-title">Campanhas cadastradas</h2>

        <div className="campaign-list">
          {campaigns.length === 0 && (
            <p className="muted">
              Você ainda não participa de nenhuma campanha.
            </p>
          )}

          {campaigns.map(campaign => (
            <article className="campaign-row" key={campaign.id}>
              <div>
                <h3>{campaign.name}</h3>

                <p className="muted">
                  {campaign.role === 'master' ? 'Mestre' : 'Jogador'}
                </p>
              </div>

              {campaign.role === 'master' && (
                <div className="invite">
                  <span>
                    Código: <strong>{campaign.invite_code}</strong>
                  </span>

                  <button
                    type="button"
                    className="secondary"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(
                          campaign.invite_code
                        )
                        setMessage('Código copiado!')
                      } catch {
                        setMessage('Não foi possível copiar o código.')
                      }
                    }}
                  >
                    Copiar
                  </button>
                </div>
              )}

              <button
                type="button"
                className="secondary"
                onClick={() => {
                  if (!confirmPendingDraftExit()) return
                  setActivePlayerTab('sheet')
                  setActiveMasterTab('characters')
                  setViewedCharacter(null)
                  setViewCharacterError('')
                  setInviteCopyMessage('')
                  setSelectedCampaignId(campaign.id)
                  setCharacters([])
                  setMessage('')
                  setCharacterName('')
                  setCharacterClass('')
                  setCharacterLevel(1)
                }}
              >
                Abrir campanha
              </button>
            </article>
          ))}
        </div>
      </div>
    </main>
  )
}
