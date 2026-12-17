import { useState, useEffect, useCallback, useMemo } from 'react'
import { supabase } from '../../lib/supabase'
import { useAuth } from '../../contexts/AuthContext'
import { useLoja } from '../../contexts/LojaContext'
import { useToast } from '../../hooks/useToast'
import { fetchAppConfig, saveAppConfig } from '../../lib/db'
import { enviarWhatsApp, normalizarFoneBR } from '../../lib/notify'

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const sb = supabase as any
const LOJAS = ['Amore Paiva', 'Amore CD', 'Flow CD']
const brl = (v: number | null | undefined) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const kg = (v: number | null | undefined) => (v == null ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 }))
const CLASSES_BASE = ['Bifes porcionados', 'Peças inteiras', 'Carne moída', 'Filés', 'Peixes e frutos do mar', 'Embutidos e frios']
const CHECK: { k: string; l: string }[] = [
  { k: 'aparencia', l: 'Aparência e coloração adequadas' },
  { k: 'cheiro', l: 'Cheiro característico, sem odor estranho' },
  { k: 'temperatura_registrada', l: 'Temperatura de recebimento registrada' },
  { k: 'embalagem', l: 'Embalagem íntegra e sem violação' },
  { k: 'deterioracao', l: 'Produto sem sinais de deterioração' },
  { k: 'validade', l: 'Validade conferida' },
  { k: 'transporte', l: 'Condições de transporte adequadas' },
  { k: 'peso_balanca', l: 'Peso conferido na balança' },
]
const TIPO_OCORR: Record<string, string> = {
  peso_menor: 'Peso menor que a nota', peso_maior: 'Peso maior que a nota', faturado_nao_entregue: 'Faturado e não entregue', produto_nao_solicitado: 'Produto não solicitado',
  divergencia_nota: 'Nota diferente do pedido', divergencia_preco: 'Preço diferente do pedido', cheiro_inadequado: 'Cheiro inadequado', ma_qualidade: 'Má qualidade',
  validade: 'Validade inadequada', embalagem_violada: 'Embalagem violada', transporte_inadequado: 'Transporte inadequado', temperatura_inadequada: 'Temperatura inadequada', peso_nao_conferido: 'Peso não conferido',
}
const STATUS: Record<string, { l: string; c: string; b: string }> = {
  aprovado: { l: '✅ Aprovado', c: '#166534', b: '#DCFCE7' }, encerrado: { l: '✔ Encerrado', c: '#374151', b: '#E5E7EB' },
  aprovado_parcial: { l: '◐ Aprovado parcial', c: '#9A3412', b: '#FFEDD5' }, bloqueado: { l: '🚫 Bloqueado', c: '#991B1B', b: '#FEE2E2' }, pendente: { l: '⏳ Pendente', c: '#9A3412', b: '#FFEDD5' },
}
const ITEM_ST: Record<string, string> = { liberado: '✅ liberado', pendente: '⏳ pendente', bloqueado: '🚫 bloqueado', devolvido: '↩️ devolvido', descartado: '🗑️ descartado' }

interface Linha {
  produto_id: string | null; produto_nome: string; classe: string; congelado: boolean; destino: string
  pedido_qtd: string; nota_qtd: string; recebido_qtd: string; preco_pedido: string; preco_nota: string
  temperatura: string; lote: string; validade: string; checklist: Record<string, string>; observacao: string; fotos: string[]; justificativa: string; nao_solicitado: boolean
}
const novaLinha = (): Linha => ({ produto_id: null, produto_nome: '', classe: CLASSES_BASE[0], congelado: false, destino: 'estoque', pedido_qtd: '', nota_qtd: '', recebido_qtd: '', preco_pedido: '', preco_nota: '', temperatura: '', lote: '', validade: '', checklist: {}, observacao: '', fotos: [], justificativa: '', nao_solicitado: false })
const num = (s: string) => (s === '' ? null : Number(String(s).replace(',', '.')))

// divergências calculadas na tela (o servidor recalcula e valida)
function divergencias(l: Linha): string[] {
  const out: string[] = []
  const pq = num(l.pedido_qtd), nq = num(l.nota_qtd), rq = num(l.recebido_qtd), pp = num(l.preco_pedido), pn = num(l.preco_nota)
  const tol = Math.max(0.05, 0.01 * (nq ?? pq ?? 0))
  if (l.nao_solicitado) out.push('produto_nao_solicitado')
  if (rq != null) {
    if ((nq ?? 0) > 0 && rq === 0) out.push('faturado_nao_entregue')
    else if (nq != null && rq < nq - tol) out.push('peso_menor')
    else if (nq != null && rq > nq + tol) out.push('peso_maior')
  }
  if (pq != null && nq != null && Math.abs(nq - pq) > Math.max(0.05, 0.01 * pq)) out.push('divergencia_nota')
  if (pp && pn != null && Math.abs(pn - pp) > 0.01 * pp) out.push('divergencia_preco')
  return out
}
function falhasQualidade(l: Linha): string[] {
  const f = CHECK.filter(c => l.checklist[c.k] === 'nao').map(c => c.l)
  const t = num(l.temperatura)
  if (t != null) {
    const lim = l.congelado ? -12 : /mo[ií]d/i.test(l.classe) ? 4 : 7
    if (t > lim) f.push(`Temperatura ${t} °C acima do limite (${lim} °C)`)
  }
  return f
}

export default function ProteinasPage() {
  const [aba, setAba] = useState<'novo' | 'lista' | 'painel'>('novo')
  const { user } = useAuth()
  const ehGestor = ['super_admin', 'admin', 'manager'].includes((user as any)?.role)
  return (
    <div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
        <button className={'btn bsm ' + (aba === 'novo' ? 'bp' : 'bo')} onClick={() => setAba('novo')}>Novo recebimento</button>
        <button className={'btn bsm ' + (aba === 'lista' ? 'bp' : 'bo')} onClick={() => setAba('lista')}>Recebimentos e decisões</button>
        {ehGestor && <button className={'btn bsm ' + (aba === 'painel' ? 'bp' : 'bo')} onClick={() => setAba('painel')}>Painel e ranking de fornecedores</button>}
      </div>
      {aba === 'novo' && <Novo onFeito={() => setAba('lista')} />}
      {aba === 'lista' && <Lista ehGestor={ehGestor} />}
      {aba === 'painel' && ehGestor && <Painel />}
    </div>
  )
}

// ═════════ Novo recebimento ═════════
function Novo({ onFeito }: { onFeito: () => void }) {
  const { loja: lojaCtx } = useLoja()
  const { user } = useAuth()
  const { toast } = useToast()
  const [loja, setLoja] = useState(LOJAS.includes(lojaCtx) ? lojaCtx : 'Flow CD')
  const [fornecedor, setFornecedor] = useState('')
  const [nf, setNf] = useState('')
  const [pedidos, setPedidos] = useState<any[]>([])
  const [pedidoId, setPedidoId] = useState('')
  const [produtos, setProdutos] = useState<{ id: string; nome: string }[]>([])
  const [classes, setClasses] = useState<string[]>(CLASSES_BASE)
  const [linhas, setLinhas] = useState<Linha[]>([novaLinha()])
  const [obs, setObs] = useState('')
  const [nfUrl, setNfUrl] = useState('')
  const [inicio] = useState(() => new Date().toISOString())
  const [busy, setBusy] = useState(false)

  useEffect(() => { fetchAppConfig<string[]>('prot_classes').then(c => { if (Array.isArray(c)) setClasses([...new Set([...CLASSES_BASE, ...c])]) }) }, [])
  useEffect(() => {
    sb.from('estoque_produtos').select('id,nome').eq('loja', loja).eq('ativo', true).order('nome').limit(2000).then(({ data }: any) => setProdutos(data || []))
    sb.from('pedidos_compra').select('id,numero,fornecedor,status,total,created_at').eq('loja', loja).order('created_at', { ascending: false }).limit(60).then(({ data }: any) => setPedidos(data || []))
    setPedidoId('')
  }, [loja])

  const escolherPedido = async (id: string) => {
    setPedidoId(id)
    if (!id) return
    const p = pedidos.find(x => x.id === id)
    if (p?.fornecedor) setFornecedor(p.fornecedor)
    const { data } = await sb.from('pedido_compra_itens').select('produto_nome,unidade,qtd_pedida,preco').eq('pedido_id', id)
    if (data?.length) setLinhas(data.map((i: any) => {
      const pr = produtos.find(x => x.nome.toLowerCase() === String(i.produto_nome).trim().toLowerCase())
      return { ...novaLinha(), produto_id: pr?.id || null, produto_nome: i.produto_nome, pedido_qtd: String(i.qtd_pedida ?? ''), preco_pedido: String(i.preco ?? ''), nota_qtd: '' }
    }))
  }
  const setL = (n: number, patch: Partial<Linha>) => setLinhas(l => l.map((x, i) => (i === n ? { ...x, ...patch } : x)))
  const subirFoto = async (n: number, f: File) => {
    const ext = (f.name.split('.').pop() || 'jpg').toLowerCase()
    const path = `recebimentos/proteinas/${crypto.randomUUID()}.${ext}`
    const { error } = await sb.storage.from('anexos').upload(path, f, { upsert: true, contentType: f.type })
    if (error) return toast('Erro ao enviar a foto: ' + error.message, 'error')
    setLinhas(l => l.map((x, i) => (i === n ? { ...x, fotos: [...x.fotos, `${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/anexos/${path}`] } : x)))
  }
  const subirNf = async (f: File) => {
    const ext = (f.name.split('.').pop() || 'pdf').toLowerCase()
    const path = `recebimentos/proteinas/nf-${crypto.randomUUID()}.${ext}`
    const { error } = await sb.storage.from('anexos').upload(path, f, { upsert: true, contentType: f.type })
    if (error) return toast('Erro ao enviar a nota: ' + error.message, 'error')
    setNfUrl(`${import.meta.env.VITE_SUPABASE_URL}/storage/v1/object/public/anexos/${path}`)
  }
  const novaClasse = async () => {
    const c = window.prompt('Nome da nova classe de proteína (ex.: Aves inteiras):')?.trim()
    if (!c || classes.includes(c)) return
    const nv = [...classes, c]; setClasses(nv)
    await saveAppConfig('prot_classes', nv.filter(x => !CLASSES_BASE.includes(x)))
  }

  const registrar = async () => {
    if (!fornecedor.trim()) return toast('Informe o fornecedor.', 'error')
    setBusy(true)
    const itens = linhas.map(l => ({
      produto_id: l.produto_id || produtos.find(p => p.nome.toLowerCase() === l.produto_nome.trim().toLowerCase())?.id || null, produto_nome: l.produto_nome, classe: l.classe, congelado: l.congelado, destino: l.destino,
      pedido_qtd: num(l.pedido_qtd), nota_qtd: num(l.nota_qtd), recebido_qtd: num(l.recebido_qtd), preco_pedido: num(l.preco_pedido), preco_nota: num(l.preco_nota), temperatura: num(l.temperatura),
      lote: l.lote, validade: l.validade, checklist: l.checklist, observacao: l.observacao, fotos: l.fotos, justificativa: l.justificativa, nao_solicitado: l.nao_solicitado,
    }))
    const ped = pedidos.find(p => p.id === pedidoId)
    const { data, error } = await sb.rpc('prot_registrar', { p_loja: loja, p_header: { fornecedor, numero_nota: nf, pedido_id: pedidoId || null, pedido_numero: ped?.numero ? String(ped.numero) : null, iniciado_em: inicio, observacao: obs, anexo_nf_url: nfUrl }, p_itens: itens })
    setBusy(false)
    if (error) return toast(error.message, 'error')
    toast(`Recebimento ${data.protocolo} registrado — ${STATUS[data.status]?.l || data.status}.`)
    onFeito()
  }

  return (
    <div>
      <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: 10, fontSize: 12.5, marginBottom: 12 }}>
        <b>Comprou, conferiu, pesou, avaliou, aprovou — só então entra no estoque.</b> Itens 100% conformes entram na hora. Divergência exige justificativa e fica pendente de decisão do gestor; produto reprovado na inspeção fica bloqueado e segregado.
      </div>
      <div className="g2" style={{ marginBottom: 10 }}>
        <div className="fg"><label className="fl">Loja que está recebendo</label><select className="sel" value={loja} onChange={e => setLoja(e.target.value)}>{LOJAS.map(l => <option key={l}>{l}</option>)}</select></div>
        <div className="fg"><label className="fl">Pedido de compra</label>
          <select className="sel" value={pedidoId} onChange={e => escolherPedido(e.target.value)}><option value="">Sem pedido / selecionar…</option>{pedidos.map(p => <option key={p.id} value={p.id}>{`Nº ${p.numero ?? '—'} · ${p.fornecedor || ''} · ${new Date(p.created_at).toLocaleDateString('pt-BR')}`}</option>)}</select></div>
        <div className="fg"><label className="fl">Fornecedor <span className="rq">*</span></label><input className="inp" value={fornecedor} onChange={e => setFornecedor(e.target.value)} /></div>
        <div className="fg"><label className="fl">Número da nota fiscal</label><input className="inp" value={nf} onChange={e => setNf(e.target.value)} /></div>
        <div className="fg"><label className="fl">Responsável pela conferência</label><input className="inp" value={user?.name || ''} disabled /></div>
        <div className="fg"><label className="fl">Início da conferência</label><input className="inp" value={new Date(inicio).toLocaleString('pt-BR')} disabled /></div>
        <div className="fg"><label className="fl">Foto ou PDF da nota fiscal</label><input type="file" accept="image/*,.pdf" onChange={e => e.target.files?.[0] && subirNf(e.target.files[0])} />{nfUrl && <span style={{ fontSize: 11, color: '#15803d' }}> ✓ anexada</span>}</div>
      </div>

      {linhas.map((l, n) => {
        const dv = divergencias(l); const fq = falhasQualidade(l)
        const respondidos = CHECK.filter(c => l.checklist[c.k]).length
        return (
          <div key={n} style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 12, marginBottom: 12, background: 'var(--surface, #fff)' }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
              <div className="fg" style={{ flex: 2, minWidth: 220 }}><label className="fl">Proteína <span className="rq">*</span></label>
                <input className="inp" list="prot-prods" value={l.produto_nome} onChange={e => { const p = produtos.find(x => x.nome.toLowerCase() === e.target.value.trim().toLowerCase()); setL(n, { produto_nome: e.target.value, produto_id: p?.id || null }) }} />
                <datalist id="prot-prods">{produtos.map(p => <option key={p.id} value={p.nome} />)}</datalist></div>
              <div className="fg" style={{ minWidth: 170 }}><label className="fl">Classificação</label>
                <select className="sel" value={l.classe} onChange={e => e.target.value === '__nova' ? novaClasse() : setL(n, { classe: e.target.value })}>{classes.map(c => <option key={c}>{c}</option>)}<option value="__nova">+ Nova classe…</option></select></div>
              <label style={{ fontSize: 12.5 }}><input type="checkbox" checked={l.congelado} onChange={e => setL(n, { congelado: e.target.checked })} /> Congelado</label>
              <label style={{ fontSize: 12.5 }}><input type="checkbox" checked={l.nao_solicitado} onChange={e => setL(n, { nao_solicitado: e.target.checked })} /> Não solicitado no pedido</label>
              <label style={{ fontSize: 12.5 }}>Destino <select className="sel" style={{ width: 150 }} value={l.destino} onChange={e => setL(n, { destino: e.target.value })}><option value="estoque">Estoque</option><option value="beneficiamento">Beneficiamento (peça)</option></select></label>
              {linhas.length > 1 && <button className="btn bo bsm" onClick={() => setLinhas(x => x.filter((_, i) => i !== n))}>Remover</button>}
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(120px,1fr))', gap: 8, marginTop: 8 }}>
              {([['pedido_qtd', 'Pedido (kg)'], ['nota_qtd', 'Nota (kg)'], ['recebido_qtd', 'Pesado (kg) *'], ['preco_pedido', 'Preço pedido (R$/kg)'], ['preco_nota', 'Preço nota (R$/kg)'], ['temperatura', 'Temperatura (°C) *'], ['lote', 'Lote'], ['validade', 'Validade']] as const).map(([k, lb]) => (
                <div className="fg" key={k}><label className="fl">{lb}</label><input className="inp" type={k === 'validade' ? 'date' : k === 'lote' ? 'text' : 'number'} step="any" value={(l as any)[k]} onChange={e => setL(n, { [k]: e.target.value } as any)} /></div>))}
            </div>
            <div style={{ marginTop: 8 }}>
              <b style={{ fontSize: 12.5 }}>Inspeção de qualidade — itens verificados {respondidos}/8</b>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 4, marginTop: 4 }}>
                {CHECK.map(c => (
                  <div key={c.k} style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
                    <span style={{ flex: 1 }}>{c.l}</span>
                    <button className={'btn bsm ' + (l.checklist[c.k] === 'sim' ? 'bp' : 'bo')} onClick={() => setL(n, { checklist: { ...l.checklist, [c.k]: 'sim' } })}>Sim</button>
                    <button className="btn bsm" style={l.checklist[c.k] === 'nao' ? { background: '#b91c1c', color: '#fff' } : {}} onClick={() => setL(n, { checklist: { ...l.checklist, [c.k]: 'nao' } })}>Não</button>
                  </div>))}
              </div>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(260px,1fr))', gap: 8, marginTop: 8 }}>
              <div className="fg"><label className="fl">Observações (cheiro, aparência, conservação){fq.length ? ' *' : ''}</label><textarea className="inp" rows={2} value={l.observacao} onChange={e => setL(n, { observacao: e.target.value })} /></div>
              <div className="fg"><label className="fl">Fotos da proteína / evidências{fq.length ? ' *' : ''}</label>
                <input type="file" accept="image/*" capture="environment" onChange={e => e.target.files?.[0] && subirFoto(n, e.target.files[0])} />
                <div style={{ display: 'flex', gap: 4, marginTop: 4, flexWrap: 'wrap' }}>{l.fotos.map((u, i) => <a key={i} href={u} target="_blank" rel="noreferrer"><img src={u} alt="" style={{ width: 54, height: 54, objectFit: 'cover', borderRadius: 6 }} /></a>)}</div></div>
            </div>
            {!!dv.length && <div style={{ marginTop: 8, background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: 8, padding: 8, fontSize: 12.5 }}>
              <b>Divergências:</b> {dv.map(d => TIPO_OCORR[d]).join(' · ')}
              <textarea className="inp" rows={2} style={{ marginTop: 6 }} placeholder="Justificativa obrigatória para registrar a divergência" value={l.justificativa} onChange={e => setL(n, { justificativa: e.target.value })} /></div>}
            {!!fq.length && <div style={{ marginTop: 8, background: '#fef2f2', border: '1px solid #fecaca', borderRadius: 8, padding: 8, fontSize: 12.5, color: '#991b1b' }}>
              <b>🚫 Produto ficará BLOQUEADO e segregado — não será liberado ao estoque.</b><br />{fq.join(' · ')}</div>}
          </div>)
      })}
      <button className="btn bo" onClick={() => setLinhas(l => [...l, novaLinha()])}>+ Adicionar proteína</button>
      <div className="fg" style={{ marginTop: 10 }}><label className="fl">Observação geral</label><textarea className="inp" rows={2} value={obs} onChange={e => setObs(e.target.value)} /></div>
      <button className="btn bp" disabled={busy} onClick={registrar} style={{ marginTop: 8 }}>{busy ? 'Registrando…' : 'Registrar conferência'}</button>
    </div>
  )
}

// ═════════ Lista, decisões e notificações ═════════
function Lista({ ehGestor }: { ehGestor: boolean }) {
  const { toast } = useToast()
  const [lista, setLista] = useState<any[]>([])
  const [aberto, setAberto] = useState<string | null>(null)
  const [det, setDet] = useState<{ itens: any[]; oc: any[]; msgs: any[] }>({ itens: [], oc: [], msgs: [] })
  const carregar = useCallback(async () => {
    const { data } = await sb.from('prot_recebimentos').select('*').order('recebido_em', { ascending: false }).limit(80)
    setLista(data || [])
  }, [])
  useEffect(() => { carregar() }, [carregar])
  const abrir = async (id: string) => {
    if (aberto === id) return setAberto(null)
    const [i, o, m] = await Promise.all([sb.from('prot_itens').select('*').eq('prot_id', id).order('created_at'), sb.from('prot_ocorrencias').select('*').eq('prot_id', id).order('created_at'), sb.from('prot_notificacoes').select('*').eq('prot_id', id).order('created_at', { ascending: false })])
    setDet({ itens: i.data || [], oc: o.data || [], msgs: m.data || [] }); setAberto(id)
  }
  const decidir = async (item: any, dec: 'liberar' | 'devolver' | 'descartar') => {
    const j = window.prompt(`Justificativa para ${dec} "${item.produto_nome}":`)?.trim()
    if (!j) return
    const { error } = await sb.rpc('prot_decidir', { p_item: item.id, p_decisao: dec, p_just: j })
    if (error) return toast(error.message, 'error')
    toast('Decisão registrada.'); const id = aberto; setAberto(null); await carregar(); if (id) abrir(id)
  }
  const enviar = async (rec: any, msg: any) => {
    const cfg = await fetchAppConfig<{ pessoas: { nome: string; fone: string }[] }>('recebimento_destinatarios')
    const alvo = (cfg?.pessoas || []).filter(p => normalizarFoneBR(p.fone))
    if (!alvo.length) return toast('Nenhum destinatário cadastrado em Recebimento Inteligente → avisos (Wagner, Aline, Aristela, Esdras).', 'error')
    if (!window.confirm(`Enviar este relatório no WhatsApp para ${alvo.map(a => a.nome).join(', ')}?`)) return
    let ok = 0
    for (let i = 0; i < alvo.length; i++) {
      if (i > 0) await new Promise(r => setTimeout(r, 2500 + Math.random() * 4500))
      if (await enviarWhatsApp(alvo[i].fone, msg.mensagem, undefined, { tipo: 'compra', modulo: 'recebimento', titulo: 'Proteínas ' + rec.protocolo, loja: rec.loja, destinatario_nome: alvo[i].nome, referencia_id: rec.id })) ok++
    }
    await sb.from('prot_notificacoes').update({ enviada: ok > 0, enviada_em: new Date().toISOString(), destinatarios: alvo.map(a => a.nome) }).eq('id', msg.id)
    toast(ok ? `Enviado a ${ok} pessoa(s).` : 'Nenhum envio foi concluído.', ok ? 'success' : 'error'); abrir(rec.id); setTimeout(() => abrir(rec.id), 50)
  }
  return (
    <div>
      {!lista.length && <div style={{ fontSize: 13, color: 'var(--muted)' }}>Nenhum recebimento de proteína registrado ainda.</div>}
      {lista.map(r => {
        const s = STATUS[r.status] || STATUS.pendente
        return (
          <div key={r.id} style={{ border: '1px solid var(--border)', borderRadius: 12, marginBottom: 8, background: 'var(--surface, #fff)' }}>
            <div onClick={() => abrir(r.id)} style={{ display: 'flex', gap: 8, padding: '10px 14px', cursor: 'pointer', flexWrap: 'wrap', alignItems: 'center' }}>
              <b>{r.protocolo}</b><span>{r.loja} · {r.fornecedor} · NF {r.numero_nota || 's/n'} · {brl(r.valor_nota)}</span>
              <span style={{ fontSize: 12, color: 'var(--muted)' }}>{new Date(r.recebido_em).toLocaleString('pt-BR')} · {r.responsavel}</span>
              <span style={{ marginLeft: 'auto', padding: '2px 10px', borderRadius: 99, fontSize: 12, fontWeight: 700, background: s.b, color: s.c }}>{s.l}</span>
            </div>
            {aberto === r.id && (
              <div style={{ padding: '0 14px 12px' }}>
                <div className="tw"><table className="tbl"><thead><tr><th>Produto</th><th>Pedido</th><th>Nota</th><th>Pesado</th><th>°C</th><th>Situação</th><th></th></tr></thead>
                  <tbody>{det.itens.map(i => (
                    <tr key={i.id}><td><b>{i.produto_nome}</b><div style={{ fontSize: 11, color: 'var(--muted)' }}>{i.classe}{i.lote ? ' · lote ' + i.lote : ''}</div></td><td>{kg(i.pedido_qtd)}</td><td>{kg(i.nota_qtd)}</td><td><b>{kg(i.recebido_qtd)}</b></td><td>{i.temperatura ?? '—'}</td>
                      <td>{ITEM_ST[i.status]}{i.falhas?.length ? <div style={{ fontSize: 11, color: '#b91c1c' }}>falhas: {i.falhas.join(', ')}</div> : null}{i.justificativa ? <div style={{ fontSize: 11 }}>just.: {i.justificativa}</div> : null}{i.decisao_justificativa ? <div style={{ fontSize: 11 }}>decisão ({i.decidido_por}): {i.decisao_justificativa}</div> : null}
                        {(i.fotos || []).map((u: string, k: number) => <a key={k} href={u} target="_blank" rel="noreferrer" style={{ fontSize: 11, marginRight: 6 }}>foto {k + 1}</a>)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{ehGestor && ['pendente', 'bloqueado'].includes(i.status) && <>
                        {!i.sanitario && <button className="btn bp bsm" onClick={() => decidir(i, 'liberar')}>Liberar</button>} <button className="btn bo bsm" onClick={() => decidir(i, 'devolver')}>Devolver</button> <button className="btn bo bsm" onClick={() => decidir(i, 'descartar')}>Descartar</button></>}</td></tr>))}</tbody></table></div>
                {!!det.oc.length && <div style={{ marginTop: 8, fontSize: 12.5 }}><b>Ocorrências</b>{det.oc.map(o => <div key={o.id}>{o.protocolo} · {TIPO_OCORR[o.tipo] || o.tipo} · {o.produto_nome} · {kg(o.qtd_envolvida)} kg · {brl(o.valor)} · {o.status === 'resolvida' ? '✔ resolvida — ' + (o.providencia || '') : 'aberta'}</div>)}</div>}
                <div style={{ marginTop: 8 }}><b style={{ fontSize: 12.5 }}>Relatório aos responsáveis (histórico)</b>
                  {det.msgs.map(m => (
                    <div key={m.id} style={{ marginTop: 6, background: '#f8fafc', border: '1px solid var(--border)', borderRadius: 8, padding: 8 }}>
                      <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 12, margin: 0 }}>{m.mensagem}</pre>
                      <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 4 }}>{new Date(m.created_at).toLocaleString('pt-BR')} · {m.enviada ? 'enviada a ' + (m.destinatarios || []).join(', ') : 'não enviada'}
                        {ehGestor && <> <button className="btn bo bsm" onClick={() => enviar(r, m)}>Enviar no WhatsApp</button></>}</div>
                    </div>))}</div>
              </div>)}
          </div>)
      })}
    </div>
  )
}

// ═════════ Painel gerencial e ranking ═════════
function Painel() {
  const [loja, setLoja] = useState('Todas'); const [dias, setDias] = useState(30); const [r, setR] = useState<any | null>(null)
  useEffect(() => { sb.rpc('prot_painel', { p_loja: loja, p_dias: dias }).then(({ data }: any) => setR(data || null)) }, [loja, dias])
  const k = r?.kpis
  const forn: any[] = useMemo(() => r?.fornecedores || [], [r])
  const cor = (n: number) => (n >= 85 ? '#15803d' : n >= 65 ? '#b45309' : '#b91c1c')
  return (
    <div>
      <div style={{ display: 'flex', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
        <select className="flt" value={loja} onChange={e => setLoja(e.target.value)}><option>Todas</option>{LOJAS.map(l => <option key={l}>{l}</option>)}</select>
        <select className="flt" value={dias} onChange={e => setDias(Number(e.target.value))}><option value={1}>Hoje</option><option value={7}>7 dias</option><option value={30}>30 dias</option><option value={90}>90 dias</option></select>
      </div>
      {k && <div className="kpi-grid" style={{ marginBottom: 12 }}>
        {[['Total recebido', kg(k.kg_recebido) + ' kg'], ['Valor recebido', brl(k.valor_recebido)], ['Peso divergente', kg(k.kg_divergente) + ' kg'], ['Produtos reprovados', k.reprovados], ['Divergências financeiras', brl(k.valor_divergencias)],
          ['Ocorrências abertas', k.ocorrencias_abertas], ['Recebimentos pendentes', k.pendentes], ['Tempo médio de conferência', k.tempo_medio_min != null ? k.tempo_medio_min + ' min' : '—']].map(([l, v]) => <div className="kpi" key={String(l)}><div className="kpi-lbl">{l}</div><div className="kpi-val" style={{ fontSize: 20 }}>{v}</div></div>)}
      </div>}
      <b style={{ fontSize: 13 }}>Ranking de fornecedores (índice de conformidade, pior primeiro)</b>
      <div className="tw"><table className="tbl"><thead><tr><th>Fornecedor</th><th>Recebimentos</th><th>kg</th><th>Itens com desvio</th><th>Reprovados</th><th>kg divergente</th><th>Reincidência</th><th>Índice</th></tr></thead>
        <tbody>{forn.map(f => <tr key={f.fornecedor}><td><b>{f.fornecedor}</b></td><td>{f.recebimentos}</td><td>{kg(f.kg)}</td><td>{f.itens_com_desvio}/{f.itens}</td><td>{f.reprovados}</td><td>{kg(f.kg_divergente)}</td><td>{f.reincidencia}</td><td style={{ fontWeight: 800, color: cor(Number(f.indice)) }}>{f.indice}</td></tr>)}
          {!forn.length && <tr><td colSpan={8} style={{ color: 'var(--muted)' }}>Sem recebimentos no período.</td></tr>}</tbody></table></div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))', gap: 12, marginTop: 12 }}>
        <div><b style={{ fontSize: 13 }}>Por loja</b>{(r?.por_loja || []).map((x: any) => <div key={x.loja} style={{ fontSize: 12.5 }}>{x.loja}: {kg(x.kg)} kg · {brl(x.valor)}</div>)}</div>
        <div><b style={{ fontSize: 13 }}>Produtos mais recebidos</b>{(r?.por_produto || []).map((x: any) => <div key={x.produto} style={{ fontSize: 12.5 }}>{x.produto}: {kg(x.kg)} kg</div>)}</div>
        <div><b style={{ fontSize: 13 }}>Por responsável</b>{(r?.por_responsavel || []).map((x: any) => <div key={x.responsavel} style={{ fontSize: 12.5 }}>{x.responsavel}: {x.recebimentos} recebimento(s){x.minutos != null ? ' · ' + x.minutos + ' min em média' : ''}</div>)}</div>
      </div>
    </div>
  )
}
