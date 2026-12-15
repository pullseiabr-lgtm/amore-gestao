import { useState } from 'react'
import { brl } from '../../lib/beneficiamento'
import { SETORES, norm, resumirVendas } from '../../lib/performance'
import { Card, Field, Kpi, KpiGrid, NumInp, Row, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { fmtPct, ok, sb } from './dados'
import type { PCtx } from './dados'

const CANAIS = ['salão', 'balcão', 'retirada', 'delivery']
const num2 = (s: string) => { const t = (s || '').trim().replace(/R\$\s?/i, ''); if (!t) return 0; const v = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : t); return Number.isFinite(v) ? v : 0 }
const dataBR = (s: string) => { const t = (s || '').trim(); const m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); return m ? `${m[3]}-${m[2]}-${m[1]}` : /^\d{4}-\d{2}-\d{2}$/.test(t) ? t : '' }
const MODELO = 'data;colaborador;setor;canal;pedido;produto;categoria;qtd;valor;custo;adicional;status\n10/01/2027;Maria Silva;frente;salão;1001;Parmegiana frango;Pratos;1;49,90;18,00;não;valida\n'

export default function VendasTab({ j, p, unidade, hoje, lanca, editor, acao }: PCtx) {
  const [dia, setDia] = useState(hoje)
  const gente = j.colaboradores.filter(c => c.unidade === unidade && c.ativo)
  const setorDoColab = (id: string) => { const n = (j.setores.find(s => s.id === j.colaboradores.find(c => c.id === id)?.setor_id)?.nome || '').toLowerCase(); return n.includes('coz') ? 'cozinha' : n.includes('balc') ? 'balcao' : n.includes('frente') || n.includes('sal') ? 'frente' : '' }
  const [f, setF] = useState<any>({ colab: '', setor: '', canal: 'salão', pedido: '', produto: '', categoria: '', qtd: 1, valor: 0, custo: 0, adicional: false })
  const [texto, setTexto] = useState('')
  const lista = p.vendas.filter(v => v.unidade === unidade && v.data === dia)
  const r = resumirVendas(lista)

  const escolherProduto = (nome: string) => {
    const c = p.produtos.find(x => norm(x.nome) === norm(nome))
    setF((a: any) => ({ ...a, produto: nome, categoria: c?.categoria || a.categoria, valor: c ? c.preco * a.qtd : a.valor, custo: c ? c.custo * a.qtd : a.custo }))
  }
  const lancar = () => acao(async () => {
    if (!f.produto.trim()) throw new Error('Informe o produto.')
    if (!(f.qtd > 0)) throw new Error('Informe a quantidade.')
    await ok(sb.from('perf_vendas').insert({ unidade, data: dia, colab_id: f.colab || null, setor: f.setor || (f.colab ? setorDoColab(f.colab) : null) || null, canal: f.canal, pedido_ref: f.pedido.trim() || null, produto: f.produto.trim(), categoria: f.categoria.trim() || null, qtd: f.qtd, valor: f.valor, custo: f.custo, adicional: f.adicional, origem: 'manual' }))
    setF({ ...f, produto: '', categoria: '', qtd: 1, valor: 0, custo: 0, adicional: false })
  }, 'Venda lançada.')
  const mudar = (id: string, status: string) => acao(() => ok(sb.from('perf_vendas').update({ status }).eq('id', id)), 'Atualizado.')

  // ── importação CSV
  const analisar = () => {
    const linhas = texto.split(/\r?\n/).filter(l => l.trim()); if (linhas.length < 2) return { ok: [] as any[], avisos: ['Cole o cabeçalho e ao menos uma linha.'] }
    const sep = linhas[0].includes(';') ? ';' : linhas[0].includes('\t') ? '\t' : ','
    const cab = linhas[0].split(sep).map(x => norm(x)); const ix = (n: string) => cab.indexOf(n)
    const avisos: string[] = [], out: any[] = []
    if (ix('produto') < 0 || ix('data') < 0) return { ok: out, avisos: ['O cabeçalho precisa ter ao menos as colunas data e produto.'] }
    let semColab = 0
    linhas.slice(1).forEach((l, i) => {
      const c = l.split(sep), g = (n: string) => (ix(n) >= 0 ? (c[ix(n)] || '').trim() : '')
      const data = dataBR(g('data')); if (!data || !g('produto')) { avisos.push(`Linha ${i + 2}: data ou produto inválido, ignorada.`); return }
      const nome = norm(g('colaborador')); const m = nome ? gente.filter(x => norm(x.nome) === nome || norm(x.matricula) === nome || norm(x.nome).split(' ')[0] === nome) : []
      const colab = m.length === 1 ? m[0] : null; if (nome && !colab) semColab++
      const setorTxt = norm(g('setor')); const setor = SETORES.find(s => s.id === setorTxt || norm(s.nome) === setorTxt)?.id || (colab ? setorDoColab(colab.id) : '') || null
      const st = norm(g('status')); const status = st.startsWith('cancel') ? 'cancelada' : st.startsWith('devol') ? 'devolvida' : 'valida'
      const prod = p.produtos.find(x => norm(x.nome) === norm(g('produto'))); const qtd = num2(g('qtd')) || 1
      out.push({ unidade, data, colab_id: colab?.id || null, setor, canal: g('canal') || null, pedido_ref: g('pedido') || null, produto: g('produto'), categoria: g('categoria') || prod?.categoria || null, qtd, valor: num2(g('valor')), custo: g('custo') ? num2(g('custo')) : prod ? prod.custo * qtd : 0, adicional: /^(s|sim|1|true|x)/.test(norm(g('adicional'))), status, origem: 'csv' })
    })
    if (semColab) avisos.push(`${semColab} linha(s) com colaborador não reconhecido: ficam SEM atribuição e não pontuam.`)
    return { ok: out, avisos }
  }
  const an = texto.trim() ? analisar() : null
  const importar = () => acao(async () => {
    if (!an?.ok.length) throw new Error('Nada para importar.')
    for (let i = 0; i < an.ok.length; i += 400) await ok(sb.from('perf_vendas').insert(an.ok.slice(i, i + 400)))
    setTexto('')
  }, `${an?.ok.length} linhas importadas.`)

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card title="Vendas do dia" right={<input className="inp" type="date" value={dia} onChange={e => e.target.value && setDia(e.target.value)} style={{ width: 'auto' }} />}>
        <KpiGrid>
          <Kpi label="Faturamento" value={brl(r.faturamento)} tag="REAL" />
          <Kpi label="Pedidos" value={r.pedidos} sub={r.ticket != null ? `ticket ${brl(r.ticket)}` : 'informe o nº do pedido'} cor={COR.ouro} />
          <Kpi label="Venda adicional" value={r.pctAdicional != null ? fmtPct(r.pctAdicional * 100, 0) : '—'} sub="dos pedidos" cor={COR.azul} />
          <Kpi label="Cancelado/devolvido" value={brl(r.canceladoValor)} sub={`${r.canceladoQtd} lançamentos · não pontuam`} cor={COR.vermelho} />
          <Kpi label="Sem responsável" value={brl(r.semAtribuicaoValor)} sub="não entra em ranking" cor={COR.cinza} />
        </KpiGrid>
        <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 8 }}>As vendas entram por lançamento ou importação CSV. A importação automática do PDV Amore ainda não está ligada: quando houver exportação/API do PDV, ela grava nesta mesma tabela.</div>
      </Card>

      {lanca && <Card title="Lançar venda">
        <Row>
          <Field label="Colaborador (responsável)" w={220}><select className="sel" value={f.colab} onChange={e => setF({ ...f, colab: e.target.value })}><option value="">Sem responsável</option>{gente.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
          <Field label="Setor" w={150}><select className="sel" value={f.setor || (f.colab ? setorDoColab(f.colab) : '')} onChange={e => setF({ ...f, setor: e.target.value })}><option value="">—</option>{SETORES.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></Field>
          <Field label="Canal" w={130}><select className="sel" value={f.canal} onChange={e => setF({ ...f, canal: e.target.value })}>{CANAIS.map(c => <option key={c}>{c}</option>)}</select></Field>
          <Field label="Nº do pedido" w={120}><input className="inp" value={f.pedido} onChange={e => setF({ ...f, pedido: e.target.value })} /></Field>
        </Row>
        <Row>
          <Field label="Produto"><input className="inp" list="perf-prod" value={f.produto} onChange={e => escolherProduto(e.target.value)} /><datalist id="perf-prod">{p.produtos.map(x => <option key={x.id} value={x.nome} />)}</datalist></Field>
          <Field label="Categoria" w={150}><input className="inp" value={f.categoria} onChange={e => setF({ ...f, categoria: e.target.value })} /></Field>
          <Field label="Qtd" w={80}><NumInp value={f.qtd} onChange={v => setF({ ...f, qtd: v })} /></Field>
          <Field label="Valor total (R$)" w={130}><NumInp value={f.valor} onChange={v => setF({ ...f, valor: v })} /></Field>
          <Field label="Custo (R$)" w={110}><NumInp value={f.custo} onChange={v => setF({ ...f, custo: v })} /></Field>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', alignSelf: 'end', fontSize: 13, paddingBottom: 6 }}><input type="checkbox" checked={f.adicional} onChange={e => setF({ ...f, adicional: e.target.checked })} style={{ width: 'auto' }} /> Venda adicional</label>
          <div style={{ alignSelf: 'end' }}><button className="btn bp" onClick={lancar}>Lançar</button></div>
        </Row>
      </Card>}

      <Card title={`Lançamentos de ${dia.split('-').reverse().join('/')}`}>
        {!lista.length ? <Vazio>Nenhuma venda neste dia.</Vazio> : <Table min={820}><thead><tr><Th>Pedido</Th><Th>Produto</Th><Th>Responsável</Th><Th>Canal</Th><Th right>Qtd</Th><Th right>Valor</Th><Th>Situação</Th>{lanca && <Th />}</tr></thead><tbody>
          {lista.map(v => <tr key={v.id} style={{ borderTop: '1px solid var(--border)', opacity: v.status === 'valida' ? 1 : .55 }}>
            <Td>{v.pedido_ref || '—'}</Td><Td>{v.adicional ? '➕ ' : ''}{v.produto}<div style={{ fontSize: 10.5, color: 'var(--muted)' }}>{v.categoria}</div></Td>
            <Td>{v.colab_id ? j.colaboradores.find(c => c.id === v.colab_id)?.nome : <i style={{ color: COR.vermelho }}>sem responsável</i>}</Td><Td>{v.canal || '—'}</Td>
            <Td right>{v.qtd}</Td><Td right>{brl(v.valor)}</Td><Td>{v.status}</Td>
            {lanca && <Td right>{v.status === 'valida' ? <><button className="btn bo bsm" onClick={() => mudar(v.id, 'cancelada')}>Cancelar</button> <button className="btn bo bsm" onClick={() => mudar(v.id, 'devolvida')}>Devolvida</button></> : <button className="btn bo bsm" onClick={() => mudar(v.id, 'valida')}>Reativar</button>}
              {editor && <> <button className="btn bo bsm" onClick={() => confirm('Excluir este lançamento?') && acao(() => ok(sb.from('perf_vendas').delete().eq('id', v.id)), 'Excluído.')}>🗑️</button></>}</Td>}</tr>)}
        </tbody></Table>}
      </Card>

      {lanca && <Card title="Importar vendas (CSV colado)">
        <div style={{ fontSize: 12, marginBottom: 6 }}>Cole abaixo (separador ; , ou tab). Colunas: <code>data;colaborador;setor;canal;pedido;produto;categoria;qtd;valor;custo;adicional;status</code>. Só data e produto são obrigatórias.
          {' '}<button className="btn bo bsm" onClick={() => setTexto(MODELO)}>Usar modelo</button></div>
        <textarea className="inp" rows={6} value={texto} onChange={e => setTexto(e.target.value)} style={{ width: '100%', fontFamily: 'monospace', fontSize: 12 }} />
        {an && <div style={{ fontSize: 12, marginTop: 6 }}>
          <b>{an.ok.length}</b> linha(s) prontas.{an.avisos.slice(0, 6).map((a, i) => <div key={i} style={{ color: '#B45309' }}>⚠️ {a}</div>)}
          {an.ok.length > 0 && <button className="btn bp" style={{ marginTop: 8 }} onClick={importar}>Importar {an.ok.length} linhas em {unidade}</button>}
        </div>}
      </Card>}
    </div>
  )
}
