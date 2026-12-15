import { useState } from 'react'
import { addDias } from '../../lib/jornada'
import { brl } from '../../lib/beneficiamento'
import { EXPEDIENTE_PADRAO, SETORES, classePerf, performanceGeral, porProduto, previsaoMes, projecaoDia, resumirVendas } from '../../lib/performance'
import { Card, Field, HBars, Kpi, KpiGrid, Row, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { COR_ATING, NOME_META, diasDe, entre, fmtPct, horaDec, intervalo, jornadasDe, medirMeta, metaDoDia, pesosUnidade } from './dados'
import type { PCtx, Per } from './dados'

export default function DashboardTab({ j, p, unidades, unidade, hoje }: PCtx) {
  const [lojaF, setLojaF] = useState<string>('Todas')
  const [per, setPer] = useState<Per>('dia')
  const [ref, setRef] = useState(hoje)
  const [setorF, setSetorF] = useState('')
  const [colabF, setColabF] = useState('')
  const [escopoF, setEscopoF] = useState<'todas' | 'coletivas' | 'individuais'>('todas')
  const lojas = lojaF === 'Todas' ? unidades : [lojaF === unidade || unidades.includes(lojaF) ? lojaF : unidade]
  const { ini, fim } = intervalo(per, ref)
  const jor = jornadasDe(j)
  const gente = j.colaboradores.filter(c => lojas.includes(c.unidade) && c.ativo)
  const colabsDoSetor = (s: string) => j.colaboradores.filter(c => c.unidade && lojas.includes(c.unidade) && (j.setores.find(x => x.id === c.setor_id)?.nome || '').toLowerCase().includes(s === 'frente' ? 'frente' : s === 'balcao' ? 'balc' : 'coz')).map(c => c.id)

  const vendas = entre(p.vendas, ini, fim).filter(v => lojas.includes(v.unidade) && (!setorF || v.setor === setorF) && (!colabF || v.colab_id === colabF))
  const r = resumirVendas(vendas)

  // metas que valem no período e passam nos filtros
  const sobrepoe = (m: { inicio: string | null; fim: string | null; periodo: string }) => (!m.inicio || m.inicio <= fim) && (!m.fim || m.fim >= ini)
  const metas = p.metas.filter(m => lojas.includes(m.unidade) && sobrepoe(m)
    && (escopoF === 'todas' || (escopoF === 'coletivas' ? ['loja', 'setor'].includes(m.escopo) : ['colaborador', 'produto', 'categoria'].includes(m.escopo)))
    && (!setorF || m.escopo === 'loja' || m.setor === setorF) && (!colabF || m.escopo !== 'colaborador' || m.colab_id === colabF))
  const pesos: Record<string, number[]> = Object.fromEntries(lojas.map(u => [u, pesosUnidade(p.vendas, u)]))
  const medidas = metas.map(m => ({ m, med: medirMeta(m, p.vendas, p.indicadores, jor, ini, fim, colabsDoSetor, pesos[m.unidade]) }))
  const perf = performanceGeral(medidas.map(x => x.med.ating))

  // meta de faturamento do período (soma das lojas)
  const metaFat = lojas.reduce((s, u) => s + diasDe(ini, fim).reduce((t, d) => t + (metaDoDia(p.metas, u, d, 'loja', 'faturamento', () => true, pesos[u]) ?? 0), 0), 0)
  const atingFat = metaFat > 0 ? r.faturamento / metaFat : null
  const ehHoje = per === 'dia' && ref === hoje
  const ex = p.config.expediente || EXPEDIENTE_PADRAO
  const proj = ehHoje ? projecaoDia(r.faturamento, horaDec(), ex) : per === 'mes' && hoje >= ini && hoje <= fim
    ? previsaoMes(entre(p.vendas, ini, addDias(hoje, -1)).filter(v => lojas.includes(v.unidade) && v.status === 'valida').reduce((s, v) => s + v.valor, 0), diasDe(ini, addDias(hoje, -1)), diasDe(hoje, fim), pesos[lojas[0]]) : null
  const anterior = per === 'dia' ? resumirVendas(p.vendas.filter(v => lojas.includes(v.unidade) && v.data === addDias(ref, -7) && (!setorF || v.setor === setorF))) : null

  const porSetor = SETORES.map(s => {
    const ms = medidas.filter(x => x.m.escopo === 'setor' && x.m.setor === s.id)
    return { s, nota: performanceGeral(ms.map(x => x.med.ating)), n: ms.length }
  })
  const comparativo = lojas.map(u => {
    const vs = entre(p.vendas, ini, fim).filter(v => v.unidade === u)
    const rr = resumirVendas(vs)
    const mf = diasDe(ini, fim).reduce((t, d) => t + (metaDoDia(p.metas, u, d, 'loja', 'faturamento', () => true, pesos[u]) ?? 0), 0)
    const md = p.metas.filter(m => m.unidade === u && sobrepoe(m)).map(m => medirMeta(m, p.vendas, p.indicadores, jor, ini, fim, colabsDoSetor, pesos[u]).ating)
    return { u, rr, mf, nota: performanceGeral(md) }
  })
  const produtos = porProduto(vendas, p.produtos)
  const cls = classePerf(perf)

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card title="Filtros">
        <Row>
          <Field label="Loja" w={150}><select className="sel" value={lojaF} onChange={e => setLojaF(e.target.value)}><option>Todas</option>{unidades.map(u => <option key={u}>{u}</option>)}</select></Field>
          <Field label="Período" w={130}><select className="sel" value={per} onChange={e => setPer(e.target.value as Per)}><option value="dia">Diário</option><option value="semana">Semanal</option><option value="mes">Mensal</option></select></Field>
          <Field label="Data de referência" w={160}><input className="inp" type="date" value={ref} onChange={e => e.target.value && setRef(e.target.value)} /></Field>
          <Field label="Setor" w={150}><select className="sel" value={setorF} onChange={e => setSetorF(e.target.value)}><option value="">Todos</option>{SETORES.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></Field>
          <Field label="Colaborador" w={190}><select className="sel" value={colabF} onChange={e => setColabF(e.target.value)}><option value="">Todos</option>{gente.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
          <Field label="Metas" w={150}><select className="sel" value={escopoF} onChange={e => setEscopoF(e.target.value as any)}><option value="todas">Todas</option><option value="coletivas">Coletivas</option><option value="individuais">Individuais</option></select></Field>
        </Row>
        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>{ini === fim ? ini.split('-').reverse().join('/') : `${ini.split('-').reverse().join('/')} a ${fim.split('-').reverse().join('/')}`} · {lojas.join(', ')}</div>
      </Card>

      {!p.vendas.length && <Card><Vazio>Ainda não há vendas lançadas. Use a aba <b>🧾 Vendas</b> (lançamento ou importação CSV) para alimentar o dashboard. A integração automática com o PDV ainda não está ligada.</Vazio></Card>}

      <KpiGrid>
        <Kpi label="Faturamento" value={brl(r.faturamento)} sub={atingFat != null ? `${fmtPct(atingFat * 100)} da meta` : 'sem meta de faturamento'} tag="REAL" cor={COR_ATING(atingFat)} />
        <Kpi label="Meta do período" value={metaFat ? brl(metaFat) : '—'} sub={metaFat ? `${r.faturamento >= metaFat ? 'meta batida' : 'faltam ' + brl(metaFat - r.faturamento)}` : 'cadastre em Metas'} cor={COR.azul} />
        <Kpi label="Ticket médio" value={r.ticket != null ? brl(r.ticket) : '—'} sub={`${r.pedidos} pedidos`} cor={COR.ouro} />
        <Kpi label="Performance geral" value={perf != null ? perf + '%' : '—'} sub={cls.nome} cor={cls.cor} />
        <Kpi label="Margem" value={r.margemPct != null ? fmtPct(r.margemPct * 100) : '—'} sub={r.cmvPct != null ? `CMV ${fmtPct(r.cmvPct * 100)}` : 'sem custo lançado'} cor={COR.verde} />
        {proj != null && <Kpi label={per === 'mes' ? 'Previsão do mês' : 'Projeção do dia'} value={brl(proj)} sub={metaFat ? `${fmtPct(proj / metaFat * 100)} da meta` : undefined} tag="ESTIMADO" cor={COR.azul} />}
        {anterior && anterior.faturamento > 0 && <Kpi label="vs mesmo dia semana anterior" value={fmtPct((r.faturamento / anterior.faturamento - 1) * 100)} sub={brl(anterior.faturamento)} cor={r.faturamento >= anterior.faturamento ? COR.verde : COR.vermelho} />}
      </KpiGrid>

      {metaFat > 0 && <Card title="Acompanhamento da meta de faturamento">
        <div style={{ background: 'var(--bg)', borderRadius: 8, height: 18, overflow: 'hidden' }}><div style={{ width: `${Math.min(100, (atingFat || 0) * 100)}%`, height: '100%', background: COR_ATING(atingFat) }} /></div>
        <div style={{ fontSize: 12, marginTop: 4 }}>Realizado {brl(r.faturamento)} de {brl(metaFat)} ({fmtPct((atingFat || 0) * 100)})</div>
      </Card>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 12 }}>
        <Card title="Ranking de setores">
          {porSetor.every(x => x.nota == null) ? <Vazio>Cadastre metas por setor para ver o ranking.</Vazio>
            : <HBars items={[...porSetor].filter(x => x.nota != null).sort((a, b) => b.nota! - a.nota!).map(x => ({ l: x.s.nome, v: x.nota!, t: x.nota + '%', c: classePerf(x.nota).cor }))} max={120} />}
          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>Cada setor é avaliado só pelas metas do próprio setor: não se compara função diferente com a mesma régua.</div>
        </Card>
        <Card title="Metas do período">
          {!medidas.length ? <Vazio>Nenhuma meta no período/filtro.</Vazio> : <Table min={420}><thead><tr><Th>Meta</Th><Th right>Realizado</Th><Th right>Meta</Th><Th right>%</Th></tr></thead><tbody>
            {medidas.slice(0, 12).map(({ m, med }) => <tr key={m.id} style={{ borderTop: '1px solid var(--border)' }}>
              <Td>{NOME_META[m.tipo] || m.tipo}<div style={{ fontSize: 10.5, color: 'var(--muted)' }}>{m.escopo === 'colaborador' ? j.colaboradores.find(c => c.id === m.colab_id)?.nome : m.escopo === 'produto' ? m.produto : m.escopo === 'categoria' ? m.categoria : m.escopo === 'setor' ? SETORES.find(s => s.id === m.setor)?.nome : m.unidade}</div></Td>
              <Td right>{med.real == null ? '—' : med.un === 'R$' ? brl(med.real) : med.real.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</Td>
              <Td right>{med.un === 'R$' ? brl(med.meta) : med.meta.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</Td>
              <Td right bold cor={COR_ATING(med.ating)}>{med.ating == null ? '—' : fmtPct(med.ating * 100, 0)}</Td></tr>)}
          </tbody></Table>}
        </Card>
      </div>

      {lojas.length > 1 && <Card title="Comparativo entre lojas"><Table min={560}><thead><tr><Th>Loja</Th><Th right>Faturamento</Th><Th right>Meta</Th><Th right>% da meta</Th><Th right>Ticket</Th><Th right>Margem</Th><Th right>Performance</Th></tr></thead><tbody>
        {comparativo.map(c => <tr key={c.u} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{c.u}</Td><Td right>{brl(c.rr.faturamento)}</Td><Td right>{c.mf ? brl(c.mf) : '—'}</Td>
          <Td right bold cor={COR_ATING(c.mf ? c.rr.faturamento / c.mf : null)}>{c.mf ? fmtPct(c.rr.faturamento / c.mf * 100) : '—'}</Td><Td right>{c.rr.ticket != null ? brl(c.rr.ticket) : '—'}</Td>
          <Td right>{c.rr.margemPct != null ? fmtPct(c.rr.margemPct * 100) : '—'}</Td><Td right bold cor={classePerf(c.nota).cor}>{c.nota != null ? c.nota + '%' : '—'}</Td></tr>)}
      </tbody></Table></Card>}

      {produtos.length > 0 && <Card title="Produtos do período"><Table min={520}><thead><tr><Th>Produto</Th><Th right>Qtd</Th><Th right>Faturamento</Th><Th right>Margem</Th></tr></thead><tbody>
        {produtos.slice(0, 8).map(x => <tr key={x.produto} style={{ borderTop: '1px solid var(--border)' }}><Td>{x.estrategico ? '⭐ ' : ''}{x.produto}</Td><Td right>{x.qtd}</Td><Td right>{brl(x.valor)}</Td><Td right>{x.margemPct != null ? fmtPct(x.margemPct * 100) : '—'}</Td></tr>)}
      </tbody></Table></Card>}
    </div>
  )
}
