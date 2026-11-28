import { useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react'
import { Backpack, Coins, FlaskConical, Gem, Package, Pencil, Plus, Search, Shield, Sparkles, Swords, Trash2, Wrench } from 'lucide-react'
import {
  canPlaceInContainer,
  canAttuneInventoryItem,
  createCatalogInventoryItem,
  isEquippableInventoryItem,
  createInventoryItem,
  adjustMagicCharges,
  EQUIPMENT_DISPLAY_CATALOG,
  INVENTORY_CATALOG,
  MAGIC_ITEM_CATALOG,
  formatGoldFromCp,
  formatWeightLb,
  goldToCopper,
  getAttunedItemCount,
  getCarriedWeightLb,
  getCarryingCapacityLb,
  getBaseEquipmentWeightLb,
  getEncumbranceStatus,
  getEffectiveItemLocation,
  getItemTotalWeightLb,
  getTotalCoinValueCp,
  getUnknownCarriedWeightCount,
  getEquipmentForDisplay,
  duplicateInventoryItem,
  isInventoryContainer,
  toggleInventoryItemInList,
  INVENTORY_CATEGORIES,
  type InventoryItem,
  type InventoryLocation,
  type InventorySheet,
  SIZE_CATEGORIES,
  removeInventoryItem,
  upsertInventoryItem,
} from '../lib/inventory'
import { getMagicItemById, getMagicItemForDisplay, MAGIC_ITEM_CATALOG_ISSUES, MAGIC_ITEM_CATALOG_LICENSE, MAGIC_ITEM_CATALOG_VALID_ITEMS, searchMagicItems } from '../lib/magicItemCatalog'
import { getEquipmentStats, type EquipmentStats } from '../lib/equipmentStats'

type Props = {
  inventory: InventorySheet
  onChange: Dispatch<SetStateAction<InventorySheet>>
  strength: number
  readOnly?: boolean
}

type ItemDraft = {
  id?: string
  catalogId?: string | null
  baseEquipmentId: string
  name: string
  category: string
  customCategory: string
  quantity: string
  weightLb: string
  valueGp: string
  location: InventoryLocation
  equipped: boolean
  containerId: string
  description: string
  notes: string
  properties: string
  source: string
  magical: boolean
  rarity: string
  requiresAttunement: boolean
  attuned: boolean
  chargesCurrent: string
  chargesMax: string
  chargesRecovery: string
  attunementRequirements: string
  referenceUrl: string
}

const emptyDraft: ItemDraft = {
  name: '', category: 'Adventuring Gear', customCategory: '', quantity: '1', weightLb: '', valueGp: '',
  location: 'carried', equipped: false, containerId: '', baseEquipmentId: '', description: '', notes: '', properties: '', source: '', magical: false,
  rarity: 'common', requiresAttunement: false, attuned: false, chargesCurrent: '', chargesMax: '', chargesRecovery: '', attunementRequirements: '', referenceUrl: '',
}

const LOCATION_LABELS: Record<InventoryLocation, string> = { carried: 'Carregado', stored: 'Armazenado', elsewhere: 'Em outro local' }
const RARITY_LABELS: Record<string, string> = { common: 'Comum', uncommon: 'Incomum', rare: 'Raro', 'very-rare': 'Muito raro', legendary: 'Lendário', artifact: 'Artefato' }
const CATEGORY_LABELS: Record<string, string> = { 'wondrous-item': 'Item maravilhoso', ring: 'Anel', rod: 'Bastão', wand: 'Varinha', staff: 'Cajado', potion: 'Poção', weapon: 'Arma', armor: 'Armadura', shield: 'Escudo', Weapons: 'Armas', Armor: 'Armaduras', Shields: 'Escudos', Consumables: 'Consumíveis', 'Magic Items': 'Itens mágicos' }

function categoryLabel(category: string): string {
  return CATEGORY_LABELS[category] ?? category
}
const COINS = [
  { key: 'cp', short: 'PC', name: 'Cobre' },
  { key: 'sp', short: 'PP', name: 'Prata' },
  { key: 'ep', short: 'PE', name: 'Electro' },
  { key: 'gp', short: 'PO', name: 'Ouro' },
  { key: 'pp', short: 'PL', name: 'Platina' },
] as const

function summarizeEquipmentStats(stats: EquipmentStats): string[] {
  if (stats.kind === 'weapon') {
    const details = [stats.weaponCategory === 'simple' ? 'Arma simples' : 'Arma marcial', stats.attackType === 'melee' ? 'Corpo a corpo' : 'À distância']
    if (stats.damageDice && stats.damageType) details.push(`${stats.damageDice} ${stats.damageType}`)
    if (stats.reachFt) details.push(`Alcance ${stats.reachFt} ft`)
    if (stats.normalRangeFt && stats.longRangeFt) details.push(`Distância ${stats.normalRangeFt}/${stats.longRangeFt} ft`)
    if (stats.versatileDamageDice) details.push(`Versátil (${stats.versatileDamageDice})`)
    if (stats.properties.length) details.push(stats.properties.join(', '))
    return details
  }
  if (stats.kind === 'armor') {
    const dexterity = stats.dexterityBonus === 'full' ? '+ Des' : stats.dexterityBonus === 'max2' ? '+ Des (máx. 2)' : 'sem Des'
    return [`CA ${stats.armorClass} ${dexterity}`, `Armadura ${stats.armorCategory}`, ...(stats.strengthRequirement ? [`Força ${stats.strengthRequirement}`] : []), ...(stats.stealthDisadvantage ? ['Desvantagem em Furtividade'] : [])]
  }
  return [`Bônus de CA +${stats.armorClassBonus}`]
}


function numberText(value: number): string {
  return Number.isFinite(value) ? String(value) : '0'
}

function draftFromItem(item: InventoryItem): ItemDraft {
  return {
    ...emptyDraft,
    id: item.id,
    catalogId: item.catalogId,
    baseEquipmentId: item.baseEquipmentId ?? '',
    name: item.name,
    category: INVENTORY_CATEGORIES.includes(item.category as typeof INVENTORY_CATEGORIES[number]) ? item.category : 'Other',
    customCategory: INVENTORY_CATEGORIES.includes(item.category as typeof INVENTORY_CATEGORIES[number]) ? '' : item.category,
    quantity: numberText(item.quantity),
    weightLb: item.weightLb === null ? '' : numberText(item.weightLb),
    valueGp: item.valueCp === null || item.valueCp === undefined ? '' : (item.valueCp / 100).toFixed(2).replace(/\.00$/, ''),
    location: item.location,
    equipped: item.equipped,
    containerId: item.containerId ?? '',
    description: item.description ?? '',
    notes: item.notes ?? '',
    properties: item.properties ?? '',
    source: item.source ?? '',
    magical: Boolean(item.magical),
    rarity: item.magical?.rarity ?? 'common',
    requiresAttunement: item.magical?.requiresAttunement ?? false,
    attuned: item.magical?.attuned ?? false,
    chargesCurrent: item.magical?.chargesCurrent === null || item.magical?.chargesCurrent === undefined ? '' : String(item.magical.chargesCurrent),
    chargesMax: item.magical?.chargesMax === null || item.magical?.chargesMax === undefined ? '' : String(item.magical.chargesMax),
    chargesRecovery: item.magical?.chargesRecovery ?? '',
    attunementRequirements: item.magical?.attunementRequirements ?? '',
    referenceUrl: item.magical?.referenceUrl ?? '',
  }
}

export default function InventorySection({ inventory, onChange, strength, readOnly = false }: Props) {
  const [coinInputs, setCoinInputs] = useState<Record<string, string>>(() => Object.fromEntries(COINS.map(coin => [coin.key, String(inventory.coins[coin.key])])))
  const [draft, setDraft] = useState<ItemDraft>(emptyDraft)
  const [modalOpen, setModalOpen] = useState(false)
  const [inventoryTab, setInventoryTab] = useState<'all' | 'equipment' | 'magic' | 'custom'>('all')
  const [catalogSearch, setCatalogSearch] = useState('')
  const [catalogCategory, setCatalogCategory] = useState('all')
  const [catalogRarity, setCatalogRarity] = useState('all')
  const [catalogAttunement, setCatalogAttunement] = useState('all')
  const [itemSearch, setItemSearch] = useState('')
  const [itemCategory, setItemCategory] = useState('all')
  const [itemStatus, setItemStatus] = useState('all')
  const [itemType, setItemType] = useState<'all' | 'consumables' | 'magical'>('all')
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null)
  const [chargeSpendAmounts, setChargeSpendAmounts] = useState<Record<string, string>>({})
  const [sortBy, setSortBy] = useState<'name' | 'category'>('name')
  const [formError, setFormError] = useState('')
  const [inventoryNotice, setInventoryNotice] = useState('')
  const lastCatalogSelection = useRef<{ id: string; at: number } | null>(null)

  const capacity = getCarryingCapacityLb(strength, inventory.sizeCategory, inventory.powerfulBuild, inventory.carryingCapacityAdjustmentLb)
  const carriedWeight = getCarriedWeightLb(inventory.items, inventory.coins)
  const loadPercent = capacity > 0 ? carriedWeight / capacity * 100 : 0
  const encumbrance = getEncumbranceStatus(carriedWeight, strength, inventory)
  const attunedCount = getAttunedItemCount(inventory.items)
  const unknownWeightCount = getUnknownCarriedWeightCount(inventory.items)

  const magicIds = useMemo(() => new Set(MAGIC_ITEM_CATALOG.map(item => item.id)), [])
  const matchingMagicIds = useMemo(() => new Set(searchMagicItems(catalogSearch, {
    ...(catalogCategory !== 'all' ? { category: catalogCategory } : {}),
    ...(catalogRarity !== 'all' ? { rarity: catalogRarity } : {}),
    ...(catalogAttunement !== 'all' ? { requiresAttunement: catalogAttunement === 'yes' } : {}),
  }).map(item => item.id)), [catalogAttunement, catalogCategory, catalogRarity, catalogSearch])
  const visibleCatalog = useMemo(() => INVENTORY_CATALOG.filter(item => {
    const isMagic = magicIds.has(item.id)
    if (inventoryTab === 'equipment' && isMagic || inventoryTab === 'magic' && !isMagic || inventoryTab === 'custom') return false
    if (isMagic && !matchingMagicIds.has(item.id)) return false
    if (!isMagic && (catalogRarity !== 'all' || catalogAttunement !== 'all')) return false
    if (!isMagic && !item.name.toLocaleLowerCase().includes(catalogSearch.trim().toLocaleLowerCase())) return false
    if (!isMagic && catalogCategory !== 'all' && item.category !== catalogCategory) return false
    return true
  }).sort((a, b) => Number(magicIds.has(b.id)) - Number(magicIds.has(a.id)) || a.name.localeCompare(b.name)), [catalogAttunement, catalogCategory, catalogRarity, catalogSearch, inventoryTab, magicIds, matchingMagicIds])

  const visibleItems = useMemo(() => inventory.items.filter(item => {
    if (itemSearch && !item.name.toLocaleLowerCase().includes(itemSearch.trim().toLocaleLowerCase())) return false
    if (itemCategory !== 'all' && item.category !== itemCategory) return false
    if (itemStatus === 'equipped' && !item.equipped) return false
    const location = getEffectiveItemLocation(item, inventory.items)
    if (itemStatus !== 'all' && itemStatus !== 'equipped' && itemStatus !== 'magical' && location !== itemStatus) return false
    if (itemStatus === 'magical' && !item.magical) return false
    const magicDefinition = item.catalogId ? getMagicItemForDisplay(item.catalogId) : undefined
    const isConsumable = item.category === 'Consumables' || item.category === 'potion' || magicDefinition?.properties.consumable === true || magicDefinition?.properties.consumableParts === true
    if (itemType === 'consumables' && !isConsumable) return false
    if (itemType === 'magical' && !item.magical) return false
    return true
  }).sort((a, b) => sortBy === 'category' ? a.category.localeCompare(b.category) || a.name.localeCompare(b.name) : a.name.localeCompare(b.name)), [inventory.items, itemCategory, itemSearch, itemStatus, itemType, sortBy])

  function catalogItem(catalogId: string) {
    return INVENTORY_CATALOG.find(entry => entry.id === catalogId)
  }

  function baseEquipmentOptions(catalogId: string) {
    const definition = getMagicItemById(catalogId)
    if (!definition?.properties.baseItemRequired) return []
    if (definition.category === 'weapon') return EQUIPMENT_DISPLAY_CATALOG.filter(item => item.category === 'Weapons')
    if (definition.category === 'armor') return EQUIPMENT_DISPLAY_CATALOG.filter(item => item.category === 'Armor')
    if (definition.category === 'shield') return EQUIPMENT_DISPLAY_CATALOG.filter(item => item.category === 'Shields')
    return []
  }

  function patchInventory(patch: Partial<InventorySheet>) {
    onChange(current => ({ ...current, ...patch }))
  }

  function selectCatalogTab(tab: 'all' | 'equipment' | 'magic' | 'custom') {
    if (draft.catalogId && !draft.id) setDraft(emptyDraft)
    setInventoryTab(tab)
    setCatalogCategory('all')
    if (tab === 'equipment') {
      setCatalogRarity('all')
      setCatalogAttunement('all')
    }
  }

  function updateCoin(key: keyof InventorySheet['coins'], value: number) {
    const next = Number.isSafeInteger(value) && value >= 0 ? value : 0
    setCoinInputs(current => ({ ...current, [key]: String(next) }))
    onChange(current => ({ ...current, coins: { ...current.coins, [key]: next } }))
  }

  function changeCoinInput(key: keyof InventorySheet['coins'], value: string) {
    if (!/^\d*$/.test(value)) return
    setCoinInputs(current => ({ ...current, [key]: value }))
    if (!value) return
    const parsed = Number(value)
    if (Number.isSafeInteger(parsed)) onChange(current => ({ ...current, coins: { ...current.coins, [key]: parsed } }))
  }

  function commitCoinInput(key: keyof InventorySheet['coins']) {
    const raw = coinInputs[key] ?? ''
    if (!raw || !Number.isSafeInteger(Number(raw))) setCoinInputs(current => ({ ...current, [key]: String(inventory.coins[key]) }))
    else updateCoin(key, Number(raw))
  }

  function openForCatalog(catalogId: string) {
    const item = catalogItem(catalogId)
    if (!item) return
    const definition = getMagicItemById(catalogId)
    const now = Date.now()
    if (lastCatalogSelection.current?.id === catalogId && now - lastCatalogSelection.current.at < 500) return
    lastCatalogSelection.current = { id: catalogId, at: now }
    if (!definition?.properties.baseItemRequired) {
      const instance = createCatalogInventoryItem(item)
      onChange(current => ({ ...current, items: upsertInventoryItem(current.items, instance) }))
      setInventoryNotice(`${item.name} foi adicionado ao inventário.`)
      setModalOpen(false)
      return
    }
    const knownCategory = INVENTORY_CATEGORIES.includes(item.category as typeof INVENTORY_CATEGORIES[number])
    setDraft({ ...emptyDraft, catalogId: item.id, name: item.name, category: knownCategory ? item.category : 'Other', customCategory: knownCategory ? '' : item.category, weightLb: item.weightLb === null ? '' : String(item.weightLb), valueGp: item.valueCp === undefined ? '' : (item.valueCp / 100).toFixed(2).replace(/\.00$/, ''), description: item.description ?? '', properties: item.properties ?? '', source: item.source, magical: Boolean(item.magical), rarity: item.magical?.rarity ?? 'common', requiresAttunement: item.magical?.requiresAttunement ?? false, attuned: false, chargesCurrent: item.magical?.chargesCurrent == null ? '' : String(item.magical.chargesCurrent), chargesMax: item.magical?.chargesMax == null ? '' : String(item.magical.chargesMax), chargesRecovery: definition?.charges?.recovery ?? '', attunementRequirements: definition?.attunementRequirements ?? '', referenceUrl: definition?.referenceUrl ?? '' })
    setFormError('')
    setModalOpen(true)
  }

  function openForEdit(item: InventoryItem) {
    setInventoryTab('custom')
    setDraft(draftFromItem(item))
    setFormError('')
    setModalOpen(true)
  }

  function saveItem() {
    const quantity = Number(draft.quantity)
    const baseWeightLb = getBaseEquipmentWeightLb(draft.baseEquipmentId)
    const weightLb = baseWeightLb ?? (draft.weightLb.trim() === '' ? null : Number(draft.weightLb))
    const valueCp = goldToCopper(draft.valueGp)
    if (!draft.name.trim()) return setFormError('Informe o nome do item.')
    if (draft.catalogId && getMagicItemById(draft.catalogId)?.properties.baseItemRequired && !draft.baseEquipmentId) return setFormError('Selecione o equipamento base para concluir este item mágico.')
    if (!Number.isSafeInteger(quantity) || quantity < 0) return setFormError('A quantidade deve ser um inteiro igual ou maior que zero.')
    if (weightLb !== null && (!Number.isFinite(weightLb) || weightLb < 0)) return setFormError('O peso unitário deve ser um número igual ou maior que zero.')
    if (Number.isNaN(valueCp) || (valueCp !== null && !Number.isSafeInteger(valueCp))) return setFormError('O valor deve ser informado em PO, com até duas casas decimais.')
    const chargesCurrent = draft.chargesCurrent === '' ? null : Number(draft.chargesCurrent)
    const chargesMax = draft.chargesMax === '' ? null : Number(draft.chargesMax)
    if (chargesCurrent !== null && (!Number.isSafeInteger(chargesCurrent) || chargesCurrent < 0)) return setFormError('As cargas atuais devem ser um inteiro igual ou maior que zero.')
    if (chargesMax !== null && (!Number.isSafeInteger(chargesMax) || chargesMax < 0)) return setFormError('As cargas máximas devem ser um inteiro igual ou maior que zero.')
    if (chargesCurrent !== null && chargesMax !== null && chargesCurrent > chargesMax) return setFormError('As cargas atuais não podem exceder as cargas máximas.')
    const category = draft.category === 'Other' && draft.customCategory.trim() ? draft.customCategory.trim() : draft.category
    if (!category) return setFormError('Selecione ou informe uma categoria.')
    const containerId = draft.containerId || null
    if (!canPlaceInContainer(inventory.items, draft.id ?? '', containerId)) return setFormError('Esse recipiente criaria uma relação circular ou não é válido.')
    const location = draft.equipped ? 'carried' : draft.location
    const original = draft.id ? inventory.items.find(existing => existing.id === draft.id) : undefined
    const addsAttunement = draft.magical && draft.requiresAttunement && draft.attuned && (!original?.magical?.attuned || quantity > original.quantity)
    if (addsAttunement && !canAttuneInventoryItem(inventory.items, draft.id ?? null, quantity, inventory.attunementLimit)) return setFormError(`Limite de sintonização excedido (${inventory.attunementLimit}). O item não foi sintonizado.`)
    const item = createInventoryItem({
      ...(draft.catalogId ? { catalogId: draft.catalogId } : {}),
      baseEquipmentId: draft.baseEquipmentId || null,
      name: draft.name.trim(), category, quantity, weightLb,
      valueCp,
      equipped: draft.equipped && location === 'carried',
      location,
      containerId,
      description: draft.description.trim(),
      properties: draft.properties.trim(),
      source: draft.source.trim(),
      notes: draft.notes.trim(),
      ...(draft.magical ? { magical: {
        rarity: draft.rarity,
        requiresAttunement: draft.requiresAttunement,
        attuned: draft.requiresAttunement && draft.attuned,
        chargesCurrent,
        chargesMax,
        chargesRecovery: draft.chargesRecovery.trim() || null,
        attunementRequirements: draft.attunementRequirements.trim() || null,
        referenceUrl: draft.referenceUrl.trim() || null,
      } } : {}),
    }, draft.id)
    const savedItem = original ? { ...original, ...item, magical: draft.magical ? item.magical : undefined } : item
    onChange(current => ({ ...current, items: upsertInventoryItem(current.items, savedItem) }))
    setModalOpen(false)
    setDraft(emptyDraft)
    setFormError('')
  }

  function updateItem(id: string, update: (item: InventoryItem) => InventoryItem) {
    onChange(current => ({ ...current, items: current.items.map(item => item.id === id ? update(item) : item) }))
  }

  function toggleEquipped(itemId: string) {
    onChange(current => ({ ...current, items: toggleInventoryItemInList(current.items, itemId) }))
  }

  function toggleAttunement(item: InventoryItem, attuned: boolean) {
    if (attuned && !canAttuneInventoryItem(inventory.items, item.id, item.quantity, inventory.attunementLimit)) {
      setInventoryNotice(`Limite de sintonização atingido (${inventory.attunementLimit}). O item não foi sintonizado.`)
      return
    }
    setInventoryNotice('')
    const definition = item.catalogId ? getMagicItemById(item.catalogId) : undefined
    updateItem(item.id, current => ({
      ...current,
      magical: {
        ...current.magical,
        ...(current.magical?.rarity || definition?.rarity ? { rarity: current.magical?.rarity ?? definition?.rarity } : {}),
        requiresAttunement: true,
        attuned,
      },
    }))
  }

  function removeItem(item: InventoryItem) {
    if (!window.confirm(`Remover “${item.name}” do inventário?`)) return
    const result = removeInventoryItem(inventory.items, item.id)
    onChange(current => ({ ...current, items: removeInventoryItem(current.items, item.id).items }))
    setInventoryNotice(result.detachedCount ? `${result.detachedCount} item(ns) foram mantidos no inventário e desvinculados do recipiente removido.` : '')
  }

  function duplicateItem(item: InventoryItem) {
    const copy = duplicateInventoryItem(item)
    onChange(current => ({ ...current, items: [...current.items, copy] }))
    setExpandedItemId(copy.id)
    setInventoryNotice(`${item.name} foi duplicado como uma nova instância não sintonizada.`)
  }

  function categoryIcon(category: string) {
    const Icon = category === 'Weapons' || category === 'weapon' ? Swords : category === 'Armor' || category === 'armor' || category === 'Shields' || category === 'shield' ? Shield : category === 'Consumables' || category === 'potion' ? FlaskConical : category === 'Tools' ? Wrench : category === 'Magic Items' || category === 'wondrous-item' || category === 'ring' || category === 'rod' || category === 'wand' || category === 'staff' || category === 'Treasure' ? Gem : Package
    return <Icon size={18} aria-hidden="true" />
  }

  const coinTotal = inventory.coins.cp + inventory.coins.sp + inventory.coins.ep + inventory.coins.gp + inventory.coins.pp
  const statusLabel = encumbrance === 'encumbered' ? 'Sobrecarregado' : encumbrance === 'heavilyEncumbered' ? 'Muito sobrecarregado' : encumbrance === 'overCapacity' ? 'Capacidade excedida' : 'Carga normal'

  return (
    <fieldset className="sheet-section inventory-section">
      <legend>Inventário</legend>
      <div className="inventory-overview">
        <section className="inventory-card inventory-coins">
          <h3><Coins size={16} /> Moedas</h3>
          <div className="coin-grid">
            {COINS.map(coin => <label key={coin.key} title={coin.name}><span>{coin.short}</span>
              <input aria-label={`${coin.name} (${coin.short})`} type="text" inputMode="numeric" pattern="[0-9]*" value={coinInputs[coin.key] ?? String(inventory.coins[coin.key])} onChange={event => changeCoinInput(coin.key, event.target.value)} onBlur={() => commitCoinInput(coin.key)} disabled={readOnly} />
            </label>)}
          </div>
          <p className="inventory-subtotal">Equivalente total: <strong>{formatGoldFromCp(getTotalCoinValueCp(inventory.coins))}</strong> · {formatWeightLb(coinTotal / 50)}</p>
        </section>

        <section className="inventory-card inventory-capacity">
          <h3><Backpack size={16} /> Capacidade de carga</h3>
          <div className="load-summary"><strong>{unknownWeightCount > 0 ? '≥ ' : ''}{formatWeightLb(carriedWeight)}</strong><span>/ {formatWeightLb(capacity)}</span></div>
          <div className="load-track" role="progressbar" aria-label={unknownWeightCount > 0 ? 'Parcela conhecida da capacidade de carga utilizada' : 'Capacidade de carga utilizada'} aria-valuemin={0} aria-valuemax={capacity || 1} aria-valuenow={Math.min(carriedWeight, capacity)}>
            <span className={carriedWeight > capacity ? 'is-overloaded' : ''} style={{ width: `${Math.min(100, Math.max(0, loadPercent))}%` }} />
          </div>
          <p className="inventory-subtotal">Força {strength} · {loadPercent.toFixed(1).replace('.', ',')}% · {unknownWeightCount ? 'peso parcial' : statusLabel}</p>
          {unknownWeightCount > 0 && <p className="inventory-unknown-weight" role="status">{unknownWeightCount} item(ns) carregado(s) sem peso informado; o total é parcial.</p>}
          {carriedWeight > capacity && <p className="notice inventory-alert" role="alert">Capacidade de carga excedida.</p>}
          {inventory.useVariantEncumbrance && encumbrance !== 'normal' && encumbrance !== 'overCapacity' && <p className="muted inventory-variant-note">A regra variante prevê redução de deslocamento e penalidades em testes físicos conforme o grau de sobrecarga.</p>}
        </section>
      </div>

      {!readOnly && <details className="inventory-rules">
        <summary>Configurações de carga</summary>
        <div className="inventory-settings-grid">
          <label>Tamanho
            <select value={inventory.sizeCategory} onChange={event => patchInventory({ sizeCategory: event.target.value as InventorySheet['sizeCategory'] })}>
              {SIZE_CATEGORIES.map(size => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <label className="inventory-checkbox"><input type="checkbox" checked={inventory.powerfulBuild} onChange={event => patchInventory({ powerfulBuild: event.target.checked })} /> Powerful Build (registrado manualmente)</label>
          <label>Ajuste manual de capacidade (lb)<input type="number" step="0.5" value={inventory.carryingCapacityAdjustmentLb} onChange={event => patchInventory({ carryingCapacityAdjustmentLb: Number(event.target.value) || 0 })} /></label>
          <label className="inventory-checkbox"><input type="checkbox" checked={inventory.useVariantEncumbrance} onChange={event => patchInventory({ useVariantEncumbrance: event.target.checked })} /> Usar regra variante de sobrecarga</label>
        </div>
      </details>}

      <div className="inventory-items-heading">
        <div><h3><Package size={16} /> Seus itens</h3><span>{inventory.items.length} {inventory.items.length === 1 ? 'item' : 'itens'}</span></div>
        {!readOnly && <button type="button" className="secondary inventory-add-button" onClick={() => { selectCatalogTab('all'); setDraft(emptyDraft); setModalOpen(true); setFormError('') }}><Plus size={15} /> Adicionar item</button>}
      </div>
      <p className={attunedCount > inventory.attunementLimit ? 'inventory-attunement-line is-over' : 'inventory-attunement-line'}>Sintonização: {attunedCount} / {inventory.attunementLimit}{attunedCount > inventory.attunementLimit ? ' · acima do limite configurado' : ''}</p>
      {!readOnly && inventoryNotice && <p className="muted inventory-notice" role="status">{inventoryNotice}</p>}
      {inventory.items.length === 0 ? <div className="inventory-empty"><Package size={20} /><p>Nenhum item no inventário ainda.</p>{!readOnly && <button type="button" className="secondary" onClick={() => { selectCatalogTab('all'); setDraft(emptyDraft); setModalOpen(true) }}>Adicionar primeiro item</button>}</div> : <>
        <div className="inventory-filter-chips" role="group" aria-label="Filtrar tipo de item">
          {[['all', 'Todos'], ['equipped', 'Equipados'], ['consumables', 'Consumíveis'], ['magical', 'Mágicos']].map(([value, label]) => <button type="button" key={value} className={(value === 'all' ? itemType === 'all' && itemStatus === 'all' : value === 'equipped' ? itemStatus === 'equipped' : itemType === value) ? 'active' : ''} onClick={() => { if (value === 'equipped') { setItemStatus(itemStatus === 'equipped' ? 'all' : 'equipped'); setItemType('all') } else { setItemType(value as typeof itemType); setItemStatus('all') } }}>{label}</button>)}
        </div>
        <div className="inventory-filters">
          <label className="inventory-search"><Search size={15} /><input aria-label="Buscar item do inventário" value={itemSearch} onChange={event => setItemSearch(event.target.value)} placeholder="Buscar item" /></label>
          <select aria-label="Filtrar categoria" value={itemCategory} onChange={event => setItemCategory(event.target.value)}><option value="all">Todas as categorias</option>{[...new Set(inventory.items.map(item => item.category))].sort().map(category => <option key={category}>{category}</option>)}</select>
          <select aria-label="Filtrar localização" value={itemStatus === 'equipped' || itemStatus === 'magical' ? 'all' : itemStatus} onChange={event => setItemStatus(event.target.value)}><option value="all">Todas as localizações</option><option value="carried">Carregados</option><option value="stored">Armazenados</option><option value="elsewhere">Em outro local</option></select>
          <select aria-label="Ordenar inventário" value={sortBy} onChange={event => setSortBy(event.target.value as typeof sortBy)}><option value="name">Nome</option><option value="category">Categoria</option></select>
        </div>
      </>}
      {inventory.items.length > 0 && visibleItems.length === 0 ? <p className="muted inventory-empty">Nenhum item corresponde aos filtros.</p> : inventory.items.length > 0 && (
        <ul className="inventory-owned-grid">
          {visibleItems.map(item => {
            const containers = inventory.items.filter(candidate => candidate.id !== item.id && isInventoryContainer(candidate) && canPlaceInContainer(inventory.items, item.id, candidate.id))
            const expanded = expandedItemId === item.id
            const magicDefinition = item.catalogId ? getMagicItemForDisplay(item.catalogId) : undefined
            const chargesCurrent = item.magical?.chargesCurrent ?? null
            const chargesMax = item.magical?.chargesMax ?? magicDefinition?.charges?.max ?? null
            const chargeRecovery = item.magical?.chargesRecovery ?? magicDefinition?.charges?.recovery
            const attunementRequirements = item.magical?.attunementRequirements ?? magicDefinition?.attunementRequirements
            const referenceUrl = item.magical?.referenceUrl ?? magicDefinition?.referenceUrl
            const chargeSpendAmount = Math.max(1, Math.floor(Number(chargeSpendAmounts[item.id] ?? 1) || 1))
            const baseEquipment = item.baseEquipmentId ? getEquipmentForDisplay(item.baseEquipmentId) : undefined
            const stats = getEquipmentStats(item.baseEquipmentId ?? item.catalogId)
            const magicRarity = item.magical?.rarity ?? magicDefinition?.rarity
            const requiresAttunement = item.magical?.requiresAttunement ?? magicDefinition?.requiresAttunement ?? false
            const attuned = item.magical?.attuned === true
            const isMagicItem = Boolean(item.magical || magicDefinition)
            const itemDescription = item.description || magicDefinition?.summary
            const totalWeight = getItemTotalWeightLb(item)
            const statsSummary = stats ? summarizeEquipmentStats(stats) : []
            return <li className="inventory-owned-card" key={item.id}>
              <div className="inventory-owned-card-heading">
                <span className="inventory-category-icon">{categoryIcon(item.category)}</span>
                <div className="inventory-owned-title"><strong>{item.name}</strong><small>{categoryLabel(item.category)} · ×{item.quantity}{baseEquipment ? ` · Base: ${baseEquipment.name}` : ''}</small></div>
                <span className="inventory-state-badge">{item.equipped ? 'Equipado' : LOCATION_LABELS[getEffectiveItemLocation(item, inventory.items)]}</span>
              </div>
              {isMagicItem && <div className="inventory-owned-magic"><Sparkles size={14} /><span>{magicRarity ? RARITY_LABELS[magicRarity] ?? magicRarity : 'Item mágico'}</span>{requiresAttunement && <span>{attuned ? 'Sintonizado' : 'Requer sintonização'}</span>}</div>}
              {statsSummary.length > 0 && <div className="inventory-owned-stats">{statsSummary.map((detail, index) => <span key={index}>{detail}</span>)}</div>}
              {(chargesCurrent !== null || chargesMax !== null) && <p className="inventory-owned-charges">Cargas: {chargesCurrent ?? '—'} / {chargesMax ?? '—'}</p>}
              {itemDescription && <p className="inventory-owned-summary">{itemDescription}</p>}
              <div className="inventory-owned-meta"><span>{totalWeight === null ? 'Peso não informado' : `Peso total ${formatWeightLb(totalWeight)}`}</span>{item.valueCp != null && <span>{formatGoldFromCp(item.valueCp)}</span>}</div>
              <div className="inventory-owned-actions">
                {!readOnly && <>
                {requiresAttunement && <label className={`inventory-attunement-toggle${attuned ? ' is-attuned' : ''}`}>
                  <input type="checkbox" checked={attuned} aria-label={`${attuned ? 'Remover sintonização de' : 'Sintonizar'} ${item.name}`} onChange={event => toggleAttunement(item, event.target.checked)} />
                  <span>{attuned ? 'Sintonizado' : 'Sintonizar'}</span>
                </label>}
                {isEquippableInventoryItem(item) && <button type="button" className="inventory-action inventory-equip-toggle" aria-pressed={item.equipped} onClick={() => toggleEquipped(item.id)}>{item.equipped ? 'Desequipar' : 'Equipar'}</button>}
                </>}
                <button type="button" className="inventory-action" aria-expanded={expanded} aria-controls={`inventory-extra-${item.id}`} onClick={() => setExpandedItemId(expanded ? null : item.id)}>{expanded ? 'Ocultar' : 'Mais'}</button>
              </div>
              {expanded && <fieldset disabled={readOnly} className="inventory-item-details" id={`inventory-extra-${item.id}`}>
                <div className="inventory-detail-grid">
                  <span><small>Quantidade</small><strong>{item.quantity}</strong></span>
                  <span><small>Peso total</small><strong>{totalWeight === null ? 'Não informado' : formatWeightLb(totalWeight)}</strong></span>
                  <label>Localização<select value={getEffectiveItemLocation(item, inventory.items)} disabled={Boolean(item.containerId)} onChange={event => { const location = event.target.value as InventoryLocation; updateItem(item.id, current => ({ ...current, location, ...(location === 'carried' ? {} : { equipped: false }) })) }}>{Object.entries(LOCATION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                  {isEquippableInventoryItem(item) && <label className="inventory-checkbox"><input type="checkbox" checked={item.equipped} onChange={event => updateItem(item.id, current => ({ ...current, equipped: event.target.checked, ...(event.target.checked ? { location: 'carried' as const, containerId: null } : {}) }))} /> Equipado</label>}
                </div>
                {isMagicItem && <div className="inventory-magic-details">
                  <p><Sparkles size={14} /> {magicRarity ? RARITY_LABELS[magicRarity] ?? magicRarity : 'Raridade não informada'}{requiresAttunement ? ` · ${attuned ? 'Sintonizado' : 'Requer sintonização'}` : ' · Não requer sintonização'}</p>
                  {attunementRequirements && <p>Requisito: {attunementRequirements}</p>}
                  {(chargesMax !== null || chargesCurrent !== null) && <div className="inventory-charge-controls"><strong>Cargas: {chargesCurrent ?? '—'} / {chargesMax ?? '—'}</strong><label>Gastar<input aria-label={`Quantidade de cargas a gastar em ${item.name}`} type="number" min={1} max={Math.max(1, chargesCurrent ?? 0)} step={1} value={chargeSpendAmounts[item.id] ?? '1'} onChange={event => setChargeSpendAmounts(current => ({ ...current, [item.id]: event.target.value }))} /></label><button type="button" className="inventory-action" disabled={chargesCurrent === null || chargesCurrent < chargeSpendAmount} onClick={() => { updateItem(item.id, current => adjustMagicCharges(current, -chargeSpendAmount)); setChargeSpendAmounts(current => ({ ...current, [item.id]: '1' })) }}>Gastar carga(s)</button><label>Atuais<input aria-label={`Cargas atuais de ${item.name}`} type="number" min={0} max={chargesMax ?? undefined} step={1} value={chargesCurrent ?? ''} onChange={event => { if (event.target.value === '') return; const next = Number(event.target.value); if (!Number.isSafeInteger(next) || next < 0 || chargesMax !== null && next > chargesMax) return; updateItem(item.id, current => ({ ...current, magical: current.magical ? { ...current.magical, chargesCurrent: next } : undefined })) }} /></label><button type="button" className="inventory-action" disabled={chargesMax === null || chargesCurrent === null || chargesCurrent >= chargesMax} onClick={() => updateItem(item.id, current => adjustMagicCharges(current, 1))}>Recuperar 1</button></div>}
                  {chargeRecovery && <p>Recuperação manual: {chargeRecovery}</p>}
                </div>}
                {itemDescription && <p className="inventory-detail-text">{itemDescription}</p>}
                {item.properties && <p className="inventory-detail-text"><strong>Propriedades:</strong> {item.properties}</p>}
                {(item.source || magicDefinition?.source) && <p className="inventory-detail-text"><strong>Fonte:</strong> {item.source || magicDefinition?.source}</p>}
                {referenceUrl && <p className="inventory-detail-text"><strong>Referência:</strong> <a href={referenceUrl} target="_blank" rel="noreferrer">Consultar regras</a></p>}
                {magicDefinition?.properties.extradimensional === true && typeof magicDefinition.properties.fixedExternalWeightLb === 'number' && <p className="inventory-detail-text">O peso externo é fixo em {formatWeightLb(magicDefinition.properties.fixedExternalWeightLb)}; os itens guardados neste recipiente não são somados outra vez.</p>}
                {item.valueCp != null && <p className="inventory-detail-text"><strong>Valor:</strong> {formatGoldFromCp(item.valueCp)}</p>}
                {item.notes && <p className="inventory-detail-text"><strong>Observações:</strong> {item.notes}</p>}
                {containers.length > 0 && <label className="inventory-container-select">Dentro de recipiente<select value={item.containerId ?? ''} onChange={event => { const containerId = event.target.value || null; if (!canPlaceInContainer(inventory.items, item.id, containerId)) return; const container = inventory.items.find(entry => entry.id === containerId); updateItem(item.id, current => ({ ...current, containerId, ...(container?.location === 'carried' ? { location: 'carried' } : {}) })) }}><option value="">Nenhum</option>{containers.map(container => <option key={container.id} value={container.id}>{container.name}</option>)}</select></label>}
                {!readOnly && <div className="inventory-item-actions"><button type="button" className="inventory-action" onClick={() => openForEdit(item)}><Pencil size={14} />Editar item</button><button type="button" className="inventory-action" onClick={() => duplicateItem(item)}><Package size={14} />Duplicar</button><button type="button" className="inventory-action danger" onClick={() => removeItem(item)}><Trash2 size={14} />Remover</button></div>}
              </fieldset>}
            </li>
          })}
        </ul>
      )}

      {!readOnly && modalOpen && <div className="inventory-modal-backdrop" role="presentation" onMouseDown={event => { if (event.target === event.currentTarget) setModalOpen(false) }}>
        <section className="inventory-modal" data-inventory-tab={inventoryTab} role="dialog" aria-modal="true" aria-labelledby="inventory-modal-title" onKeyDown={event => { if (event.key === 'Enter' && event.target instanceof HTMLElement && event.target.matches('input:not([type="checkbox"]):not([type="button"]), select')) event.preventDefault() }}>
          <div className="inventory-modal-heading"><div><h3 id="inventory-modal-title">{draft.id ? 'Editar item' : 'Adicionar item'}</h3><p className="muted">Catálogo local de equipamentos e itens mágicos do SRD 5.1 (regras de 2014).</p></div><button type="button" className="inventory-close" onClick={() => setModalOpen(false)} aria-label="Fechar">×</button></div>
          {!draft.id && <div className="inventory-tabs" role="tablist" aria-label="Origem dos itens"><button type="button" role="tab" aria-selected={inventoryTab === 'all'} className={inventoryTab === 'all' ? 'active' : ''} onClick={() => selectCatalogTab('all')}>Todos</button><button type="button" role="tab" aria-selected={inventoryTab === 'equipment'} className={inventoryTab === 'equipment' ? 'active' : ''} onClick={() => selectCatalogTab('equipment')}>Equipamentos</button><button type="button" role="tab" aria-selected={inventoryTab === 'magic'} className={inventoryTab === 'magic' ? 'active' : ''} onClick={() => selectCatalogTab('magic')}>Itens mágicos</button><button type="button" role="tab" aria-selected={inventoryTab === 'custom'} className={inventoryTab === 'custom' ? 'active' : ''} onClick={() => selectCatalogTab('custom')}>Personalizado</button></div>}
          {inventoryTab !== 'custom' && !draft.id && <div className="inventory-catalog-panel">
            <div className="inventory-catalog-filters"><label className="inventory-search"><Search size={15} /><input aria-label="Buscar item no catálogo" value={catalogSearch} onChange={event => setCatalogSearch(event.target.value)} placeholder="Nome do item" /></label><select aria-label="Filtrar categoria do catálogo" value={catalogCategory} onChange={event => setCatalogCategory(event.target.value)}><option value="all">Todas as categorias</option>{[...new Set(INVENTORY_CATALOG.filter(item => inventoryTab === 'all' || (inventoryTab === 'magic' ? magicIds.has(item.id) : !magicIds.has(item.id))).map(item => item.category))].sort().map(category => <option key={category} value={category}>{categoryLabel(category)}</option>)}</select><select aria-label="Filtrar raridade" value={catalogRarity} onChange={event => setCatalogRarity(event.target.value)}><option value="all">Todas as raridades</option>{Object.entries(RARITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select><select aria-label="Filtrar requisito de sintonização" value={catalogAttunement} onChange={event => setCatalogAttunement(event.target.value)}><option value="all">Com ou sem sintonização</option><option value="yes">Requer sintonização</option><option value="no">Não requer sintonização</option></select></div>
            <ul className="inventory-catalog-grid">{visibleCatalog.map(item => {
              const stats = getEquipmentStats(item.id)
              const isMagic = magicIds.has(item.id)
              return <li className="inventory-catalog-card" key={item.id}>
                <div className="inventory-catalog-card-heading"><span className="inventory-category-icon">{categoryIcon(item.category)}</span><div><strong>{item.name}</strong><small>{categoryLabel(item.category)}</small></div></div>
                {item.magical && <p className="inventory-catalog-magic-meta">{item.magical.rarity ? RARITY_LABELS[item.magical.rarity] ?? item.magical.rarity : 'Item mágico'}{item.magical.requiresAttunement ? ' · Requer sintonização' : ' · Não requer sintonização'}</p>}
                {stats && <div className="inventory-catalog-stat-chips">{summarizeEquipmentStats(stats).map((detail, index) => <span key={index}>{detail}</span>)}</div>}
                {!stats && item.description && <p className="inventory-catalog-summary">{item.description}</p>}
                <p className="inventory-catalog-weight">{item.weightLb === null ? 'Peso não informado' : formatWeightLb(item.weightLb)}{item.valueCp === undefined ? '' : ` · ${formatGoldFromCp(item.valueCp)}`}</p>
                <details className="inventory-catalog-details"><summary>Detalhes</summary>
                  {stats && <div className="inventory-catalog-detail-stats">{summarizeEquipmentStats(stats).map((detail, index) => <span key={index}>{detail}</span>)}</div>}
                  {item.description && <p>{item.description}</p>}
                  {item.properties && <p><strong>Propriedades:</strong> {item.properties}</p>}
                  {item.source && <small>Fonte: {item.source}</small>}
                  {isMagic && <small>Dados do item mágico e regras são informativos; nenhum efeito é aplicado automaticamente.</small>}
                </details>
                <button type="button" className="secondary inventory-catalog-add" onClick={() => openForCatalog(item.id)}>Adicionar</button>
              </li>
            })}</ul>
            {visibleCatalog.length === 0 && <p className="muted">Nenhum item encontrado.</p>}
            {MAGIC_ITEM_CATALOG_ISSUES.length > 0 && <p className="notice" role="status">{MAGIC_ITEM_CATALOG_ISSUES.length} registro(s) inválido(s) foram ignorados; confira a validação do catálogo.</p>}
            <p className="inventory-catalog-note">Catálogo selecionado, não exaustivo. Propriedades são informativas e não aplicam efeitos automaticamente.</p>
            <details className="inventory-catalog-attribution"><summary>Fonte e licença · {MAGIC_ITEM_CATALOG.length} itens exibidos · {MAGIC_ITEM_CATALOG_VALID_ITEMS.length} IDs preservados · catálogo parcial</summary><p>{MAGIC_ITEM_CATALOG_LICENSE.attribution}</p><a href={MAGIC_ITEM_CATALOG_LICENSE.url} target="_blank" rel="noreferrer">Licença {MAGIC_ITEM_CATALOG_LICENSE.name}</a></details>
          </div>}
          {(inventoryTab === 'custom' || draft.id || draft.catalogId) && <div className="inventory-item-form">
            <div className="inventory-form-grid">
              <label className="span-two">Nome<input value={draft.name} onChange={event => setDraft(current => ({ ...current, name: event.target.value }))} required maxLength={120} /></label>
              <label>Categoria<select value={draft.category} onChange={event => setDraft(current => ({ ...current, category: event.target.value }))}>{INVENTORY_CATEGORIES.map(category => <option key={category}>{category}</option>)}</select></label>
              {draft.category === 'Other' && <label>Categoria personalizada<input value={draft.customCategory} onChange={event => setDraft(current => ({ ...current, customCategory: event.target.value }))} placeholder="Ex.: Varinha" /></label>}
              <label>Quantidade<input type="number" min={0} step={1} value={draft.quantity} onChange={event => setDraft(current => ({ ...current, quantity: event.target.value }))} required /></label>
              <label>Peso unitário (lb, se conhecido)<input type="number" min={0} step="0.01" value={draft.weightLb} onChange={event => setDraft(current => ({ ...current, weightLb: event.target.value }))} placeholder="Não informado" /></label>
              {draft.catalogId && baseEquipmentOptions(draft.catalogId).length > 0 && <label className="span-two">Equipamento base<select value={draft.baseEquipmentId} onChange={event => { const baseEquipmentId = event.target.value; const base = getEquipmentForDisplay(baseEquipmentId); setDraft(current => ({ ...current, baseEquipmentId, weightLb: base?.weightLb == null ? '' : String(base.weightLb) })) }}><option value="">Selecionar para informar o peso</option>{baseEquipmentOptions(draft.catalogId).map(base => <option key={base.id} value={base.id}>{base.name} · {base.weightLb === null ? 'Peso não informado' : formatWeightLb(base.weightLb)}</option>)}</select></label>}
              <label>Valor (PO, opcional)<input inputMode="decimal" value={draft.valueGp} onChange={event => setDraft(current => ({ ...current, valueGp: event.target.value }))} placeholder="Ex.: 2,50" /></label>
              <label>Localização<select value={draft.location} onChange={event => setDraft(current => ({ ...current, location: event.target.value as InventoryLocation, equipped: event.target.value === 'carried' ? current.equipped : false }))}>{Object.entries(LOCATION_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
              <label className="inventory-checkbox"><input type="checkbox" checked={draft.equipped} onChange={event => setDraft(current => ({ ...current, equipped: event.target.checked, ...(event.target.checked ? { location: 'carried' as const } : {}) }))} /> Equipado</label>
              <label className="span-two">Descrição<textarea value={draft.description} onChange={event => setDraft(current => ({ ...current, description: event.target.value }))} rows={2} /></label>
              <label className="span-two">Observações<textarea value={draft.notes} onChange={event => setDraft(current => ({ ...current, notes: event.target.value }))} rows={2} /></label>
              <label className="inventory-checkbox span-two"><input type="checkbox" checked={draft.magical} onChange={event => setDraft(current => ({ ...current, magical: event.target.checked }))} /> Item mágico</label>
              {draft.magical && <>
                <label>Raridade<select value={draft.rarity} onChange={event => setDraft(current => ({ ...current, rarity: event.target.value }))}>{Object.entries(RARITY_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
                <label className="inventory-checkbox"><input type="checkbox" checked={draft.requiresAttunement} onChange={event => setDraft(current => ({ ...current, requiresAttunement: event.target.checked, attuned: event.target.checked && current.attuned }))} /> Exige sintonização</label>
                <label>Cargas atuais<input type="number" min={0} step={1} value={draft.chargesCurrent} onChange={event => setDraft(current => ({ ...current, chargesCurrent: event.target.value }))} /></label>
                <label>Cargas máximas<input type="number" min={0} step={1} value={draft.chargesMax} onChange={event => setDraft(current => ({ ...current, chargesMax: event.target.value, ...(current.chargesCurrent === '' && event.target.value !== '' ? { chargesCurrent: event.target.value } : {}) }))} /></label>
                <label className="span-two">Regra de recuperação<input value={draft.chargesRecovery} onChange={event => setDraft(current => ({ ...current, chargesRecovery: event.target.value }))} placeholder="Ex.: 1d6 cargas ao amanhecer" /></label>
                {draft.requiresAttunement && <label className="span-two">Requisito de sintonização<input value={draft.attunementRequirements} onChange={event => setDraft(current => ({ ...current, attunementRequirements: event.target.value }))} placeholder="Ex.: conjurador" /></label>}
              </>}
              {(draft.magical || draft.properties || draft.source) && <>
                <label className="span-two">Propriedades<textarea value={draft.properties} onChange={event => setDraft(current => ({ ...current, properties: event.target.value }))} rows={2} placeholder="Informações do item" /></label>
                <label className="span-two">Fonte<input value={draft.source} onChange={event => setDraft(current => ({ ...current, source: event.target.value }))} placeholder="Ex.: SRD 5.1" /></label>
                {draft.magical && <label className="span-two">Referência<input type="url" value={draft.referenceUrl} onChange={event => setDraft(current => ({ ...current, referenceUrl: event.target.value }))} placeholder="https://" /></label>}
              </>}
            </div>
            {formError && <p className="notice" role="alert">{formError}</p>}
            <div className="inventory-form-actions"><button type="button" className="secondary" onClick={() => { setModalOpen(false); setFormError('') }}>Cancelar</button><button type="button" className="primary" onClick={saveItem}>{draft.id ? 'Salvar item' : draft.catalogId ? 'Confirmar adição' : 'Adicionar à ficha'}</button></div>
          </div>}
        </section>
      </div>}
    </fieldset>
  )
}
