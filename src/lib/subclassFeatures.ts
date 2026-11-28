import catalog from '../data/subclasses_5e_2014_phb_xanathar.json' with { type: 'json' }
import type { LocalSubclass } from './subclassCatalog'

export type SubclassFeatureCategory = 'passive' | 'activation' | 'resource' | 'spellcasting' | 'choice' | 'progression'
export type SubclassFeatureChoice = {
  id: string
  label: string
  options: string[]
  minimum: number
  maximum: number
  repeatable?: boolean
  additionalChoices?: Array<{ level: number; count: number }>
}
export type SubclassFeature = {
  id: string
  subclassId: string
  name: string
  level: number
  source: 'PHB' | 'XGE'
  description?: string
  descriptionSource?: string
  descriptionLicense?: string
  category: SubclassFeatureCategory
  summary: string
  choices?: SubclassFeatureChoice[]
  resourceId?: string
  prerequisites?: string[]
  scaling?: Array<{ level: number; summary: string }>
  referenceUrl: string
  verification: 'verified-name-level' | 'review-mechanics'
  grantedSpells?: Array<{
    name: string
    classLevel: number
    grantType: 'alwaysPrepared' | 'automaticallyKnown' | 'classListOption' | 'featureCasting'
    choiceId?: string
    choiceValue?: string
  }>
}

type SubclassRow = { id: string; features: SubclassFeature[] }
const rows = (catalog as { subclasses: SubclassRow[] }).subclasses
export const SUBCLASS_FEATURES: SubclassFeature[] = rows.flatMap(subclass => subclass.features)

export function featuresForSubclass(id: string): SubclassFeature[] {
  return rows.find(subclass => subclass.id === id)?.features ?? []
}

export function subclassesWithFeatures(subclasses: LocalSubclass[]): LocalSubclass[] {
  return subclasses.map(subclass => ({ ...subclass, features: featuresForSubclass(subclass.id) }))
}

export function featuresAvailableAtLevel(subclassId: string, level: number): SubclassFeature[] {
  return featuresForSubclass(subclassId).filter(feature => feature.level <= level)
}

export function spellGrantsAvailableAtLevel(feature: SubclassFeature, level: number, selectedChoices: Record<string, string> = {}) {
  return feature.grantedSpells?.filter(spell => spell.classLevel <= level && (!spell.choiceId || selectedChoices[spell.choiceId] === spell.choiceValue)) ?? []
}
