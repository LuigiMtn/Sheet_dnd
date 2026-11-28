import { useCallback, useEffect, useRef, useState } from 'react'
import {
  loadMoreLocalSpells,
  searchLocalSpells,
  spellcasterClassKey,
  SPELLCASTER_CLASSES,
  type CharacterSpell,
  type CatalogSpell,
} from '../lib/spellCatalog'
import SpellCard from './SpellCard'

type Props = {
  spells: CharacterSpell[]
  onChange: (spells: CharacterSpell[]) => void
  hasCharacter: boolean
  characterClass: string
  availableClasses?: Array<{ key: string; name: string }>
}

type SpellLevelFilter = 'all' | `${number}`

export default function SpellSearch({ spells, onChange, hasCharacter, characterClass, availableClasses = [] }: Props) {
  const suggestedClass = spellcasterClassKey(characterClass) ?? ''
  const [classKey, setClassKey] = useState(suggestedClass)
  const effectiveClassKey = availableClasses.some(item => item.key === classKey) || availableClasses.length === 0
    ? classKey
    : suggestedClass
  const [levelFilter, setLevelFilter] = useState<SpellLevelFilter>('all')
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<CatalogSpell[]>([])
  const [next, setNext] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [error, setError] = useState('')
  const [warning, setWarning] = useState('')
  const requestSequence = useRef(0)

  const performSearch = useCallback(async () => {
    if (!effectiveClassKey) return
    const requestId = ++requestSequence.current
    setLoading(true)
    setError('')
    setWarning('')
    setResults([])
    setNext(null)
    setHasSearched(true)
    try {
      const page = await searchLocalSpells({
        classKey: effectiveClassKey,
        ...(levelFilter === 'all' ? {} : { level: Number(levelFilter) }),
        ...(query.trim() ? { name: query.trim() } : {}),
      })
      if (requestId !== requestSequence.current) return
      setResults(page.spells)
      setNext(page.next)
      setWarning(page.rejectedCount ? `${page.rejectedCount} resultado(s) de fonte não permitida ou sem documento foram descartados.` : '')
    } catch (err) {
      if (requestId !== requestSequence.current) return
      setError(err instanceof Error ? err.message : 'Não foi possível pesquisar magias.')
      setResults([])
      setNext(null)
    } finally {
      if (requestId === requestSequence.current) setLoading(false)
    }
  }, [effectiveClassKey, levelFilter, query])

  useEffect(() => {
    if (!effectiveClassKey) return
    const timer = window.setTimeout(() => { void performSearch() }, 300)
    return () => window.clearTimeout(timer)
  }, [effectiveClassKey, levelFilter, query, performSearch])

  async function loadMore() {
    if (!next || loading) return
    const requestId = requestSequence.current
    setLoading(true)
    setError('')
    try {
      const page = await loadMoreLocalSpells(next)
      if (requestId !== requestSequence.current) return
      setResults(current => {
        const merged = new Map(current.map(spell => [spell.id, spell]))
        for (const spell of page.spells) merged.set(spell.id, spell)
        return [...merged.values()]
      })
      setNext(page.next)
      setWarning(page.rejectedCount ? `${page.rejectedCount} resultado(s) de fonte não permitida ou sem documento foram descartados.` : '')
    } catch (err) {
      if (requestId !== requestSequence.current) return
      setError(err instanceof Error ? err.message : 'Não foi possível carregar mais resultados.')
      setNext(null)
    } finally {
      if (requestId === requestSequence.current) setLoading(false)
    }
  }

  function addSpell(spell: CatalogSpell) {
    if (spells.some(item => item.id === spell.id && item.classKey === effectiveClassKey)) return
    const { id, origin, documentKey, key, name, level, school, documentName, damageTypes } = spell
    onChange([...spells, { id, origin, documentKey, key, name, level, school, documentName, damageTypes, classKey: effectiveClassKey }])
  }

  function spellClassName(spell: CharacterSpell): string {
    return availableClasses.find(item => item.key === spell.classKey)?.name ?? (spell.classKey ? spell.classKey : 'Classe não atribuída')
  }

  function clearSearchState() {
    requestSequence.current += 1
    setLoading(false)
    setHasSearched(false)
    setError('')
    setWarning('')
    setResults([])
    setNext(null)
  }

  return (
    <div className="spell-sections">
      <section className="panel">
        <h2>Magias da minha ficha</h2>
        {!hasCharacter && <p className="notice">Você pode montar sua lista agora. Preencha nome, classe e nível e clique em “Salvar ficha” antes de sair; as magias ficam salvas junto com a ficha.</p>}
        {hasCharacter && <p className="muted">As alterações na lista são gravadas ao clicar em “Salvar ficha”.</p>}
        {spells.length === 0 ? <p className="muted">Nenhuma magia selecionada.</p> : (
          <ul className="selected-spells">
            {spells.map(spell => <SpellCard
              key={`${spell.id}:${spell.classKey ?? 'legacy'}`}
              spell={spell}
              classLabel={spellClassName(spell)}
              action={<button type="button" className="secondary" onClick={() => onChange(spells.filter(item => item.id !== spell.id || item.classKey !== spell.classKey))}>Remover</button>}
            />)}
          </ul>
        )}
      </section>

      <section className="panel">
        <h2>Buscar magias</h2>
        <p className="muted">Catálogo local aberto: SRD 2014. A lista atualiza ao mudar qualquer filtro.</p>
        <div className="spell-filters">
          <label>Classe
            <select value={effectiveClassKey} onChange={event => { clearSearchState(); setClassKey(event.target.value) }}>
              <option value="">Selecione uma classe</option>
              {SPELLCASTER_CLASSES.filter(item => availableClasses.length === 0 || availableClasses.some(characterClass => characterClass.key === item.key)).map(item => <option key={item.key} value={item.key}>{item.name}</option>)}
            </select>
          </label>
          <label>Círculo
            <select value={levelFilter} onChange={event => { clearSearchState(); setLevelFilter(event.target.value as SpellLevelFilter) }}>
              <option value="all">Todos</option>
              {Array.from({ length: 10 }, (_, i) => <option key={i} value={String(i)}>{i === 0 ? 'Truque / 0' : `${i}º círculo`}</option>)}
            </select>
          </label>
          <label>Nome da magia (opcional)
            <input value={query} onChange={event => { clearSearchState(); setQuery(event.target.value) }} placeholder="Ex.: Cure Wounds" />
          </label>
        </div>
        <button type="button" className="secondary" onClick={() => void performSearch()} disabled={!effectiveClassKey || loading}>Pesquisar</button>
        {loading && <p className="muted" role="status">Carregando magias...</p>}
        {error && <p className="notice" role="alert">Falha na consulta: {error}</p>}
        {warning && <p className="notice" role="status">{warning}</p>}
        {!effectiveClassKey && <p className="muted">Selecione uma classe para buscar magias.</p>}
        {hasSearched && !loading && !error && results.length === 0 && <p className="muted">Nenhuma magia encontrada.</p>}
        <ul className="spell-results">
          {results.map(spell => {
            const selected = spells.some(item => item.id === spell.id && item.classKey === effectiveClassKey)
            return <SpellCard
              key={`${spell.id}:${effectiveClassKey}`}
              spell={spell}
              classLabel={availableClasses.find(item => item.key === effectiveClassKey)?.name}
              action={<button type="button" className="secondary" disabled={selected} onClick={() => addSpell(spell)}>{selected ? 'Adicionada' : '+ Adicionar'}</button>}
            />
          })}
        </ul>
        {next && <button type="button" className="secondary load-more" onClick={() => void loadMore()} disabled={loading}>{loading ? 'Carregando...' : 'Carregar mais'}</button>}
      </section>
    </div>
  )
}
