import { useState, useEffect, useCallback, useMemo, memo } from 'react'
import { lojasComControle, MSG_ENTRADA_SO_RECEBIMENTO } from '../../lib/vendaEstoque'
import { useDebounce } from '../../hooks/useDebounce'
import { Search, Package, TrendingDown, History, ArrowLeftRight, ClipboardList, Download, Plus, ChevronRight, CheckCircle, XCircle, Calculator, Loader, Trash2, AlertTriangle, Mail, MessageCircle, Bell, BarChart2, RefreshCw, TrendingUp, User } from 'lucide-react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { useLoja } from '../../contexts/LojaContext'
import { useToast } from '../../hooks/useToast'
import {
  fetchEstoqueProdutos, insertEstoqueProduto, updateEstoqueProduto,
  fetchEstoqueMovimentacoes, fetchEstoqueMovimentacoesDias, fetchEstoqueMovimentacoesRange, insertEstoqueMovimentacao,
  fetchEstoqueContagens, insertEstoqueContagem,
  fetchEstoqueContagemItens, upsertEstoqueContagemItens,
  fetchEstoquePerdas, insertEstoquePerda, deleteEstoquePerda,
  deleteEstoqueProduto, logEstoqueProduto, fetchEstoqueProdutoLogs, fetchCategoriasCustom, saveCategoriasCustom,
  fetchRecebimentoDocs,
} from '../../lib/db'
import type { EstoqueProduto, EstoqueMovimentacao, EstoqueContagem, EstoqueContagemItem, NivelStatus, EstoquePerda, PerdaTipo, EstoqueProdutoLog } from '../../types/database'

// ── helpers ────────────────────────────────────────────────
const FINALIDADES = [
  { v: 'consumo_interno', l: 'Consumo interno (refeição de colaboradores, uso operacional)' },
  { v: 'producao', l: 'Produção' },
  { v: 'desperdicio', l: 'Desperdício (vencido, queimado, deteriorado)' },
  { v: 'perda_beneficiamento', l: 'Perda de beneficiamento (aparas, limpeza, descongelamento)' },
  { v: 'transferencia', l: 'Transferência' },
  { v: 'desvio_ajuste', l: 'Desvio ou ajuste (exige foto)' },
]
const TIPOS_ENTRADA_MANUAL = [
  { v: 'saldo_inicial', l: 'Saldo inicial' },
  { v: 'ajuste_inventario', l: 'Ajuste de inventário' },
  { v: 'bonificacao', l: 'Bonificação ou doação' },
  { v: 'correcao_lancamento', l: 'Correção de lançamento' },
]

function nivelStatus(p: EstoqueProduto): NivelStatus {
  if (p.nivel_atual <= 0 || p.nivel_atual < p.nivel_minimo) return 'Crítico'
  if (p.nivel_atual < p.nivel_minimo * 1.5) return 'Repor'
  if (p.nivel_atual >= p.nivel_ideal) return 'Ideal'
  return 'Ok'
}

const NIVEL_BADGE: Record<NivelStatus, string> = {
  'Crítico': 'bg-r',
  'Repor': 'bg-y',
  'Ok': 'bg-g',
  'Ideal': 'bg-b',
}

function fmtDate(iso: string) {
  return new Date(iso).toLocaleDateString('pt-BR')
}

import { CATEGORIAS } from '../../lib/catalogo'

// ── Inline number input para edição em massa ───────────────

interface InlineInputProps {
  value: number
  onChange: (v: number) => void
  step?: number
  prefix?: string
}
function InlineInput({ value, onChange, step = 1, prefix }: InlineInputProps) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 2 }}>
      {prefix && <span style={{ fontSize: 11, color: 'var(--muted)' }}>{prefix}</span>}
      <input
        type="number"
        step={step}
        min={0}
        value={value}
        onChange={e => onChange(parseFloat(e.target.value) || 0)}
        style={{
          width: 70, padding: '3px 6px', fontSize: 12, border: '1.5px solid var(--bordo-l)',
          borderRadius: 5, background: 'var(--bordo-bg)', color: 'var(--text)',
          outline: 'none', fontWeight: 600,
        }}
        onClick={e => (e.target as HTMLInputElement).select()}
      />
    </div>
  )
}

// ── Tab Lista ──────────────────────────────────────────────

type BulkRow = { nivel_atual: number; nivel_minimo: number; nivel_ideal: number; preco_unitario: number }

function TabLista({ loja }: { loja: string }) {
  const { lojas } = useLoja()
  const { toast } = useToast()
  const { user, can } = useAuth()
  const [produtos, setProdutos] = useState<EstoqueProduto[]>([])
  const [catCustom, setCatCustom] = useState<string[]>([])
  const [confirmDel, setConfirmDel] = useState<EstoqueProduto | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [showLogs, setShowLogs] = useState(false)
  const [logs, setLogs] = useState<EstoqueProdutoLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busca, setBusca] = useState('')
  const buscaDebounced = useDebounce(busca, 280)
  const [ordenar, setOrdenar] = useState('Nome (A-Z)')
  const [categoria, setCategoria] = useState('')
  const [soRevisar, setSoRevisar] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [editProduto, setEditProduto] = useState<EstoqueProduto | null>(null)
  const [form, setForm] = useState({ nome: '', gramatura: 'Unidade(s)', categoria: 'Geral', nivel_minimo: '', nivel_ideal: '', preco_unitario: '', unidade_base: '' })
  const [saving, setSaving] = useState(false)

  // ── Edição em massa
  const [editMode, setEditMode] = useState(false)
  const [bulkData, setBulkData] = useState<Record<string, BulkRow>>({})
  const [bulkSaving, setBulkSaving] = useState(false)
  const [bulkSaved, setBulkSaved] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try { setProdutos(await fetchEstoqueProdutos(loja)) } catch {}
    setLoading(false)
  }, [loja])

  useEffect(() => { load() }, [load])
  useEffect(() => { fetchCategoriasCustom().then(setCatCustom).catch(() => {}) }, [])

  // Lista de categorias = fixas + personalizadas + as já usadas nos produtos (editável/ampliável)
  const catList = useMemo(() => {
    const set = new Set<string>([...CATEGORIAS, ...catCustom, ...produtos.map(p => p.categoria).filter(Boolean)])
    return Array.from(set).sort((a, b) => a.localeCompare(b))
  }, [catCustom, produtos])

  const criarCategoria = () => {
    const nome = (window.prompt('Nome da nova categoria de produto:') || '').trim()
    if (!nome) return
    if (catList.some(c => c.toLowerCase() === nome.toLowerCase())) { toast('Essa categoria já existe.'); setForm(f => ({ ...f, categoria: catList.find(c => c.toLowerCase() === nome.toLowerCase()) || nome })); return }
    const nova = [...catCustom, nome]
    setCatCustom(nova)
    saveCategoriasCustom(nova).catch(() => {})
    setForm(f => ({ ...f, categoria: nome }))
    toast(`Categoria "${nome}" criada.`)
  }

  const excluir = async (p: EstoqueProduto) => {
    setDeleting(true)
    try {
      await deleteEstoqueProduto(p.id)
      await logEstoqueProduto({
        loja: p.loja, produto_id: p.id, produto_nome: p.nome, acao: 'exclusao', campo_alterado: null,
        antes: { nome: p.nome, categoria: p.categoria, gramatura: p.gramatura, nivel_atual: p.nivel_atual, nivel_minimo: p.nivel_minimo, nivel_ideal: p.nivel_ideal, preco_unitario: p.preco_unitario },
        depois: null, usuario: user?.name || null,
      })
      toast('Produto excluído.')
      setConfirmDel(null)
      await load()
    } catch { toast('Erro ao excluir produto.', 'error') }
    setDeleting(false)
  }

  const abrirLogs = async () => {
    setShowLogs(true); setLogsLoading(true)
    try { setLogs(await fetchEstoqueProdutoLogs(loja)) } catch {}
    setLogsLoading(false)
  }

  const filtrados = produtos
    .filter(p => p.nome.toLowerCase().includes(buscaDebounced.toLowerCase()))
    .filter(p => !categoria || p.categoria === categoria)
    .filter(p => !soRevisar || p.precisa_revisao)
    .sort((a, b) => ordenar === 'Nome (Z-A)' ? b.nome.localeCompare(a.nome) : a.nome.localeCompare(b.nome))

  const nRevisar = produtos.filter(p => p.precisa_revisao).length
  const criticos = produtos.filter(p => nivelStatus(p) === 'Crítico').length
  const repor = produtos.filter(p => nivelStatus(p) === 'Repor').length
  const valorTotal = produtos.reduce((s, p) => s + p.nivel_atual * p.preco_unitario, 0)

  // Inicializa bulkData com valores atuais de todos os produtos
  const entrarEditMode = () => {
    const initial: Record<string, BulkRow> = {}
    produtos.forEach(p => {
      initial[p.id] = { nivel_atual: p.nivel_atual, nivel_minimo: p.nivel_minimo, nivel_ideal: p.nivel_ideal, preco_unitario: p.preco_unitario }
    })
    setBulkData(initial)
    setEditMode(true)
  }

  const cancelarEditMode = () => {
    setEditMode(false)
    setBulkData({})
  }

  const salvarEmMassa = async () => {
    setBulkSaving(true)
    try {
      // Salva apenas produtos que foram modificados
      const modificados = produtos.filter(p => {
        const d = bulkData[p.id]
        if (!d) return false
        return d.nivel_atual !== p.nivel_atual || d.nivel_minimo !== p.nivel_minimo ||
               d.nivel_ideal !== p.nivel_ideal || d.preco_unitario !== p.preco_unitario
      })
      const ctrl = await lojasComControle()
      const aumentos = modificados.filter(p => ctrl.has(p.loja) && bulkData[p.id].nivel_atual > p.nivel_atual)
      if (aumentos.length) { toast(MSG_ENTRADA_SO_RECEBIMENTO + ' (' + aumentos.length + ' item(ns) com aumento de saldo)', 'error'); setBulkSaving(false); return }
      await Promise.all(
        modificados.map(p => updateEstoqueProduto(p.id, bulkData[p.id]))
      )
      setBulkSaved(true)
      toast('Estoque atualizado em massa!')
      setTimeout(() => setBulkSaved(false), 2500)
      setEditMode(false)
      setBulkData({})
      await load()
    } catch (e) {
      console.error(e)
      toast('Erro ao salvar estoque. Tente novamente.', 'error')
    }
    setBulkSaving(false)
  }

  const setBulkField = (id: string, field: keyof BulkRow, val: number) => {
    setBulkData(prev => ({ ...prev, [id]: { ...prev[id], [field]: val } }))
  }

  const isModified = (p: EstoqueProduto) => {
    const d = bulkData[p.id]
    if (!d) return false
    return d.nivel_atual !== p.nivel_atual || d.nivel_minimo !== p.nivel_minimo ||
           d.nivel_ideal !== p.nivel_ideal || d.preco_unitario !== p.preco_unitario
  }

  const numModificados = editMode ? filtrados.filter(isModified).length : 0

  const openNovo = () => {
    setEditProduto(null)
    setForm({ nome: '', gramatura: 'Unidade(s)', categoria: 'Geral', nivel_minimo: '', nivel_ideal: '', preco_unitario: '', unidade_base: '' })
    setShowModal(true)
  }

  const openEdit = (p: EstoqueProduto) => {
    setEditProduto(p)
    setForm({ nome: p.nome, gramatura: p.gramatura, categoria: p.categoria, nivel_minimo: String(p.nivel_minimo), nivel_ideal: String(p.nivel_ideal), preco_unitario: String(p.preco_unitario), unidade_base: p.unidade_base || '' })
    setShowModal(true)
  }

  const salvar = async () => {
    if (!form.nome.trim()) return
    setSaving(true)
    try {
      const payload = {
        loja: loja === 'Todas as Lojas' ? (lojas[0] || loja) : loja,
        nome: form.nome.trim().toUpperCase(),
        gramatura: form.gramatura,
        categoria: form.categoria,
        nivel_atual: editProduto?.nivel_atual ?? 0,
        nivel_minimo: parseFloat(form.nivel_minimo) || 0,
        nivel_ideal: parseFloat(form.nivel_ideal) || 0,
        preco_unitario: parseFloat(form.preco_unitario) || 0,
        ativo: true,
        data_validade: null,
        numero_lote: null,
        dias_alerta: 30,
        registrar_perdas: false,
        ...(form.unidade_base ? { unidade_base: form.unidade_base } : {}),
      }
      if (editProduto) {
        const campos: (keyof typeof payload)[] = ['nome', 'gramatura', 'categoria', 'nivel_minimo', 'nivel_ideal', 'preco_unitario']
        const antes: any = {}, depois: any = {}
        campos.forEach(k => { antes[k] = (editProduto as any)[k]; depois[k] = (payload as any)[k] })
        const mudou = campos.filter(k => antes[k] !== depois[k])
        await updateEstoqueProduto(editProduto.id, payload)
        if (mudou.length) await logEstoqueProduto({ loja: editProduto.loja, produto_id: editProduto.id, produto_nome: payload.nome, acao: 'edicao', campo_alterado: mudou.join(', '), antes, depois, usuario: user?.name || null })
        toast('Produto atualizado!')
      } else {
        const novo = await insertEstoqueProduto(payload)
        await logEstoqueProduto({ loja: payload.loja, produto_id: novo?.id || null, produto_nome: payload.nome, acao: 'criacao', campo_alterado: null, antes: null, depois: payload, usuario: user?.name || null })
        toast('Produto cadastrado!')
      }
      setShowModal(false)
      await load()
    } catch {
      toast('Erro ao salvar produto. Tente novamente.', 'error')
    }
    setSaving(false)
  }

  return (
    <div>
      <div className="kpi-grid" style={{ marginBottom: 14 }}>
        <div className="kpi">
          <div className="kpi-ac" style={{ background: 'var(--bordo)' }} />
          <div className="kpi-lbl">Valor em Estoque (mês)</div>
          <div className="kpi-val">R$ {valorTotal.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
          <div className="kpi-sub">{loja}</div>
        </div>
        <div className="kpi">
          <div className="kpi-ac" style={{ background: 'var(--blue)' }} />
          <div className="kpi-lbl">Total de Produtos</div>
          <div className="kpi-val">{produtos.length}</div>
          <div className="kpi-sub">cadastrados no estoque</div>
        </div>
        <div className="kpi">
          <div className="kpi-ac" style={{ background: 'var(--danger)' }} />
          <div className="kpi-lbl">Nível Crítico</div>
          <div className="kpi-val" style={{ color: 'var(--danger)' }}>{criticos}</div>
          <div className="kpi-sub">produtos abaixo do mínimo</div>
        </div>
        <div className="kpi">
          <div className="kpi-ac" style={{ background: 'var(--warning)' }} />
          <div className="kpi-lbl">Repor</div>
          <div className="kpi-val" style={{ color: 'var(--warning)' }}>{repor}</div>
          <div className="kpi-sub">produtos para repor</div>
        </div>
      </div>

      {bulkSaved && (
        <div className="al al-g" style={{ marginBottom: 10 }}>
          <CheckCircle size={13} /> Alterações salvas com sucesso!
        </div>
      )}

      <div className="card">
        <div className="card-hd">
          <span className="card-tt">📦 Lista de Estoque</span>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            {editMode ? (
              <>
                <span style={{ fontSize: 11, color: 'var(--muted)' }}>
                  {numModificados > 0 ? `${numModificados} produto${numModificados > 1 ? 's' : ''} modificado${numModificados > 1 ? 's' : ''}` : 'Sem alterações'}
                </span>
                <button className="btn bo bsm" onClick={cancelarEditMode} disabled={bulkSaving}>Cancelar</button>
                <button
                  className="btn bp bsm"
                  onClick={salvarEmMassa}
                  disabled={bulkSaving || numModificados === 0}
                  style={{ minWidth: 120 }}
                >
                  {bulkSaving ? <><Loader size={10} className="spin" /> Salvando...</> : `✓ Salvar ${numModificados > 0 ? `(${numModificados})` : 'Alterações'}`}
                </button>
              </>
            ) : (
              <>
                <button className="btn bo bsm" onClick={entrarEditMode} disabled={loading || produtos.length === 0}>
                  ✏️ Edição em Massa
                </button>
                <button className="btn bp bsm" onClick={openNovo}><Plus size={11} /> Adicionar Produto</button>
              </>
            )}
          </div>
        </div>

        {editMode && (
          <div style={{ padding: '8px 15px', background: 'var(--bordo-bg)', borderBottom: '1px solid var(--bordo-l)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontSize: 11, color: 'var(--bordo)', fontWeight: 600 }}>
              ✏️ Modo de edição em massa ativo — edite os campos diretamente na tabela e clique em Salvar
            </span>
          </div>
        )}

        <div style={{ padding: '10px 15px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <div className="sw-wrap" style={{ flex: 1, minWidth: 200 }}>
            <Search size={12} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)', pointerEvents: 'none' }} />
            <input className="srch" placeholder="Buscar por nome..." value={busca} onChange={e => setBusca(e.target.value)} />
          </div>
          <select className="flt" value={ordenar} onChange={e => setOrdenar(e.target.value)}>
            <option>Nome (A-Z)</option>
            <option>Nome (Z-A)</option>
          </select>
          <select className="flt" value={categoria} onChange={e => setCategoria(e.target.value)}>
            <option value="">Todas as categorias</option>
            {catList.map(c => <option key={c}>{c}</option>)}
          </select>
          <button className={'btn bsm ' + (soRevisar ? 'bp' : 'bo')} title="Itens sem unidade padrão (kg, g, l, ml, un) ou com categoria genérica" onClick={() => setSoRevisar(v => !v)}>Cadastro a revisar ({nRevisar})</button>
          {(busca || categoria || soRevisar) && <button className="btn bo bsm" onClick={() => { setBusca(''); setCategoria(''); setSoRevisar(false) }}>Limpar filtros</button>}
          <button className="btn bo bsm" onClick={abrirLogs} title="Registro de alterações e exclusões" style={{ marginLeft: 'auto' }}><History size={12} style={{ marginRight: 4 }} />Registro</button>
        </div>

        <div className="tw">
          {loading ? (
            <div className="empty"><Loader size={24} className="spin" /><div style={{ marginTop: 8 }}>Carregando...</div></div>
          ) : (
            <table>
              <thead>
                <tr>
                  <th>Produto</th>
                  <th>Gramatura</th>
                  <th>Filial</th>
                  <th>Nível Atual</th>
                  <th>Nível de Estoque</th>
                  <th>Mínimo</th>
                  <th>Ideal</th>
                  <th>Preço Unit.</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {filtrados.map(p => {
                  const row = editMode ? (bulkData[p.id] ?? { nivel_atual: p.nivel_atual, nivel_minimo: p.nivel_minimo, nivel_ideal: p.nivel_ideal, preco_unitario: p.preco_unitario }) : null
                  const modified = editMode && isModified(p)
                  // Usa valores do bulkData em editMode para calcular o badge
                  const pView = row ? { ...p, ...row } : p
                  const nivel = nivelStatus(pView)
                  return (
                    <tr key={p.id} style={modified ? { background: 'var(--bordo-bg)' } : undefined}>
                      <td>
                        <strong>{p.nome}</strong>
                        {modified && <span style={{ fontSize: 9, background: 'var(--bordo)', color: '#fff', borderRadius: 4, padding: '1px 5px', marginLeft: 6, fontWeight: 700 }}>editado</span>}
                        <div style={{ fontSize: 10, color: 'var(--muted)' }}>{p.categoria}{p.codigo ? ' · ' + p.codigo : ''}{p.precisa_revisao ? ' · ⚠ revisar' : ''}</div>
                      </td>
                      <td style={{ color: 'var(--blue)', fontWeight: 500 }}>{p.gramatura}{p.unidade_base ? <span style={{ fontSize: 10, color: 'var(--muted)', marginLeft: 4 }}>({p.unidade_base})</span> : null}</td>
                      <td>{p.loja}</td>
                      <td>
                        {editMode && row ? (
                          <InlineInput value={row.nivel_atual} onChange={v => setBulkField(p.id, 'nivel_atual', v)} />
                        ) : (
                          <span style={{ fontWeight: 700, color: nivel === 'Crítico' ? 'var(--danger)' : nivel === 'Repor' ? 'var(--warning)' : 'var(--text)' }}>{p.nivel_atual}</span>
                        )}
                      </td>
                      <td><span className={`badge ${NIVEL_BADGE[nivel]}`}>{nivel}</span></td>
                      <td>
                        {editMode && row ? (
                          <InlineInput value={row.nivel_minimo} onChange={v => setBulkField(p.id, 'nivel_minimo', v)} />
                        ) : p.nivel_minimo}
                      </td>
                      <td>
                        {editMode && row ? (
                          <InlineInput value={row.nivel_ideal} onChange={v => setBulkField(p.id, 'nivel_ideal', v)} />
                        ) : p.nivel_ideal}
                      </td>
                      <td>
                        {editMode && row ? (
                          <InlineInput value={row.preco_unitario} onChange={v => setBulkField(p.id, 'preco_unitario', v)} step={0.01} prefix="R$" />
                        ) : (
                          `R$ ${p.preco_unitario.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}`
                        )}
                      </td>
                      <td>
                        {!editMode && (
                          <div className="ab">
                            <button className="ib" onClick={() => openEdit(p)} title="Editar">✏️</button>
                            {can('estoque', 'delete') && <button className="ib" onClick={() => setConfirmDel(p)} title="Excluir produto">🗑️</button>}
                          </div>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          {!loading && filtrados.length === 0 && (
            <div className="empty"><Package size={36} /><div>Nenhum produto encontrado</div></div>
          )}
        </div>
      </div>

      {showModal && (
        <div className="ov open" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="mhd">
              <span className="mtt">{editProduto ? 'Editar Produto' : 'Novo Produto'}</span>
              <button className="mx" onClick={() => setShowModal(false)}>✕</button>
            </div>
            <div className="mbd">
              <div className="fg"><label className="fl">Nome <span className="rq">*</span></label><input className="inp" value={form.nome} onChange={e => setForm(f => ({ ...f, nome: e.target.value }))} /></div>
              <div className="g2">
                <div className="fg"><label className="fl">Gramatura</label>
                  <select className="sel" value={form.gramatura} onChange={e => setForm(f => ({ ...f, gramatura: e.target.value }))}>
                    <option>Unidade(s)</option><option>Quilograma(s)</option><option>Litro(s)</option><option>Pacote(s)</option><option>Caixa(s)</option><option>Grama(s)</option>
                  </select>
                </div>
                <div className="fg"><label className="fl">Categoria</label>
                  <select className="sel" value={form.categoria} onChange={e => { if (e.target.value === '__nova__') { criarCategoria() } else { setForm(f => ({ ...f, categoria: e.target.value })) } }}>
                    {!catList.includes(form.categoria) && form.categoria && <option>{form.categoria}</option>}
                    {catList.map(c => <option key={c}>{c}</option>)}
                    <option value="__nova__">➕ Nova categoria…</option>
                  </select>
                </div>
              </div>
              <div className="fg"><label className="fl">Unidade padrão (base das fichas técnicas)</label>
                <select className="sel" value={form.unidade_base} onChange={e => setForm(f => ({ ...f, unidade_base: e.target.value }))}>
                  <option value="">Automática pela gramatura</option><option value="kg">kg</option><option value="g">g</option><option value="l">litro (l)</option><option value="ml">ml</option><option value="un">unidade (un)</option>
                </select>
                {editProduto?.codigo && <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 3 }}>Código do ingrediente: {editProduto.codigo}</div>}
              </div>
              <div className="g3">
                <div className="fg"><label className="fl">Estoque Mínimo</label><input type="number" className="inp" value={form.nivel_minimo} onChange={e => setForm(f => ({ ...f, nivel_minimo: e.target.value }))} /></div>
                <div className="fg"><label className="fl">Estoque Ideal</label><input type="number" className="inp" value={form.nivel_ideal} onChange={e => setForm(f => ({ ...f, nivel_ideal: e.target.value }))} /></div>
                <div className="fg"><label className="fl">Preço Unit. (R$)</label><input type="number" className="inp" value={form.preco_unitario} onChange={e => setForm(f => ({ ...f, preco_unitario: e.target.value }))} /></div>
              </div>
            </div>
            <div className="mft">
              <button className="btn bo" onClick={() => setShowModal(false)}>Cancelar</button>
              <button className="btn bp" onClick={salvar} disabled={saving}>{saving ? 'Salvando...' : 'Salvar'}</button>
            </div>
          </div>
        </div>
      )}

      {confirmDel && (
        <div className="ov open" onClick={() => !deleting && setConfirmDel(null)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 440 }}>
            <div className="mhd"><span className="mtt">Excluir Produto</span><button className="mx" onClick={() => setConfirmDel(null)}>✕</button></div>
            <div className="mbd">
              <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
                <AlertTriangle size={22} style={{ color: 'var(--danger)', flexShrink: 0, marginTop: 2 }} />
                <div style={{ fontSize: 13.5 }}>
                  Excluir <strong>{confirmDel.nome}</strong> ({confirmDel.categoria})?<br />
                  <span style={{ color: 'var(--muted)', fontSize: 12 }}>O produto sai das listas mas o histórico e as movimentações são preservados. A ação fica registrada no <strong>Registro de alterações</strong> (quem e quando).</span>
                </div>
              </div>
            </div>
            <div className="mft">
              <button className="btn bo" onClick={() => setConfirmDel(null)} disabled={deleting}>Cancelar</button>
              <button className="btn bd" onClick={() => excluir(confirmDel)} disabled={deleting}>{deleting ? 'Excluindo...' : 'Excluir'}</button>
            </div>
          </div>
        </div>
      )}

      {showLogs && (
        <div className="ov open" onClick={() => setShowLogs(false)}>
          <div className="modal" onClick={e => e.stopPropagation()} style={{ maxWidth: 720 }}>
            <div className="mhd"><span className="mtt">🕓 Registro de alterações e exclusões</span><button className="mx" onClick={() => setShowLogs(false)}>✕</button></div>
            <div className="mbd" style={{ maxHeight: '65vh', overflowY: 'auto' }}>
              {logsLoading ? (
                <div className="empty"><Loader size={20} className="spin" /><div style={{ marginTop: 8 }}>Carregando...</div></div>
              ) : logs.length === 0 ? (
                <div className="empty"><History size={30} /><div>Nenhum registro ainda.</div></div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {logs.map(l => {
                    const cor = l.acao === 'exclusao' ? 'var(--danger)' : l.acao === 'criacao' ? 'var(--green)' : 'var(--blue)'
                    const rot = l.acao === 'exclusao' ? 'Exclusão' : l.acao === 'criacao' ? 'Criação' : 'Edição'
                    const det = l.acao === 'edicao' && l.antes && l.depois
                      ? (l.campo_alterado || '').split(', ').filter(Boolean).map(c => `${c}: ${l.antes[c] ?? '—'} → ${l.depois[c] ?? '—'}`).join(' · ')
                      : ''
                    return (
                      <div key={l.id} style={{ border: '1px solid var(--border)', borderLeft: `3px solid ${cor}`, borderRadius: 8, padding: '8px 11px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                          <div style={{ fontWeight: 700, fontSize: 13 }}><span style={{ color: cor }}>{rot}</span> — {l.produto_nome || '—'}</div>
                          <div style={{ fontSize: 11, color: 'var(--muted)' }}>{new Date(l.created_at).toLocaleString('pt-BR')}</div>
                        </div>
                        <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 2 }}>
                          por <strong>{l.usuario || 'sistema'}</strong>{l.loja ? ` · ${l.loja}` : ''}{det ? ` · ${det}` : ''}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </div>
            <div className="mft"><button className="btn bo" onClick={() => setShowLogs(false)}>Fechar</button></div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Tab CMV ────────────────────────────────────────────────

function TabCMV({ loja }: { loja: string }) {
  const [movs, setMovs] = useState<EstoqueMovimentacao[]>([])
  const [produtos, setProdutos] = useState<EstoqueProduto[]>([])
  const [loading, setLoading] = useState(true)
  const [faturamento, setFaturamento] = useState('')
  const [cmvResult, setCmvResult] = useState<string | null>(null)

  useEffect(() => {
    setLoading(true)
    Promise.all([
      fetchEstoqueMovimentacoes(loja),
      fetchEstoqueProdutos(loja),
    ]).then(([m, p]) => { setMovs(m); setProdutos(p) }).catch(() => {}).finally(() => setLoading(false))
  }, [loja])

  // Mapa produto_nome → preco_unitario para calcular valores monetários
  const precoMap = Object.fromEntries(produtos.map(p => [p.nome, p.preco_unitario]))

  const entradasVal = movs
    .filter(m => m.tipo === 'entrada')
    .reduce((s, m) => s + m.quantidade * (precoMap[m.produto_nome] ?? 0), 0)

  const saidasVal = movs
    .filter(m => m.tipo === 'saida')
    .reduce((s, m) => s + m.quantidade * (precoMap[m.produto_nome] ?? 0), 0)

  const estoqueAtual = produtos.reduce((s, p) => s + p.nivel_atual * p.preco_unitario, 0)

  const fmtBRL = (v: number) => v.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })

  const calcular = () => {
    const fat = parseFloat(faturamento.replace(',', '.'))
    if (!fat || !saidasVal) return
    const pct = (saidasVal / fat * 100).toFixed(1)
    setCmvResult(`${pct}%`)
  }

  return (
    <div>
      <div className="kpi-grid" style={{ marginBottom: 14 }}>
        <div className="kpi">
          <div className="kpi-ac" style={{ background: 'var(--blue)' }} />
          <div className="kpi-lbl">Estoque Atual (R$)</div>
          <div className="kpi-val" style={{ fontSize: 18 }}>{loading ? '—' : fmtBRL(estoqueAtual)}</div>
          <div className="kpi-sub">valor total em estoque</div>
        </div>
        <div className="kpi">
          <div className="kpi-ac" style={{ background: 'var(--success)' }} />
          <div className="kpi-lbl">Entradas no Período (R$)</div>
          <div className="kpi-val" style={{ fontSize: 18, color: 'var(--success)' }}>{loading ? '—' : fmtBRL(entradasVal)}</div>
          <div className="kpi-sub">compras e reposições</div>
        </div>
        <div className="kpi">
          <div className="kpi-ac" style={{ background: 'var(--warning)' }} />
          <div className="kpi-lbl">Saídas no Período (R$)</div>
          <div className="kpi-val" style={{ fontSize: 18, color: 'var(--warning)' }}>{loading ? '—' : fmtBRL(saidasVal)}</div>
          <div className="kpi-sub">consumo e perdas</div>
        </div>
        <div className="kpi">
          <div className="kpi-ac" style={{ background: 'var(--bordo)' }} />
          <div className="kpi-lbl">% CMV sobre Faturamento</div>
          <div className="kpi-val" style={{ color: cmvResult ? 'var(--bordo)' : 'var(--muted)' }}>{cmvResult ?? '—'}</div>
          <div className="kpi-sub" style={{ display: 'flex', gap: 5, alignItems: 'center', marginTop: 6 }}>
            <input className="inp" style={{ flex: 1, padding: '4px 8px', fontSize: 11 }} placeholder="Faturamento (R$)" value={faturamento} onChange={e => setFaturamento(e.target.value)} />
            <button className="btn bp bsm" onClick={calcular}><Calculator size={10} /> Calcular</button>
          </div>
        </div>
      </div>

      <div className="card">
        <div className="card-hd">
          <span className="card-tt">↕ Movimentações do Período</span>
        </div>
        <div style={{ padding: '12px 15px' }}>
          {loading ? (
            <div className="empty"><Loader size={24} className="spin" /></div>
          ) : movs.length === 0 ? (
            <div className="empty"><ArrowLeftRight size={28} /><div>Nenhuma movimentação no período</div></div>
          ) : movs.map((m, i) => {
            const valor = m.quantidade * (precoMap[m.produto_nome] ?? 0)
            return (
              <div key={i} className="sl-i">
                <div className="sl-ico" style={{ background: m.tipo === 'entrada' ? '#D1FAE5' : '#FEE2E2' }}>
                  {m.tipo === 'entrada' ? <CheckCircle size={11} style={{ color: 'var(--success)' }} /> : <XCircle size={11} style={{ color: 'var(--danger)' }} />}
                </div>
                <div style={{ fontSize: 12, flex: 1 }}>
                  No dia <strong>{fmtDate(m.created_at)}</strong>, foi{' '}
                  <span style={{ color: m.tipo === 'entrada' ? 'var(--success)' : 'var(--danger)', fontWeight: 600 }}>
                    {m.tipo === 'entrada' ? 'adicionado' : 'removido'}
                  </span>{' '}
                  <strong>{m.quantidade} {m.unidade}</strong> de <strong>{m.produto_nome}</strong> na filial{' '}
                  <span style={{ color: 'var(--blue)', fontWeight: 500 }}>{m.loja}</span>.
                  {m.motivo && <span style={{ color: 'var(--muted)', fontSize: 10 }}> ({m.motivo})</span>}
                </div>
                {valor > 0 && (
                  <span style={{ fontSize: 11, fontWeight: 700, color: m.tipo === 'entrada' ? 'var(--success)' : 'var(--danger)', whiteSpace: 'nowrap' }}>
                    {m.tipo === 'entrada' ? '+' : '-'}{fmtBRL(valor)}
                  </span>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ── Tab Histórico ──────────────────────────────────────────

function TabHistorico({ loja }: { loja: string }) {
  const { user } = useAuth()
  const { lojas } = useLoja()
  const [contagens, setContagens] = useState<EstoqueContagem[]>([])
  const [loading, setLoading] = useState(true)
  const [selecionada, setSelecionada] = useState<EstoqueContagem | null>(null)
  const [itens, setItens] = useState<EstoqueContagemItem[]>([])
  const [loadingItens, setLoadingItens] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [formTipo, setFormTipo] = useState<'regular' | 'fechamento' | 'abertura'>('regular')
  const [formData, setFormData] = useState(new Date().toISOString().slice(0, 10))
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try { setContagens(await fetchEstoqueContagens(loja)) } catch {}
    setLoading(false)
  }, [loja])

  useEffect(() => { load() }, [load])

  const selecionar = async (c: EstoqueContagem) => {
    setSelecionada(c)
    setLoadingItens(true)
    try { setItens(await fetchEstoqueContagemItens(c.id)) } catch {}
    setLoadingItens(false)
  }

  const criar = async () => {
    setSaving(true)
    try {
      await insertEstoqueContagem({
        loja: loja === 'Todas as Lojas' ? (lojas[0] || loja) : loja,
        tipo: formTipo,
        data_contagem: formData,
        created_by: user?.name || null,
      })
      setShowForm(false)
      await load()
    } catch {}
    setSaving(false)
  }

  return (
    <div>
      <div className="sec-tt">Histórico de Contagens</div>
      <div className="sec-sub">Visualize todos os históricos de contagens que você já fez</div>

      <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 16 }}>
        <div className="card" style={{ padding: 15 }}>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 12 }}>Seu histórico</div>
          <button className="btn bp" style={{ width: '100%', justifyContent: 'center', marginBottom: 12 }} onClick={() => setShowForm(true)}>
            <Plus size={11} /> Criar histórico
          </button>
          {loading ? <div className="empty"><Loader size={18} className="spin" /></div> : contagens.length === 0 ? (
            <div style={{ fontSize: 11, color: 'var(--muted)', textAlign: 'center', padding: '12px 0' }}>Nenhuma contagem ainda</div>
          ) : contagens.map(c => (
            <div key={c.id} onClick={() => selecionar(c)} style={{ padding: '8px 10px', borderRadius: 7, cursor: 'pointer', marginBottom: 4, background: selecionada?.id === c.id ? 'var(--bordo-bg)' : 'transparent', border: `1px solid ${selecionada?.id === c.id ? 'var(--bordo-l)' : 'var(--border)'}` }}>
              <div style={{ fontSize: 12, fontWeight: 600 }}>{new Date(c.data_contagem + 'T12:00:00').toLocaleDateString('pt-BR')}</div>
              <div style={{ fontSize: 10, color: 'var(--muted)' }}>{c.tipo} · por {c.created_by || 'sistema'}</div>
            </div>
          ))}
        </div>

        <div className="card" style={{ padding: 15, minHeight: 200 }}>
          {selecionada ? (
            <>
              <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 12 }}>
                Contagem de {new Date(selecionada.data_contagem + 'T12:00:00').toLocaleDateString('pt-BR')} — {selecionada.tipo}
              </div>
              {loadingItens ? <div className="empty"><Loader size={18} className="spin" /></div> : itens.length === 0 ? (
                <div className="empty"><ClipboardList size={28} /><div>Sem itens nesta contagem</div></div>
              ) : (
                <div className="tw">
                  <table>
                    <thead><tr><th>Produto</th><th>Unidade</th><th>Qtd Contada</th></tr></thead>
                    <tbody>
                      {itens.map(it => (
                        <tr key={it.id}><td><strong>{it.produto_nome}</strong></td><td>{it.unidade}</td><td style={{ fontWeight: 700 }}>{it.quantidade_contada}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : (
            <div className="empty" style={{ padding: '60px 0' }}>
              <History size={36} />
              <div style={{ marginTop: 8, fontWeight: 600 }}>Selecione uma data para ver o histórico</div>
            </div>
          )}
        </div>
      </div>

      {showForm && (
        <div className="ov open" onClick={() => setShowForm(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="mhd"><span className="mtt">Criar Histórico de Contagem</span><button className="mx" onClick={() => setShowForm(false)}>✕</button></div>
            <div className="mbd">
              <div className="fg"><label className="fl">Data</label><input type="date" className="inp" value={formData} onChange={e => setFormData(e.target.value)} /></div>
              <div className="fg"><label className="fl">Tipo</label>
                <select className="sel" value={formTipo} onChange={e => setFormTipo(e.target.value as typeof formTipo)}>
                  <option value="regular">Contagem regular</option>
                  <option value="fechamento">Contagem de fechamento</option>
                  <option value="abertura">Contagem de abertura</option>
                </select>
              </div>
            </div>
            <div className="mft">
              <button className="btn bo" onClick={() => setShowForm(false)}>Cancelar</button>
              <button className="btn bp" onClick={criar} disabled={saving}>{saving ? 'Criando...' : 'Criar histórico'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Tab Movimentações ──────────────────────────────────────

function TabMovimentacoes({ loja }: { loja: string }) {
  const { user } = useAuth()
  const { lojas } = useLoja()
  const { toast } = useToast()
  const [dias, setDias] = useState<string[]>([])
  const [diaSel, setDiaSel] = useState<string | null>(null)
  const [movs, setMovs] = useState<EstoqueMovimentacao[]>([])
  const [docs, setDocs] = useState<Record<string, { anexo_url: string | null; numero_nota: string | null; fornecedor: string | null; data_recebimento: string | null }>>({})
  const [loading, setLoading] = useState(true)
  const [loadingMovs, setLoadingMovs] = useState(false)
  const [showModal, setShowModal] = useState(false)
  const [produtos, setProdutos] = useState<EstoqueProduto[]>([])
  const [form, setForm] = useState({ produto_id: '', produto_nome: '', tipo: 'entrada' as 'entrada' | 'saida', quantidade: '', motivo: '', setor_destino: '', tipo_saida: '', responsavel: '', custo: '' })
  const [evid, setEvid] = useState('')
  const [evidBusy, setEvidBusy] = useState(false)
  const [ctrlLojas, setCtrlLojas] = useState<Set<string>>(new Set())
  useEffect(() => { lojasComControle().then(setCtrlLojas) }, [])
  const subirEvidencia = async (f: File) => {
    setEvidBusy(true)
    try {
      const ext = (f.name.split('.').pop() || 'jpg').toLowerCase()
      const path = `estoque/evidencias/${crypto.randomUUID()}.${ext}`
      const { error } = await (supabase as any).storage.from('anexos').upload(path, f, { upsert: true, contentType: f.type })
      if (error) { toast('Erro ao enviar a foto: ' + error.message, 'error'); setEvidBusy(false); return }
      setEvid(`${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/anexos/${path}`)
    } catch { toast('Erro ao enviar a foto.', 'error') }
    setEvidBusy(false)
  }
  const [saving, setSaving] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [d, p] = await Promise.all([fetchEstoqueMovimentacoesDias(loja), fetchEstoqueProdutos(loja)])
      setDias(d)
      setProdutos(p)
    } catch {}
    setLoading(false)
  }, [loja])

  useEffect(() => { load() }, [load])

  const selecionarDia = async (dia: string) => {
    setDiaSel(dia)
    setLoadingMovs(true)
    try {
      const ms = await fetchEstoqueMovimentacoes(loja, dia)
      setMovs(ms)
      const ids = ms.map(m => m.recebimento_id).filter(Boolean) as string[]
      setDocs(ids.length ? await fetchRecebimentoDocs(ids) : {})
    } catch {}
    setLoadingMovs(false)
  }

  const registrar = async () => {
    if (!form.produto_nome || !form.quantidade) return
    const prodCheck = produtos.find(p => p.id === form.produto_id)
    const controlada = !!prodCheck && ctrlLojas.has(prodCheck.loja)
    if (form.tipo === 'entrada' && controlada && prodCheck) {
      // loja com controle: entrada manual só autorizada por gestor/admin, com tipo e motivo; o servidor valida quem pode
      if (!form.tipo_saida) { toast('Escolha o tipo da entrada manual.', 'error'); return }
      if (!form.motivo.trim()) { toast('Informe o motivo da entrada manual.', 'error'); return }
      setSaving(true)
      const { error } = await (supabase as any).rpc('estoque_entrada_manual', { p_produto: prodCheck.id, p_qtd: parseFloat(form.quantidade), p_custo: parseFloat(form.custo) || 0, p_tipo: form.tipo_saida, p_motivo: form.motivo })
      setSaving(false)
      if (error) { toast(error.message.includes('gestor') ? MSG_ENTRADA_SO_RECEBIMENTO + ' Peça a um gestor para autorizar.' : 'Erro: ' + error.message, 'error'); return }
      setShowModal(false); setEvid('')
      setForm({ produto_id: '', produto_nome: '', tipo: 'entrada', quantidade: '', motivo: '', setor_destino: '', tipo_saida: '', responsavel: '', custo: '' })
      toast('Entrada manual autorizada e registrada.')
      await load(); return
    }
    if (form.tipo === 'saida' && controlada) {
      if (!form.tipo_saida) { toast('Informe a finalidade da saída.', 'error'); return }
      if (!form.setor_destino) { toast('Informe a área responsável.', 'error'); return }
      if (!form.motivo.trim()) { toast('Informe o motivo da saída.', 'error'); return }
      if (form.tipo_saida === 'desvio_ajuste' && !evid) { toast('Desvio ou ajuste exige foto ou evidência.', 'error'); return }
    }
    setSaving(true)
    try {
      const prod = produtos.find(p => p.id === form.produto_id)
      const qtd = parseFloat(form.quantidade)
      // Constrói motivo estruturado para saídas
      const motivoParts: string[] = []
      if (form.tipo === 'saida') {
        if (form.tipo_saida) motivoParts.push(FINALIDADES.find(f => f.v === form.tipo_saida)?.l.split(' (')[0] || form.tipo_saida)
        if (form.setor_destino) motivoParts.push(`Setor: ${form.setor_destino}`)
        if (form.responsavel) motivoParts.push(`Resp: ${form.responsavel}`)
      }
      if (form.motivo) motivoParts.push(form.motivo)
      await insertEstoqueMovimentacao({
        loja: loja === 'Todas as Lojas' ? (lojas[0] || loja) : loja,
        produto_id: form.produto_id || null,
        produto_nome: form.produto_nome,
        tipo: form.tipo,
        quantidade: qtd,
        unidade: prod?.gramatura.replace('(s)', '') || 'un',
        motivo: motivoParts.join(' | ') || null,
        created_by: form.tipo === 'saida' && form.responsavel ? form.responsavel : (user?.name || null),
        ...(form.tipo === 'saida' ? { finalidade: form.tipo_saida || null, area: form.setor_destino || null, evidencia_url: evid || null } : {}),
      })
      // Atualiza nivel_atual do produto no Supabase
      if (prod && form.produto_id) {
        const delta = form.tipo === 'entrada' ? qtd : -qtd
        const novoNivel = Math.max(0, prod.nivel_atual + delta)
        await updateEstoqueProduto(form.produto_id, { nivel_atual: novoNivel })
      }
      setShowModal(false)
      setEvid('')
      setForm({ produto_id: '', produto_nome: '', tipo: 'entrada', quantidade: '', motivo: '', setor_destino: '', tipo_saida: '', responsavel: '', custo: '' })
      toast('Movimentação registrada!')
      await load()
      if (diaSel) await selecionarDia(diaSel)
    } catch (e) {
      console.error(e)
      toast('Erro ao registrar movimentação. Tente novamente.', 'error')
    }
    setSaving(false)
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 14 }}>
        <div>
          <div className="sec-tt">Suas movimentações</div>
          <div className="sec-sub">Histórico de todos os produtos que foram atualizados.</div>
        </div>
        <button className="btn bp bsm" onClick={() => setShowModal(true)}><Plus size={11} /> Registrar Movimentação</button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 16 }}>
        <div className="card" style={{ padding: 15 }}>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 12 }}>Movimentações</div>
          {loading ? <div className="empty"><Loader size={18} className="spin" /></div> : dias.length === 0 ? (
            <div style={{ fontSize: 11, color: 'var(--muted)', textAlign: 'center' }}>Nenhuma movimentação</div>
          ) : dias.map(d => (
            <button key={d} onClick={() => selecionarDia(d)} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              width: '100%', padding: '9px 12px', borderRadius: 7, border: `1px solid ${diaSel === d ? 'var(--bordo-l)' : 'var(--border)'}`,
              background: diaSel === d ? 'var(--bordo-bg)' : '#fff', color: diaSel === d ? 'var(--bordo)' : 'var(--text)',
              fontWeight: 600, fontSize: 12.5, cursor: 'pointer', marginBottom: 5,
            }}>
              {new Date(d + 'T12:00:00').toLocaleDateString('pt-BR')} <ChevronRight size={13} />
            </button>
          ))}
        </div>

        <div className="card" style={{ padding: 15 }}>
          {diaSel ? (
            <>
              <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 12 }}>
                Histórico de {new Date(diaSel + 'T12:00:00').toLocaleDateString('pt-BR')}
              </div>
              {loadingMovs ? <div className="empty"><Loader size={18} className="spin" /></div> : movs.length === 0 ? (
                <div className="empty"><ArrowLeftRight size={28} /><div>Nenhuma movimentação neste dia</div></div>
              ) : movs.map((m, i) => (
                <div key={i} className="sl-i">
                  <div className="sl-ico" style={{ background: m.tipo === 'entrada' ? '#D1FAE5' : '#FEE2E2' }}>
                    {m.tipo === 'entrada' ? <CheckCircle size={11} style={{ color: 'var(--success)' }} /> : <XCircle size={11} style={{ color: 'var(--danger)' }} />}
                  </div>
                  <div style={{ fontSize: 12 }}>
                    Foi <span style={{ color: m.tipo === 'entrada' ? 'var(--success)' : 'var(--danger)', fontWeight: 600 }}>
                      {m.tipo === 'entrada' ? 'adicionado' : 'removido'}
                    </span>{' '}
                    <strong>{m.quantidade} {m.unidade}</strong> de <strong>{m.produto_nome}</strong> na filial{' '}
                    <span style={{ color: 'var(--blue)', fontWeight: 500 }}>{m.loja}</span>.
                    {m.motivo && <span style={{ color: 'var(--muted)', fontSize: 10 }}> ({m.motivo})</span>}
                    {m.recebimento_id && (() => { const d = docs[m.recebimento_id!]; return d?.anexo_url
                      ? <a href={d.anexo_url} target="_blank" rel="noreferrer" style={{ display: 'inline-flex', alignItems: 'center', gap: 3, marginLeft: 6, fontSize: 11, fontWeight: 600, color: 'var(--bordo)', textDecoration: 'none', background: 'var(--bordo-bg)', padding: '1px 7px', borderRadius: 20 }} title={`Nota ${d.numero_nota || ''} · ${d.fornecedor || ''}`}>📎 Ver documento fiscal{d.numero_nota ? ` (NF ${d.numero_nota})` : ''}</a>
                      : <span style={{ marginLeft: 6, fontSize: 10, color: 'var(--muted)' }}>📎 recebimento{d?.numero_nota ? ` NF ${d.numero_nota}` : ''}</span> })()}
                  </div>
                </div>
              ))}
            </>
          ) : (
            <div className="empty" style={{ padding: '60px 0' }}>
              <ArrowLeftRight size={36} />
              <div style={{ marginTop: 8, fontWeight: 600 }}>Selecione uma data para ver o histórico</div>
            </div>
          )}
        </div>
      </div>

      {showModal && (
        <div className="ov open" onClick={() => setShowModal(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <div className="mhd"><span className="mtt">Registrar Movimentação</span><button className="mx" onClick={() => setShowModal(false)}>✕</button></div>
            <div className="mbd">
              <div className="fg"><label className="fl">Produto <span className="rq">*</span></label>
                <select className="sel" value={form.produto_id} onChange={e => {
                  const p = produtos.find(x => x.id === e.target.value)
                  setForm(f => ({ ...f, produto_id: e.target.value, produto_nome: p?.nome || '' }))
                }}>
                  <option value="">Selecione um produto</option>
                  {produtos.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}
                </select>
              </div>
              <div className="g2">
                <div className="fg"><label className="fl">Tipo</label>
                  <select className="sel" value={form.tipo} onChange={e => setForm(f => ({ ...f, tipo: e.target.value as 'entrada' | 'saida', tipo_saida: '' }))}>
                    <option value="entrada">Entrada</option>
                    <option value="saida">Saída</option>
                  </select>
                </div>
                <div className="fg"><label className="fl">Quantidade <span className="rq">*</span></label>
                  <input type="number" className="inp" value={form.quantidade} onChange={e => setForm(f => ({ ...f, quantidade: e.target.value }))} />
                </div>
              </div>
              {form.tipo === 'entrada' && (() => { const pr = produtos.find(p => p.id === form.produto_id); return pr && ctrlLojas.has(pr.loja) ? (
                <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 8, padding: 10, marginBottom: 10, fontSize: 12.5 }}>
                  <b>Entrada manual autorizada</b> — esta loja recebe mercadoria pelo Recebimento Inteligente. A entrada manual só vale para gestor/admin, com tipo e motivo, e fica registrada com quem autorizou.
                  <div className="g2" style={{ marginTop: 8 }}>
                    <div className="fg"><label className="fl">Tipo da entrada <span className="rq">*</span></label>
                      <select className="sel" value={form.tipo_saida} onChange={e => setForm(f => ({ ...f, tipo_saida: e.target.value }))}><option value="">Selecione...</option>{TIPOS_ENTRADA_MANUAL.map(t => <option key={t.v} value={t.v}>{t.l}</option>)}</select></div>
                    <div className="fg"><label className="fl">Custo unitário (R$)</label><input type="number" className="inp" value={form.custo} onChange={e => setForm(f => ({ ...f, custo: e.target.value }))} placeholder="usa o custo atual se vazio" /></div>
                  </div>
                </div>) : null })()}
              {/* Campos extras para saída */}
              {form.tipo === 'saida' && (
                <>
                  <div className="g2">
                    <div className="fg">
                      <label className="fl">Finalidade da saída</label>
                      <select className="sel" value={form.tipo_saida} onChange={e => setForm(f => ({ ...f, tipo_saida: e.target.value }))}>
                        <option value="">Selecione...</option>
                        {FINALIDADES.map(f => <option key={f.v} value={f.v}>{f.l}</option>)}
                      </select>
                    </div>
                    <div className="fg">
                      <label className="fl">Setor de destino</label>
                      <select className="sel" value={form.setor_destino} onChange={e => setForm(f => ({ ...f, setor_destino: e.target.value }))}>
                        <option value="">Selecione...</option>
                        {['Cozinha','Salão','Balcão','Bar','Administrativo','Limpeza','Manutenção','Outro'].map(s => <option key={s}>{s}</option>)}
                      </select>
                    </div>
                  </div>
                  {(form.tipo_saida === 'desvio_ajuste' || form.tipo_saida === 'desperdicio') && (
                    <div className="fg"><label className="fl">Foto ou evidência {form.tipo_saida === 'desvio_ajuste' ? <span className="rq">*</span> : '(recomendada)'}</label>
                      <input type="file" accept="image/*,video/*" onChange={e => e.target.files?.[0] && subirEvidencia(e.target.files[0])} />
                      {evidBusy && <span style={{ fontSize: 11, color: 'var(--muted)' }}> enviando…</span>}
                      {evid && <span style={{ fontSize: 11, color: 'var(--success)' }}> ✓ anexada</span>}
                    </div>
                  )}
                  <div className="fg">
                    <label className="fl"><User size={11} style={{ display:'inline', marginRight:3 }} />Responsável pela retirada</label>
                    <input className="inp" placeholder="Nome de quem retirou..." value={form.responsavel} onChange={e => setForm(f => ({ ...f, responsavel: e.target.value }))} />
                  </div>
                </>
              )}
              <div className="fg"><label className="fl">Observação / Motivo</label>
                <input className="inp" placeholder={form.tipo === 'saida' ? 'Ex: Reposição do turno, pedido especial...' : 'Ex: Compra, reposição automática...'} value={form.motivo} onChange={e => setForm(f => ({ ...f, motivo: e.target.value }))} />
              </div>
            </div>
            <div className="mft">
              <button className="btn bo" onClick={() => setShowModal(false)}>Cancelar</button>
              <button className="btn bp" onClick={registrar} disabled={saving}>{saving ? 'Salvando...' : 'Registrar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ── Tab Contagem ───────────────────────────────────────────

function TabContagem({ loja }: { loja: string }) {
  const { user } = useAuth()
  const { lojas } = useLoja()
  const { toast } = useToast()
  const [produtos, setProdutos] = useState<EstoqueProduto[]>([])
  const [loading, setLoading] = useState(true)
  const [tipo, setTipo] = useState<'regular' | 'fechamento' | 'abertura'>('regular')
  const [categoria, setCategoria] = useState('')
  const [contagens, setContagens] = useState<Record<string, number>>({})
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)

  useEffect(() => {
    setLoading(true)
    fetchEstoqueProdutos(loja).then(p => {
      setProdutos(p)
      setContagens(Object.fromEntries(p.map(x => [x.id, 0])))
    }).catch(() => {}).finally(() => setLoading(false))
  }, [loja])

  const filtrados = produtos.filter(p => !categoria || p.categoria === categoria)

  const salvar = async () => {
    setSaving(true)
    try {
      const lojaReal = loja === 'Todas as Lojas' ? (lojas[0] || loja) : loja
      const contagem = await insertEstoqueContagem({ loja: lojaReal, tipo, data_contagem: new Date().toISOString().slice(0, 10), created_by: user?.name || null })
      const itens: Omit<EstoqueContagemItem, 'id' | 'created_at'>[] = filtrados
        .filter(p => (contagens[p.id] ?? 0) >= 0)
        .map(p => ({
          contagem_id: contagem.id,
          produto_id: p.id,
          produto_nome: p.nome,
          quantidade_contada: contagens[p.id] ?? 0,
          unidade: p.gramatura.replace('(s)', ''),
        }))
      if (itens.length) await upsertEstoqueContagemItens(itens)
      // Atualiza nivel_atual de cada produto com a quantidade contada
      await Promise.all(
        filtrados.map(p =>
          updateEstoqueProduto(p.id, { nivel_atual: contagens[p.id] ?? 0 })
        )
      )
      setSaved(true)
      toast('Contagem salva com sucesso!')
      setTimeout(() => setSaved(false), 3000)
    } catch (e) {
      console.error(e)
      toast('Erro ao salvar contagem. Tente novamente.', 'error')
    }
    setSaving(false)
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
        <div>
          <div className="sec-tt">Contagem de Estoque</div>
          <div className="sec-sub">Preencha os campos abaixo para fazer uma contagem de estoque</div>
        </div>
        <button className="btn bo" onClick={() => window.print()}><Download size={11} /> Baixar PDF</button>
      </div>

      <div className="card" style={{ padding: 15, marginBottom: 14 }}>
        <div className="g2" style={{ marginBottom: 11 }}>
          <div className="fg" style={{ marginBottom: 0 }}>
            <label className="fl">Tipo de contagem</label>
            <select className="sel" value={tipo} onChange={e => setTipo(e.target.value as typeof tipo)}>
              <option value="regular">Contagem regular</option>
              <option value="fechamento">Contagem de fechamento</option>
              <option value="abertura">Contagem de abertura</option>
            </select>
          </div>
          <div className="fg" style={{ marginBottom: 0 }}>
            <label className="fl">Categoria</label>
            <div style={{ display: 'flex', gap: 6 }}>
              <select className="sel" value={categoria} onChange={e => setCategoria(e.target.value)} style={{ flex: 1 }}>
                <option value="">Todas</option>
                {CATEGORIAS.map(c => <option key={c}>{c}</option>)}
              </select>
              {categoria && <button className="btn bo bsm" onClick={() => setCategoria('')}>Limpar</button>}
            </div>
          </div>
        </div>
      </div>

      {saved && <div className="al al-g" style={{ marginBottom: 12 }}><CheckCircle size={13} /> Contagem salva com sucesso!</div>}

      <div className="card">
        {loading ? (
          <div className="empty"><Loader size={24} className="spin" /></div>
        ) : (
          <div className="tw">
            <table>
              <thead><tr><th>Produto</th><th>Unidade de Medida</th><th style={{ width: 160 }}>Contagem</th></tr></thead>
              <tbody>
                {filtrados.map(p => (
                  <tr key={p.id}>
                    <td><strong>{p.nome}</strong><div style={{ fontSize: 10, color: 'var(--muted)' }}>{p.categoria}</div></td>
                    <td style={{ color: 'var(--muted)' }}>{p.gramatura.replace('(s)', '')}</td>
                    <td>
                      <input type="number" className="inp" style={{ padding: '4px 8px', fontSize: 12 }} min={0}
                        value={contagens[p.id] ?? 0}
                        onChange={e => setContagens(prev => ({ ...prev, [p.id]: parseFloat(e.target.value) || 0 }))}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div style={{ padding: '12px 15px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'flex-end' }}>
          <button className="btn bp" onClick={salvar} disabled={saving || loading}>
            <ClipboardList size={11} /> {saving ? 'Salvando...' : 'Salvar Contagem'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Tab Alertas Críticos ────────────────────────────────────

function TabAlertas({ loja }: { loja: string }) {
  const [produtos, setProdutos] = useState<EstoqueProduto[]>([])
  const [loading, setLoading] = useState(true)
  const [filtro, setFiltro] = useState<'critico' | 'repor' | 'todos'>('critico')

  useEffect(() => {
    setLoading(true)
    fetchEstoqueProdutos(loja)
      .then(p => setProdutos(p.filter(x => x.ativo)))
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [loja])

  const criticos = produtos.filter(p => nivelStatus(p) === 'Crítico')
  const repor    = produtos.filter(p => nivelStatus(p) === 'Repor')
  const alerta   = filtro === 'critico' ? criticos : filtro === 'repor' ? repor : [...criticos, ...repor]

  const gerarMsgWpp = (lista: EstoqueProduto[]) => {
    const linhas = lista.map(p => {
      const sug = Math.max(0, p.nivel_ideal - p.nivel_atual)
      return `• ${p.nome} | Atual: ${p.nivel_atual} | Mínimo: ${p.nivel_minimo} | Sugestão reposição: ${sug.toFixed(1)} | Preço unit.: R$ ${p.preco_unitario.toFixed(2)}`
    }).join('\n')
    return encodeURIComponent(`*ALERTA DE ESTOQUE CRÍTICO — ${loja}*\n\n${linhas}\n\nData: ${new Date().toLocaleDateString('pt-BR')}`)
  }

  const gerarMsgEmail = (lista: EstoqueProduto[]) => {
    const linhas = lista.map(p => {
      const sug = Math.max(0, p.nivel_ideal - p.nivel_atual)
      return `- ${p.nome}: atual ${p.nivel_atual} / mínimo ${p.nivel_minimo} / sugestão reposição ${sug.toFixed(1)} un. / R$ ${p.preco_unitario.toFixed(2)} unit.`
    }).join('%0D%0A')
    return `mailto:?subject=Alerta%20Estoque%20Crítico%20—%20${encodeURIComponent(loja)}&body=Olá,%0D%0A%0D%0AOs%20seguintes%20produtos%20estão%20com%20estoque%20crítico:%0D%0A%0D%0A${linhas}%0D%0A%0D%0AData:%20${new Date().toLocaleDateString('pt-BR')}`
  }

  if (loading) return <div className="empty"><Loader size={22} className="spin" /></div>

  return (
    <div>
      {/* Resumo */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 12, marginBottom: 16 }}>
        <div className="card" style={{ padding: '14px 16px', borderLeft: '3px solid var(--danger)', cursor: 'pointer', background: filtro === 'critico' ? '#FEF2F2' : undefined }}
          onClick={() => setFiltro(filtro === 'critico' ? 'todos' : 'critico')}>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>🔴 Estoque Crítico</div>
          <div style={{ fontWeight: 900, fontSize: 26, color: 'var(--danger)' }}>{criticos.length}</div>
          <div style={{ fontSize: 10, color: 'var(--muted)' }}>abaixo do mínimo</div>
        </div>
        <div className="card" style={{ padding: '14px 16px', borderLeft: '3px solid var(--warning)', cursor: 'pointer', background: filtro === 'repor' ? '#FFFBEB' : undefined }}
          onClick={() => setFiltro(filtro === 'repor' ? 'todos' : 'repor')}>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>🟡 Reposição Sugerida</div>
          <div style={{ fontWeight: 900, fontSize: 26, color: 'var(--warning)' }}>{repor.length}</div>
          <div style={{ fontSize: 10, color: 'var(--muted)' }}>abaixo de 150% do mínimo</div>
        </div>
        <div className="card" style={{ padding: '14px 16px', borderLeft: '3px solid var(--success)' }}>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>✅ Estoque Ok/Ideal</div>
          <div style={{ fontWeight: 900, fontSize: 26, color: 'var(--success)' }}>
            {produtos.filter(p => nivelStatus(p) === 'Ok' || nivelStatus(p) === 'Ideal').length}
          </div>
          <div style={{ fontSize: 10, color: 'var(--muted)' }}>dentro do esperado</div>
        </div>
      </div>

      {/* Ações em massa */}
      {alerta.length > 0 && (
        <div className="card" style={{ marginBottom: 16, padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
          <div>
            <strong style={{ fontSize: 13 }}>
              {filtro === 'critico' ? '🔴 Produtos Críticos' : filtro === 'repor' ? '🟡 Produtos para Repor' : '⚠️ Todos com Alerta'}
            </strong>
            <span style={{ fontSize: 11, color: 'var(--muted)', marginLeft: 8 }}>{alerta.length} produto(s)</span>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <a
              href={`https://wa.me/?text=${gerarMsgWpp(alerta)}`}
              target="_blank" rel="noopener noreferrer"
              style={{ display: 'flex', alignItems: 'center', gap: 5, background: '#25D366', color: '#fff', padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 700, textDecoration: 'none' }}>
              <MessageCircle size={13} /> WhatsApp
            </a>
            <a
              href={gerarMsgEmail(alerta)}
              style={{ display: 'flex', alignItems: 'center', gap: 5, background: 'var(--bordo)', color: '#fff', padding: '7px 14px', borderRadius: 8, fontSize: 12, fontWeight: 700, textDecoration: 'none' }}>
              <Mail size={13} /> E-mail
            </a>
          </div>
        </div>
      )}

      {alerta.length === 0 ? (
        <div className="card" style={{ textAlign: 'center', padding: '48px 24px' }}>
          <CheckCircle size={36} style={{ color: 'var(--success)', opacity: .5, display: 'block', margin: '0 auto 12px' }} />
          <div style={{ fontWeight: 700, fontSize: 14, color: 'var(--text)' }}>
            {filtro === 'todos' ? 'Nenhum produto em alerta!' : `Nenhum produto na categoria "${filtro === 'critico' ? 'Crítico' : 'Repor'}"`}
          </div>
          <div style={{ fontSize: 12, color: 'var(--muted)', marginTop: 4 }}>Estoque está dentro dos parâmetros esperados.</div>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px,1fr))', gap: 12 }}>
          {alerta.map(p => {
            const st = nivelStatus(p)
            const sug = Math.max(0, p.nivel_ideal - p.nivel_atual)
            const pct = p.nivel_ideal > 0 ? Math.min(100, (p.nivel_atual / p.nivel_ideal) * 100) : 0
            const cor = st === 'Crítico' ? 'var(--danger)' : 'var(--warning)'
            const bg  = st === 'Crítico' ? '#FEF2F2' : '#FFFBEB'
            return (
              <div key={p.id} className="card" style={{ padding: '14px 16px', borderLeft: `3px solid ${cor}`, background: bg }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 8 }}>
                  <div>
                    <div style={{ fontWeight: 800, fontSize: 13 }}>{p.nome}</div>
                    <div style={{ fontSize: 10, color: 'var(--muted)' }}>{p.categoria} · {p.gramatura}</div>
                  </div>
                  <span className={`badge ${NIVEL_BADGE[st]}`}>{st}</span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 11, marginBottom: 10 }}>
                  <div style={{ background: '#fff', padding: '6px 10px', borderRadius: 7, border: '1px solid var(--border)' }}>
                    <div style={{ color: 'var(--muted)' }}>Atual</div>
                    <div style={{ fontWeight: 800, fontSize: 16, color: cor }}>{p.nivel_atual}</div>
                  </div>
                  <div style={{ background: '#fff', padding: '6px 10px', borderRadius: 7, border: '1px solid var(--border)' }}>
                    <div style={{ color: 'var(--muted)' }}>Mínimo</div>
                    <div style={{ fontWeight: 800, fontSize: 16 }}>{p.nivel_minimo}</div>
                  </div>
                  <div style={{ background: '#fff', padding: '6px 10px', borderRadius: 7, border: '1px solid var(--border)' }}>
                    <div style={{ color: 'var(--muted)' }}>Ideal</div>
                    <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--success)' }}>{p.nivel_ideal}</div>
                  </div>
                  <div style={{ background: '#fff', padding: '6px 10px', borderRadius: 7, border: '1px solid var(--border)' }}>
                    <div style={{ color: 'var(--muted)' }}>Sugestão repor</div>
                    <div style={{ fontWeight: 800, fontSize: 16, color: 'var(--bordo)' }}>{sug.toFixed(1)}</div>
                  </div>
                </div>

                <div style={{ background: '#fff', borderRadius: 5, height: 7, marginBottom: 8 }}>
                  <div style={{ background: cor, height: 7, borderRadius: 5, width: `${pct}%`, transition: 'width .3s' }} />
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ fontSize: 11, color: 'var(--muted)' }}>
                    R$ {p.preco_unitario.toFixed(2)} / un.
                    {sug > 0 && <span style={{ color: 'var(--bordo)', fontWeight: 700, marginLeft: 6 }}>
                      Custo est.: R$ {(sug * p.preco_unitario).toFixed(2)}
                    </span>}
                  </div>
                  <div style={{ display: 'flex', gap: 5 }}>
                    <a href={`https://wa.me/?text=${gerarMsgWpp([p])}`} target="_blank" rel="noopener noreferrer"
                      style={{ background: '#25D366', color: '#fff', padding: '4px 8px', borderRadius: 6, fontSize: 10, fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 3 }}>
                      <MessageCircle size={10} /> WPP
                    </a>
                    <a href={gerarMsgEmail([p])}
                      style={{ background: 'var(--bordo)', color: '#fff', padding: '4px 8px', borderRadius: 6, fontSize: 10, fontWeight: 700, textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 3 }}>
                      <Mail size={10} /> Email
                    </a>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}

// ── Tab Análise de Consumo ─────────────────────────────────

function TabAnalise({ loja }: { loja: string }) {
  const [periodo, setPeriodo] = useState<30 | 60 | 90 | 180>(30)
  const [movs, setMovs] = useState<EstoqueMovimentacao[]>([])
  const [produtos, setProdutos] = useState<EstoqueProduto[]>([])
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    setLoading(true)
    const fim = new Date().toISOString().slice(0, 10)
    const ini = new Date(Date.now() - periodo * 86400000).toISOString().slice(0, 10)
    try {
      const [m, p] = await Promise.all([
        fetchEstoqueMovimentacoesRange(loja, ini, fim),
        fetchEstoqueProdutos(loja),
      ])
      setMovs(m); setProdutos(p)
    } catch {}
    setLoading(false)
  }, [loja, periodo])

  useEffect(() => { load() }, [load])

  const saidasPorProduto = useMemo(() => {
    const map: Record<string, { nome: string; qtdTotal: number; valorTotal: number }> = {}
    movs.filter(m => m.tipo === 'saida').forEach(m => {
      const prod = produtos.find(p => p.id === m.produto_id || p.nome.toLowerCase() === m.produto_nome.toLowerCase())
      const preco = prod?.preco_unitario ?? 0
      if (!map[m.produto_nome]) map[m.produto_nome] = { nome: m.produto_nome, qtdTotal: 0, valorTotal: 0 }
      map[m.produto_nome].qtdTotal += m.quantidade
      map[m.produto_nome].valorTotal += m.quantidade * preco
    })
    return Object.values(map).sort((a, b) => b.valorTotal - a.valorTotal)
  }, [movs, produtos])

  const curvaABC = useMemo(() => {
    const total = saidasPorProduto.reduce((s, p) => s + p.valorTotal, 0)
    let acum = 0
    return saidasPorProduto.map(p => {
      acum += p.valorTotal
      const pctAcum = total > 0 ? (acum / total) * 100 : 0
      const classe = pctAcum <= 80 ? 'A' : pctAcum <= 95 ? 'B' : 'C'
      return { ...p, classe, pctAcum, pctInd: total > 0 ? (p.valorTotal / total) * 100 : 0 }
    })
  }, [saidasPorProduto])

  const produtosParados = useMemo(() => {
    const comSaida = new Set(movs.filter(m => m.tipo === 'saida').map(m => m.produto_nome.toLowerCase()))
    return produtos.filter(p => !comSaida.has(p.nome.toLowerCase()) && p.nivel_atual > 0)
  }, [movs, produtos])

  const previsoes = useMemo(() => {
    return curvaABC.slice(0, 15).map(p => {
      const prod = produtos.find(x => x.nome.toLowerCase() === p.nome.toLowerCase())
      const consumoDiario = p.qtdTotal / periodo
      const diasRestantes = prod && consumoDiario > 0 ? Math.floor(prod.nivel_atual / consumoDiario) : null
      return { ...p, prod, consumoDiario, diasRestantes }
    }).filter(p => p.prod)
  }, [curvaABC, produtos, periodo])

  const totalEntradas = movs.filter(m => m.tipo === 'entrada').reduce((s, m) => s + m.quantidade, 0)
  const totalSaidas = movs.filter(m => m.tipo === 'saida').reduce((s, m) => s + m.quantidade, 0)
  const maxSaida = saidasPorProduto[0]?.valorTotal ?? 1

  const COR_ABC: Record<string, string> = { A: '#7B1835', B: '#2563EB', C: '#64748B' }

  if (loading) return <div className="empty"><Loader size={28} className="spin" /></div>

  return (
    <div>
      {/* Header + Período */}
      <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:16, flexWrap:'wrap', gap:8 }}>
        <div>
          <div className="sec-tt">Análise de Consumo</div>
          <div className="sec-sub">Curva ABC, previsão de reposição e produtos parados</div>
        </div>
        <div style={{ display:'flex', gap:6, alignItems:'center' }}>
          {([30,60,90,180] as const).map(p => (
            <button key={p} onClick={() => setPeriodo(p)}
              className={`btn bsm ${periodo === p ? 'bp' : 'bo'}`} style={{ minWidth:50 }}>
              {p}d
            </button>
          ))}
          <button className="btn bo bsm" onClick={load}><RefreshCw size={11} /></button>
        </div>
      </div>

      {/* KPIs */}
      <div className="kpi-grid" style={{ marginBottom:16 }}>
        <div className="kpi">
          <div className="kpi-ac" style={{ background:'var(--bordo)' }} />
          <div className="kpi-lbl">Movimentações</div>
          <div className="kpi-val">{movs.length}</div>
          <div className="kpi-sub">nos últimos {periodo} dias</div>
        </div>
        <div className="kpi">
          <div className="kpi-ac" style={{ background:'var(--success)' }} />
          <div className="kpi-lbl">Total Entradas</div>
          <div className="kpi-val" style={{ color:'var(--success)', fontSize:20 }}>{totalEntradas.toLocaleString('pt-BR')}</div>
          <div className="kpi-sub">unidades recebidas</div>
        </div>
        <div className="kpi">
          <div className="kpi-ac" style={{ background:'var(--danger)' }} />
          <div className="kpi-lbl">Total Saídas</div>
          <div className="kpi-val" style={{ color:'var(--danger)', fontSize:20 }}>{totalSaidas.toLocaleString('pt-BR')}</div>
          <div className="kpi-sub">unidades consumidas</div>
        </div>
        <div className="kpi">
          <div className="kpi-ac" style={{ background:'var(--warning)' }} />
          <div className="kpi-lbl">Produtos Parados</div>
          <div className="kpi-val" style={{ color: produtosParados.length > 0 ? 'var(--warning)' : 'var(--muted)' }}>{produtosParados.length}</div>
          <div className="kpi-sub">sem saída no período</div>
        </div>
      </div>

      <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fit, minmax(300px, 1fr))', gap:16, marginBottom:16 }}>
        {/* Top Consumo */}
        <div className="card">
          <div className="card-hd">
            <span className="card-tt"><TrendingUp size={13} style={{ display:'inline', marginRight:4 }} />Top Produtos por Consumo</span>
          </div>
          {saidasPorProduto.length === 0 ? (
            <div className="empty" style={{ padding:'24px 0', fontSize:12 }}>Nenhuma saída registrada</div>
          ) : (
            <div style={{ padding:'4px 0' }}>
              {saidasPorProduto.slice(0, 10).map((p, i) => (
                <div key={p.nome} style={{ display:'flex', alignItems:'center', gap:10, padding:'7px 14px', borderBottom: i < 9 ? '1px solid var(--border)' : 'none' }}>
                  <div style={{ width:22, height:22, borderRadius:6, background:'var(--bordo-bg)', display:'flex', alignItems:'center', justifyContent:'center', fontSize:10, fontWeight:800, color:'var(--bordo)', flexShrink:0 }}>{i+1}</div>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:12, fontWeight:700, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{p.nome}</div>
                    <div style={{ height:4, background:'var(--border)', borderRadius:99, marginTop:3, overflow:'hidden' }}>
                      <div style={{ height:'100%', width:`${Math.min(100,(p.valorTotal/maxSaida)*100)}%`, background:'var(--bordo)', borderRadius:99 }} />
                    </div>
                  </div>
                  <div style={{ textAlign:'right', flexShrink:0 }}>
                    <div style={{ fontSize:11, fontWeight:700 }}>{p.qtdTotal.toLocaleString('pt-BR')}</div>
                    {p.valorTotal > 0 && <div style={{ fontSize:10, color:'var(--muted)' }}>R$ {p.valorTotal.toFixed(0)}</div>}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Produtos Parados */}
        <div className="card">
          <div className="card-hd">
            <span className="card-tt"><AlertTriangle size={13} style={{ display:'inline', marginRight:4, color:'var(--warning)' }} />Produtos Parados ({produtosParados.length})</span>
          </div>
          {produtosParados.length === 0 ? (
            <div className="empty" style={{ padding:'24px 0', fontSize:12, color:'var(--success)' }}>✅ Nenhum produto parado</div>
          ) : (
            <div style={{ padding:'4px 0', maxHeight:280, overflowY:'auto' }}>
              {produtosParados.map((p, i) => (
                <div key={p.id} style={{ display:'flex', alignItems:'center', gap:10, padding:'7px 14px', borderBottom: i < produtosParados.length-1 ? '1px solid var(--border)' : 'none' }}>
                  <div style={{ flex:1, minWidth:0 }}>
                    <div style={{ fontSize:12, fontWeight:700 }}>{p.nome}</div>
                    <div style={{ fontSize:10, color:'var(--muted)' }}>{p.categoria} — estoque: {p.nivel_atual}</div>
                  </div>
                  {p.preco_unitario > 0 && (
                    <div style={{ fontSize:11, color:'var(--warning)', fontWeight:700, flexShrink:0 }}>
                      R$ {(p.nivel_atual * p.preco_unitario).toFixed(0)} parado
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Curva ABC */}
      {curvaABC.length > 0 && (
        <div className="card" style={{ marginBottom:16 }}>
          <div className="card-hd">
            <span className="card-tt"><BarChart2 size={13} style={{ display:'inline', marginRight:4 }} />Curva ABC de Produtos</span>
            <div style={{ display:'flex', gap:8, fontSize:11 }}>
              {(['A','B','C'] as const).map(c => (
                <span key={c} style={{ padding:'2px 8px', borderRadius:12, background: c==='A'?'#FEE2E2':c==='B'?'#DBEAFE':'#F1F5F9', color:COR_ABC[c], fontWeight:700 }}>
                  Classe {c}
                </span>
              ))}
            </div>
          </div>
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th style={{ width:40 }}>Classe</th>
                  <th>Produto</th>
                  <th style={{ textAlign:'right' }}>Qtd Consumida</th>
                  {curvaABC.some(p => p.valorTotal > 0) && <th style={{ textAlign:'right' }}>Valor (R$)</th>}
                  <th style={{ textAlign:'right' }}>% Individual</th>
                  <th style={{ textAlign:'right' }}>% Acumulado</th>
                </tr>
              </thead>
              <tbody>
                {curvaABC.slice(0, 30).map((p, i) => (
                  <tr key={i} style={{ background: p.classe==='A'?'#FFF5F5':p.classe==='B'?'#EFF6FF':undefined }}>
                    <td>
                      <span style={{ display:'inline-block', width:22, height:22, borderRadius:6, background:p.classe==='A'?'#FEE2E2':p.classe==='B'?'#DBEAFE':'#F1F5F9', color:COR_ABC[p.classe], fontWeight:800, fontSize:12, textAlign:'center', lineHeight:'22px' }}>
                        {p.classe}
                      </span>
                    </td>
                    <td style={{ fontSize:12, fontWeight: p.classe==='A'?700:400 }}>{p.nome}</td>
                    <td style={{ textAlign:'right', fontSize:12, fontWeight:600 }}>{p.qtdTotal.toLocaleString('pt-BR')}</td>
                    {curvaABC.some(x => x.valorTotal > 0) && <td style={{ textAlign:'right', fontSize:11, color:'var(--muted)' }}>{p.valorTotal > 0 ? `R$ ${p.valorTotal.toFixed(2)}` : '—'}</td>}
                    <td style={{ textAlign:'right', fontSize:11 }}>{p.pctInd.toFixed(1)}%</td>
                    <td style={{ textAlign:'right', fontSize:11, color:'var(--muted)' }}>{p.pctAcum.toFixed(1)}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Previsão de Reposição */}
      {previsoes.length > 0 && (
        <div className="card">
          <div className="card-hd">
            <span className="card-tt"><TrendingDown size={13} style={{ display:'inline', marginRight:4 }} />Previsão de Reposição</span>
            <span style={{ fontSize:11, color:'var(--muted)' }}>Baseado no consumo médio dos últimos {periodo} dias</span>
          </div>
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>Produto</th>
                  <th style={{ textAlign:'right' }}>Estoque Atual</th>
                  <th style={{ textAlign:'right' }}>Consumo/dia</th>
                  <th style={{ textAlign:'right' }}>Dias Restantes</th>
                  <th>Situação</th>
                </tr>
              </thead>
              <tbody>
                {previsoes.map((p, i) => {
                  const dias = p.diasRestantes
                  const cor = dias === null ? 'var(--muted)' : dias <= 3 ? 'var(--danger)' : dias <= 7 ? 'var(--warning)' : 'var(--success)'
                  const badge = dias === null ? '—' : dias <= 0 ? '🔴 Ruptura!' : dias <= 3 ? '🚨 Urgente' : dias <= 7 ? '⚠️ Repor' : '✅ OK'
                  return (
                    <tr key={i}>
                      <td style={{ fontSize:12, fontWeight:600 }}>{p.nome}</td>
                      <td style={{ textAlign:'right', fontSize:12 }}>{p.prod?.nivel_atual ?? '—'}</td>
                      <td style={{ textAlign:'right', fontSize:12 }}>{p.consumoDiario.toFixed(2)}/d</td>
                      <td style={{ textAlign:'right', fontSize:13, fontWeight:700, color:cor }}>{dias !== null ? `${dias}d` : '—'}</td>
                      <td><span style={{ fontSize:11, fontWeight:700 }}>{badge}</span></td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

// ── EstoquePage ────────────────────────────────────────────

// ── TabBaixaMassa — lançamento de várias saídas (consumo) de uma vez ──────────
const SETORES = ['Cozinha', 'Salão', 'Bar', 'Sushi', 'Produção', 'Confeitaria', 'Limpeza', 'Outros']
const SaidaRow = memo(function SaidaRow({ p, val, onCh }: { p: EstoqueProduto; val: string; onCh: (id: string, v: string) => void }) {
  const q = parseFloat(val) || 0
  const fica = Math.max(0, p.nivel_atual - q)
  return (
    <tr style={q > 0 ? { background: 'var(--bordo-bg)' } : undefined}>
      <td><strong>{p.nome}</strong><div style={{ fontSize: 10, color: 'var(--muted)' }}>{p.categoria} · {p.gramatura}</div></td>
      <td className="num">{p.nivel_atual}{q > 0 && <span style={{ color: 'var(--muted)', fontSize: 11 }}> → {fica}</span>}</td>
      <td><input type="number" min="0" step="0.01" className="inp" value={val} onChange={e => onCh(p.id, e.target.value)} placeholder="0" style={{ width: 100, textAlign: 'right' }} onClick={e => (e.target as HTMLInputElement).select()} /></td>
    </tr>
  )
})
function TabBaixaMassa({ loja }: { loja: string }) {
  const { lojas } = useLoja()
  const { user } = useAuth()
  const { toast } = useToast()
  const [produtos, setProdutos] = useState<EstoqueProduto[]>([])
  const [busca, setBusca] = useState('')
  const buscaDeb = useDebounce(busca, 200)
  const [categoria, setCategoria] = useState('')
  const [soSel, setSoSel] = useState(false)
  const [qtds, setQtds] = useState<Record<string, string>>({})
  const [setor, setSetor] = useState('Cozinha')
  const [resp, setResp] = useState(user?.name || '')
  const [data, setData] = useState(() => new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10))
  const [hora, setHora] = useState(() => new Date(Date.now() - 3 * 3600e3).toISOString().slice(11, 16))
  const [saving, setSaving] = useState(false)

  const lojaReal = loja === 'Todas as Lojas' ? (lojas[0] || loja) : loja
  const carregar = useCallback(() => { fetchEstoqueProdutos(lojaReal).then(setProdutos).catch(() => {}) }, [lojaReal])
  useEffect(() => { carregar() }, [carregar])

  const setQtd = useCallback((id: string, v: string) => setQtds(m => ({ ...m, [id]: v })), [])
  const cats = useMemo(() => Array.from(new Set(produtos.map(p => p.categoria).filter(Boolean))).sort((a, b) => a.localeCompare(b)), [produtos])
  const selecionados = useMemo(() => produtos.filter(p => parseFloat(qtds[p.id] || '') > 0), [produtos, qtds])
  const filtrados = useMemo(() => produtos
    .filter(p => !categoria || p.categoria === categoria)
    .filter(p => p.nome.toLowerCase().includes(buscaDeb.toLowerCase()))
    .filter(p => !soSel || parseFloat(qtds[p.id] || '') > 0)
    .sort((a, b) => a.nome.localeCompare(b.nome)), [produtos, categoria, buscaDeb, soSel, qtds])

  const registrar = async () => {
    if (!selecionados.length) { toast('Marque a quantidade nos produtos que saíram.', 'error'); return }
    setSaving(true)
    try {
      const createdAt = new Date(`${data}T${hora || '12:00'}:00-03:00`).toISOString()
      const motivo = ['Consumo', setor ? `Setor: ${setor}` : '', resp ? `Resp: ${resp}` : ''].filter(Boolean).join(' | ')
      for (const p of selecionados) {
        const qtd = parseFloat(qtds[p.id])
        await insertEstoqueMovimentacao({
          loja: lojaReal, produto_id: p.id, produto_nome: p.nome, tipo: 'saida',
          quantidade: qtd, unidade: (p.gramatura || '').replace('(s)', '') || 'un',
          motivo, created_by: resp || user?.name || null, setor, created_at: createdAt,
        } as unknown as Omit<EstoqueMovimentacao, 'id' | 'created_at'>)
        await updateEstoqueProduto(p.id, { nivel_atual: Math.max(0, p.nivel_atual - qtd) })
      }
      toast(`${selecionados.length} saída(s) registrada(s)! ✅`)
      setQtds({}); setSoSel(false); carregar()
    } catch (e) { console.error(e); toast('Erro ao registrar. Tente novamente.', 'error') }
    setSaving(false)
  }

  return (
    <div>
      <div style={{ marginBottom: 14 }}>
        <div className="sec-tt">📤 Baixa em massa (consumo)</div>
        <div className="sec-sub">Marque a quantidade nos produtos que saíram — informe setor, quem deu a saída, data e hora. Baixa o estoque e alimenta a análise de consumo.</div>
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <div className="fg" style={{ minWidth: 150 }}><label className="fl">Setor</label>
          <select className="sel" value={setor} onChange={e => setSetor(e.target.value)}>{SETORES.map(s => <option key={s}>{s}</option>)}</select></div>
        <div className="fg" style={{ minWidth: 170, flex: 1 }}><label className="fl">Quem deu a saída</label><input className="inp" value={resp} onChange={e => setResp(e.target.value)} placeholder="responsável" /></div>
        <div className="fg" style={{ width: 150 }}><label className="fl">Data</label><input type="date" className="inp" value={data} onChange={e => setData(e.target.value)} /></div>
        <div className="fg" style={{ width: 120 }}><label className="fl">Hora</label><input type="time" className="inp" value={hora} onChange={e => setHora(e.target.value)} /></div>
      </div>

      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 10 }}>
        <div className="sw-wrap" style={{ flex: 1, minWidth: 180, position: 'relative' }}>
          <Search size={12} style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)', color: 'var(--muted)', pointerEvents: 'none' }} />
          <input className="srch" placeholder="Buscar produto..." value={busca} onChange={e => setBusca(e.target.value)} />
        </div>
        <select className="flt" value={categoria} onChange={e => setCategoria(e.target.value)}>
          <option value="">Todas as categorias</option>{cats.map(c => <option key={c}>{c}</option>)}
        </select>
        <button className={`btn bsm ${soSel ? 'bp' : 'bo'}`} onClick={() => setSoSel(s => !s)}>{soSel ? '✓ Só selecionados' : `Só selecionados (${selecionados.length})`}</button>
      </div>

      <div className="tw">
        <table>
          <thead><tr><th>Produto</th><th className="num">Estoque</th><th style={{ width: 120 }}>Qtd. que saiu</th></tr></thead>
          <tbody>{filtrados.map(p => <SaidaRow key={p.id} p={p} val={qtds[p.id] || ''} onCh={setQtd} />)}</tbody>
        </table>
        {filtrados.length === 0 && <div className="empty"><Package size={30} /><div>{soSel ? 'Nenhum produto selecionado ainda.' : 'Nenhum produto encontrado.'}</div></div>}
      </div>

      <div style={{ position: 'sticky', bottom: 0, background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12, padding: '12px 14px', marginTop: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap', boxShadow: 'var(--shadow)' }}>
        <div style={{ fontSize: 13, color: 'var(--muted)' }}><strong style={{ color: 'var(--text)' }}>{selecionados.length}</strong> produto(s) selecionado(s) · setor <strong>{setor}</strong> · {data.split('-').reverse().join('/')} {hora}</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn bo" onClick={() => { setQtds({}); setSoSel(false) }} disabled={saving || !selecionados.length}>Limpar</button>
          <button className="btn bp" onClick={registrar} disabled={saving || !selecionados.length}>{saving ? 'Registrando…' : `📤 Registrar ${selecionados.length} saída(s)`}</button>
        </div>
      </div>
    </div>
  )
}

type EstoqueTab = 'lista' | 'cmv' | 'historico' | 'movimentacoes' | 'baixa-massa' | 'contagem' | 'perdas' | 'alertas' | 'analise'

const TABS: { id: EstoqueTab; label: string; icon: React.ReactNode }[] = [
  { id: 'lista', label: 'Lista', icon: <Package size={12} /> },
  { id: 'alertas', label: 'Alertas', icon: <Bell size={12} /> },
  { id: 'analise', label: 'Análise', icon: <BarChart2 size={12} /> },
  { id: 'cmv', label: 'CMV', icon: <TrendingDown size={12} /> },
  { id: 'historico', label: 'Histórico', icon: <History size={12} /> },
  { id: 'movimentacoes', label: 'Movimentações', icon: <ArrowLeftRight size={12} /> },
  { id: 'baixa-massa', label: 'Baixa em Massa', icon: <TrendingDown size={12} /> },
  { id: 'contagem', label: 'Contagem', icon: <ClipboardList size={12} /> },
  { id: 'perdas', label: 'Perdas', icon: <AlertTriangle size={12} /> },
]

export default function EstoquePage() {
  const { loja } = useLoja()
  const [tab, setTab] = useState<EstoqueTab>('lista')

  return (
    <div>
      <div className="tabs" style={{ marginBottom: 16 }}>
        {TABS.map(t => (
          <button key={t.id} className={`tab${tab === t.id ? ' active' : ''}`} onClick={() => setTab(t.id)} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            {t.icon} {t.label}
          </button>
        ))}
      </div>

      {tab === 'lista' && <TabLista loja={loja} />}
      {tab === 'alertas' && <TabAlertas loja={loja} />}
      {tab === 'analise' && <TabAnalise loja={loja} />}
      {tab === 'cmv' && <TabCMV loja={loja} />}
      {tab === 'historico' && <TabHistorico loja={loja} />}
      {tab === 'movimentacoes' && <TabMovimentacoes loja={loja} />}
      {tab === 'baixa-massa' && <TabBaixaMassa loja={loja} />}
      {tab === 'contagem' && <TabContagem loja={loja} />}
      {tab === 'perdas' && <TabPerdas loja={loja} />}
    </div>
  )
}

// ── TabPerdas ──────────────────────────────────────────────

const PERDA_TIPOS: { value: PerdaTipo; label: string }[] = [
  { value: 'perda', label: 'Perda' },
  { value: 'desperdicio', label: 'Desperdício' },
  { value: 'vencimento', label: 'Vencimento' },
  { value: 'dano', label: 'Dano' },
]

const TIPO_COLOR: Record<PerdaTipo, string> = {
  perda: '#EF4444',
  desperdicio: '#F59E0B',
  vencimento: '#8B5CF6',
  dano: '#6B7280',
}

function TabPerdas({ loja }: { loja: string }) {
  const { can } = useAuth()
  const { toast } = useToast()
  const [perdas, setPerdas] = useState<EstoquePerda[]>([])
  const [loading, setLoading] = useState(true)
  const [showModal, setShowModal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [confirmDel, setConfirmDel] = useState<EstoquePerda | null>(null)
  const [form, setForm] = useState({
    produto_nome: '',
    tipo_perda: 'perda' as PerdaTipo,
    quantidade: '',
    unidade: 'kg',
    numero_lote: '',
    motivo: '',
    valor_estimado: '',
  })

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchEstoquePerdas(loja)
      setPerdas(data)
    } catch {
      toast('Erro ao carregar perdas.', 'error')
    }
    setLoading(false)
  }, [loja])

  useEffect(() => { load() }, [load])

  const salvar = async () => {
    if (!form.produto_nome.trim()) { toast('Preencha o nome do produto.', 'error'); return }
    if (!form.quantidade || parseFloat(form.quantidade) <= 0) { toast('Informe a quantidade.', 'error'); return }
    setSaving(true)
    try {
      await insertEstoquePerda({
        loja: loja === 'Todas as Lojas' ? 'Amore CD' : loja,
        produto_id: null,
        produto_nome: form.produto_nome.trim().toUpperCase(),
        tipo_perda: form.tipo_perda,
        quantidade: parseFloat(form.quantidade),
        unidade: form.unidade,
        numero_lote: form.numero_lote.trim() || null,
        data_validade: null,
        motivo: form.motivo.trim() || null,
        valor_estimado: form.valor_estimado ? parseFloat(form.valor_estimado) : null,
        created_by: null,
      })
      toast('Perda registrada!')
      setShowModal(false)
      setForm({ produto_nome: '', tipo_perda: 'perda', quantidade: '', unidade: 'kg', numero_lote: '', motivo: '', valor_estimado: '' })
      await load()
    } catch {
      toast('Erro ao registrar perda.', 'error')
    }
    setSaving(false)
  }

  const deletar = async (p: EstoquePerda) => {
    try {
      await deleteEstoquePerda(p.id)
      setPerdas(prev => prev.filter(x => x.id !== p.id))
      toast('Registro removido.')
    } catch {
      toast('Erro ao remover.', 'error')
    }
    setConfirmDel(null)
  }

  const totalValor = perdas.reduce((s, p) => s + (p.valor_estimado ?? 0), 0)
  const byTipo = PERDA_TIPOS.map(t => ({
    ...t,
    count: perdas.filter(p => p.tipo_perda === t.value).length,
    valor: perdas.filter(p => p.tipo_perda === t.value).reduce((s, p) => s + (p.valor_estimado ?? 0), 0),
  }))

  return (
    <div>
      {/* Resumo */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,1fr)', gap: 10, marginBottom: 14 }}>
        <div className="card" style={{ textAlign: 'center', padding: 14 }}>
          <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 3 }}>Total Registros</div>
          <div style={{ fontSize: 24, fontWeight: 900, color: 'var(--bordo)' }}>{perdas.length}</div>
        </div>
        <div className="card" style={{ textAlign: 'center', padding: 14 }}>
          <div style={{ fontSize: 11, color: 'var(--muted)', marginBottom: 3 }}>Valor Estimado Total</div>
          <div style={{ fontSize: 20, fontWeight: 900, color: '#EF4444' }}>R$ {totalValor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>
        </div>
      </div>

      {/* Por tipo */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 9, marginBottom: 14 }}>
        {byTipo.map(t => (
          <div key={t.value} className="card" style={{ padding: '10px 12px', borderLeft: `3px solid ${TIPO_COLOR[t.value]}` }}>
            <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>{t.label}</div>
            <div style={{ fontWeight: 800, fontSize: 16, color: TIPO_COLOR[t.value] }}>{t.count}</div>
            {t.valor > 0 && <div style={{ fontSize: 10, color: 'var(--muted)' }}>R$ {t.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}</div>}
          </div>
        ))}
      </div>

      {/* Toolbar */}
      <div className="fb" style={{ marginBottom: 11 }}>
        <div style={{ fontWeight: 700, fontSize: 13 }}>Registro de Perdas</div>
        {can('estoque', 'create') && (
          <button className="btn bp bsm" onClick={() => setShowModal(true)}>
            <Plus size={11} /> Registrar Perda
          </button>
        )}
      </div>

      {/* Lista */}
      <div className="card">
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 32 }}><Loader size={20} className="spin" /></div>
        ) : perdas.length === 0 ? (
          <div style={{ textAlign: 'center', padding: 32, color: 'var(--muted)', fontSize: 13 }}>
            Nenhuma perda registrada.
          </div>
        ) : (
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Data</th><th>Produto</th><th>Tipo</th><th>Qtd</th><th>Valor Est.</th><th>Motivo</th><th></th>
                </tr>
              </thead>
              <tbody>
                {perdas.map(p => (
                  <tr key={p.id}>
                    <td style={{ whiteSpace: 'nowrap', fontSize: 11 }}>{fmtDate(p.created_at)}</td>
                    <td style={{ fontWeight: 600 }}>{p.produto_nome}</td>
                    <td>
                      <span style={{
                        background: TIPO_COLOR[p.tipo_perda] + '20',
                        color: TIPO_COLOR[p.tipo_perda],
                        borderRadius: 12, padding: '2px 8px', fontSize: 10.5, fontWeight: 700,
                      }}>
                        {PERDA_TIPOS.find(t => t.value === p.tipo_perda)?.label ?? p.tipo_perda}
                      </span>
                    </td>
                    <td>{p.quantidade} {p.unidade}</td>
                    <td>{p.valor_estimado != null ? `R$ ${p.valor_estimado.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}` : '—'}</td>
                    <td style={{ maxWidth: 180, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontSize: 11, color: 'var(--muted)' }}>{p.motivo ?? '—'}</td>
                    <td>
                      {can('estoque', 'delete') && (
                        <button className="ib rd" onClick={() => setConfirmDel(p)}><Trash2 size={11} /></button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal registro */}
      {showModal && (
        <div className="modal-overlay" onClick={() => setShowModal(false)}>
          <div className="modal" style={{ maxWidth: 480 }} onClick={e => e.stopPropagation()}>
            <div className="modal-hd"><span className="modal-tt">Registrar Perda / Desperdício</span></div>
            <div className="modal-bd">
              <div className="g2">
                <div className="fg" style={{ gridColumn: '1/-1' }}>
                  <label className="fl">Produto <span className="rq">*</span></label>
                  <input className="inp" placeholder="Nome do produto" value={form.produto_nome} onChange={e => setForm(p => ({ ...p, produto_nome: e.target.value }))} />
                </div>
                <div className="fg">
                  <label className="fl">Tipo de Perda</label>
                  <select className="sel" value={form.tipo_perda} onChange={e => setForm(p => ({ ...p, tipo_perda: e.target.value as PerdaTipo }))}>
                    {PERDA_TIPOS.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                  </select>
                </div>
                <div className="fg">
                  <label className="fl">Quantidade</label>
                  <input className="inp" type="number" step="0.001" value={form.quantidade} onChange={e => setForm(p => ({ ...p, quantidade: e.target.value }))} />
                </div>
                <div className="fg">
                  <label className="fl">Unidade</label>
                  <select className="sel" value={form.unidade} onChange={e => setForm(p => ({ ...p, unidade: e.target.value }))}>
                    {['kg', 'g', 'L', 'ml', 'un', 'cx', 'pct'].map(u => <option key={u}>{u}</option>)}
                  </select>
                </div>
                <div className="fg">
                  <label className="fl">Valor Estimado (R$)</label>
                  <input className="inp" type="number" step="0.01" value={form.valor_estimado} onChange={e => setForm(p => ({ ...p, valor_estimado: e.target.value }))} />
                </div>
                <div className="fg">
                  <label className="fl">Nº Lote</label>
                  <input className="inp" value={form.numero_lote} onChange={e => setForm(p => ({ ...p, numero_lote: e.target.value }))} />
                </div>
                <div className="fg" style={{ gridColumn: '1/-1' }}>
                  <label className="fl">Motivo / Observação</label>
                  <input className="inp" value={form.motivo} onChange={e => setForm(p => ({ ...p, motivo: e.target.value }))} />
                </div>
              </div>
            </div>
            <div className="modal-ft">
              <button className="btn bo" onClick={() => setShowModal(false)}>Cancelar</button>
              <button className="btn bp" onClick={salvar} disabled={saving}>
                {saving ? <Loader size={12} className="spin" /> : <CheckCircle size={12} />} Registrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm delete */}
      {confirmDel && (
        <div className="modal-overlay" onClick={() => setConfirmDel(null)}>
          <div className="modal" style={{ maxWidth: 360 }} onClick={e => e.stopPropagation()}>
            <div className="modal-hd"><span className="modal-tt">Remover Registro</span></div>
            <div className="modal-bd" style={{ padding: 18, fontSize: 13 }}>
              Remover o registro de perda de <strong>{confirmDel.produto_nome}</strong>?
            </div>
            <div className="modal-ft">
              <button className="btn bo" onClick={() => setConfirmDel(null)}>Cancelar</button>
              <button className="btn bd" onClick={() => deletar(confirmDel)}>Remover</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
