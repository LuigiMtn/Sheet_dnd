import {
  Axe,
  CircleHelp,
  Eye,
  Flame,
  Hand,
  Leaf,
  MoonStar,
  Music,
  Shield,
  Sun,
  Swords,
  Target,
  WandSparkles,
  type LucideIcon,
} from 'lucide-react'
import { characterClassByValue } from '../lib/characterOptions'

const CLASS_ICONS: Record<string, LucideIcon> = {
  srd_barbarian: Axe,
  srd_bard: Music,
  srd_cleric: Sun,
  srd_druid: Leaf,
  srd_fighter: Swords,
  srd_monk: Hand,
  srd_paladin: Shield,
  srd_ranger: Target,
  srd_rogue: Eye,
  srd_sorcerer: Flame,
  srd_warlock: MoonStar,
  srd_wizard: WandSparkles,
}

type Props = {
  classId?: string | null
  size?: number
  className?: string
}

export default function ClassIcon({ classId, size = 20, className }: Props) {
  const stableKey = classId ? characterClassByValue(classId)?.key : undefined
  const Icon = stableKey ? CLASS_ICONS[stableKey] : undefined
  const IconComponent = Icon ?? CircleHelp

  return <IconComponent
    aria-hidden="true"
    className={className}
    focusable="false"
    size={size}
    strokeWidth={1.8}
  />
}
