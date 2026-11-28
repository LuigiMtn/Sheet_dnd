import { useCallback, useEffect, useState } from 'react'
import { Check, Edit2, MessageSquare, Plus, Send, Trash2, X } from 'lucide-react'
import { supabase } from '../lib/supabase'
import { CAMPAIGN_UPDATE_PAGE_SIZE, campaignUpdateCharacterCount, isValidCampaignUpdate, truncateCampaignUpdate } from '../lib/campaignUpdates'

const PAGE_SIZE = CAMPAIGN_UPDATE_PAGE_SIZE
type CampaignUpdate = {
  id: string
  campaign_id: string
  author_id: string
  author_name: string
  content: string
  created_at: string
  updated_at: string
}
type Props = { campaignId: string; authorId: string; canManage: boolean }

function displayDate(value: string) {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 'Data indisponível' : new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' }).format(date)
}

export default function CampaignUpdates({ campaignId, authorId, canManage }: Props) {
  const [updates, setUpdates] = useState<CampaignUpdate[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [saving, setSaving] = useState(false)
  const [hasMore, setHasMore] = useState(false)
  const [draft, setDraft] = useState('')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  const loadPage = useCallback(async (offset: number, append: boolean) => {
    const { data, error: queryError } = await supabase
      .from('campaign_updates')
      .select('id, campaign_id, author_id, author_name, content, created_at, updated_at')
      .eq('campaign_id', campaignId)
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(offset, offset + PAGE_SIZE - 1)
    if (queryError) throw queryError
    const page = (data ?? []) as CampaignUpdate[]
    setUpdates(current => append ? [...current, ...page] : page)
    setHasMore(page.length === PAGE_SIZE)
  }, [campaignId])

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const { data, error: queryError } = await supabase
          .from('campaign_updates')
          .select('id, campaign_id, author_id, author_name, content, created_at, updated_at')
          .eq('campaign_id', campaignId)
          .order('created_at', { ascending: false })
          .order('id', { ascending: false })
          .range(0, PAGE_SIZE - 1)
        if (queryError) throw queryError
        if (!active) return
        const page = (data ?? []) as CampaignUpdate[]
        setUpdates(page)
        setHasMore(page.length === PAGE_SIZE)
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar as atualizações. Confira a migration e as permissões RLS.')
      } finally {
        if (active) setLoading(false)
      }
    })()
    return () => { active = false }
  }, [campaignId])

  async function reload() {
    setError('')
    await loadPage(0, false)
  }

  async function submit() {
    if (!canManage || saving) return
    const content = draft.trim()
    if (!isValidCampaignUpdate(content)) { setError(content ? 'A publicação deve ter no máximo 500 caracteres.' : 'Escreva uma atualização antes de publicar.'); return }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      if (editingId) {
        const { data, error: updateError } = await supabase.from('campaign_updates').update({ content }).eq('id', editingId).eq('campaign_id', campaignId).eq('author_id', authorId).select('id').maybeSingle()
        if (updateError) throw updateError
        if (!data) throw new Error('A publicação não foi alterada. Confirme que ela pertence a você e que as políticas RLS foram aplicadas.')
        setNotice('Atualização editada.')
      } else {
        const { error: insertError } = await supabase.from('campaign_updates').insert({ campaign_id: campaignId, author_id: authorId, content })
        if (insertError) throw insertError
        setNotice('Atualização publicada.')
      }
      setDraft('')
      setEditingId(null)
      await reload()
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Não foi possível salvar. Verifique a migration e as permissões RLS.')
    } finally {
      setSaving(false)
    }
  }

  function beginEdit(update: CampaignUpdate) {
    setEditingId(update.id)
    setDraft(update.content)
    setError('')
    setNotice('')
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function cancelEdit() {
    setEditingId(null)
    setDraft('')
    setError('')
  }

  async function deleteUpdate(update: CampaignUpdate) {
    if (!canManage || update.author_id !== authorId || !window.confirm('Excluir esta atualização da campanha? Esta ação não pode ser desfeita.')) return
    setError('')
    setNotice('')
    try {
      const { data, error: deleteError } = await supabase.from('campaign_updates').delete().eq('id', update.id).eq('campaign_id', campaignId).eq('author_id', authorId).select('id').maybeSingle()
      if (deleteError) throw deleteError
      if (!data) throw new Error('A publicação não foi excluída. Confirme que ela pertence a você e que as políticas RLS foram aplicadas.')
      setUpdates(current => current.filter(item => item.id !== update.id))
      setNotice('Atualização excluída.')
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Não foi possível excluir a atualização. Verifique as permissões RLS.')
    }
  }

  async function showMore() {
    if (loadingMore || !hasMore) return
    setLoadingMore(true)
    setError('')
    try { await loadPage(updates.length, true) }
    catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar mais atualizações.') }
    finally { setLoadingMore(false) }
  }

  return <section className="panel campaign-updates-panel" aria-labelledby="campaign-updates-title">
    <div className="campaign-updates-heading"><div><h2 id="campaign-updates-title"><MessageSquare size={18} />Atualizações da campanha</h2><p className="muted">Avisos para os participantes desta campanha.</p></div></div>
    {canManage && <div className="campaign-update-form">
      <label htmlFor="campaign-update-content">{editingId ? 'Editar atualização' : 'Nova atualização'}</label>
      <textarea id="campaign-update-content" value={draft} onChange={event => setDraft(truncateCampaignUpdate(event.target.value))} rows={4} placeholder="Escreva um aviso para os participantes…" aria-describedby="campaign-update-count" />
      <div className="campaign-update-form-footer"><span id="campaign-update-count" className={campaignUpdateCharacterCount(draft) >= 500 ? 'is-limit' : ''}>{campaignUpdateCharacterCount(draft)}/500</span><div>{editingId && <button type="button" className="secondary" onClick={cancelEdit} disabled={saving}><X size={15} />Cancelar</button>}<button type="button" className="primary" onClick={() => void submit()} disabled={saving || !draft.trim()}>{editingId ? <Check size={15} /> : <Send size={15} />}{saving ? 'Salvando…' : editingId ? 'Salvar edição' : 'Publicar'}</button></div></div>
    </div>}
    {error && <p className="notice" role="alert">{error}{/relation .*campaign_updates|does not exist|schema cache/i.test(error) && ' A migration de campaign_updates ainda pode não ter sido aplicada.'}</p>}
    {notice && <p className="campaign-updates-success" role="status">{notice}</p>}
    {loading ? <p className="muted" role="status">Carregando atualizações…</p> : updates.length === 0 ? <div className="campaign-updates-empty"><MessageSquare size={20} /><p>Nenhuma atualização publicada nesta campanha.</p></div> : <div className="campaign-updates-list">
      {updates.map(update => <article className="campaign-update-card" key={update.id}>
        <div className="campaign-update-meta"><strong>{update.author_name || (update.author_id === authorId ? 'Você' : 'Mestre da campanha')}</strong><time dateTime={update.created_at}>{displayDate(update.created_at)}{update.updated_at && update.updated_at !== update.created_at ? ' · editada' : ''}</time></div>
        <p>{update.content}</p>
        {canManage && update.author_id === authorId && <div className="campaign-update-actions"><button type="button" className="text-button" onClick={() => beginEdit(update)}><Edit2 size={14} />Editar</button><button type="button" className="text-button danger" onClick={() => void deleteUpdate(update)}><Trash2 size={14} />Excluir</button></div>}
      </article>)}
    </div>}
    {hasMore && !loading && <button type="button" className="secondary campaign-updates-more" onClick={() => void showMore()} disabled={loadingMore}><Plus size={15} />{loadingMore ? 'Carregando…' : 'Carregar mais'}</button>}
  </section>
}
