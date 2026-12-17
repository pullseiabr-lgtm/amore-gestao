import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { useLoja } from '../../contexts/LojaContext'
import { useAuth } from '../../contexts/AuthContext'
import { useToast } from '../../hooks/useToast'

const sb = supabase as any
const brl = (v: number | null | undefined) => (Number(v) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' })
const q3 = (v: number | null | undefined) => (v == null ? '—' : Number(v).toLocaleString('pt-BR', { maximumFractionDigits: 3 }))
const hojeRecife = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Recife' }).format(new Date())
const LOJAS = ['Amore CD', 'Amore Paiva', 'Flow CD']
const UNIDADES = ['kg', 'g', 'l', 'ml', 'un']
const TIPOS = [{ v: 'prato', l: 'Prato / produto' }, { v: 'intermediario', l: 'Semielaborado (ex.: molho)' }, { v: 'combo', l: 'Combo' }, { v: 'complemento', l: 'Adicional / complemento' }]

interface Item { produto_id: string; nome: string; codigo: string | null; unidade: string | null; preco: number; inicial: number; entradas: number; consumo_teorico: number; perdas: number; outras_saidas: number; ajustes: number; esperado: number; fisico: number | null; divergencia: number | null; valor_divergencia: number | null }
interface Cruz { itens: Item[]; sem_ficha: { produto: string; qtd: number }[]; vendas: { itens: number; cancelados: number; faturamento: number; ultima_coleta: string | null } }
interface Ficha { id: string; loja: string; nome: string; tipo: string; rendimento: number; ativo: boolean; ficha_itens?: FItem[] }
interface FItem { id?: string; insumo_id: string | null; sub_ficha_id: string | null; quantidade: number; unidade: string; perda_pct: number }

export default function CruzamentoPage() {
  const { loja: lojaCtx } = useLoja()
  const { user } = useAuth()
  const { toast } = useToast()
  const [aba, setAba] = useState<'cruz' | 'fichas' | 'nec' | 'emb'>('cruz')
  const [loja, setLoja] = useState(LOJAS.includes(lojaCtx) ? lojaCtx : 'Flow CD')
  const [data, setData] = useState(hojeRecife())
  const [cruz, setCruz] = useState<Cruz | null>(null)
  const [carregando, setCarregando] = useState(false)
  const [soDiverg, setSoDiverg] = useState(false)

  const carregar = useCallback(async () => {
    setCarregando(true)
    const { data: r, error } = await sb.rpc('estoque_cruzamento', { p_loja: loja, p_data: data })
    if (error) { toast('Não foi possível carregar o cruzamento: ' + error.message, 'error'); setCruz(null) } else setCruz(r)
    setCarregando(false)
  }, [loja, data, toast])
  useEffect(() => { if (aba === 'cruz') carregar() }, [aba, carregar])

  const totalDiv = useMemo(() => (cruz?.itens || []).reduce((s, i) => s + (i.valor_divergencia || 0), 0), [cruz])
  const comDiv = useMemo(() => (cruz?.itens || []).filter(i => i.divergencia != null && Math.abs(i.divergencia) > 0.0005).length, [cruz])
  const linhas = (cruz?.itens || []).filter(i => !soDiverg || (i.divergencia != null && Math.abs(i.divergencia) > 0.0005))

  const topo = (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 12 }}>
      <select className="flt" value={loja} onChange={e => setLoja(e.target.value)}>{LOJAS.map(l => <option key={l}>{l}</option>)}</select>
      {aba === 'cruz' && <input type="date" className="inp" style={{ width: 160 }} value={data} onChange={e => setData(e.target.value)} />}
      <button className={'btn bsm ' + (aba === 'cruz' ? 'bp' : 'bo')} onClick={() => setAba('cruz')}>Cruzamento do dia</button>
      <button className={'btn bsm ' + (aba === 'fichas' ? 'bp' : 'bo')} onClick={() => setAba('fichas')}>Fichas técnicas</button>
      <button className={'btn bsm ' + (aba === 'nec' ? 'bp' : 'bo')} onClick={() => setAba('nec')}>Necessidade e produção</button>
      <button className={'btn bsm ' + (aba === 'emb' ? 'bp' : 'bo')} onClick={() => setAba('emb')}>Embalagens (de/para)</button>
    </div>
  )

  if (aba === 'emb') return <div>{topo}<Embalagens loja={loja} usuario={user?.name || ''} /></div>
  if (aba === 'nec') return <div>{topo}<AlertasEstoque loja={loja} /><Necessidade loja={loja} /></div>
  if (aba === 'fichas') return <div>{topo}<Fichas loja={loja} usuario={user?.name || ''} /></div>

  return (
    <div>
      {topo}
      <AlertasEstoque loja={loja} />
      <div className="kpi-grid" style={{ marginBottom: 12 }}>
        <div className="kpi"><div className="kpi-lbl">Vendido no dia (Takeat)</div><div className="kpi-val">{brl(cruz?.vendas.faturamento)}</div><div className="kpi-sub">{cruz?.vendas.itens ?? 0} itens · {cruz?.vendas.cancelados ?? 0} cancelados</div></div>
        <div className="kpi"><div className="kpi-lbl">Última coleta do agente</div><div className="kpi-val" style={{ fontSize: 16 }}>{cruz?.vendas.ultima_coleta ? new Date(cruz.vendas.ultima_coleta).toLocaleString('pt-BR') : 'Sem coleta no dia'}</div><div className="kpi-sub">vendas chegam pelo agente do Takeat</div></div>
        <div className="kpi"><div className="kpi-lbl">Vendidos sem ficha técnica</div><div className="kpi-val" style={{ color: (cruz?.sem_ficha.length || 0) ? '#b45309' : undefined }}>{cruz?.sem_ficha.length ?? 0}</div><div className="kpi-sub">não geram consumo até terem ficha</div></div>
        <div className="kpi"><div className="kpi-lbl">Divergência (físico × esperado)</div><div className="kpi-val" style={{ color: totalDiv < 0 ? '#b91c1c' : undefined }}>{brl(totalDiv)}</div><div className="kpi-sub">{comDiv} produto(s) com diferença</div></div>
      </div>

      {!!cruz?.sem_ficha.length && (
        <div style={{ background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 10, padding: 12, marginBottom: 12, fontSize: 13 }}>
          <b>Pendência: produtos vendidos sem ficha técnica.</b> Cadastre a ficha na aba Fichas técnicas para o consumo ser calculado.
          <div style={{ marginTop: 6 }}>{cruz.sem_ficha.map(s => <span key={s.produto} style={{ display: 'inline-block', background: '#fff', border: '1px solid #fde68a', borderRadius: 12, padding: '2px 9px', margin: '2px 4px 2px 0' }}>{s.produto} · {q3(s.qtd)} un</span>)}</div>
        </div>
      )}

      <div style={{ background: 'var(--surface, #fff)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
        <div style={{ padding: '10px 15px', borderBottom: '1px solid var(--border)', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <b style={{ fontSize: 13 }}>Estoque esperado × físico — {loja}</b>
          <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>inicial + entradas − consumo teórico (vendas × ficha) − perdas − outras saídas = esperado</span>
          <button className={'btn bsm ' + (soDiverg ? 'bp' : 'bo')} style={{ marginLeft: 'auto' }} onClick={() => setSoDiverg(v => !v)}>Só com divergência</button>
          <button className="btn bo bsm" onClick={carregar}>Atualizar</button>
        </div>
        {carregando ? <div style={{ padding: 24, textAlign: 'center', color: 'var(--muted)' }}>Carregando…</div> : (
          <div style={{ overflowX: 'auto' }}>
            <table className="tbl" style={{ minWidth: 860 }}>
              <thead><tr><th>Produto</th><th>Inicial</th><th>Entradas</th><th>Consumo teórico</th><th>Perdas</th><th>Outras saídas</th><th>Esperado</th><th>Físico</th><th>Diferença</th><th>R$</th></tr></thead>
              <tbody>
                {linhas.map(i => (
                  <tr key={i.produto_id}>
                    <td><strong>{i.nome}</strong><div style={{ fontSize: 10, color: 'var(--muted)' }}>{i.codigo}{i.unidade ? ' · ' + i.unidade : ''}</div></td>
                    <td>{q3(i.inicial)}</td><td>{q3(i.entradas)}</td><td>{q3(i.consumo_teorico)}</td><td>{q3(i.perdas)}</td><td>{q3(i.outras_saidas)}</td>
                    <td><b>{q3(i.esperado)}</b></td><td>{q3(i.fisico)}</td>
                    <td style={{ fontWeight: 700, color: i.divergencia == null ? 'var(--muted)' : i.divergencia < -0.0005 ? '#b91c1c' : i.divergencia > 0.0005 ? '#b45309' : '#15803d' }}>{i.divergencia == null ? 'sem contagem' : q3(i.divergencia)}</td>
                    <td>{i.valor_divergencia == null ? '—' : brl(i.valor_divergencia)}</td>
                  </tr>
                ))}
                {!linhas.length && <tr><td colSpan={10} style={{ textAlign: 'center', padding: 24, color: 'var(--muted)' }}>Nada para mostrar neste dia. Sem vendas coletadas, sem movimentações e sem contagem.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <FechamentoDia loja={loja} data={data} resumo={{ div: totalDiv, semFicha: cruz?.sem_ficha.length || 0 }} />
      <SaidasPendentes loja={loja} />
      <VendasDia loja={loja} data={data} onMudou={carregar} />
      <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 8 }}>
        O consumo teórico é calculado na hora a partir das vendas do dia e das fichas técnicas, então cancelamentos e reenvios do agente corrigem o resultado sozinhos, sem baixa duplicada. Ele não altera o saldo cadastrado: é o "esperado" para comparar com a contagem física.
      </div>
    </div>
  )
}

// ═════════ Fichas técnicas ═════════
function Fichas({ loja, usuario }: { loja: string; usuario: string }) {
  const { toast } = useToast()
  const [fichas, setFichas] = useState<Ficha[]>([])
  const [insumos, setInsumos] = useState<{ id: string; nome: string; unidade_base: string | null }[]>([])
  const [ed, setEd] = useState<Ficha | null>(null)
  const [itens, setItens] = useState<FItem[]>([])
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(async () => {
    const [f, p] = await Promise.all([
      sb.from('ficha_tecnica').select('*, ficha_itens(*)').eq('loja', loja).order('nome'),
      sb.from('estoque_produtos').select('id,nome,unidade_base').eq('loja', loja).eq('ativo', true).order('nome').limit(2000),
    ])
    setFichas(f.data || []); setInsumos(p.data || [])
  }, [loja])
  useEffect(() => { carregar() }, [carregar])

  const nomeInsumo = (id: string | null) => insumos.find(i => i.id === id)?.nome || '—'
  const novo = () => { setEd({ id: '', loja, nome: '', tipo: 'prato', rendimento: 1, ativo: true }); setItens([{ insumo_id: null, sub_ficha_id: null, quantidade: 0, unidade: 'g', perda_pct: 0 }]) }
  const editar = (f: Ficha) => { setEd(f); setItens((f.ficha_itens || []).map(i => ({ ...i }))) }
  const setItem = (n: number, patch: Partial<FItem>) => setItens(l => l.map((x, i) => (i === n ? { ...x, ...patch } : x)))

  const salvar = async () => {
    if (!ed) return
    if (!ed.nome.trim()) return toast('Informe o nome do produto (igual ao nome vendido no Takeat).', 'error')
    const validos = itens.filter(i => (i.insumo_id || i.sub_ficha_id) && Number(i.quantidade) > 0)
    if (!validos.length) return toast('Adicione ao menos um ingrediente com quantidade.', 'error')
    setSalvando(true)
    try {
      const base = { loja, nome: ed.nome.trim(), tipo: ed.tipo, rendimento: Number(ed.rendimento) || 1, ativo: ed.ativo }
      let id = ed.id
      if (id) { const { error } = await sb.from('ficha_tecnica').update(base).eq('id', id); if (error) throw error }
      else { const { data, error } = await sb.from('ficha_tecnica').insert(base).select('id').single(); if (error) throw error; id = data.id }
      await sb.from('ficha_itens').delete().eq('ficha_id', id)
      const { error: e2 } = await sb.from('ficha_itens').insert(validos.map(i => ({ ficha_id: id, insumo_id: i.insumo_id, sub_ficha_id: i.sub_ficha_id, quantidade: Number(i.quantidade), unidade: i.unidade, perda_pct: Number(i.perda_pct) || 0 })))
      if (e2) throw e2
      await sb.from('ficha_historico').insert({ ficha_id: id, loja, acao: ed.id ? 'edicao' : 'criacao', antes: ed.id ? { itens: ed.ficha_itens } : null, depois: { ...base, itens: validos }, usuario })
      toast('Ficha técnica salva.'); setEd(null); carregar()
    } catch (e: any) { toast('Erro ao salvar: ' + (e?.message || e), 'error') }
    setSalvando(false)
  }

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
        <b>Fichas técnicas — {loja}</b><span style={{ fontSize: 12, color: 'var(--muted)' }}>({fichas.length})</span>
        <button className="btn bp bsm" style={{ marginLeft: 'auto' }} onClick={novo}>+ Nova ficha</button>
      </div>
      <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>O nome da ficha precisa ser o mesmo nome do produto vendido no Takeat (maiúsculas e acentos não importam). Combos e semielaborados podem ser usados como ingrediente de outra ficha.</div>
      <div style={{ background: 'var(--surface, #fff)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
        <table className="tbl"><thead><tr><th>Produto</th><th>Tipo</th><th>Ingredientes</th><th></th></tr></thead>
          <tbody>
            {fichas.map(f => (
              <tr key={f.id}><td><strong>{f.nome}</strong>{!f.ativo && <span style={{ fontSize: 10, color: '#b91c1c', marginLeft: 6 }}>inativa</span>}</td>
                <td>{TIPOS.find(t => t.v === f.tipo)?.l}</td>
                <td style={{ fontSize: 12 }}>{(f.ficha_itens || []).map(i => `${i.insumo_id ? nomeInsumo(i.insumo_id) : fichas.find(x => x.id === i.sub_ficha_id)?.nome} (${i.quantidade} ${i.unidade})`).join(' · ')}</td>
                <td><button className="btn bo bsm" onClick={() => editar(f)}>Editar</button></td></tr>
            ))}
            {!fichas.length && <tr><td colSpan={4} style={{ textAlign: 'center', padding: 24, color: 'var(--muted)' }}>Nenhuma ficha técnica nesta loja ainda.</td></tr>}
          </tbody></table>
      </div>

      {ed && (
        <div className="ov open" onClick={() => setEd(null)}>
          <div className="modal" style={{ maxWidth: 720 }} onClick={e => e.stopPropagation()}>
            <div className="mhd"><span className="mtt">{ed.id ? 'Editar ficha técnica' : 'Nova ficha técnica'}</span><button className="mx" onClick={() => setEd(null)}>✕</button></div>
            <div className="mbd">
              <div className="fg"><label className="fl">Nome (igual ao Takeat) <span className="rq">*</span></label><input className="inp" value={ed.nome} onChange={e => setEd({ ...ed, nome: e.target.value })} /></div>
              <div className="g2">
                <div className="fg"><label className="fl">Tipo</label><select className="sel" value={ed.tipo} onChange={e => setEd({ ...ed, tipo: e.target.value })}>{TIPOS.map(t => <option key={t.v} value={t.v}>{t.l}</option>)}</select></div>
                <div className="fg"><label className="fl">Rendimento (porções que a receita rende)</label><input type="number" className="inp" value={ed.rendimento} onChange={e => setEd({ ...ed, rendimento: Number(e.target.value) })} /></div>
              </div>
              <div style={{ fontWeight: 700, fontSize: 13, margin: '8px 0 4px' }}>Ingredientes por porção</div>
              {itens.map((it, n) => (
                <div key={n} style={{ display: 'grid', gridTemplateColumns: 'minmax(180px,2fr) 90px 80px 80px 30px', gap: 6, marginBottom: 6, alignItems: 'center' }}>
                  <select className="sel" value={it.insumo_id ? 'i:' + it.insumo_id : it.sub_ficha_id ? 'f:' + it.sub_ficha_id : ''} onChange={e => { const v = e.target.value; setItem(n, v.startsWith('f:') ? { sub_ficha_id: v.slice(2), insumo_id: null, unidade: 'un' } : { insumo_id: v.slice(2) || null, sub_ficha_id: null }) }}>
                    <option value="">Escolha o ingrediente…</option>
                    <optgroup label="Insumos do estoque">{insumos.map(p => <option key={p.id} value={'i:' + p.id}>{p.nome}{p.unidade_base ? ' (' + p.unidade_base + ')' : ''}</option>)}</optgroup>
                    <optgroup label="Semielaborados / combos">{fichas.filter(f => f.id !== ed.id && f.tipo !== 'prato').map(f => <option key={f.id} value={'f:' + f.id}>{f.nome}</option>)}</optgroup>
                  </select>
                  <input type="number" className="inp" placeholder="Qtd" value={it.quantidade || ''} onChange={e => setItem(n, { quantidade: Number(e.target.value) })} />
                  <select className="sel" value={it.unidade} onChange={e => setItem(n, { unidade: e.target.value })}>{UNIDADES.map(u => <option key={u}>{u}</option>)}</select>
                  <input type="number" className="inp" placeholder="Perda %" value={it.perda_pct || ''} onChange={e => setItem(n, { perda_pct: Number(e.target.value) })} />
                  <button className="btn bo bsm" onClick={() => setItens(l => l.filter((_, i) => i !== n))}>✕</button>
                </div>
              ))}
              <button className="btn bo bsm" onClick={() => setItens(l => [...l, { insumo_id: null, sub_ficha_id: null, quantidade: 0, unidade: 'g', perda_pct: 0 }])}>+ Ingrediente</button>
              <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 6 }}>Quantidade por porção vendida. A conversão g↔kg e ml↔l é automática; para semielaborados e combos use "un" (quantas vezes entra).</div>
            </div>
            <div className="mft">
              <button className="btn bo" onClick={() => setEd(null)}>Cancelar</button>
              <button className="btn bp" disabled={salvando} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar ficha'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

// ═════════ Vendas lançadas no dia: data editável com motivo e histórico ═════════
interface VendaL { id: string; data: string; data_original: string | null; data_ajustada: boolean; produto_nome: string; qtd: number; valor: number; cancelado: boolean; comanda: string | null; tipo: string }
interface LogL { id: string; produto_nome: string; data_antes: string; data_depois: string; motivo: string; usuario: string; em: string }
const dmy = (s?: string | null) => { if (!s) return '—'; const p = String(s).slice(0, 10).split('-'); return p.length === 3 ? p[2] + '/' + p[1] + '/' + p[0] : s }

function VendasDia({ loja, data, onMudou }: { loja: string; data: string; onMudou: () => void }) {
  const { toast } = useToast()
  const [vendas, setVendas] = useState<VendaL[]>([])
  const [log, setLog] = useState<LogL[]>([])
  const [aberto, setAberto] = useState(false)
  const [verLog, setVerLog] = useState(false)
  const [ed, setEd] = useState<VendaL | null>(null)
  const [nova, setNova] = useState('')
  const [motivo, setMotivo] = useState('')
  const [salvando, setSalvando] = useState(false)

  const carregar = useCallback(async () => {
    const { data: v } = await sb.from('takeat_vendas_itens').select('id,data,data_original,data_ajustada,produto_nome,qtd,valor,cancelado,comanda,tipo').eq('loja', loja).eq('data', data).order('produto_nome').limit(1000)
    setVendas(v || [])
    const { data: l } = await sb.from('takeat_vendas_log').select('id,produto_nome,data_antes,data_depois,motivo,usuario,em').eq('loja', loja).order('em', { ascending: false }).limit(100)
    setLog(l || [])
  }, [loja, data])
  useEffect(() => { carregar() }, [carregar])

  const abrir = (v: VendaL) => { setEd(v); setNova(v.data); setMotivo('') }
  const salvar = async () => {
    if (!ed) return
    if (!/^\d{4}-\d{2}-\d{2}$/.test(nova)) return toast('Digite a data completa (dia/mês/ano).', 'error')
    if (nova === ed.data) return toast('A data é a mesma. Nada a alterar.', 'error')
    if (!motivo.trim()) return toast('Informe o motivo da alteração.', 'error')
    setSalvando(true)
    const { error } = await sb.rpc('venda_alterar_data', { p_id: ed.id, p_data: nova, p_motivo: motivo })
    setSalvando(false)
    if (error) return toast('Não foi possível alterar: ' + error.message, 'error')
    toast('Data alterada e registrada no histórico.'); setEd(null); carregar(); onMudou()
  }

  return (
    <div style={{ marginTop: 12, background: 'var(--surface, #fff)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
      <div style={{ padding: '10px 15px', display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
        <b style={{ fontSize: 13 }}>Vendas lançadas em {dmy(data)} ({vendas.length})</b>
        <button className="btn bo bsm" style={{ marginLeft: 'auto' }} onClick={() => setAberto(v => !v)}>{aberto ? 'Ocultar' : 'Ver e corrigir datas'}</button>
        <button className="btn bo bsm" onClick={() => setVerLog(v => !v)}>Histórico de alterações ({log.length})</button>
      </div>
      {aberto && (
        <div style={{ overflowX: 'auto', borderTop: '1px solid var(--border)' }}>
          <table className="tbl"><thead><tr><th>Produto</th><th>Qtd</th><th>Valor</th><th>Comanda</th><th>Data</th><th></th></tr></thead>
            <tbody>
              {vendas.map(v => (
                <tr key={v.id} style={v.cancelado ? { opacity: .5 } : undefined}>
                  <td>{v.produto_nome}{v.tipo === 'complemento' ? <span style={{ fontSize: 10, color: 'var(--muted)', marginLeft: 4 }}>adicional</span> : null}{v.cancelado ? <span style={{ fontSize: 10, color: '#b91c1c', marginLeft: 4 }}>cancelado</span> : null}</td>
                  <td>{q3(v.qtd)}</td><td>{brl(v.valor)}</td><td>{v.comanda || '—'}</td>
                  <td>{dmy(v.data)}{v.data_ajustada ? <span style={{ fontSize: 10, color: '#b45309', marginLeft: 4 }}>alterada (era {dmy(v.data_original)})</span> : null}</td>
                  <td><button className="btn bo bsm" onClick={() => abrir(v)}>Alterar data</button></td>
                </tr>
              ))}
              {!vendas.length && <tr><td colSpan={6} style={{ textAlign: 'center', padding: 18, color: 'var(--muted)' }}>Nenhuma venda coletada neste dia.</td></tr>}
            </tbody></table>
        </div>
      )}
      {verLog && (
        <div style={{ overflowX: 'auto', borderTop: '1px solid var(--border)' }}>
          <table className="tbl"><thead><tr><th>Quando</th><th>Quem</th><th>Produto</th><th>De</th><th>Para</th><th>Motivo</th></tr></thead>
            <tbody>
              {log.map(l => <tr key={l.id}><td>{new Date(l.em).toLocaleString('pt-BR')}</td><td>{l.usuario}</td><td>{l.produto_nome}</td><td>{dmy(l.data_antes)}</td><td>{dmy(l.data_depois)}</td><td>{l.motivo}</td></tr>)}
              {!log.length && <tr><td colSpan={6} style={{ textAlign: 'center', padding: 18, color: 'var(--muted)' }}>Nenhuma alteração registrada.</td></tr>}
            </tbody></table>
        </div>
      )}
      {ed && (
        <div className="ov open" onClick={() => setEd(null)}>
          <div className="modal" style={{ maxWidth: 440 }} onClick={e => e.stopPropagation()}>
            <div className="mhd"><span className="mtt">Alterar data da venda</span><button className="mx" onClick={() => setEd(null)}>✕</button></div>
            <div className="mbd">
              <div style={{ fontSize: 13, marginBottom: 8 }}><b>{ed.produto_nome}</b> · {q3(ed.qtd)} un · {brl(ed.valor)}<br />Data atual: {dmy(ed.data)}</div>
              <div className="fg"><label className="fl">Nova data (digite ou escolha) <span className="rq">*</span></label><input type="date" className="inp" value={nova} onChange={e => setNova(e.target.value)} /></div>
              <div className="fg"><label className="fl">Motivo da alteração <span className="rq">*</span></label><input className="inp" value={motivo} onChange={e => setMotivo(e.target.value)} placeholder="Ex.: lançada no dia errado pelo caixa" /></div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>A alteração fica registrada com quem fez, quando e o motivo. Se o agente do Takeat reenviar este item, a data corrigida é mantida.</div>
            </div>
            <div className="mft"><button className="btn bo" onClick={() => setEd(null)}>Cancelar</button><button className="btn bp" disabled={salvando} onClick={salvar}>{salvando ? 'Salvando…' : 'Salvar alteração'}</button></div>
          </div>
        </div>
      )}
    </div>
  )
}

// ═════════ Fechamento diário (obrigatório para o gerente) ═════════
function FechamentoDia({ loja, data, resumo }: { loja: string; data: string; resumo: { div: number; semFicha: number } }) {
  const { toast } = useToast()
  const [fech, setFech] = useState<any | null>(null)
  const [pend, setPend] = useState<string[]>([])
  const [aberto, setAberto] = useState(false)
  const [just, setJust] = useState('')
  const [busy, setBusy] = useState(false)
  const carregar = useCallback(async () => {
    const { data: f } = await sb.from('estoque_fechamentos').select('id,data,divergencia_valor,perdas_valor,vendas_faturamento,sem_ficha,saidas_pendentes,justificativa,fechado_por,fechado_em').eq('loja', loja).eq('data', data).maybeSingle()
    setFech(f || null)
    const { data: p } = await sb.rpc('estoque_fechamentos_pendentes', { p_loja: loja })
    setPend(Array.isArray(p) ? p : [])
  }, [loja, data])
  useEffect(() => { carregar() }, [carregar])
  const fechar = async () => {
    setBusy(true)
    const { error } = await sb.rpc('estoque_fechar_dia', { p_loja: loja, p_data: data, p_justificativa: just })
    setBusy(false)
    if (error) return toast(error.message, 'error')
    toast('Dia fechado. A fotografia do estoque foi gravada e não pode mais ser alterada.'); setAberto(false); setJust(''); carregar()
  }
  return (
    <div style={{ marginTop: 12, background: 'var(--surface, #fff)', border: '1px solid var(--border)', borderRadius: 12, padding: '10px 15px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <b style={{ fontSize: 13 }}>Fechamento do dia {dmy(data)}</b>
        {fech ? <span style={{ fontSize: 12.5, color: '#15803d' }}>✓ Fechado por {fech.fechado_por} em {new Date(fech.fechado_em).toLocaleString('pt-BR')} · divergência {brl(fech.divergencia_valor)} · perdas {brl(fech.perdas_valor)}{fech.justificativa ? ' · justificativa: ' + fech.justificativa : ''}</span>
          : <button className="btn bp bsm" style={{ marginLeft: 'auto' }} onClick={() => setAberto(true)}>Fechar o dia</button>}
      </div>
      {!!pend.length && <div style={{ marginTop: 8, fontSize: 12.5, color: '#b91c1c' }}>⚠ Fechamento pendente nos dias: {pend.map(dmy).join(', ')}. Troque a data acima para fechar cada um.</div>}
      {aberto && (
        <div className="ov open" onClick={() => setAberto(false)}>
          <div className="modal" style={{ maxWidth: 480 }} onClick={e => e.stopPropagation()}>
            <div className="mhd"><span className="mtt">Fechar o dia {dmy(data)} — {loja}</span><button className="mx" onClick={() => setAberto(false)}>✕</button></div>
            <div className="mbd">
              <div style={{ fontSize: 13, marginBottom: 8 }}>Divergência apurada: <b>{brl(resumo.div)}</b> · Produtos vendidos sem ficha: <b>{resumo.semFicha}</b></div>
              <div className="fg"><label className="fl">Justificativa {Math.abs(resumo.div) >= 50 || resumo.semFicha > 0 ? <span className="rq">* obrigatória (há pendências)</span> : '(opcional)'}</label>
                <textarea className="inp" rows={3} value={just} onChange={e => setJust(e.target.value)} placeholder="Explique as diferenças, perdas e pendências do dia" /></div>
              <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>O fechamento grava uma fotografia do saldo e das movimentações do dia. Depois de fechado, não pode ser alterado nem apagado; correções são feitas por estorno ou ajuste autorizado.</div>
            </div>
            <div className="mft"><button className="btn bo" onClick={() => setAberto(false)}>Cancelar</button><button className="btn bp" disabled={busy} onClick={fechar}>{busy ? 'Fechando…' : 'Confirmar fechamento'}</button></div>
          </div>
        </div>
      )}
    </div>
  )
}

// ═════════ Saídas aguardando aprovação (desvio/ajuste e desperdício alto) ═════════
function SaidasPendentes({ loja }: { loja: string }) {
  const { toast } = useToast()
  const [lista, setLista] = useState<any[]>([])
  const carregar = useCallback(async () => {
    const { data } = await sb.from('estoque_movimentacoes').select('id,produto_nome,quantidade,unidade,motivo,finalidade,area,valor_saida,evidencia_url,created_by,created_at').eq('loja', loja).eq('requer_aprovacao', true).eq('aprovacao_status', 'pendente').order('created_at', { ascending: false }).limit(50)
    setLista(data || [])
  }, [loja])
  useEffect(() => { carregar() }, [carregar])
  const decidir = async (id: string, aprovar: boolean) => {
    const obs = aprovar ? '' : (window.prompt('Motivo da rejeição:') || '')
    if (!aprovar && !obs.trim()) return
    const { error } = await sb.rpc('estoque_saida_decidir', { p_mov: id, p_aprovar: aprovar, p_obs: obs })
    if (error) return toast(error.message, 'error')
    toast(aprovar ? 'Saída aprovada.' : 'Saída rejeitada e registrada como desvio.'); carregar()
  }
  if (!lista.length) return null
  return (
    <div style={{ marginTop: 12, background: '#fffbeb', border: '1px solid #fde68a', borderRadius: 12, padding: '10px 15px' }}>
      <b style={{ fontSize: 13 }}>Saídas aguardando aprovação do gestor ({lista.length})</b>
      {lista.map(m => (
        <div key={m.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', borderTop: '1px solid #fde68a', marginTop: 6, paddingTop: 6, fontSize: 12.5 }}>
          <span style={{ flex: 1, minWidth: 220 }}><b>{m.produto_nome}</b> · {q3(m.quantidade)} {m.unidade} · {brl(m.valor_saida)} · {m.finalidade} · {m.area}<br /><span style={{ color: 'var(--muted)' }}>{m.motivo} — {m.created_by}, {new Date(m.created_at).toLocaleString('pt-BR')}</span></span>
          {m.evidencia_url && <a href={m.evidencia_url} target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>ver evidência</a>}
          <button className="btn bp bsm" onClick={() => decidir(m.id, true)}>Aprovar</button>
          <button className="btn bo bsm" onClick={() => decidir(m.id, false)}>Rejeitar</button>
        </div>
      ))}
    </div>
  )
}

// ═════════ Alertas e resumo do estoque ═════════
function AlertasEstoque({ loja }: { loja: string }) {
  const [r, setR] = useState<{ resumo: string; alertas: { nivel: string; tipo: string; texto: string }[] } | null>(null)
  useEffect(() => { sb.rpc('estoque_alertas', { p_loja: loja }).then(({ data }: any) => setR(data || null)) }, [loja])
  if (!r) return null
  const cor = (n: string) => (n === 'alto' ? '#b91c1c' : '#b45309')
  return (
    <div style={{ marginBottom: 12, background: 'var(--surface, #fff)', border: '1px solid var(--border)', borderRadius: 12, padding: '10px 15px' }}>
      <b style={{ fontSize: 13 }}>{r.resumo}</b>
      {r.alertas.map((a, i) => <div key={i} style={{ fontSize: 12.5, marginTop: 4, color: cor(a.nivel) }}>{a.nivel === 'alto' ? '● ' : '○ '}{a.texto}</div>)}
    </div>
  )
}

// ═════════ Necessidade de compra e produção pela venda real ═════════
function Necessidade({ loja }: { loja: string }) {
  const [dias, setDias] = useState(7)
  const [r, setR] = useState<any | null>(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => { setBusy(true); sb.rpc('estoque_necessidade', { p_loja: loja, p_dias: dias }).then(({ data }: any) => { setR(data || null); setBusy(false) }) }, [loja, dias])
  const ins: any[] = r?.insumos || []; const prep: any[] = r?.preparos || []
  const totalCompra = ins.reduce((s, i) => s + (i.valor_compra || 0), 0)
  return (
    <div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 10, flexWrap: 'wrap' }}>
        <b style={{ fontSize: 13 }}>Cobrir os próximos</b>
        <select className="flt" value={dias} onChange={e => setDias(Number(e.target.value))}>{[3, 5, 7, 10, 15].map(d => <option key={d} value={d}>{d} dias</option>)}</select>
        <span style={{ fontSize: 12, color: 'var(--muted)' }}>Base: média de vendas dos últimos 7 dias (ou 15/30 se não houver) × fichas técnicas. Estimativa de compra: {brl(totalCompra)}</span>
      </div>
      {busy && <div style={{ fontSize: 12 }}>Calculando…</div>}
      {!busy && !ins.length && <div style={{ fontSize: 13, color: 'var(--muted)' }}>Sem vendas dos últimos 30 dias com ficha técnica nesta loja. Quando o agente do Takeat gravar vendas, a necessidade aparece aqui.</div>}
      {!!ins.length && (
        <div className="tw"><table className="tbl">
          <thead><tr><th>Insumo</th><th>Saldo</th><th>Consumo/dia</th><th>Média 7d</th><th>Média 15d</th><th>Média 30d</th><th>Cobertura</th><th>Comprar</th><th>R$</th></tr></thead>
          <tbody>{ins.map(i => (
            <tr key={i.id}>
              <td><strong>{i.nome}</strong></td><td>{q3(i.saldo)} {i.unidade}</td><td>{q3(i.consumo_dia)}</td><td>{q3(i.media7)}</td><td>{q3(i.media15)}</td><td>{q3(i.media30)}</td>
              <td style={{ color: i.cobertura_dias != null && i.cobertura_dias < 2 ? '#b91c1c' : undefined }}>{i.cobertura_dias != null ? i.cobertura_dias + ' d' : '—'}</td>
              <td><b>{i.comprar > 0 ? q3(i.comprar) + ' ' + i.unidade : '—'}</b></td><td>{i.valor_compra ? brl(i.valor_compra) : '—'}</td>
            </tr>))}</tbody>
        </table></div>
      )}
      {!!prep.length && (
        <div style={{ marginTop: 14 }}>
          <b style={{ fontSize: 13 }}>O que produzir (preparos)</b>
          <div className="tw"><table className="tbl"><thead><tr><th>Preparo</th><th>Por dia</th><th>Para {dias} dias</th></tr></thead>
            <tbody>{prep.map((p: any) => <tr key={p.nome}><td><strong>{p.nome}</strong></td><td>{q3(p.por_dia_g / 1000)} kg</td><td>{q3(p.producao_alvo_g / 1000)} kg</td></tr>)}</tbody></table></div>
        </div>
      )}
    </div>
  )
}

// ═════════ De/para de embalagem (Recebimento → insumo das fichas) ═════════
function Embalagens({ loja, usuario }: { loja: string; usuario: string }) {
  const { toast } = useToast()
  const [prods, setProds] = useState<{ id: string; nome: string; unidade_base: string | null; gramatura: string | null }[]>([])
  const [lista, setLista] = useState<any[]>([])
  const [pk, setPk] = useState(''); const [ins, setIns] = useState(''); const [fator, setFator] = useState('')
  const carregar = useCallback(async () => {
    const { data: p } = await sb.from('estoque_produtos').select('id,nome,unidade_base,gramatura').eq('loja', loja).eq('ativo', true).order('nome').limit(2000)
    setProds(p || [])
    const { data: l } = await sb.from('estoque_embalagens').select('id,produto_id,insumo_id,fator').eq('loja', loja)
    setLista(l || [])
  }, [loja])
  useEffect(() => { carregar() }, [carregar])
  const nome = (id: string) => prods.find(p => p.id === id)?.nome || '—'
  const base = (id: string) => prods.find(p => p.id === id)?.unidade_base || ''
  const insumos = prods.filter(p => p.unidade_base === 'kg' || p.unidade_base === 'l' || p.unidade_base === 'un')
  const salvar = async () => {
    if (!pk || !ins || !(Number(fator) > 0)) return toast('Escolha a embalagem, o insumo e informe quanto vem em cada embalagem.', 'error')
    const { error } = await sb.from('estoque_embalagens').insert({ loja, produto_id: pk, insumo_id: ins, fator: Number(fator), criado_por: usuario })
    if (error) return toast(error.message.includes('duplicate') ? 'Essa embalagem já tem conversão.' : error.message, 'error')
    toast('Conversão salva.'); setPk(''); setIns(''); setFator(''); carregar()
  }
  const remover = async (id: string) => { await sb.from('estoque_embalagens').delete().eq('id', id); carregar() }
  return (
    <div>
      <div style={{ fontSize: 12.5, color: 'var(--muted)', marginBottom: 10 }}>Quando o Recebimento der entrada numa embalagem (pacote, caixa, fardo), o saldo vai para o insumo em kg, litro ou unidade usado nas fichas técnicas, com o custo por unidade-base. A embalagem não guarda saldo.</div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end', marginBottom: 12 }}>
        <div className="fg" style={{ minWidth: 240 }}><label className="fl">Embalagem comprada</label><select className="sel" value={pk} onChange={e => setPk(e.target.value)}><option value="">Selecione…</option>{prods.filter(p => !lista.some(l => l.produto_id === p.id)).map(p => <option key={p.id} value={p.id}>{p.nome}{p.gramatura ? ' · ' + p.gramatura : ''}</option>)}</select></div>
        <div className="fg" style={{ minWidth: 240 }}><label className="fl">Vira o insumo</label><select className="sel" value={ins} onChange={e => setIns(e.target.value)}><option value="">Selecione…</option>{insumos.filter(p => p.id !== pk).map(p => <option key={p.id} value={p.id}>{p.nome} ({p.unidade_base})</option>)}</select></div>
        <div className="fg" style={{ width: 170 }}><label className="fl">1 embalagem = quanto {ins ? '(' + base(ins) + ')' : ''}</label><input type="number" className="inp" value={fator} onChange={e => setFator(e.target.value)} placeholder="ex.: 5" /></div>
        <button className="btn bp" onClick={salvar}>Salvar conversão</button>
      </div>
      <div className="tw"><table className="tbl"><thead><tr><th>Embalagem</th><th>Vira</th><th>Fator</th><th></th></tr></thead>
        <tbody>{lista.map(l => <tr key={l.id}><td>{nome(l.produto_id)}</td><td>{nome(l.insumo_id)}</td><td>1 = {l.fator} {base(l.insumo_id)}</td><td><button className="btn bo bsm" onClick={() => remover(l.id)}>Remover</button></td></tr>)}
          {!lista.length && <tr><td colSpan={4} style={{ color: 'var(--muted)' }}>Nenhuma conversão cadastrada nesta loja.</td></tr>}</tbody></table></div>
    </div>
  )
}
