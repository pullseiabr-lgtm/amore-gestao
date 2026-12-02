import { useMemo, useState } from 'react'
import { analiseDiaria, brl, hojeISO, kgf, mpDe, nfmt, pct } from '../../lib/beneficiamento'
import type { BenefState } from '../../lib/beneficiamento'
import { COR, Card, Field, GroupCols, Kpi, KpiGrid, Linha, Table, Td, Th, Vazio } from './ui'

const ddmm = (d: string) => (d ? d.split('-').reverse().join('/') : '—')
const isoDias = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10) }
const PRESETS: [number, string][] = [[7, '7 dias'], [15, '15 dias'], [30, '30 dias'], [60, '60 dias'], [90, '90 dias'], [365, '1 ano'], [0, 'Tudo']]

export default function AnaliseDiariaTab({ s }: { s: BenefState }) {
  const [ini, setIni] = useState('')
  const [fim, setFim] = useState('')
  const [prot, setProt] = useState('')
  const [aberto, setAberto] = useState('')
  const dias = useMemo(() => analiseDiaria(s, { ini: ini || undefined, fim: fim || undefined, protId: prot || undefined }), [s, ini, fim, prot])
  const preset = (n: number) => { if (n === 0) { setIni(''); setFim('') } else { setIni(isoDias(n)); setFim(hojeISO()) } }
  const meta = s.params.metaKgDia
  const tot = dias.reduce((a, d) => ({ kg: a.kg + d.kgLiquido, custo: a.custo + d.custo, eco: a.eco + d.eco }), { kg: 0, custo: 0, eco: 0 })
  const sem = (p: number) => (p >= 100 ? ['🟢', '#166534'] : p >= 85 ? ['🟡', '#B45309'] : ['🔴', '#B91C1C'])
  const cron = useMemo(() => [...dias].reverse().slice(-31), [dias])
  const bifes = useMemo(() => {
    const m = new Map<string, { nome: string; custo: number; un: number; eco: number }>()
    dias.forEach(d => d.linhas.forEach(l => {
      if (!l.c.prot || l.unidades <= 0) return
      const o = m.get(l.c.prot.id) || { nome: l.c.prot.nome, custo: 0, un: 0, eco: 0 }
      o.custo += l.c.total; o.un += l.unidades; o.eco += l.ecoRs; m.set(l.c.prot.id, o)
    }))
    return Array.from(m.values())
  }, [dias])

  return (
    <div style={{ display: 'grid', gap: 14 }}>
      <div className="card" style={{ padding: '9px 12px', display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'end' }}>
        <Field label="De" w={140}><input className="inp" type="date" value={ini} onChange={e => setIni(e.target.value)} /></Field>
        <Field label="Até" w={140}><input className="inp" type="date" value={fim} onChange={e => setFim(e.target.value)} /></Field>
        <Field label="Proteína" w={190}><select className="sel" value={prot} onChange={e => setProt(e.target.value)}><option value="">Todas</option>{s.proteinas.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></Field>
        {PRESETS.map(([n, l]) => <button key={l} className="btn bo" onClick={() => preset(n)}>{l}</button>)}
        <span style={{ flex: 1 }} />
        {(() => {
          const d = aberto || dias[0]?.data || hojeISO()
          const url = `${window.location.origin}/relatorio-beneficiamento.html?data=${d}`
          return <>
            <a className="btn bp" href={url} target="_blank" rel="noreferrer" style={{ textDecoration: 'none' }}>📄 Relatório diário ({ddmm(d)})</a>
            <button className="btn bo" onClick={() => { navigator.clipboard?.writeText(url); alert('Link copiado:\n' + url) }}>Copiar link</button>
          </>
        })()}
      </div>
      <KpiGrid>
        <Kpi tag="REAL" label="Dias com produção" value={dias.length} sub={ini || fim ? `${ini ? ddmm(ini) : 'início'} a ${fim ? ddmm(fim) : 'hoje'}` : 'todo o histórico'} />
        <Kpi tag="REAL" label="Kg beneficiados" value={kgf(tot.kg)} sub={`média ${nfmt(dias.length ? tot.kg / dias.length : 0)} kg/dia · meta ${meta}`} />
        <Kpi tag="REAL" label="Custo médio / kg" value={brl(tot.kg > 0 ? tot.custo / tot.kg : 0)} sub={brl(tot.custo) + ' no período'} />
        <Kpi tag="REAL" label="Economia no período" value={brl(tot.eco)} cor={tot.eco >= 0 ? COR.verde : COR.vermelho} sub="vs. comprar pronto (itens com preço)" />
      </KpiGrid>
      <Card title="Análise dia a dia — produtividade e custo (clique no dia para ver o custo de cada bife)" pad={0}>
        {dias.length === 0 ? <Vazio>Sem produção no período. Lance as jornadas na aba Produção.</Vazio> : (
          <Table min={1000}>
            <thead><tr style={{ background: 'var(--bordo-bg)' }}><Th>Data</Th><Th right>Kg bruto</Th><Th right>Kg líquido</Th><Th right>Perda</Th><Th right>Horas</Th><Th right>Kg/hora</Th><Th right>% da meta</Th><Th right>Mão de obra</Th><Th right>Custo total</Th><Th right>Custo/kg</Th><Th right>Equiv. comprado</Th><Th right>Economia</Th></tr></thead>
            <tbody>
              {dias.map(d => {
                const [ic, cor] = sem(d.pctMeta); const open = aberto === d.data
                return (
                  <FragDia key={d.data} open={open} onToggle={() => setAberto(open ? '' : d.data)} linha={
                    <>
                      <Td bold>{open ? '▾' : '▸'} {ddmm(d.data)}</Td><Td right>{nfmt(d.kgBruto)}</Td><Td right bold>{nfmt(d.kgLiquido)}</Td>
                      <Td right>{nfmt(d.perdaKg)} ({pct(d.kgBruto > 0 ? d.perdaKg / d.kgBruto * 100 : 0, 0)})</Td><Td right>{nfmt(d.minutos / 60)}</Td><Td right>{d.minutos > 0 ? nfmt(d.kgHora) : '—'}</Td>
                      <Td right bold cor={cor}>{ic} {pct(d.pctMeta, 0)}</Td><Td right>{brl(d.mo)}</Td><Td right>{brl(d.custo)}</Td><Td right bold>{brl(d.custoKg)}</Td>
                      <Td right>{d.compraEq > 0 ? brl(d.compraEq) : '—'}</Td><Td right bold cor={d.eco >= 0 ? '#166534' : '#B91C1C'}>{d.compraEq > 0 ? brl(d.eco) : '—'}</Td>
                    </>
                  } detalhe={
                    <Table min={1150}>
                      <thead><tr style={{ color: 'var(--muted)' }}><Th>Produto</Th><Th>Lote</Th><Th>Loja</Th><Th>Forn. matéria-prima</Th><Th right>Kg líq.</Th><Th right>Unidades/porções (aprox.)</Th><Th right>Rend.</Th><Th right>Custo/kg</Th><Th right>Custo de cada unidade (bife/porção)</Th><Th>Forn. pronto</Th><Th right>Preço da unidade comprada</Th><Th right>Economia/unidade</Th></tr></thead>
                      <tbody>{d.linhas.map(l => (
                        <tr key={l.c.linha.id} style={{ borderTop: '1px solid var(--border)' }}>
                          <Td bold>{l.c.prot?.nome}</Td><Td>{l.c.linha.lote || '—'}</Td><Td>{l.c.linha.loja}</Td><Td>{mpDe(s, l.c.prot?.mpId || '')?.fornecedor || '—'}</Td>
                          <Td right>{nfmt(l.c.linha.kgLiquido, 2)}</Td><Td right>{l.unidades > 0 ? nfmt(l.unidades, 0) : '—'}</Td><Td right>{pct(l.c.rend)}</Td><Td right>{brl(l.c.custoKg)}</Td>
                          <Td right bold>{l.custoUn > 0 ? brl(l.custoUn) : '—'}</Td><Td>{l.c.prot?.fornecedorPronto || '—'}</Td><Td right>{l.compraUn > 0 ? brl(l.compraUn) : '—'}</Td>
                          <Td right bold cor={l.ecoUn >= 0 ? '#166534' : '#B91C1C'}>{l.compraUn > 0 ? brl(l.ecoUn) : '—'}</Td>
                        </tr>))}</tbody>
                    </Table>
                  } />
                )
              })}
            </tbody>
          </Table>
        )}
      </Card>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(340px,1fr))', gap: 14 }}>
        <Card title="Produtividade por dia (kg líquidos × meta)">{cron.length === 0 ? <Vazio>Sem dados.</Vazio> : <GroupCols cats={cron.map(d => ddmm(d.data).slice(0, 5))} series={[{ nome: 'Real', cor: COR.bordo, valores: cron.map(d => d.kgLiquido) }, { nome: 'Meta', cor: '#cbd5e1', valores: cron.map(d => meta * Math.max(1, d.colabs)) }]} fmt={v => v.toFixed(0)} />}</Card>
        <Card title="Custo por kg final, dia a dia"><Linha pontos={cron.map(d => ({ x: ddmm(d.data).slice(0, 5), y: d.custoKg }))} fmt={v => v.toFixed(2)} /></Card>
        <Card title="Custo médio de cada bife no período" pad={0}>
          {bifes.length === 0 ? <Vazio>Sem produtos com gramatura no período.</Vazio> : (
            <Table min={420}><thead><tr><Th>Produto</Th><Th right>Bifes</Th><Th right>Custo/bife</Th><Th right>Economia total</Th></tr></thead>
              <tbody>{bifes.map(b => <tr key={b.nome} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{b.nome}</Td><Td right>{nfmt(b.un, 0)}</Td><Td right bold>{brl(b.custo / b.un)}</Td><Td right cor={b.eco >= 0 ? '#166534' : '#B91C1C'}>{brl(b.eco)}</Td></tr>)}</tbody></Table>
          )}
        </Card>
      </div>
    </div>
  )
}

function FragDia({ linha, detalhe, open, onToggle }: { linha: React.ReactNode; detalhe: React.ReactNode; open: boolean; onToggle: () => void }) {
  return (
    <>
      <tr onClick={onToggle} style={{ borderTop: '1px solid var(--border)', cursor: 'pointer', background: open ? '#FFF7ED' : undefined }}>{linha}</tr>
      {open && <tr><td colSpan={12} style={{ padding: 0, background: '#FFFBF5' }}>{detalhe}</td></tr>}
    </>
  )
}
