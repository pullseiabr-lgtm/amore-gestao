import { useMemo, useState } from 'react'
import { Plus, Trash2, Pencil } from 'lucide-react'
import {
  LOJAS_BENEF, LOJA_COMPARTILHADO, METODOS, MODELOS_PRODUTO, lojasDe, brl, calcLinhas, capacidade, colabDe, custoDiaColab, custoHoraColab, custoMensalColab, custoProteina, diasDesde, embalagemPorKg, exemploJornada,
  hojeISO, mpDe, nfmt, pct, protDe, uid,
} from '../../lib/beneficiamento'
import type { BenefState, Colaborador, Cotacao, Embalagem, Jornada, Linha, Metodo, MateriaPrima, Params, Proteina } from '../../lib/beneficiamento'
import TransferirModal from './Transferir'
import { Card, DecisaoBadge, Field, Modal, NumInp, Row, Table, Tabs, Td, Th, Vazio } from './ui'

export type Upd = (fn: (s: BenefState) => BenefState, acao?: string, detalhe?: string) => void
interface P { s: BenefState; upd: Upd; podeEditar: boolean }

const ddmm = (d: string) => (d ? d.split('-').reverse().join('/') : '—')

// ═══════════════════════════ CADASTROS ═══════════════════════════
export function CadastrosTab({ s, upd, podeEditar }: P) {
  type Sub = 'prot' | 'mp' | 'emb' | 'colab' | 'param'
  const [sub, setSub] = useState<Sub>('prot')
  const SUBS: { id: Sub; l: string }[] = [{ id: 'prot', l: '🥩 Proteínas' }, { id: 'mp', l: '💲 Matéria-prima & cotações' }, { id: 'emb', l: '📦 Embalagens & insumos' }, { id: 'colab', l: '👷 Colaboradores & MO' }, { id: 'param', l: '⚙️ Parâmetros' }]
  return (
    <div>
      <Tabs tabs={SUBS} value={sub} onChange={setSub} />
      {sub === 'prot' && <ProteinasCad s={s} upd={upd} podeEditar={podeEditar} />}
      {sub === 'mp' && <MateriasCad s={s} upd={upd} podeEditar={podeEditar} />}
      {sub === 'emb' && <EmbalagensCad s={s} upd={upd} podeEditar={podeEditar} />}
      {sub === 'colab' && <ColabsCad s={s} upd={upd} podeEditar={podeEditar} />}
      {sub === 'param' && <ParamsCad s={s} upd={upd} podeEditar={podeEditar} />}
    </div>
  )
}

// ───────── Proteínas ─────────
const protVazia = (s: BenefState): Proteina => ({
  id: uid('p'), codigo: 'PROT-' + String(s.proteinas.length + 1).padStart(3, '0'), nome: '', categoria: 'Bovino', corte: '', gramatura: 0, unidade: 'kg', mpId: s.materias[0]?.id || '',
  precoComprado: 0, rendimento: 85, tipo: 'Bifes', embalagens: [], qtdPorEmbalagem: 1, validade: '', energia: 0, higienizacao: 0, insumos: 0, outros: 0,
  demanda: Object.fromEntries(lojasDe(s).map(l => [l, 0])), ativo: true, cotadoEm: '',
})
function ProteinasCad({ s, upd, podeEditar }: P) {
  const [ed, setEd] = useState<Proteina | null>(null)
  const linhas = useMemo(() => calcLinhas(s), [s])
  const salvar = () => {
    if (!ed) return
    if (!ed.nome.trim()) { alert('Informe o nome do produto.'); return }
    if (ed.rendimento <= 0 || ed.rendimento > 100) { if (!confirm('Rendimento fora de 1–100%. Salvar assim mesmo?')) return }
    const existe = s.proteinas.some(p => p.id === ed.id)
    const antes = s.proteinas.find(p => p.id === ed.id)
    const out = { ...ed, cotadoEm: ed.precoComprado > 0 && (!antes || antes.precoComprado !== ed.precoComprado) ? hojeISO() : ed.cotadoEm }
    upd(x => ({ ...x, proteinas: existe ? x.proteinas.map(p => (p.id === out.id ? out : p)) : [...x.proteinas, out] }), existe ? 'Produto alterado' : 'Produto criado', `${out.nome} · rend ${out.rendimento}% · comprado ${brl(out.precoComprado)}/kg`)
    setEd(null)
  }
  const emb = (e: Proteina) => embalagemPorKg(s, e)
  return (
    <Card title={`Cadastro de proteínas (${s.proteinas.length})`} right={podeEditar && <button className="btn bp" onClick={() => setEd(protVazia(s))}><Plus size={13} /> Nova proteína</button>} pad={0}>
      <Table min={1200}>
        <thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Cód.</Th><Th>Produto</Th><Th>Matéria-prima</Th><Th right>Gram.</Th><Th>Forn. matéria-prima</Th><Th right>MP/kg</Th><Th>Forn. pronto</Th><Th right>Comprado/kg</Th><Th right>Rend.</Th><Th right>Custo interno/kg</Th><Th>Decisão</Th><Th right>Demanda/sem</Th><Th /></tr></thead>
        <tbody>{s.proteinas.map(p => { const c = custoProteina(s, p, linhas); const m = mpDe(s, p.mpId)
          return <tr key={p.id} style={{ borderTop: '1px solid var(--border)', opacity: p.ativo ? 1 : .5 }}>
            <Td>{p.codigo}</Td><Td bold>{p.nome}<div style={{ fontSize: 10.5, color: 'var(--muted)', fontWeight: 400 }}>{p.categoria} · {p.corte || p.tipo}</div></Td><Td>{m?.nome || '—'}</Td>
            <Td right>{p.gramatura ? p.gramatura + ' g' : 'a granel'}</Td><Td>{m?.fornecedor || '—'}</Td><Td right>{m && m.preco > 0 ? brl(m.preco) : <span style={{ color: '#B45309' }}>informar</span>}</Td><Td>{p.fornecedorPronto || '—'}</Td><Td right>{p.precoComprado > 0 ? brl(p.precoComprado) : <span style={{ color: '#B45309' }}>informar</span>}</Td><Td right>{pct(p.rendimento, 0)}</Td>
            <Td right bold>{m && m.preco > 0 ? brl(c.custoKg) : '—'}<div style={{ fontSize: 9.5, color: 'var(--muted)', fontWeight: 400 }}>{c.origem}</div></Td><Td><DecisaoBadge d={c.decisao} /></Td>
            <Td right>{nfmt(Object.values(p.demanda || {}).reduce((a, b) => a + (Number(b) || 0), 0), 0)} kg</Td>
            <Td right>{podeEditar && <><button className="btn bo" style={{ padding: '3px 8px' }} onClick={() => setEd(JSON.parse(JSON.stringify(p)))}><Pencil size={12} /></button> <button className="btn bo" style={{ padding: '3px 8px', color: '#B91C1C' }} onClick={() => { if (confirm(`Inativar/remover "${p.nome}"? (produções já lançadas serão mantidas)`)) upd(x => ({ ...x, proteinas: x.proteinas.map(q => (q.id === p.id ? { ...q, ativo: false } : q)) }), 'Produto inativado', p.nome) }}><Trash2 size={12} /></button></>}</Td>
          </tr> })}</tbody>
      </Table>
      {ed && <Modal title={s.proteinas.some(p => p.id === ed.id) ? 'Editar proteína' : 'Nova proteína'} onClose={() => setEd(null)} footer={<><button className="btn bo" onClick={() => setEd(null)}>Cancelar</button><button className="btn bp" onClick={salvar}>Salvar</button></>}>
        {!s.proteinas.some(p => p.id === ed.id) && <Row>
          <Field label="Começar de um modelo (queijo, batata palha, camarão, peixe…)" hint="Preenche categoria, gramatura e rendimento típicos — ajuste aos seus números."><select className="sel" defaultValue="" onChange={e => { const m = MODELOS_PRODUTO.find(x => x.id === e.target.value); if (!m) return; let mpId = ed.mpId; if (m.mp) { const ex = s.materias.find(x => x.nome.toLowerCase() === m.mp.toLowerCase()); if (ex) mpId = ex.id; else { mpId = uid('mp'); const novo = { id: mpId, nome: m.mp, preco: 0, atualizadoEm: '' }; upd(x => ({ ...x, materias: [...x.materias, novo] }), 'Matéria-prima criada', m.mp) } } setEd({ ...ed, nome: m.nome || ed.nome, categoria: m.categoria || ed.categoria, corte: m.corte, tipo: m.tipo, gramatura: m.gramatura, rendimento: m.rendimento, mpId }) }}><option value="">— sem modelo —</option>{MODELOS_PRODUTO.map(m => <option key={m.id} value={m.id}>{m.nome || 'Outro item (em branco)'}</option>)}</select></Field>
          <Field label="Ou criar nova matéria-prima"><input className="inp" placeholder="Ex.: Camarão VG, Tilápia inteira… (Enter)" onKeyDown={e => { if (e.key !== 'Enter') return; const v = (e.target as HTMLInputElement).value.trim(); if (!v) return; const id = uid('mp'); upd(x => ({ ...x, materias: [...x.materias, { id, nome: v, preco: 0, atualizadoEm: '' }] }), 'Matéria-prima criada', v); setEd({ ...ed, mpId: id }); (e.target as HTMLInputElement).value = '' }} /></Field>
        </Row>}
        <Row><Field label="Código" w={120}><input className="inp" value={ed.codigo} onChange={e => setEd({ ...ed, codigo: e.target.value })} /></Field><Field label="Nome do produto"><input className="inp" value={ed.nome} onChange={e => setEd({ ...ed, nome: e.target.value })} placeholder="Ex.: Bife de frango 100 g" /></Field></Row>
        <Row>
          <Field label="Categoria"><input className="inp" list="cats" value={ed.categoria} onChange={e => setEd({ ...ed, categoria: e.target.value })} /><datalist id="cats"><option>Frango</option><option>Bovino</option><option>Suíno</option><option>Peixe</option><option>Frutos do mar</option><option>Laticínios</option><option>Snacks / acompanhamentos</option><option>Hortifruti</option><option>Mercearia</option></datalist></Field>
          <Field label="Corte"><input className="inp" value={ed.corte} onChange={e => setEd({ ...ed, corte: e.target.value })} /></Field>
          <Field label="Tipo de beneficiamento"><input className="inp" list="tipos" value={ed.tipo} onChange={e => setEd({ ...ed, tipo: e.target.value })} /><datalist id="tipos"><option>Bifes</option><option>Cubos</option><option>Moagem</option><option>Corte</option><option>Desossa</option><option>Fracionamento</option><option>Limpeza</option><option>Corte / filetagem</option><option>Beneficiamento</option></datalist></Field>
          <Field label="Gramatura (g) — 0 = a granel" w={150}><NumInp value={ed.gramatura} onChange={v => setEd({ ...ed, gramatura: v })} /></Field>
        </Row>
        <Row>
          <Field label="Matéria-prima (compartilhável)" hint="Vários produtos podem usar a mesma — o custo não duplica."><select className="sel" value={ed.mpId} onChange={e => setEd({ ...ed, mpId: e.target.value })}>{s.materias.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></Field>
          <Field label="Preço comprado beneficiado (R$/kg)"><NumInp value={ed.precoComprado} onChange={v => setEd({ ...ed, precoComprado: v })} /></Field>
          <Field label="Fornecedor do beneficiado pronto"><input className="inp" value={ed.fornecedorPronto || ''} onChange={e => setEd({ ...ed, fornecedorPronto: e.target.value })} placeholder="Nome do fornecedor" /></Field>
          <Field label="Rendimento padrão (%)" hint={`Perda padrão: ${(100 - ed.rendimento).toFixed(1)}%`}><NumInp value={ed.rendimento} onChange={v => setEd({ ...ed, rendimento: v })} /></Field>
          <Field label="Un. por embalagem" w={120}><NumInp value={ed.qtdPorEmbalagem} onChange={v => setEd({ ...ed, qtdPorEmbalagem: v })} /></Field>
        </Row>
        <Row>
          <Field label="Energia R$/kg"><NumInp value={ed.energia} onChange={v => setEd({ ...ed, energia: v })} /></Field><Field label="Higienização R$/kg"><NumInp value={ed.higienizacao} onChange={v => setEd({ ...ed, higienizacao: v })} /></Field>
          <Field label="Insumos/temperos R$/kg"><NumInp value={ed.insumos} onChange={v => setEd({ ...ed, insumos: v })} /></Field><Field label="Outros R$/kg"><NumInp value={ed.outros} onChange={v => setEd({ ...ed, outros: v })} /></Field>
          <Field label="Validade"><input className="inp" value={ed.validade} onChange={e => setEd({ ...ed, validade: e.target.value })} placeholder="Ex.: 5 dias refrigerado" /></Field>
        </Row>
        <div style={{ fontSize: 12, fontWeight: 700, margin: '4px 0 6px' }}>Embalagens e etiquetas usadas (quantidade por kg final) — custo atual: {brl(emb(ed), 4)}/kg</div>
        {(ed.embalagens || []).map((u, i) => <Row key={i}>
          <Field label="Item"><select className="sel" value={u.embId} onChange={e => setEd({ ...ed, embalagens: ed.embalagens.map((x, k) => (k === i ? { ...x, embId: e.target.value } : x)) })}>{s.embalagens.map(e => <option key={e.id} value={e.id}>{e.nome}</option>)}</select></Field>
          <Field label="Qtd por kg final" w={160}><NumInp value={u.qtdPorKg} onChange={v => setEd({ ...ed, embalagens: ed.embalagens.map((x, k) => (k === i ? { ...x, qtdPorKg: v } : x)) })} /></Field>
          <button className="btn bo" style={{ alignSelf: 'end', color: '#B91C1C' }} onClick={() => setEd({ ...ed, embalagens: ed.embalagens.filter((_, k) => k !== i) })}><Trash2 size={12} /></button></Row>)}
        <button className="btn bo" disabled={!s.embalagens.length} onClick={() => setEd({ ...ed, embalagens: [...(ed.embalagens || []), { embId: s.embalagens[0]?.id || '', qtdPorKg: 1 }] })}><Plus size={12} /> Adicionar embalagem/etiqueta</button>
        <div style={{ fontSize: 12, fontWeight: 700, margin: '14px 0 6px' }}>Demanda por loja (kg por semana)</div>
        <Row>{lojasDe(s).map(l => <Field key={l} label={l}><NumInp value={Number(ed.demanda?.[l]) || 0} onChange={v => setEd({ ...ed, demanda: { ...ed.demanda, [l]: v } })} /></Field>)}</Row>
        <label style={{ fontSize: 12.5 }}><input type="checkbox" checked={ed.ativo} onChange={e => setEd({ ...ed, ativo: e.target.checked })} /> Produto ativo</label>
      </Modal>}
    </Card>
  )
}

// ───────── Matéria-prima & cotações ─────────
function MateriasCad({ s, upd, podeEditar }: P) {
  const [ed, setEd] = useState<Cotacao | null>(null)
  const [novaMP, setNovaMP] = useState('')
  const setPreco = (m: MateriaPrima, v: number) => {
    if (v === m.preco) return
    upd(x => ({ ...x, materias: x.materias.map(k => (k.id === m.id ? { ...k, preco: v, atualizadoEm: hojeISO() } : k)), historico: [{ id: uid('h'), mpId: m.id, preco: v, data: hojeISO() }, ...x.historico].slice(0, 1000) }), 'Preço de matéria-prima', `${m.nome}: ${brl(m.preco)} → ${brl(v)}`)
  }
  const salvarCot = () => {
    if (!ed || !ed.mpId || ed.preco <= 0) { alert('Selecione a matéria-prima e informe o preço.'); return }
    upd(x => ({ ...x, cotacoes: [ed, ...x.cotacoes.filter(c => c.id !== ed.id)] }), 'Cotação registrada', `${mpDe(s, ed.mpId)?.nome} · ${ed.fornecedor} · ${brl(ed.preco)}/kg · rend ${ed.rendimento}%`); setEd(null)
  }
  const melhorPorMP = useMemo(() => { const m: Record<string, number> = {}; s.cotacoes.forEach(c => { const aj = c.rendimento > 0 ? c.preco / (c.rendimento / 100) : Infinity; if (!(c.mpId in m) || aj < m[c.mpId]) m[c.mpId] = aj }); return m }, [s.cotacoes])
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <Card title="Matérias-primas (preço atual por kg bruto)" pad={0} right={podeEditar && <span style={{ display: 'flex', gap: 6 }}><input className="inp" placeholder="Nova matéria-prima" value={novaMP} onChange={e => setNovaMP(e.target.value)} style={{ width: 190 }} /><button className="btn bp" onClick={() => { if (!novaMP.trim()) return; upd(x => ({ ...x, materias: [...x.materias, { id: uid('mp'), nome: novaMP.trim(), preco: 0, atualizadoEm: '' }] }), 'Matéria-prima criada', novaMP.trim()); setNovaMP('') }}><Plus size={13} /></button></span>}>
        <Table min={560}><thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Matéria-prima</Th><Th>Fornecedor da compra</Th><Th right>Preço/kg</Th><Th>Atualizado</Th><Th>Produtos que usam</Th></tr></thead>
          <tbody>{s.materias.map(m => { const velho = m.preco > 0 && diasDesde(m.atualizadoEm) > s.params.validadeCotacaoDias
            return <tr key={m.id} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{m.nome}</Td>
              <Td><input className="inp" disabled={!podeEditar} defaultValue={m.fornecedor || ''} placeholder="Nome do fornecedor" onBlur={e => { const v = e.target.value.trim(); if (v !== (m.fornecedor || '')) upd(x => ({ ...x, materias: x.materias.map(k => (k.id === m.id ? { ...k, fornecedor: v } : k)) }), 'Fornecedor da matéria-prima', m.nome + ': ' + v) }} style={{ width: 170 }} /></Td>
              <Td right><input className="inp" type="number" step="any" disabled={!podeEditar} defaultValue={m.preco || ''} key={m.preco} onBlur={e => setPreco(m, Number(e.target.value) || 0)} style={{ width: 100, textAlign: 'right' }} /></Td>
              <Td cor={velho ? '#B45309' : undefined}>{m.atualizadoEm ? ddmm(m.atualizadoEm) : '—'}{velho && ' ⚠ desatualizado'}</Td>
              <Td style={{ fontSize: 11.5, color: 'var(--muted)' }}>{s.proteinas.filter(p => p.mpId === m.id).map(p => p.nome).join(', ') || '—'}</Td></tr> })}</tbody></Table>
      </Card>
      <Card title="Cotações por fornecedor — compara pelo custo AJUSTADO ao rendimento" pad={0} right={podeEditar && <button className="btn bp" onClick={() => setEd({ id: uid('c'), mpId: s.materias[0]?.id || '', fornecedor: '', preco: 0, rendimento: 85, prazo: '', data: hojeISO() })}><Plus size={13} /> Nova cotação</button>}>
        {s.cotacoes.length === 0 ? <Vazio>Nenhuma cotação. Cadastre ao menos 2–3 fornecedores por matéria-prima: o menor preço bruto nem sempre é o melhor custo final.</Vazio> :
          <Table min={760}><thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Matéria-prima</Th><Th>Fornecedor</Th><Th right>Preço/kg</Th><Th right>Rendimento</Th><Th right>Custo ajustado/kg final</Th><Th>Prazo</Th><Th>Data</Th><Th /></tr></thead>
            <tbody>{[...s.cotacoes].sort((a, b) => (a.mpId + a.preco / (a.rendimento || 1)).localeCompare(b.mpId + b.preco / (b.rendimento || 1))).map(c => { const aj = c.rendimento > 0 ? c.preco / (c.rendimento / 100) : 0; const melhor = aj === melhorPorMP[c.mpId]
              return <tr key={c.id} style={{ borderTop: '1px solid var(--border)', background: melhor ? '#F0FDF4' : undefined }}><Td bold>{mpDe(s, c.mpId)?.nome}</Td><Td>{c.fornecedor}</Td><Td right>{brl(c.preco)}</Td><Td right>{pct(c.rendimento, 0)}</Td><Td right bold cor={melhor ? '#166534' : undefined}>{brl(aj)} {melhor && '✔ melhor'}</Td><Td>{c.prazo || '—'}</Td><Td>{ddmm(c.data)}</Td>
                <Td right>{podeEditar && <><button className="btn bo" style={{ padding: '3px 8px' }} onClick={() => { const m = mpDe(s, c.mpId); if (m && confirm(`Adotar ${brl(c.preco)}/kg como preço atual de "${m.nome}"?`)) setPreco(m, c.preco) }}>Adotar preço</button> <button className="btn bo" style={{ padding: '3px 8px' }} onClick={() => setEd({ ...c })}><Pencil size={12} /></button> <button className="btn bo" style={{ padding: '3px 8px', color: '#B91C1C' }} onClick={() => upd(x => ({ ...x, cotacoes: x.cotacoes.filter(k => k.id !== c.id) }), 'Cotação removida', c.fornecedor)}><Trash2 size={12} /></button></>}</Td></tr> })}</tbody></Table>}
      </Card>
      <Card title="Histórico de preços (últimos 30 registros)" pad={0}>
        {s.historico.length === 0 ? <Vazio>Sem histórico.</Vazio> : <Table min={400}><thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Data</Th><Th>Matéria-prima</Th><Th right>Preço/kg</Th></tr></thead><tbody>{s.historico.slice(0, 30).map(h => <tr key={h.id} style={{ borderTop: '1px solid var(--border)' }}><Td>{ddmm(h.data)}</Td><Td>{mpDe(s, h.mpId)?.nome}</Td><Td right>{brl(h.preco)}</Td></tr>)}</tbody></Table>}
      </Card>
      {ed && <Modal title="Cotação de matéria-prima" onClose={() => setEd(null)} footer={<><button className="btn bo" onClick={() => setEd(null)}>Cancelar</button><button className="btn bp" onClick={salvarCot}>Salvar</button></>}>
        <Row><Field label="Matéria-prima"><select className="sel" value={ed.mpId} onChange={e => setEd({ ...ed, mpId: e.target.value })}>{s.materias.map(m => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></Field><Field label="Fornecedor"><input className="inp" value={ed.fornecedor} onChange={e => setEd({ ...ed, fornecedor: e.target.value })} /></Field></Row>
        <Row><Field label="Preço/kg"><NumInp value={ed.preco} onChange={v => setEd({ ...ed, preco: v })} /></Field><Field label="Rendimento esperado (%)"><NumInp value={ed.rendimento} onChange={v => setEd({ ...ed, rendimento: v })} /></Field><Field label="Prazo de entrega"><input className="inp" value={ed.prazo} onChange={e => setEd({ ...ed, prazo: e.target.value })} /></Field><Field label="Data"><input className="inp" type="date" value={ed.data} onChange={e => setEd({ ...ed, data: e.target.value })} /></Field></Row>
        <div style={{ fontSize: 12.5, background: '#F0FDF4', padding: 8, borderRadius: 8 }}>Custo ajustado ao rendimento: <b>{ed.rendimento > 0 ? brl(ed.preco / (ed.rendimento / 100)) : '—'}</b> por kg final</div>
      </Modal>}
    </div>
  )
}

// ───────── Embalagens ─────────
function EmbalagensCad({ s, upd, podeEditar }: P) {
  const [ed, setEd] = useState<Embalagem | null>(null)
  return (
    <Card title="Embalagens, etiquetas e insumos" pad={0} right={podeEditar && <button className="btn bp" onClick={() => setEd({ id: uid('e'), codigo: 'EMB-' + String(s.embalagens.length + 1).padStart(3, '0'), nome: '', tipo: 'Saco / vácuo', fornecedor: '', custo: 0, unidade: 'un', qtdPorCompra: 1 })}><Plus size={13} /> Nova</button>}>
      <Table min={680}><thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Código</Th><Th>Nome</Th><Th>Tipo</Th><Th>Fornecedor</Th><Th right>Preço da compra</Th><Th right>Qtd/compra</Th><Th right>Custo unitário</Th><Th /></tr></thead>
        <tbody>{s.embalagens.map(e => <tr key={e.id} style={{ borderTop: '1px solid var(--border)' }}><Td>{e.codigo}</Td><Td bold>{e.nome}</Td><Td>{e.tipo}</Td><Td>{e.fornecedor || '—'}</Td><Td right>{e.custo > 0 ? brl(e.custo) : <span style={{ color: '#B45309' }}>preencher</span>}</Td><Td right>{e.qtdPorCompra}</Td><Td right bold>{brl(e.qtdPorCompra > 0 ? e.custo / e.qtdPorCompra : 0, 4)}/{e.unidade}</Td>
          <Td right>{podeEditar && <><button className="btn bo" style={{ padding: '3px 8px' }} onClick={() => setEd({ ...e })}><Pencil size={12} /></button> <button className="btn bo" style={{ padding: '3px 8px', color: '#B91C1C' }} onClick={() => { if (confirm('Remover item? Ele sairá dos produtos que o usam.')) upd(x => ({ ...x, embalagens: x.embalagens.filter(k => k.id !== e.id), proteinas: x.proteinas.map(p => ({ ...p, embalagens: p.embalagens.filter(u => u.embId !== e.id) })) }), 'Embalagem removida', e.nome) }}><Trash2 size={12} /></button></>}</Td></tr>)}</tbody></Table>
      <div style={{ padding: '8px 14px', fontSize: 11.5, color: 'var(--muted)' }}>O uso de cada item por kg é configurado em cada produto (Proteínas → editar). Energia, higienização, insumos e outros são lançados direto no produto (R$/kg).</div>
      {ed && <Modal title="Embalagem / insumo" onClose={() => setEd(null)} footer={<><button className="btn bo" onClick={() => setEd(null)}>Cancelar</button><button className="btn bp" onClick={() => { if (!ed.nome.trim()) return alert('Informe o nome.'); upd(x => ({ ...x, embalagens: x.embalagens.some(k => k.id === ed.id) ? x.embalagens.map(k => (k.id === ed.id ? ed : k)) : [...x.embalagens, ed] }), 'Embalagem salva', `${ed.nome} · ${brl(ed.custo)} / ${ed.qtdPorCompra}`); setEd(null) }}>Salvar</button></>}>
        <Row><Field label="Código" w={120}><input className="inp" value={ed.codigo} onChange={e => setEd({ ...ed, codigo: e.target.value })} /></Field><Field label="Nome"><input className="inp" value={ed.nome} onChange={e => setEd({ ...ed, nome: e.target.value })} /></Field><Field label="Tipo"><input className="inp" list="tipoemb" value={ed.tipo} onChange={e => setEd({ ...ed, tipo: e.target.value })} /><datalist id="tipoemb"><option>Saco / vácuo</option><option>Bandeja</option><option>Filme</option><option>Etiqueta</option><option>Caixa de transporte</option><option>Embalagem secundária</option></datalist></Field></Row>
        <Row><Field label="Fornecedor"><input className="inp" value={ed.fornecedor} onChange={e => setEd({ ...ed, fornecedor: e.target.value })} /></Field><Field label="Preço da compra (R$)"><NumInp value={ed.custo} onChange={v => setEd({ ...ed, custo: v })} /></Field><Field label="Qtd. por compra"><NumInp value={ed.qtdPorCompra} onChange={v => setEd({ ...ed, qtdPorCompra: v })} /></Field>
          <Field label="Unidade"><select className="sel" value={ed.unidade} onChange={e => setEd({ ...ed, unidade: e.target.value as Embalagem['unidade'] })}><option value="un">unidade</option><option value="kg">kg</option><option value="lote">lote</option><option value="pacote">pacote</option></select></Field></Row>
      </Modal>}
    </Card>
  )
}

// ───────── Colaboradores ─────────
function ColabsCad({ s, upd, podeEditar }: P) {
  const [ed, setEd] = useState<Colaborador | null>(null)
  const cap = capacidade(s)
  return (
    <Card title="Colaboradores e custo de mão de obra" pad={0} right={podeEditar && <button className="btn bp" onClick={() => setEd({ id: uid('c'), nome: '', salario: 0, encargos: 0, beneficios: 0, transporte: 0, outros: 0, ativo: true })}><Plus size={13} /> Novo colaborador</button>}>
      <Table min={760}><thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Colaborador</Th><Th right>Salário</Th><Th right>Encargos/provisões</Th><Th right>Benefícios</Th><Th right>Transporte</Th><Th right>Outros (±)</Th><Th right>Custo mensal</Th><Th right>Custo/dia</Th><Th right>Custo/hora</Th><Th /></tr></thead>
        <tbody>{s.colaboradores.map(c => <tr key={c.id} style={{ borderTop: '1px solid var(--border)', opacity: c.ativo ? 1 : .5 }}><Td bold>{c.nome}</Td><Td right>{brl(c.salario)}</Td><Td right>{brl(c.encargos)}</Td><Td right>{brl(c.beneficios)}</Td><Td right>{brl(c.transporte)}</Td><Td right>{brl(c.outros)}</Td><Td right bold>{brl(custoMensalColab(c))}</Td><Td right>{brl(custoDiaColab(c, s.params))}</Td><Td right>{brl(custoHoraColab(c, s.params))}</Td>
          <Td right>{podeEditar && <><button className="btn bo" style={{ padding: '3px 8px' }} onClick={() => setEd({ ...c })}><Pencil size={12} /></button></>}</Td></tr>)}</tbody></Table>
      <div style={{ padding: '10px 14px', fontSize: 12, color: 'var(--muted)', lineHeight: 1.5 }}>Custo/dia = custo mensal ÷ dias de produção ({s.params.diasMes}). Custo estimado de mão de obra por kg = {brl(cap.moMes)} ÷ {nfmt(cap.kgProdMes, 0)} kg/mês = <b>{brl(cap.moKgEstimado)}/kg</b>. Na produção real, o custo do dia é <b>dividido entre os produtos</b> trabalhados (nunca cobrado inteiro em cada um).</div>
      {ed && <Modal title="Colaborador" onClose={() => setEd(null)} footer={<><button className="btn bo" onClick={() => setEd(null)}>Cancelar</button><button className="btn bp" onClick={() => { if (!ed.nome.trim()) return alert('Informe o nome.'); upd(x => ({ ...x, colaboradores: x.colaboradores.some(k => k.id === ed.id) ? x.colaboradores.map(k => (k.id === ed.id ? ed : k)) : [...x.colaboradores, ed] }), 'Colaborador salvo', `${ed.nome} · custo mensal ${brl(custoMensalColab(ed))}`); setEd(null) }}>Salvar</button></>}>
        <Row><Field label="Nome"><input className="inp" value={ed.nome} onChange={e => setEd({ ...ed, nome: e.target.value })} /></Field></Row>
        <Row><Field label="Salário"><NumInp value={ed.salario} onChange={v => setEd({ ...ed, salario: v })} /></Field><Field label="Encargos (FGTS, férias, 13º…)"><NumInp value={ed.encargos} onChange={v => setEd({ ...ed, encargos: v })} /></Field><Field label="Benefícios (saúde, alimentação)"><NumInp value={ed.beneficios} onChange={v => setEd({ ...ed, beneficios: v })} /></Field></Row>
        <Row><Field label="Transporte"><NumInp value={ed.transporte} onChange={v => setEd({ ...ed, transporte: v })} /></Field><Field label="Outros (pode ser negativo: descontos)"><input className="inp" type="number" step="any" value={ed.outros || ''} onChange={e => setEd({ ...ed, outros: Number(e.target.value) || 0 })} /></Field></Row>
        <div style={{ fontSize: 13, background: 'var(--bordo-bg)', padding: 9, borderRadius: 8 }}>Custo mensal total: <b>{brl(custoMensalColab(ed))}</b> · dia: <b>{brl(custoDiaColab(ed, s.params))}</b> · hora: <b>{brl(custoHoraColab(ed, s.params))}</b></div>
        <label style={{ fontSize: 12.5, display: 'block', marginTop: 8 }}><input type="checkbox" checked={ed.ativo} onChange={e => setEd({ ...ed, ativo: e.target.checked })} /> Ativo (entra na capacidade e no custo mensal)</label>
      </Modal>}
    </Card>
  )
}

// ───────── Parâmetros ─────────
function ParamsCad({ s, upd, podeEditar }: P) {
  const [p, setP] = useState<Params>(s.params)
  const [lojasTxt, setLojasTxt] = useState(lojasDe(s).join(', '))
  const campos: [keyof Params, string, string][] = [
    ['diasMes', 'Dias de produção por mês', ''], ['diasSemana', 'Dias de produção por semana', ''], ['semanas', 'Semanas no período-base (volume mensal = demanda semanal × semanas)', ''], ['jornadaHoras', 'Horas por jornada', ''],
    ['metaKgDia', 'Meta de produtividade (kg líquidos por colaborador/dia)', 'Estudo: 35'], ['margemEstreitaPct', 'Margem estreita: economia % abaixo da qual alerta', ''], ['tolPerdaPP', 'Tolerância de perda acima do padrão (p.p.)', ''], ['validadeCotacaoDias', 'Validade de preço/cotação (dias)', ''],
  ]
  return (
    <Card title="Parâmetros do módulo (premissas)">
      <Row>{campos.map(([k, l, h]) => <Field key={k} label={l} hint={h}><NumInp value={p[k] as number} onChange={v => setP({ ...p, [k]: v })} /></Field>)}</Row>
      <Row><Field label="Lojas / centros de custo (separe por vírgula)" hint="Integração com as lojas do painel: aparecem na demanda por produto, na produção e nos rateios."><input className="inp" value={lojasTxt} onChange={e => setLojasTxt(e.target.value)} /></Field></Row>
      {podeEditar && <button className="btn bp" onClick={() => { const nl = lojasTxt.split(',').map(x => x.trim()).filter(Boolean); if (nl.join() !== lojasDe(s).join()) upd(x => ({ ...x, lojas: nl }), 'Lojas alteradas', nl.join(', ')); upd(x => ({ ...x, params: p }), 'Parâmetros alterados', Object.entries(p).filter(([k, v]) => (s.params as any)[k] !== v).map(([k, v]) => `${k}: ${(s.params as any)[k]} → ${v}`).join(' · ') || 'sem mudanças') }}>Salvar parâmetros</button>}
      <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 10 }}>Toda alteração de premissa fica registrada em Relatórios → Histórico e auditoria (quem/quando/antes→depois).</div>
    </Card>
  )
}

// ═══════════════════════════ PRODUÇÃO ═══════════════════════════
const linhaVazia = (loja = LOJAS_BENEF[0] as string): Linha => ({ id: uid('l'), proteinaId: '', lote: '', loja, kgBruto: 0, kgLiquido: 0, aparas: 0, perdaExtra: 0, unidades: 0, gramReal: 0, minutos: 0, embalagensRs: 0, insumosRs: 0, manualPct: 0, precoMP: 0, obs: '' })
const lotePadrao = (data: string, n: number) => 'L' + data.replace(/-/g, '').slice(2) + '-' + String(n).padStart(2, '0')

export function ProducaoTab({ s, upd, podeEditar, isAdmin, usuario, fil }: P & { isAdmin: boolean; usuario: string; fil: { ini: string; fim: string; loja: string; colabId: string; protId: string } }) {
  const [ed, setEd] = useState<Jornada | null>(null)
  const [trJ, setTrJ] = useState<Jornada | null>(null)
  const linhasAll = useMemo(() => calcLinhas(s), [s])
  const lista = useMemo(() => s.jornadas.filter(j => (!fil.ini || j.data >= fil.ini) && (!fil.fim || j.data <= fil.fim) && (!fil.colabId || j.colabId === fil.colabId) && (!fil.loja || j.linhas.some(l => l.loja === fil.loja)) && (!fil.protId || j.linhas.some(l => l.proteinaId === fil.protId))).sort((a, b) => (a.data < b.data ? 1 : -1)), [s.jornadas, fil])
  const nova = () => { const data = hojeISO(); setEd({ id: uid('j'), data, colabId: s.colaboradores.find(c => c.ativo)?.id || '', metodo: 'tempo', horas: s.params.jornadaHoras, conferente: '', fechada: false, criadoPor: usuario, criadoEm: new Date().toISOString(), linhas: [{ ...linhaVazia(), lote: lotePadrao(data, 1) }] }) }
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <Card title={`Jornadas de produção (${lista.length})`} pad={0} right={<span style={{ display: 'flex', gap: 6 }}>{podeEditar && s.jornadas.length === 0 && <button className="btn bo" onClick={() => upd(x => ({ ...x, jornadas: [exemploJornada(x, usuario)] }), 'Jornada de exemplo carregada', 'Exemplo didático do briefing — apagar depois')}>Carregar jornada de exemplo</button>}{podeEditar && <button className="btn bp" onClick={nova}><Plus size={13} /> Nova jornada</button>}</span>}>
        {lista.length === 0 ? <Vazio>Nenhuma jornada no período. Registre a produção do dia: um colaborador, vários produtos — o custo dele é dividido entre as linhas.</Vazio> :
          <div>{lista.map(j => { const ls = linhasAll.filter(c => c.jornada.id === j.id); const kg = ls.reduce((a, c) => a + c.linha.kgLiquido, 0), br = ls.reduce((a, c) => a + c.linha.kgBruto, 0), tot = ls.reduce((a, c) => a + c.total, 0), mo = ls.reduce((a, c) => a + c.mo, 0), min = ls.reduce((a, c) => a + c.linha.minutos, 0)
            return <div key={j.id} style={{ borderTop: '1px solid var(--border)', padding: '10px 14px' }}>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 6 }}>
                <b>{ddmm(j.data)}</b><span>{colabDe(s, j.colabId)?.nome || '⚠ sem colaborador'}</span><span style={{ fontSize: 11, color: 'var(--muted)' }}>rateio: {METODOS.find(m => m.v === j.metodo)?.l}</span>
                <span style={{ marginLeft: 'auto', fontSize: 12 }}>{nfmt(br)} kg bruto → <b>{nfmt(kg)} kg</b> · {nfmt(min / 60)} h · MO {brl(mo)} · total <b>{brl(tot)}</b> · {brl(kg > 0 ? tot / kg : 0)}/kg</span>
                {j.fechada && <span style={{ fontSize: 10.5, background: '#E5E7EB', borderRadius: 10, padding: '1px 8px' }}>🔒 fechada</span>}
                {podeEditar && <button className="btn bo" style={{ padding: '3px 8px' }} title="Gerar transferências para as lojas de destino" onClick={() => setTrJ(j)}>🔄 Transferir p/ lojas</button>}
                {podeEditar && (!j.fechada || isAdmin) && <button className="btn bo" style={{ padding: '3px 8px' }} onClick={() => setEd(JSON.parse(JSON.stringify(j)))}><Pencil size={12} /></button>}
                {podeEditar && <button className="btn bo" style={{ padding: '3px 8px', color: '#B91C1C' }} onClick={() => { if (j.fechada && !isAdmin) return alert('Jornada fechada: só administrador pode reabrir/excluir.'); if (confirm('Excluir esta jornada e suas linhas? A ação fica na auditoria.')) upd(x => ({ ...x, jornadas: x.jornadas.filter(k => k.id !== j.id) }), 'Jornada excluída', `${j.data} · ${ls.length} linhas · ${nfmt(kg)} kg`) }}><Trash2 size={12} /></button>}
              </div>
              <Table min={820}><thead><tr style={{ color: 'var(--muted)' }}><Th>Lote</Th><Th>Produto</Th><Th>Loja</Th><Th right>Bruto</Th><Th right>Líquido</Th><Th right>Rend.</Th><Th right>Min</Th><Th right>MO rateada</Th><Th right>Custo total</Th><Th right>Custo/kg</Th><Th right>Custo/un</Th></tr></thead>
                <tbody>{ls.map(c => { const perdaAlta = c.prot && c.prot.rendimento > 0 && (100 - c.rend) > (100 - c.prot.rendimento) + s.params.tolPerdaPP
                  return <tr key={c.linha.id} style={{ borderTop: '1px solid var(--border)' }}><Td>{c.linha.lote || '—'}</Td><Td bold>{c.prot?.nome || '⚠ produto'}</Td><Td>{c.linha.loja || '⚠'}{c.linha.transferencia && <span title="Transferência gerada" style={{ marginLeft: 4, fontSize: 10, background: '#DCFCE7', color: '#166534', borderRadius: 8, padding: '0 5px' }}>TR-{c.linha.transferencia.numero}</span>}</Td><Td right>{nfmt(c.linha.kgBruto, 2)}</Td><Td right>{nfmt(c.linha.kgLiquido, 2)}</Td>
                    <Td right cor={perdaAlta ? '#B91C1C' : undefined} bold={perdaAlta}>{pct(c.rend)}{perdaAlta && ' ⚠'}</Td><Td right>{c.linha.minutos || '—'}</Td><Td right>{brl(c.mo)} <span style={{ color: 'var(--muted)', fontSize: 10.5 }}>({pct(c.moPct * 100, 0)})</span></Td><Td right>{brl(c.total)}</Td><Td right bold>{brl(c.custoKg)}</Td><Td right>{c.custoUn ? brl(c.custoUn) : '—'}</Td></tr> })}</tbody></Table>
              {j.conferente && <div style={{ fontSize: 11, color: 'var(--muted)' }}>Conferente: {j.conferente} · lançado por {j.criadoPor}</div>}
            </div> })}</div>}
      </Card>
      {trJ && <TransferirModal s={s} j={trJ} upd={upd} usuario={usuario} onClose={() => setTrJ(null)} />}
      {ed && <JornadaForm s={s} ed={ed} setEd={setEd} isAdmin={isAdmin} onSave={() => {
        const e = ed
        if (!e.colabId) return alert('Selecione o colaborador — sem ele o custo de mão de obra não pode ser ratado.')
        const validas = e.linhas.filter(l => l.proteinaId || l.kgBruto || l.kgLiquido)
        if (!validas.length) return alert('Adicione ao menos uma linha de produto.')
        for (const l of validas) {
          if (!l.proteinaId) return alert('Há linha sem produto.')
          if (l.kgLiquido > l.kgBruto && l.kgBruto > 0 && !confirm(`Peso líquido (${l.kgLiquido}) maior que o bruto (${l.kgBruto}) em "${protDe(s, l.proteinaId)?.nome}". Salvar assim mesmo?`)) return
          if (l.kgBruto <= 0) return alert('Informe o peso bruto de todas as linhas.')
          if (!l.loja) return alert('Informe a loja/centro de custo de todas as linhas.')
        }
        if (e.metodo === 'manual') { const t = validas.reduce((a, l) => a + (l.manualPct || 0), 0); if (Math.abs(t - 100) > 0.01) return alert(`Rateio manual soma ${t.toFixed(1)}% — precisa somar 100%.`) }
        const fim = { ...e, linhas: validas.map(l => ({ ...l, aparas: Math.max(0, +(l.kgBruto - l.kgLiquido).toFixed(3)), precoMP: l.precoMP || mpDe(s, protDe(s, l.proteinaId)?.mpId || '')?.preco || 0 })) }
        const existe = s.jornadas.some(j => j.id === fim.id)
        upd(x => ({ ...x, jornadas: existe ? x.jornadas.map(j => (j.id === fim.id ? fim : j)) : [fim, ...x.jornadas] }), existe ? 'Jornada alterada' : 'Jornada registrada', `${fim.data} · ${colabDe(s, fim.colabId)?.nome} · ${fim.linhas.length} linha(s) · ${fim.linhas.reduce((a, l) => a + l.kgLiquido, 0).toFixed(1)} kg`)
        setEd(null)
      }} />}
    </div>
  )
}

function JornadaForm({ s, ed, setEd, onSave, isAdmin }: { s: BenefState; ed: Jornada; setEd: (j: Jornada | null) => void; onSave: () => void; isAdmin: boolean }) {
  // pré-visualização do rateio com a jornada em edição (substitui/insere no estado)
  const prev = useMemo(() => {
    const t: BenefState = { ...s, jornadas: [...s.jornadas.filter(j => j.id !== ed.id), { ...ed, linhas: ed.linhas.map(l => ({ ...l, precoMP: l.precoMP })) }] }
    const m = new Map(calcLinhas(t).filter(c => c.jornada.id === ed.id).map(c => [c.linha.id, c]))
    return m
  }, [s, ed])
  const setL = (id: string, patch: Partial<Linha>) => setEd({ ...ed, linhas: ed.linhas.map(l => (l.id === id ? { ...l, ...patch } : l)) })
  const col = colabDe(s, ed.colabId)
  const totLiq = ed.linhas.reduce((a, l) => a + (l.kgLiquido || 0), 0), totBr = ed.linhas.reduce((a, l) => a + (l.kgBruto || 0), 0), totMin = ed.linhas.reduce((a, l) => a + (l.minutos || 0), 0)
  const totMO = Array.from(prev.values()).reduce((a, c) => a + c.mo, 0)
  const custoDia = col ? custoDiaColab(col, s.params) : 0
  const outraNoDia = s.jornadas.some(j => j.id !== ed.id && j.colabId === ed.colabId && j.data === ed.data)
  return (
    <Modal size="xl" title={s.jornadas.some(j => j.id === ed.id) ? 'Editar jornada de produção' : 'Nova jornada de produção'} onClose={() => setEd(null)} footer={<><label style={{ marginRight: 'auto', fontSize: 12 }}><input type="checkbox" checked={ed.fechada} disabled={ed.fechada && !isAdmin} onChange={e => setEd({ ...ed, fechada: e.target.checked })} /> Fechar jornada (conferida)</label><button className="btn bo" onClick={() => setEd(null)}>Cancelar</button><button className="btn bp" onClick={onSave}>Salvar jornada</button></>}>
      <Row>
        <Field label="Data" w={150}><input className="inp" type="date" value={ed.data} onChange={e => setEd({ ...ed, data: e.target.value })} /></Field>
        <Field label="Colaborador"><select className="sel" value={ed.colabId} onChange={e => setEd({ ...ed, colabId: e.target.value })}><option value="">— selecione —</option>{s.colaboradores.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
        <Field label="Método de rateio da mão de obra"><select className="sel" value={ed.metodo} onChange={e => setEd({ ...ed, metodo: e.target.value as Metodo })}>{METODOS.map(m => <option key={m.v} value={m.v}>{m.l}</option>)}</select></Field>
        <Field label="Conferente"><input className="inp" value={ed.conferente} onChange={e => setEd({ ...ed, conferente: e.target.value })} /></Field>
      </Row>
      {outraNoDia && <div style={{ fontSize: 12, background: '#EFF6FF', color: '#1E40AF', padding: 8, borderRadius: 8, marginBottom: 8 }}>ℹ️ Este colaborador já tem outra jornada nesta data: o custo do dia é <b>único</b> e será dividido entre todas as linhas dos dois lançamentos (sem duplicar).</div>}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12, minWidth: 1180 }}>
          <thead><tr style={{ color: 'var(--muted)', textAlign: 'left' }}>{['Produto', 'Lote', 'Loja destino', 'Kg bruto', 'Kg líquido', 'Un.', 'Min', ed.metodo === 'manual' ? '% manual' : '', 'Embal. R$ (opc.)', 'Insumos R$', 'Rend.', 'MO rateada', 'Custo/kg', ''].map((h, i) => <th key={i} style={{ padding: '4px 4px', fontSize: 10.5 }}>{h}</th>)}</tr></thead>
          <tbody>{ed.linhas.map((l, i) => { const c = prev.get(l.id)
            return <tr key={l.id} style={{ borderTop: '1px solid var(--border)' }}>
              <td style={{ padding: 3, minWidth: 190 }}><select className="sel" value={l.proteinaId} onChange={e => setL(l.id, { proteinaId: e.target.value, precoMP: 0 })}><option value="">— produto —</option>{s.proteinas.filter(p => p.ativo).map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></td>
              <td style={{ padding: 3, width: 96 }}><input className="inp" value={l.lote} onChange={e => setL(l.id, { lote: e.target.value })} /></td>
              <td style={{ padding: 3, width: 118 }}><select className="sel" value={l.loja} onChange={e => setL(l.id, { loja: e.target.value })}>{[...lojasDe(s), LOJA_COMPARTILHADO].map(x => <option key={x}>{x}</option>)}</select></td>
              <td style={{ padding: 3, width: 92 }}><NumInp value={l.kgBruto} onChange={v => setL(l.id, { kgBruto: v })} /></td>
              <td style={{ padding: 3, width: 92 }}><NumInp value={l.kgLiquido} onChange={v => setL(l.id, { kgLiquido: v })} /></td>
              <td style={{ padding: 3, width: 72 }}><NumInp value={l.unidades} onChange={v => setL(l.id, { unidades: v })} /></td>
              <td style={{ padding: 3, width: 82 }}><NumInp value={l.minutos} onChange={v => setL(l.id, { minutos: v })} /></td>
              <td style={{ padding: 3, width: ed.metodo === 'manual' ? 66 : 0 }}>{ed.metodo === 'manual' && <NumInp value={l.manualPct} onChange={v => setL(l.id, { manualPct: v })} />}</td>
              <td style={{ padding: 3, width: 96 }}><NumInp value={l.embalagensRs} onChange={v => setL(l.id, { embalagensRs: v })} /></td>
              <td style={{ padding: 3, width: 96 }}><NumInp value={l.insumosRs} onChange={v => setL(l.id, { insumosRs: v })} /></td>
              <td style={{ padding: 3, textAlign: 'right', whiteSpace: 'nowrap', color: c && c.prot && (100 - c.rend) > (100 - c.prot.rendimento) + s.params.tolPerdaPP ? '#B91C1C' : undefined, fontWeight: 700 }}>{l.kgBruto > 0 ? pct(c ? c.rend : 0) : '—'}</td>
              <td style={{ padding: 3, textAlign: 'right', whiteSpace: 'nowrap' }}>{c ? <>{brl(c.mo)} <span style={{ color: 'var(--muted)' }}>({pct(c.moPct * 100, 0)})</span></> : '—'}</td>
              <td style={{ padding: 3, textAlign: 'right', fontWeight: 700 }}>{c && l.kgLiquido > 0 ? brl(c.custoKg) : '—'}</td>
              <td style={{ padding: 3 }}><button className="btn bo" style={{ padding: '3px 7px', color: '#B91C1C' }} disabled={ed.linhas.length === 1} onClick={() => setEd({ ...ed, linhas: ed.linhas.filter(x => x.id !== l.id) })}><Trash2 size={12} /></button><span style={{ display: 'none' }}>{i}</span></td>
            </tr> })}</tbody>
        </table>
      </div>
      <button className="btn bo" style={{ marginTop: 8 }} onClick={() => setEd({ ...ed, linhas: [...ed.linhas, { ...linhaVazia(ed.linhas[ed.linhas.length - 1]?.loja), lote: lotePadrao(ed.data, ed.linhas.length + 1) }] })}><Plus size={12} /> Adicionar produto à jornada</button>
      <div style={{ marginTop: 12, background: 'var(--bordo-bg)', borderRadius: 10, padding: 11, display: 'flex', gap: 18, flexWrap: 'wrap', fontSize: 12.5 }}>
        <span>Total da jornada: <b>{nfmt(totBr, 2)} kg brutos</b> → <b>{nfmt(totLiq, 2)} kg finais</b> · {nfmt(totMin / 60, 2)} h</span>
        <span>Custo do colaborador (dia): <b>{brl(custoDia)}</b></span><span>Rateado: <b>{brl(totMO)}</b> {Math.abs(totMO - custoDia) < 0.01 || outraNoDia ? <span style={{ color: '#166534' }}>✔ fecha</span> : <span style={{ color: '#B91C1C' }}>⚠ não fecha</span>}</span>
        <span>Produtividade: <b>{totMin > 0 ? nfmt(totLiq / (totMin / 60)) : '—'} kg/h</b> · meta {s.params.metaKgDia} kg/dia → <b style={{ color: totLiq >= s.params.metaKgDia ? '#166534' : totLiq >= s.params.metaKgDia * 0.85 ? '#B45309' : '#B91C1C' }}>{totLiq >= s.params.metaKgDia ? '🟢 meta' : totLiq >= s.params.metaKgDia * 0.85 ? '🟡 tolerância' : '🔴 abaixo'}</b></span>
      </div>
    </Modal>
  )
}
