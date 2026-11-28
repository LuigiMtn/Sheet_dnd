import catalog from '../data/class_resources_5e_2014.json' with { type: 'json' }
import type { ClassResourceDefinition } from './classResources'

export const CLASS_RESOURCES = (catalog as { resources: ClassResourceDefinition[] }).resources
