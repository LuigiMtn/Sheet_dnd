import catalog from '../data/classes_5e_2014.json' with { type: 'json' }
import { CHARACTER_CLASSES } from './characterOptions'

export const CLASS_DOCUMENT_KEY = 'srd-2014'
export type ClassFeatureGain = { level: number; detail?: string }
export type ClassFeatureRecord = {
  key: string
  name: string
  description?: string
  featureType: string
  gainedAt: ClassFeatureGain[]
}
export type ClassFeatureCatalogRecord = {
  key: string
  name: string
  documentKey: string
  isSubclass?: boolean
  subclassOfKey?: string
  features: ClassFeatureRecord[]
}
export type StoredSubclass = { key: string; name: string; source: string; parentClassKey?: string }

type CatalogFeature = { key: string; name: string; description?: string; featureType: string; gainedAt: ClassFeatureGain[] }
type CatalogClass = { key: string; name: string; index: string; features: CatalogFeature[] }
const classRecords = (catalog as { classes: CatalogClass[] }).classes

export function getClassRecord(classKey: string): ClassFeatureCatalogRecord | null {
  if (!CHARACTER_CLASSES.some(item => item.key === classKey)) return null
  const record = classRecords.find(item => item.key === classKey)
  if (!record) return null
  return { key: record.key, name: record.name, documentKey: CLASS_DOCUMENT_KEY, features: record.features }
}

export function classFeatureChoiceId(sourceKey: string, featureKey: string): string {
  return `${sourceKey}:${featureKey}`
}
