import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Download, Factory, Printer, RefreshCw } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import { useToast } from '../../hooks/useToast'
import { fetchAppConfig, saveAppConfig } from '../../lib/db'
import { carregarColaboradores, salvarColaboradores } from '../../lib/beneficiamentoColab'
import {
  lojasDe, alertas, brl, calcLinhas, capacidade, colabDe, comAudit, custosTodas, hojeISO, kgf, linhasFiltradas, nfmt, normalizar, pct, porLoja, projecao, resumo, seedState, simPadrao, simular, volumeMes,
} from '../../lib/beneficiamento'
import type { BenefState, Colaborador, Filtro, SimEntrada } from '../../lib/beneficiamento'
import { CadastrosTab, ProducaoTab } from './Cadastros'
import AnaliseDiariaTab from './AnaliseDiaria'
import type { Upd } from './Cadastros'
import { COR, Card, DecisaoBadge, GroupCols, HBars, Kpi, KpiGrid, Linha, Field, NumInp, Row, Stack100, Table, Tabs, Td, Th, Vazio } from './ui'

const CHAVE = 'benef_dados'
type Aba = 'dashboard' | 'diaria' | 'cadastros' | 'producao' | 'comparativo' | 'lojas' | 'produtividade' | 'simulador' | 'relatorios'
const ABAS: { id: Aba; l: string }[] = [
  { id: 'dashboard', l: '📊 Dashboard' }, { id: 'diaria', l: '📅 Análise diária' }, { id: 'cadastros', l: '🗂️ Cadastros' }, { id: 'producao', l: '🏭 Produção' }, { id: 'comparativo', l: '⚖️ Comprar × Beneficiar' },
  { id: 'lojas', l: '🏪 Por loja' }, { id: 'produtividade', l: '⏱️ Produtividade' }, { id: 'simulador', l: '🧪 Simulador & equilíbrio' }, { id: 'relatorios', l: '📑 Relatórios & Excel' },
]
const ddmm = (d: string) => (d ? d.split('-').reverse().join('/') : '—')
const isoDias = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }

export default function BeneficiamentoPage() {
  const { user, can, isOwner } = useAuth(); const { toast } = useToast(); const { theme } = useTheme()
  const [s, setS] = useState<BenefState>(() => seedState())
  const ref = useRef(s)
  const [carregado, setCarregado] = useState(false)
  const [salvando, setSalvando] = useState<'' | 'salvando' | 'ok' | 'erro'>('')
  const [aba, setAba] = useState<Aba>('dashboard')
  const [fil, setFil] = useState({ ini: '', fim: '', loja: '', colabId: '', protId: '' })
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const nomeUser = user?.name || user?.email || 'Usuário'
  const podeEditar = carregado && (isOwner || can("beneficiamento", "edit") || user?.role === "admin" || user?.role === "super_admin")
  const isAdmin = isOwner || user?.role === 'admin' || user?.role === 'super_admin'

  const colabs = useRef<Colaborador[] | null>(null) // null = sem acesso aos dados de colaborador (não sobrescrever)
  const carregar = useCallback(async () => {
    const [raw, cs] = await Promise.all([fetchAppConfig<any>(CHAVE), carregarColaboradores()])
    const n = normalizar(raw); if (!n.lojas && theme.stores?.length) n.lojas = [...theme.stores]
    colabs.current = cs
    n.colaboradores = cs ?? n.colaboradores.map(c => ({ ...c, salario: 0, encargos: 0, beneficios: 0, transporte: 0, outros: 0 }))
    ref.current = n; setS(n); setCarregado(true)
  }, [theme.stores])
  useEffect(() => { carregar() }, [carregar])

  const gravar = useCallback((n: BenefState) => {
    if (timer.current) clearTimeout(timer.current)
    setSalvando('salvando')
    timer.current = setTimeout(async () => {
      try {
        // dados de colaborador vão só para a tabela protegida; o app_config (público) não os recebe
        const { colaboradores, ...publico } = n
        await saveAppConfig(CHAVE, publico)
        if (colabs.current) { await salvarColaboradores(colaboradores, colabs.current); colabs.current = colaboradores }
        setSalvando('ok')
      } catch { setSalvando('erro'); toast('Não foi possível salvar no servidor.', 'error') }
    }, 500)
  }, [toast])
  const upd: Upd = useCallback((fn, acao, detalhe) => {
    let n = fn(ref.current)
    if (acao) n = comAudit(n, nomeUser, acao, detalhe || '')
    ref.current = n; setS(n); gravar(n)
  }, [gravar, nomeUser])

  const filtro: Filtro = useMemo(() => ({ ini: fil.ini || undefined, fim: fil.fim || undefined, loja: fil.loja || undefined, colabId: fil.colabId || undefined, protId: fil.protId || undefined }), [fil])
  const custos = useMemo(() => custosTodas(s), [s])
  const cap = useMemo(() => capacidade(s), [s])
  const proj = useMemo(() => projecao(s, custos), [s, custos])
  const res = useMemo(() => resumo(s, filtro), [s, filtro])
  const alts = useMemo(() => alertas(s), [s])
  const nErr = alts.filter(a => a.nivel === 'erro').length

  const exportarExcel = async () => {
    try {
      toast('Gerando planilha…', 'info')
      const [{ default: ExcelJS }, { buildWorkbook }] = await Promise.all([import('exceljs'), import('../../lib/beneficiamentoXlsx')])
      const wb = buildWorkbook(ExcelJS, ref.current)
      const buf = await wb.xlsx.writeBuffer()
      const url = URL.createObjectURL(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }))
      const a = document.createElement('a'); a.href = url; a.download = `Central-de-Beneficiamento-Amore-${hojeISO()}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 5000)
      upd(x => x, 'Exportação Excel', hojeISO()); toast('Planilha exportada.')
    } catch (e) { console.error(e); toast('Erro ao gerar o Excel.', 'error') }
  }

  const periodo = (v: string) => {
    if (v === 'tudo') setFil({ ...fil, ini: '', fim: '' })
    else if (v === '7') setFil({ ...fil, ini: isoDias(7), fim: hojeISO() })
    else if (v === '30') setFil({ ...fil, ini: isoDias(30), fim: hojeISO() })
    else if (v === 'mes') { const d = new Date(); setFil({ ...fil, ini: new Date(d.getFullYear(), d.getMonth(), 1).toLocaleDateString('sv-SE'), fim: hojeISO() }) }
  }

  const barraFiltro = (
    <div className="card" style={{ padding: '9px 12px', marginBottom: 12, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
      <Field label="Período rápido" w={120}><select className="sel" onChange={e => periodo(e.target.value)} defaultValue="tudo"><option value="tudo">Tudo</option><option value="7">7 dias</option><option value="30">30 dias</option><option value="mes">Mês atual</option></select></Field>
      <Field label="De" w={135}><input className="inp" type="date" value={fil.ini} onChange={e => setFil({ ...fil, ini: e.target.value })} /></Field>
      <Field label="Até" w={135}><input className="inp" type="date" value={fil.fim} onChange={e => setFil({ ...fil, fim: e.target.value })} /></Field>
      <Field label="Loja" w={130}><select className="sel" value={fil.loja} onChange={e => setFil({ ...fil, loja: e.target.value })}><option value="">Todas</option>{[...lojasDe(s), 'Compartilhado'].map(l => <option key={l}>{l}</option>)}</select></Field>
      <Field label="Proteína" w={170}><select className="sel" value={fil.protId} onChange={e => setFil({ ...fil, protId: e.target.value })}><option value="">Todas</option>{s.proteinas.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></Field>
      <Field label="Colaborador" w={170}><select className="sel" value={fil.colabId} onChange={e => setFil({ ...fil, colabId: e.target.value })}><option value="">Todos</option>{s.colaboradores.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
      <button className="btn bo" onClick={() => setFil({ ini: '', fim: '', loja: '', colabId: '', protId: '' })}>Limpar</button>
    </div>
  )

  return (
    <div>
      <div style={{ background: 'linear-gradient(135deg,#6B1212,#8a2a2a)', borderRadius: 12, padding: '16px 20px', marginBottom: 14, color: '#fff', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <Factory size={24} />
        <div style={{ flex: 1, minWidth: 220 }}>
          <h2 style={{ margin: 0, fontSize: 19, fontWeight: 800 }}>🥩 Central de Beneficiamento</h2>
          <div style={{ fontSize: 12.5, opacity: .88 }}>Comprar pronto × beneficiar internamente · custo real, rateio de mão de obra, perdas, produtividade e economia · base: Estudo de 30/11/2026</div>
        </div>
        <span style={{ fontSize: 11.5, opacity: .85 }}>{!carregado ? 'carregando…' : salvando === 'salvando' ? '💾 salvando…' : salvando === 'ok' ? '✔ salvo' : salvando === 'erro' ? '⚠ erro ao salvar' : ''}</span>
        <button className="btn" onClick={exportarExcel} style={{ background: '#fff', color: 'var(--bordo)', padding: '8px 13px' }}><Download size={15} /> Exportar Excel</button>
        <button className="btn bo" onClick={carregar} style={{ borderColor: 'rgba(255,255,255,.4)', color: '#fff', padding: '8px 11px' }}><RefreshCw size={15} /></button>
      </div>

      {nErr > 0 && <div style={{ background: '#FEE2E2', color: '#991B1B', borderRadius: 10, padding: '8px 12px', fontSize: 12.5, marginBottom: 10 }}>🔴 {nErr} alerta(s) crítico(s) — veja em <b>Relatórios → Alertas e validações</b>.</div>}
      <Tabs tabs={ABAS} value={aba} onChange={setAba} />
      {(aba === 'dashboard' || aba === 'producao' || aba === 'produtividade' || aba === 'relatorios') && barraFiltro}

      {aba === 'dashboard' && <Dashboard s={s} custos={custos} cap={cap} proj={proj} res={res} filtro={filtro} />}
      {aba === 'diaria' && <AnaliseDiariaTab s={s} />}
      {aba === 'cadastros' && <CadastrosTab s={s} upd={upd} podeEditar={podeEditar} />}
      {aba === 'producao' && <ProducaoTab s={s} upd={upd} podeEditar={podeEditar} isAdmin={isAdmin} usuario={nomeUser} fil={fil} />}
      {aba === 'comparativo' && <Comparativo s={s} custos={custos} proj={proj} />}
      {aba === 'lojas' && <Lojas s={s} custos={custos} />}
      {aba === 'produtividade' && <Produtividade s={s} cap={cap} filtro={filtro} />}
      {aba === 'simulador' && <Simulador s={s} proj={proj} />}
      {aba === 'relatorios' && <Relatorios s={s} custos={custos} cap={cap} proj={proj} filtro={filtro} alts={alts} onExcel={exportarExcel} />}
    </div>
  )
}

type Custos = ReturnType<typeof custosTodas>
type Cap = ReturnType<typeof capacidade>
type Proj = ReturnType<typeof projecao>

// ═══════════════════════════ DASHBOARD ═══════════════════════════
function Dashboard({ s, custos, cap, proj, res, filtro }: { s: BenefState; custos: Custos; cap: Cap; proj: Proj; res: ReturnType<typeof resumo>; filtro: Filtro }) {
  const temReal = res.kgLiquido > 0
  const sim = useMemo(() => simular(s, simPadrao(s)), [s])
  const lojas = useMemo(() => porLoja(s, custos), [s, custos])
  const dias = useMemo(() => { const m = new Map<string, number>(); linhasFiltradas(s, filtro).forEach(c => m.set(c.jornada.data, (m.get(c.jornada.data) || 0) + c.linha.kgLiquido)); return Array.from(m.entries()).sort((a, b) => a[0].localeCompare(b[0])).slice(-14) }, [s, filtro])
  const cot = custos.filter(c => c.decisao !== 'SEM_COTACAO')
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <Card title={`Produção real no período ${temReal ? '' : '— nenhum lançamento ainda'}`}>
        <KpiGrid>
          <Kpi tag="REAL" label="Kg beneficiados" value={kgf(res.kgLiquido)} sub={`${res.nLinhas} linha(s) de produção`} />
          <Kpi tag="REAL" label="Kg de matéria-prima" value={kgf(res.kgBruto)} sub="peso bruto utilizado" />
          <Kpi tag="REAL" label="Perda total" value={kgf(res.perdaKg)} sub={`${pct(res.perdaPct)} · ${brl(res.perdaRs)} em MP`} cor={res.perdaPct > 20 ? COR.vermelho : COR.bordo} />
          <Kpi tag="REAL" label="Rendimento médio" value={pct(res.rendMedio)} sub="líquido ÷ bruto" cor={COR.verde} />
          <Kpi tag="REAL" label="Custo total da produção" value={brl(res.custoTotal)} sub={`MP ${brl(res.mpTotal)} · MO ${brl(res.moTotal)} · emb. ${brl(res.embTotal)}`} />
          <Kpi tag="REAL" label="Custo por kg final" value={brl(res.custoKgMedio)} sub={`MO/kg ${brl(res.moKg)}`} />
          <Kpi tag="REAL" label="Produtividade" value={`${nfmt(res.kgDia)} kg/dia`} sub={`${nfmt(res.kgHora)} kg/hora · meta ${s.params.metaKgDia}`} cor={res.kgDia >= s.params.metaKgDia ? COR.verde : COR.ouro} />
          <Kpi tag="REAL" label="Economia no período" value={brl(res.ecoLiquidaPeriodo)} sub={`${pct(res.ecoPct)} vs. comprar pronto (itens cotados)`} cor={res.ecoLiquidaPeriodo >= 0 ? COR.verde : COR.vermelho} />
        </KpiGrid>
      </Card>
      <Card title="Projeção mensal pela demanda cadastrada (estimado)">
        <KpiGrid>
          <Kpi tag="ESTIMADO" label="Economia / mês" value={brl(proj.ecoMes)} sub={`${pct(proj.pct)} sobre ${brl(proj.compraMes)} comprando`} cor={proj.ecoMes >= 0 ? COR.verde : COR.vermelho} />
          <Kpi tag="ESTIMADO" label="Economia / ano" value={brl(proj.ecoAno)} sub="12 × mensal (demanda plena)" cor={COR.verde} />
          <Kpi tag="SIMULADO" label="Economia c/ capacidade atual" value={brl(sim.eco)} sub={`${nfmt(sim.kgMes, 0)} kg/mês beneficiados · ${pct(sim.pct)}`} cor={sim.eco >= 0 ? COR.verde : COR.vermelho} />
          <Kpi tag="ESTIMADO" label="Custo MO por kg" value={brl(cap.moKgEstimado)} sub={`${brl(cap.moMes)} ÷ ${nfmt(cap.kgProdMes, 0)} kg/mês`} />
          <Kpi tag="ESTIMADO" label="Ponto de equilíbrio" value={`${nfmt(proj.peKgMes, 0)} kg/mês`} sub={`${nfmt(proj.peKgDia)} kg/dia · volume atual ${nfmt(cap.demandaCotadaMes, 0)}`} cor={cap.demandaCotadaMes >= proj.peKgMes ? COR.verde : COR.vermelho} />
          <Kpi tag="ESTIMADO" label="Capacidade × demanda" value={`${nfmt(cap.capMes, 0)} / ${nfmt(cap.demandaCotadaMes, 0)} kg`} sub={cap.deficitMes > 0 ? `déficit ${nfmt(cap.deficitMes, 0)} kg/mês · precisa ${cap.colabNecessarios} colab.` : 'capacidade suficiente'} cor={cap.deficitMes > 0 ? COR.vermelho : COR.verde} />
        </KpiGrid>
      </Card>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(330px,1fr))', gap: 14 }}>
        <Card title="Custo do quilo de cada produto (R$/kg)" pad={0} style={{ gridColumn: '1 / -1' }}>
          <Table min={900}>
            <thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Produto</Th><Th>Fornecedor</Th><Th right>Matéria-prima bruta/kg</Th><Th right>MP ajustada ao rendimento</Th><Th right>Mão de obra/kg</Th><Th right>Embal. + extras/kg</Th><Th right>CUSTO DO KG FINAL</Th><Th right>Comprado pronto/kg</Th><Th right>Custo/unid.</Th></tr></thead>
            <tbody>{custos.map(c => (
              <tr key={c.prot.id} style={{ borderTop: '1px solid var(--border)' }}>
                <Td bold>{c.prot.nome}</Td><Td>{c.fornMP || '—'}</Td>
                <Td right>{c.mpPreco > 0 ? brl(c.mpPreco) : <span style={{ color: '#B45309' }}>informar</span>}</Td>
                <Td right>{c.mpPreco > 0 ? brl(c.mpAjKg) : '—'}</Td><Td right>{brl(c.moKg)}</Td><Td right>{brl(c.embKg + c.extrasKg)}</Td>
                <Td right bold>{c.mpPreco > 0 ? brl(c.custoKg) : '—'}</Td><Td right>{c.comprado > 0 ? brl(c.comprado) : '—'}</Td><Td right>{c.custoUn > 0 && c.mpPreco > 0 ? brl(c.custoUn) : '—'}</Td>
              </tr>))}</tbody>
          </Table>
        </Card>
        <Card title="Comprar × beneficiar — custo por kg"><GroupCols cats={cot.map(c => c.prot.nome)} series={[{ nome: 'Comprado pronto', cor: COR.ouro, valores: cot.map(c => c.comprado) }, { nome: 'Beneficiado internamente', cor: COR.bordo, valores: cot.map(c => c.custoKg) }]} fmt={v => v.toFixed(2)} /></Card>
        <Card title="Economia por loja / mês"><HBars items={lojas.map(l => ({ l: l.loja, v: l.eco, t: brl(l.eco), c: COR.azul }))} /></Card>
        <Card title="Decisão por proteína">
          <div style={{ display: 'grid', gap: 6 }}>{custos.map(c => <div key={c.prot.id} style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12.5 }}><span style={{ flex: 1 }}>{c.prot.nome}</span>{c.decisao !== 'SEM_COTACAO' && <b>{pct(c.pctRed)}</b>}<DecisaoBadge d={c.decisao} /></div>)}</div>
        </Card>
        <Card title="Produtividade real × meta (kg/dia)">
          {dias.length === 0 ? <Vazio>Registre jornadas para acompanhar.</Vazio> : <GroupCols cats={dias.map(d => ddmm(d[0]).slice(0, 5))} series={[{ nome: 'Real', cor: COR.bordo, valores: dias.map(d => d[1]) }, { nome: 'Meta', cor: '#cbd5e1', valores: dias.map(() => s.params.metaKgDia) }]} fmt={v => v.toFixed(0)} />}
        </Card>
      </div>
    </div>
  )
}

// ═══════════════════════════ COMPARATIVO ═══════════════════════════
function Comparativo({ s, custos, proj }: { s: BenefState; custos: Custos; proj: Proj }) {
  const tot = custos.filter(c => c.decisao !== 'SEM_COTACAO')
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <Card title="Comparativo por proteína — custo real de beneficiar × preço de comprar pronto" pad={0}>
        <Table min={1650}>
          <thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Produto</Th><Th>Forn. matéria-prima</Th><Th right>MP bruta/kg</Th><Th right>MP ajustada</Th><Th right>Mão de obra</Th><Th right>Embal.</Th><Th right>Outros</Th><Th right>Custo interno/kg</Th><Th>Forn. pronto</Th><Th right>Comprado/kg</Th><Th right>Custo da unidade (interno)</Th><Th right>Preço da unidade (comprada)</Th><Th right>Economia/unidade</Th><Th right>Economia/kg</Th><Th right>% redução</Th><Th>Decisão</Th><Th right>Perda máx.</Th><Th>Origem</Th></tr></thead>
          <tbody>{custos.map(c => { const sc = c.decisao === 'SEM_COTACAO'
            return <tr key={c.prot.id} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{c.prot.nome}</Td><Td>{c.fornMP || '—'}</Td><Td right>{c.mpPreco > 0 ? brl(c.mpPreco) : <span style={{ color: '#B45309' }}>informar</span>}</Td><Td right>{brl(c.mpAjKg)}</Td><Td right>{brl(c.moKg)}</Td><Td right>{brl(c.embKg)}</Td><Td right>{brl(c.extrasKg)}</Td><Td right bold>{brl(c.custoKg)}</Td>
              <Td>{c.fornPronto || '—'}</Td><Td right>{c.comprado > 0 ? brl(c.comprado) : <span style={{ color: '#B45309' }}>informar</span>}</Td><Td right bold>{c.custoUn ? brl(c.custoUn) : '—'}</Td><Td right>{c.custoUnComprado ? brl(c.custoUnComprado) : '—'}</Td><Td right bold cor={sc || !c.custoUn ? undefined : c.ecoUn >= 0 ? '#166534' : '#B91C1C'}>{sc || !c.custoUn ? '—' : brl(c.ecoUn)}</Td><Td right bold cor={sc ? undefined : c.ecoKg >= 0 ? '#166534' : '#B91C1C'}>{sc ? '—' : brl(c.ecoKg)}</Td><Td right bold cor={sc ? undefined : c.pctRed >= 0 ? '#166534' : '#B91C1C'}>{sc ? '—' : pct(c.pctRed)}</Td><Td><DecisaoBadge d={c.decisao} /></Td>
              <Td right>{sc ? '—' : pct(c.pmaxPerda)}</Td><Td style={{ fontSize: 11 }}>{c.origem === 'real' ? 'REAL' : 'ESTIMADO'} · rend. {pct(c.rendUsado, 0)}</Td></tr> })}</tbody>
        </Table>
        <div style={{ padding: '8px 14px', fontSize: 11.5, color: 'var(--muted)' }}>Custo interno = MP ÷ rendimento + mão de obra rateada + embalagem + energia/higienização/insumos. “Perda máx.” = perda a partir da qual deixa de compensar. O sistema <b>não presume</b> que beneficiar é mais barato.</div>
      </Card>
      <Card title="Projeção (demanda cadastrada × economia/kg dos itens cotados)">
        <KpiGrid>
          <Kpi label="Comprando pronto / mês" value={brl(proj.compraMes)} /><Kpi label="Beneficiando / mês" value={brl(proj.internoMes)} />
          <Kpi label="Economia semanal" value={brl(proj.ecoMes / (s.params.semanas || 1))} cor={proj.ecoMes >= 0 ? COR.verde : COR.vermelho} /><Kpi label="Economia mensal" value={brl(proj.ecoMes)} sub={pct(proj.pct)} cor={proj.ecoMes >= 0 ? COR.verde : COR.vermelho} /><Kpi label="Economia anual" value={brl(proj.ecoAno)} cor={COR.verde} />
        </KpiGrid>
        <div style={{ marginTop: 10, fontSize: 11.5, color: 'var(--muted)' }}>Projeção em demanda plena. Se a capacidade for menor que a demanda, veja a economia com limite de capacidade em <b>Simulador</b>.</div>
      </Card>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(330px,1fr))', gap: 14 }}>
        <Card title="Composição do custo interno (R$/kg)"><Stack100 partes={[{ nome: 'Matéria-prima', cor: COR.bordo }, { nome: 'Mão de obra', cor: COR.ouro }, { nome: 'Embalagem', cor: COR.azul }, { nome: 'Outros', cor: COR.verde }]} items={tot.map(c => ({ l: c.prot.nome, v: [c.mpAjKg, c.moKg, c.embKg, c.extrasKg] }))} /></Card>
        <Card title="Economia por mês, por proteína"><HBars items={tot.map(c => ({ l: c.prot.nome, v: c.ecoMes, t: brl(c.ecoMes), c: COR.verde })).sort((a, b) => b.v - a.v)} /></Card>
      </div>
      <FornecedoresComp s={s} />
    </div>
  )
}
function FornecedoresComp({ s }: { s: BenefState }) {
  const grupos = s.materias.map(m => ({ m, cs: s.cotacoes.filter(c => c.mpId === m.id).map(c => ({ ...c, aj: c.rendimento > 0 ? c.preco / (c.rendimento / 100) : 0 })).sort((a, b) => a.aj - b.aj) })).filter(g => g.cs.length > 0)
  return (
    <Card title="Fornecedores — menor preço bruto nem sempre é o melhor custo final" pad={0}>
      {grupos.length === 0 ? <Vazio>Cadastre cotações em Cadastros → Matéria-prima & cotações para comparar fornecedores pelo custo ajustado ao rendimento.</Vazio> :
        <Table min={640}><thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Matéria-prima</Th><Th>Fornecedor</Th><Th right>Preço bruto</Th><Th right>Rendimento</Th><Th right>Custo ajustado</Th><Th right>vs. atual</Th><Th>Prazo</Th></tr></thead>
          <tbody>{grupos.flatMap(g => g.cs.map((c, i) => { const dif = g.m.preco > 0 ? c.aj - (g.m.preco / 0.85) : 0
            return <tr key={c.id} style={{ borderTop: '1px solid var(--border)', background: i === 0 ? '#F0FDF4' : undefined }}><Td bold>{i === 0 ? g.m.nome : ''}</Td><Td>{c.fornecedor}</Td><Td right>{brl(c.preco)}</Td><Td right>{pct(c.rendimento, 0)}</Td><Td right bold>{brl(c.aj)} {i === 0 && '✔'}</Td><Td right>{dif ? brl(dif) : '—'}</Td><Td>{c.prazo || '—'}</Td></tr> }))}</tbody></Table>}
    </Card>
  )
}

// ═══════════════════════════ LOJAS ═══════════════════════════
function Lojas({ s, custos }: { s: BenefState; custos: Custos }) {
  const [base, setBase] = useState<'demanda' | 'produzido'>('demanda')
  const lojas = useMemo(() => porLoja(s, custos), [s, custos])
  const real = useMemo(() => {
    const L = calcLinhas(s)
    return lojasDe(s).map(l => { const rs = L.filter(c => c.linha.loja === l); const kg = rs.reduce((a, c) => a + c.linha.kgLiquido, 0); const custo = rs.reduce((a, c) => a + c.total, 0); const mo = rs.reduce((a, c) => a + c.mo, 0); const emb = rs.reduce((a, c) => a + c.emb, 0)
      const comp = rs.reduce((a, c) => a + (c.prot && c.prot.precoComprado > 0 ? c.prot.precoComprado * c.linha.kgLiquido : 0), 0); const custoCot = rs.reduce((a, c) => a + (c.prot && c.prot.precoComprado > 0 ? c.total : 0), 0)
      return { loja: l, kg, custo, mo, emb, comp, eco: comp - custoCot, pct: comp > 0 ? (comp - custoCot) / comp * 100 : 0 } })
  }, [s])
  const ranking = lojasDe(s).map(l => ({ l, v: s.proteinas.reduce((a, p) => a + volumeMes(p, s, l), 0) })).sort((a, b) => b.v - a.v)
  const totKg = ranking.reduce((a, r) => a + r.v, 0) || 1
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: 12.5 }}>Base do rateio:
        <button className="btn" onClick={() => setBase('demanda')} style={{ background: base === 'demanda' ? 'var(--bordo)' : 'var(--card)', color: base === 'demanda' ? '#fff' : 'var(--text)', border: '1px solid var(--border)' }}>Quantidade solicitada (demanda mensal)</button>
        <button className="btn" onClick={() => setBase('produzido')} style={{ background: base === 'produzido' ? 'var(--bordo)' : 'var(--card)', color: base === 'produzido' ? '#fff' : 'var(--text)', border: '1px solid var(--border)' }}>Efetivamente produzido (loja destino)</button></div>
      <Card title={base === 'demanda' ? 'Rateio por loja — demanda mensal × custo/kg de cada proteína' : 'Rateio por loja — produção real lançada (loja destino)'} pad={0}>
        {base === 'demanda' ? <Table min={900}><thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Loja</Th><Th right>Kg/mês</Th><Th right>% volume</Th><Th right>Mão de obra</Th><Th right>Embalagem</Th><Th right>Custo beneficiando</Th><Th right>Custo comprando</Th><Th right>Economia</Th><Th right>% redução</Th><Th right>Custo médio/kg</Th></tr></thead>
          <tbody>{lojas.map(l => <tr key={l.loja} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{l.loja}</Td><Td right>{nfmt(l.kgMes, 0)}</Td><Td right>{pct(l.kgMes / (lojas.reduce((a, x) => a + x.kgMes, 0) || 1) * 100)}</Td><Td right>{brl(l.mo)}</Td><Td right>{brl(l.emb)}</Td><Td right>{brl(l.custo)}</Td><Td right>{brl(l.compra)}</Td><Td right bold cor={l.eco >= 0 ? '#166534' : '#B91C1C'}>{brl(l.eco)}</Td><Td right bold>{pct(l.pct)}</Td><Td right>{brl(l.custoKg)}</Td></tr>)}
            <tr style={{ borderTop: '2px solid var(--border)', fontWeight: 800 }}><Td>TOTAL</Td><Td right>{nfmt(lojas.reduce((a, l) => a + l.kgMes, 0), 0)}</Td><Td right /><Td right>{brl(lojas.reduce((a, l) => a + l.mo, 0))}</Td><Td right>{brl(lojas.reduce((a, l) => a + l.emb, 0))}</Td><Td right>{brl(lojas.reduce((a, l) => a + l.custo, 0))}</Td><Td right>{brl(lojas.reduce((a, l) => a + l.compra, 0))}</Td><Td right>{brl(lojas.reduce((a, l) => a + l.eco, 0))}</Td><Td right /><Td right /></tr></tbody></Table>
          : <Table min={760}><thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Loja</Th><Th right>Kg produzidos</Th><Th right>Mão de obra</Th><Th right>Embalagem</Th><Th right>Custo total</Th><Th right>Equivalente comprado</Th><Th right>Economia</Th><Th right>% redução</Th></tr></thead>
            <tbody>{real.map(l => <tr key={l.loja} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{l.loja}</Td><Td right>{nfmt(l.kg)}</Td><Td right>{brl(l.mo)}</Td><Td right>{brl(l.emb)}</Td><Td right>{brl(l.custo)}</Td><Td right>{brl(l.comp)}</Td><Td right bold cor={l.eco >= 0 ? '#166534' : '#B91C1C'}>{brl(l.eco)}</Td><Td right>{pct(l.pct)}</Td></tr>)}</tbody></Table>}
      </Card>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(330px,1fr))', gap: 14 }}>
        <Card title="Ranking de lojas por consumo (kg/mês)"><HBars items={ranking.map(r => ({ l: r.l, v: r.v, t: `${nfmt(r.v, 0)} kg · ${pct(r.v / totKg * 100, 0)}`, c: COR.azul }))} /></Card>
        <Card title="Economia por loja / mês"><HBars items={lojas.map(l => ({ l: l.loja, v: l.eco, t: brl(l.eco), c: COR.verde }))} /></Card>
      </div>
      <Card title="Consumo por loja × proteína (kg/mês)" pad={0}>
        <Table min={560}><thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Produto</Th>{lojasDe(s).map(l => <Th key={l} right>{l}</Th>)}<Th right>Total</Th></tr></thead>
          <tbody>{s.proteinas.filter(p => p.ativo).map(p => <tr key={p.id} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{p.nome}</Td>{lojasDe(s).map(l => <Td key={l} right>{nfmt(volumeMes(p, s, l), 0)}</Td>)}<Td right bold>{nfmt(volumeMes(p, s), 0)}</Td></tr>)}</tbody></Table>
      </Card>
    </div>
  )
}

// ═══════════════════════════ PRODUTIVIDADE ═══════════════════════════
function Produtividade({ s, cap, filtro }: { s: BenefState; cap: Cap; filtro: Filtro }) {
  const rows = useMemo(() => linhasFiltradas(s, filtro), [s, filtro])
  const dias = useMemo(() => {
    const m = new Map<string, { data: string; colabId: string; kg: number; bruto: number; min: number }>()
    rows.forEach(c => { const k = c.jornada.data + '|' + c.jornada.colabId; const o = m.get(k) || { data: c.jornada.data, colabId: c.jornada.colabId, kg: 0, bruto: 0, min: 0 }; o.kg += c.linha.kgLiquido; o.bruto += c.linha.kgBruto; o.min += c.linha.minutos; m.set(k, o) })
    return Array.from(m.values()).sort((a, b) => (a.data < b.data ? 1 : -1))
  }, [rows])
  const porProd = useMemo(() => { const m = new Map<string, { nome: string; kg: number; min: number; lotes: Set<string> }>(); rows.forEach(c => { const k = c.linha.proteinaId; const o = m.get(k) || { nome: c.prot?.nome || '—', kg: 0, min: 0, lotes: new Set() }; o.kg += c.linha.kgLiquido; o.min += c.linha.minutos; o.lotes.add(c.linha.lote); m.set(k, o) }); return Array.from(m.values()) }, [rows])
  const meta = s.params.metaKgDia
  const sem = (kg: number) => (kg >= meta ? ['🟢', '#166534', 'meta atingida'] : kg >= meta * 0.85 ? ['🟡', '#B45309', 'dentro da tolerância'] : ['🔴', '#B91C1C', 'abaixo da meta'])
  const mediaDia = dias.length ? dias.reduce((a, d) => a + d.kg, 0) / dias.length : 0
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <KpiGrid>
        <Kpi tag="REAL" label="Média real (kg/dia)" value={nfmt(mediaDia)} sub={`meta ${meta} kg/dia por colaborador`} cor={mediaDia >= meta ? COR.verde : COR.ouro} />
        <Kpi tag="ESTIMADO" label="Capacidade" value={`${nfmt(cap.capDia, 0)} kg/dia`} sub={`${nfmt(cap.capSem, 0)} kg/sem · ${nfmt(cap.capMes, 0)} kg/mês`} />
        <Kpi tag="ESTIMADO" label="Demanda cotada" value={`${nfmt(cap.demandaCotadaMes, 0)} kg/mês`} sub={`${nfmt(cap.demandaCotadaMes / (s.params.diasMes || 1))} kg/dia necessários`} />
        <Kpi tag="ESTIMADO" label={cap.deficitMes > 0 ? 'Déficit' : 'Capacidade ociosa'} value={`${nfmt(cap.deficitMes > 0 ? cap.deficitMes : Math.max(0, cap.capMes - cap.demandaCotadaMes), 0)} kg/mês`} cor={cap.deficitMes > 0 ? COR.vermelho : COR.verde} sub={cap.deficitMes > 0 ? `≈ ${nfmt(cap.deficitMes / (s.params.metaKgDia / s.params.jornadaHoras || 1), 0)} h extras/mês` : ''} />
        <Kpi tag="ESTIMADO" label="Colaboradores necessários" value={cap.colabNecessarios} sub={`hoje: ${s.colaboradores.filter(c => c.ativo).length} ativo(s)`} cor={cap.colabNecessarios > s.colaboradores.filter(c => c.ativo).length ? COR.vermelho : COR.verde} />
      </KpiGrid>
      <Card title="Produtividade por dia e colaborador — semáforo" pad={0}>
        {dias.length === 0 ? <Vazio>Sem produção no período.</Vazio> :
          <Table min={720}><thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Data</Th><Th>Colaborador</Th><Th right>Kg bruto</Th><Th right>Kg líquido</Th><Th right>Horas</Th><Th right>Kg/hora</Th><Th right>% da meta</Th><Th>Semáforo</Th></tr></thead>
            <tbody>{dias.map((d, i) => { const [ic, cor, txt] = sem(d.kg); return <tr key={i} style={{ borderTop: '1px solid var(--border)' }}><Td>{ddmm(d.data)}</Td><Td>{colabDe(s, d.colabId)?.nome || '—'}</Td><Td right>{nfmt(d.bruto)}</Td><Td right bold>{nfmt(d.kg)}</Td><Td right>{nfmt(d.min / 60)}</Td><Td right>{d.min > 0 ? nfmt(d.kg / (d.min / 60)) : '—'}</Td><Td right>{pct(d.kg / meta * 100, 0)}</Td><Td cor={cor}>{ic} {txt}</Td></tr> })}</tbody></Table>}
      </Card>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(330px,1fr))', gap: 14 }}>
        <Card title="Kg por produto e tempo médio"><Table min={380}><thead><tr><Th>Produto</Th><Th right>Kg</Th><Th right>Lotes</Th><Th right>Min/kg</Th></tr></thead><tbody>{porProd.map(p => <tr key={p.nome} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{p.nome}</Td><Td right>{nfmt(p.kg)}</Td><Td right>{p.lotes.size}</Td><Td right>{p.kg > 0 && p.min > 0 ? nfmt(p.min / p.kg) : '—'}</Td></tr>)}</tbody></Table>{porProd.length === 0 && <Vazio>Sem dados.</Vazio>}</Card>
        <Card title="Capacidade × demanda (kg/mês)"><GroupCols cats={['Capacidade', 'Demanda cotada', 'Demanda total']} series={[{ nome: 'kg/mês', cor: COR.azul, valores: [cap.capMes, cap.demandaCotadaMes, cap.demandaMes] }]} fmt={v => v.toFixed(0)} /></Card>
      </div>
    </div>
  )
}

// ═══════════════════════════ SIMULADOR ═══════════════════════════
function Simulador({ s, proj }: { s: BenefState; proj: Proj }) {
  const [e, setE] = useState<SimEntrada>(() => simPadrao(s))
  const base = useMemo(() => simPadrao(s), [s])
  const cen = useMemo(() => {
    const L = calcLinhas(s); const dias = new Set(L.map(c => c.jornada.data + c.jornada.colabId)).size
    const real = dias ? L.reduce((a, c) => a + c.linha.kgLiquido, 0) / dias : e.kgDia
    const nec = e.diasMes > 0 && e.nColab > 0 ? (s.proteinas.filter(p => p.ativo && p.precoComprado > 0).reduce((a, p) => a + volumeMes(p, s), 0)) / e.diasMes / e.nColab : e.kgDia
    return [25, 30, 35, 40, 45, 50].map(k => ({ nome: `${k} kg/dia`, k })).concat([{ nome: dias ? `Real registrada (${nfmt(real)} kg/dia)` : 'Real registrada (sem produção — usa a base)', k: real }, { nome: `Necessária p/ demanda (${nfmt(nec)} kg/dia)`, k: nec }])
  }, [s, e.diasMes, e.nColab, e.kgDia])
  const saidas = cen.map(c => ({ c, o: simular(s, e, c.k) }))
  const atual = simular(s, e)
  const mudou = JSON.stringify(e) !== JSON.stringify(base)
  const eq = [1, 2, 3, 4].map(n => { const o = simular(s, { ...e, nColab: n }); return { n, o, pe: o.pe } })
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <Card title="Variáveis do cenário (valores SIMULADOS — não alteram o cadastro)" right={mudou && <button className="btn bo" onClick={() => setE(base)}>Restaurar base</button>}>
        <Row>
          <Field label="Δ preço da matéria-prima (%)"><NumInp value={e.dMP} onChange={v => setE({ ...e, dMP: v })} /></Field>
          <Field label="Δ preço do beneficiado comprado (%)"><NumInp value={e.dComprado} onChange={v => setE({ ...e, dComprado: v })} /></Field>
          <Field label="Δ rendimento (p.p.)"><NumInp value={e.dRend} onChange={v => setE({ ...e, dRend: v })} /></Field>
          <Field label="Δ embalagem/energia/insumos (%)"><NumInp value={e.dExtras} onChange={v => setE({ ...e, dExtras: v })} /></Field>
        </Row>
        <Row>
          <Field label="Custo mensal por colaborador (R$)"><NumInp value={e.custoColab} onChange={v => setE({ ...e, custoColab: v })} /></Field>
          <Field label="Nº de colaboradores"><NumInp value={e.nColab} onChange={v => setE({ ...e, nColab: Math.max(1, v) })} /></Field>
          <Field label="Dias de produção/mês"><NumInp value={e.diasMes} onChange={v => setE({ ...e, diasMes: v })} /></Field>
          <Field label="Produtividade base (kg/dia/colab.)"><NumInp value={e.kgDia} onChange={v => setE({ ...e, kgDia: v })} /></Field>
        </Row>
        <KpiGrid>
          <Kpi tag="SIMULADO" label="Economia/mês" value={brl(atual.eco)} sub={pct(atual.pct)} cor={atual.eco >= 0 ? COR.verde : COR.vermelho} />
          <Kpi tag="SIMULADO" label="Economia/ano" value={brl(atual.eco * 12)} cor={atual.eco >= 0 ? COR.verde : COR.vermelho} />
          <Kpi tag="SIMULADO" label="Custo interno/kg" value={brl(atual.internoKg)} sub={`MO ${brl(atual.moKg)}/kg`} />
          <Kpi tag="SIMULADO" label="Ponto de equilíbrio" value={`${nfmt(atual.pe, 0)} kg/mês`} sub={`vs. ${nfmt(atual.kgMes, 0)} kg beneficiados`} cor={atual.kgMes >= atual.pe ? COR.verde : COR.vermelho} />
        </KpiGrid>
      </Card>
      <Card title="Cenários de produtividade" pad={0}>
        <Table min={1100}><thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Cenário</Th><Th right>Kg/dia</Th><Th right>Kg/sem</Th><Th right>Kg/mês</Th><Th right>MO/kg</Th><Th right>Interno/kg</Th><Th right>Interno/un.</Th><Th right>Total comprar</Th><Th right>Total beneficiar</Th><Th right>Economia</Th><Th right>% red.</Th><Th right>Colab.</Th><Th right>Déficit</Th><Th right>Excedente</Th></tr></thead>
          <tbody>{saidas.map(({ c, o }) => <tr key={c.nome} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{c.nome}</Td><Td right>{nfmt(o.kgDia)}</Td><Td right>{nfmt(o.kgSem, 0)}</Td><Td right>{nfmt(o.kgMes, 0)}</Td><Td right>{brl(o.moKg)}</Td><Td right>{brl(o.internoKg)}</Td><Td right>{o.internoUn ? brl(o.internoUn) : '—'}</Td><Td right>{brl(o.totalComprar)}</Td><Td right>{brl(o.totalBeneficiar)}</Td><Td right bold cor={o.eco >= 0 ? '#166534' : '#B91C1C'}>{brl(o.eco)}</Td><Td right>{pct(o.pct)}</Td><Td right>{o.colabNec}</Td><Td right>{o.deficit > 0 ? nfmt(o.deficit, 0) : '—'}</Td><Td right>{o.excedente > 0 ? nfmt(o.excedente, 0) : '—'}</Td></tr>)}</tbody></Table>
        <div style={{ padding: '8px 14px', fontSize: 11.5, color: 'var(--muted)' }}>Quando a capacidade é menor que a demanda, só o volume produzido é beneficiado; o restante segue comprado pronto (por isso o custo da MO por kg cai conforme a produtividade sobe).</div>
      </Card>
      <Card title={`Ponto de equilíbrio por equipe — economia bruta ${brl(proj.ecoBrutaKg)}/kg (antes da mão de obra)`} pad={0}>
        <Table min={640}><thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Colaboradores</Th><Th right>Custo MO/mês</Th><Th right>PE (kg/mês)</Th><Th right>PE (kg/dia)</Th><Th right>Capacidade kg/mês</Th><Th right>Economia líquida/mês</Th><Th>Atende a demanda?</Th></tr></thead>
          <tbody>{eq.map(({ n, o }) => <tr key={n} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{n}</Td><Td right>{brl(e.custoColab * n)}</Td><Td right>{nfmt(o.pe, 0)}</Td><Td right>{nfmt(o.pe / (e.diasMes || 1))}</Td><Td right>{nfmt(e.kgDia * e.diasMes * n, 0)}</Td><Td right bold cor={o.eco >= 0 ? '#166534' : '#B91C1C'}>{brl(o.eco)}</Td><Td>{o.deficit > 0 ? `✖ déficit ${nfmt(o.deficit, 0)} kg` : '✔ sim'}</Td></tr>)}</tbody></Table>
      </Card>
    </div>
  )
}

// ═══════════════════════════ RELATÓRIOS ═══════════════════════════
function Relatorios({ s, custos, cap, proj, filtro, alts, onExcel }: { s: BenefState; custos: Custos; cap: Cap; proj: Proj; filtro: Filtro; alts: ReturnType<typeof alertas>; onExcel: () => void }) {
  const cot = custos.filter(c => c.decisao !== 'SEM_COTACAO')
  const rows = useMemo(() => linhasFiltradas(s, filtro).filter(c => c.linha.kgLiquido > 0), [s, filtro])
  const lojas = useMemo(() => porLoja(s, custos), [s, custos])
  const porDia = useMemo(() => { const m = new Map<string, { kg: number; custo: number; eco: number }>(); rows.forEach(c => { const o = m.get(c.jornada.data) || { kg: 0, custo: 0, eco: 0 }; o.kg += c.linha.kgLiquido; o.custo += c.total; if (c.prot && c.prot.precoComprado > 0) o.eco += c.prot.precoComprado * c.linha.kgLiquido - c.total; m.set(c.jornada.data, o) }); return Array.from(m.entries()).sort((a, b) => a[0].localeCompare(b[0])) }, [rows])
  const acum = useMemo(() => { let t = 0; return porDia.map(([d, o]) => { t += o.eco; return { x: ddmm(d).slice(0, 5), y: t } }) }, [porDia])
  const porProt = useMemo(() => { const m = new Map<string, { nome: string; bruto: number; liq: number; perdaRs: number }>(); rows.forEach(c => { const o = m.get(c.linha.proteinaId) || { nome: c.prot?.nome || '—', bruto: 0, liq: 0, perdaRs: 0 }; o.bruto += c.linha.kgBruto; o.liq += c.linha.kgLiquido; o.perdaRs += c.perdaRs; m.set(c.linha.proteinaId, o) }); return Array.from(m.values()) }, [rows])
  const histMP = useMemo(() => s.materias.map(m => ({ m, pts: s.historico.filter(h => h.mpId === m.id).sort((a, b) => a.data.localeCompare(b.data)).map(h => ({ x: ddmm(h.data).slice(0, 5), y: h.preco })) })).filter(g => g.pts.length > 0), [s.historico, s.materias])
  const meses = Array.from({ length: 12 }, (_, i) => ({ x: 'M' + (i + 1), y: proj.ecoMes * (i + 1) }))
  const G = ({ t, children }: { t: string; children: ReactNode }) => <Card title={t}>{children}</Card>
  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <Card title="Exportação" right={<span style={{ display: 'flex', gap: 6 }}><button className="btn bp" onClick={onExcel}><Download size={13} /> Exportar Excel (com fórmulas)</button><button className="btn bo" onClick={() => window.print()}><Printer size={13} /> Imprimir</button></span>}>
        <div style={{ fontSize: 12.5, color: 'var(--muted)', lineHeight: 1.5 }}>A planilha tem 16 abas — Dashboard Executivo, Premissas, Cadastro de Proteínas, MP e Cotações, Produção Diária, Perdas e Rendimentos, Mão de Obra, Embalagens e Insumos, Custo por Proteína, Comprar × Beneficiar, Rateio por Loja, Produtividade, Simulador, Ponto de Equilíbrio, Histórico e Auditoria e Relatório Gerencial — com <b>as mesmas fórmulas e resultados do painel</b>. Células amarelas = entrada; cinzas = cálculo.</div>
      </Card>
      <Card title={`Alertas e validações (${alts.length})`} pad={0}>
        {alts.length === 0 ? <Vazio>✔ Nenhum alerta. Cálculos consistentes.</Vazio> : <div style={{ maxHeight: 320, overflowY: 'auto' }}>{alts.map((a, i) => <div key={i} style={{ padding: '7px 14px', borderTop: i ? '1px solid var(--border)' : 'none', fontSize: 12.5, display: 'flex', gap: 8 }}><span>{a.nivel === 'erro' ? '🔴' : a.nivel === 'aviso' ? '🟡' : 'ℹ️'}</span>{a.msg}</div>)}</div>}
      </Card>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(340px,1fr))', gap: 14 }}>
        <G t="Comprar × beneficiar — custo total / mês"><GroupCols cats={cot.map(c => c.prot.nome)} series={[{ nome: 'Comprando', cor: COR.ouro, valores: cot.map(c => c.compraMes) }, { nome: 'Beneficiando', cor: COR.bordo, valores: cot.map(c => c.internoMes) }]} fmt={v => (v / 1000).toFixed(1) + 'k'} /></G>
        <G t="Economia mensal por proteína"><HBars items={cot.map(c => ({ l: c.prot.nome, v: c.ecoMes, t: brl(c.ecoMes), c: COR.verde }))} /></G>
        <G t="Economia por loja"><HBars items={lojas.map(l => ({ l: l.loja, v: l.eco, t: brl(l.eco), c: COR.azul }))} /></G>
        <G t="Economia percentual por proteína"><HBars items={cot.map(c => ({ l: c.prot.nome, v: c.pctRed, t: pct(c.pctRed), c: COR.verde }))} /></G>
        <G t="Custo por kg final por proteína"><HBars items={cot.map(c => ({ l: c.prot.nome, v: c.custoKg, t: brl(c.custoKg) }))} /></G>
        <G t="Custo por unidade (gramatura)"><HBars items={cot.filter(c => c.custoUn > 0).map(c => ({ l: c.prot.nome, v: c.custoUn, t: brl(c.custoUn), c: COR.ouro }))} /></G>
        <G t="Custo da mão de obra por kg"><HBars items={cot.map(c => ({ l: c.prot.nome, v: c.moKg, t: brl(c.moKg), c: COR.ouro }))} /></G>
        <G t="Participação de MO e embalagem no custo"><Stack100 partes={[{ nome: 'Matéria-prima', cor: COR.bordo }, { nome: 'Mão de obra', cor: COR.ouro }, { nome: 'Embalagem', cor: COR.azul }, { nome: 'Outros', cor: COR.verde }]} items={cot.map(c => ({ l: c.prot.nome, v: [c.mpAjKg, c.moKg, c.embKg, c.extrasKg] }))} /></G>
        <G t="Produtividade real × meta (kg/dia)">{porDia.length === 0 ? <Vazio>Sem produção.</Vazio> : <GroupCols cats={porDia.map(d => ddmm(d[0]).slice(0, 5))} series={[{ nome: 'Real', cor: COR.bordo, valores: porDia.map(d => d[1].kg) }, { nome: 'Meta', cor: '#cbd5e1', valores: porDia.map(() => s.params.metaKgDia) }]} fmt={v => v.toFixed(0)} />}</G>
        <G t="Kg bruto × kg líquido por produto">{porProt.length === 0 ? <Vazio>Sem produção.</Vazio> : <GroupCols cats={porProt.map(p => p.nome)} series={[{ nome: 'Bruto', cor: '#cbd5e1', valores: porProt.map(p => p.bruto) }, { nome: 'Líquido', cor: COR.bordo, valores: porProt.map(p => p.liq) }]} fmt={v => v.toFixed(0)} />}</G>
        <G t="Perdas — kg e %"><HBars items={porProt.map(p => ({ l: p.nome, v: p.bruto - p.liq, t: `${nfmt(p.bruto - p.liq)} kg · ${pct(p.bruto > 0 ? (p.bruto - p.liq) / p.bruto * 100 : 0, 0)} · ${brl(p.perdaRs)}`, c: COR.vermelho }))} /></G>
        <G t="Ranking de proteínas por consumo (kg/mês)"><HBars items={custos.map(c => ({ l: c.prot.nome, v: c.volMes, t: nfmt(c.volMes, 0) + ' kg' })).sort((a, b) => b.v - a.v)} /></G>
        <G t="Ranking de lojas por consumo (kg/mês)"><HBars items={[...lojas].sort((a, b) => b.kgMes - a.kgMes).map(l => ({ l: l.loja, v: l.kgMes, t: nfmt(l.kgMes, 0) + ' kg', c: COR.azul }))} /></G>
        <G t="Evolução do custo interno (R$/kg, por dia)"><Linha pontos={porDia.map(([d, o]) => ({ x: ddmm(d).slice(0, 5), y: o.kg > 0 ? o.custo / o.kg : 0 }))} fmt={v => v.toFixed(2)} /></G>
        <G t="Economia acumulada no período (real)"><Linha cor={COR.verde} pontos={acum} fmt={v => v.toFixed(0)} /></G>
        <G t="Ponto de equilíbrio × volume atual (kg/mês)"><GroupCols cats={['Ponto de equilíbrio', 'Volume cotado', 'Capacidade']} series={[{ nome: 'kg/mês', cor: COR.ouro, valores: [proj.peKgMes, cap.demandaCotadaMes, cap.capMes] }]} fmt={v => v.toFixed(0)} /></G>
        <G t="Projeção anual de economia (acumulada)"><Linha cor={COR.verde} pontos={meses} fmt={v => (v / 1000).toFixed(1) + 'k'} /></G>
        {histMP.map(g => <G key={g.m.id} t={`Evolução do preço — ${g.m.nome}`}><Linha pontos={g.pts} fmt={v => v.toFixed(2)} /></G>)}
      </div>
      <Card title="Histórico e auditoria" pad={0}>
        <div style={{ maxHeight: 340, overflowY: 'auto' }}><Table min={640}><thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Quando</Th><Th>Quem</Th><Th>Ação</Th><Th>Detalhe</Th></tr></thead>
          <tbody>{s.audit.slice(0, 120).map(a => <tr key={a.id} style={{ borderTop: '1px solid var(--border)' }}><Td style={{ whiteSpace: 'nowrap' }}>{new Date(a.ts).toLocaleString('pt-BR')}</Td><Td>{a.user}</Td><Td bold>{a.acao}</Td><Td style={{ color: 'var(--muted)' }}>{a.detalhe}</Td></tr>)}</tbody></Table></div>
      </Card>
      <Card title="Rastreabilidade por lote" pad={0}>
        {rows.length === 0 ? <Vazio>Sem lotes no período.</Vazio> : <div style={{ maxHeight: 300, overflowY: 'auto' }}><Table min={720}><thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Lote</Th><Th>Data</Th><Th>Produto</Th><Th>Loja</Th><Th>Colaborador</Th><Th right>Líquido</Th><Th right>Custo total</Th><Th right>Custo/kg</Th></tr></thead>
          <tbody>{rows.map(c => <tr key={c.linha.id} style={{ borderTop: '1px solid var(--border)' }}><Td>{c.linha.lote || '—'}</Td><Td>{ddmm(c.jornada.data)}</Td><Td bold>{c.prot?.nome}</Td><Td>{c.linha.loja}</Td><Td>{c.colab?.nome}</Td><Td right>{nfmt(c.linha.kgLiquido, 2)}</Td><Td right>{brl(c.total)}</Td><Td right>{brl(c.custoKg)}</Td></tr>)}</tbody></Table></div>}
      </Card>
    </div>
  )
}

