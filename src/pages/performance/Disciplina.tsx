import { useState } from 'react'
import { addDias, fmtMin, saldoBanco } from '../../lib/jornada'
import { CFG_IC_PADRAO, classeIC, indiceComprometimento } from '../../lib/performance'
import { Card, Field, HBars, Kpi, KpiGrid, Linha, Row, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { dmy, fmtPct, intervalo, jornadasDe } from './dados'
import type { PCtx } from './dados'

export default function DisciplinaTab({ j, p, unidade, unidades, hoje }: PCtx) {
  const [mes, setMes] = useState(hoje.slice(0, 7))
  const { ini, fim } = intervalo('mes', mes + '-01')
  const ate = fim >= hoje ? hoje : addDias(fim, 1)   // só dias encerrados
  const cfg = { ...CFG_IC_PADRAO, tolerancia_min: p.config.tolerancia_min ?? CFG_IC_PADRAO.tolerancia_min }
  const jor = jornadasDe(j)
  const gente = j.colaboradores.filter(c => c.unidade === unidade && c.ativo)
  const nome = (id: string) => j.colaboradores.find(c => c.id === id)?.nome || '—'
  const calc = (ids: string[], de: string, a: string) => ids.map(id => ({ id, ic: indiceComprometimento(id, jor.filter(x => x.data >= de), j.ocorrencias, a, cfg) }))
  const linhas = calc(gente.map(c => c.id), ini, ate).map(x => {
    const dias = jor.filter(d => d.colaborador_id === x.id && d.data >= ini && d.data < ate)
    return { ...x, prev: dias.reduce((s, d) => s + d.previsto_min, 0), real: dias.reduce((s, d) => s + d.trabalhado_min, 0), banco: saldoBanco(j.banco.filter(m => m.colaborador_id === x.id), hoje).saldo }
  })
  const comIC = linhas.filter(l => l.ic.ic != null)
  const med = (f: (l: (typeof linhas)[number]) => number | null) => { const v = linhas.map(f).filter((x): x is number => x != null); return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null }
  const icMedio = med(l => l.ic.ic), assid = med(l => l.ic.assiduidade), pont = med(l => l.ic.pontualidade)
  const pendentes = j.ocorrencias.filter(o => o.status === 'aberta' && gente.some(g => g.id === o.colaborador_id))
  const saidas = j.saidas.filter(s => s.data >= ini && s.data <= fim && gente.some(g => g.id === s.colaborador_id)).sort((a, b) => b.data.localeCompare(a.data))
  const fora = (s: (typeof saidas)[number]) => s.retorno ? Math.round((new Date(s.retorno).getTime() - new Date(s.saida).getTime()) / 60000) : null
  const hm = (t: string) => new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Recife', hour: '2-digit', minute: '2-digit' }).format(new Date(t))

  // histórico: IC médio dos últimos 6 meses
  const meses = Array.from({ length: 6 }, (_, i) => { const d = new Date(hoje.slice(0, 7) + '-01T12:00:00Z'); d.setUTCMonth(d.getUTCMonth() - (5 - i)); return d.toISOString().slice(0, 7) })
  const hist = meses.map(m => { const r = intervalo('mes', m + '-01'); const a = r.fim >= hoje ? hoje : addDias(r.fim, 1); const v = calc(gente.map(c => c.id), r.ini, a).map(x => x.ic.ic).filter((x): x is number => x != null); return { x: m.slice(5) + '/' + m.slice(2, 4), y: v.length ? Math.round(v.reduce((s, y) => s + y, 0) / v.length) : 0, n: v.length } }).filter(h => h.n > 0)
  const lojas = unidades.map(u => { const v = calc(j.colaboradores.filter(c => c.unidade === u && c.ativo).map(c => c.id), ini, ate).map(x => x.ic.ic).filter((x): x is number => x != null); return { u, ic: v.length ? Math.round(v.reduce((s, y) => s + y, 0) / v.length) : null } })

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ background: '#EFF6FF', border: '1px solid #93C5FD', borderRadius: 10, padding: '8px 12px', fontSize: 12.5 }}>
        🕒 Eixo <b>Disciplina, Assiduidade e Comprometimento</b>: vem do ponto e da escala de Escala &amp; Jornada. Atestado e justificativa aceita não tiram pontos, atraso dentro da tolerância ({cfg.tolerancia_min} min) é pontual, saída autorizada não é irregularidade e dia com ocorrência em aberto espera a análise do gestor. O índice <b>não substitui medida disciplinar trabalhista nem gera desconto salarial</b>.
      </div>
      <Card title="Período"><Row><Field label="Mês" w={170}><input className="inp" type="month" value={mes} onChange={e => e.target.value && setMes(e.target.value)} /></Field></Row></Card>

      <KpiGrid>
        <Kpi label="Índice de Comprometimento (médio)" value={icMedio != null ? Math.round(icMedio) : '—'} sub={classeIC(icMedio != null ? Math.round(icMedio) : null).nome} cor={classeIC(icMedio != null ? Math.round(icMedio) : null).cor} />
        <Kpi label="Pontualidade" value={fmtPct(pont, 0)} cor={COR.azul} /><Kpi label="Assiduidade" value={fmtPct(assid, 0)} cor={COR.verde} />
        <Kpi label="Horas previstas × realizadas" value={`${fmtMin(linhas.reduce((s, l) => s + l.prev, 0))} / ${fmtMin(linhas.reduce((s, l) => s + l.real, 0))}`} cor={COR.ouro} />
        <Kpi label="Ocorrências pendentes" value={pendentes.length} sub="aguardam decisão do gestor" cor={pendentes.length ? COR.vermelho : COR.cinza} />
      </KpiGrid>

      <Card title="Índice de Comprometimento por colaborador">
        {!comIC.length ? <Vazio>Sem dias encerrados com escala e ponto neste mês para calcular.</Vazio> : <Table min={900}><thead><tr><Th>Colaborador</Th><Th right>IC</Th><Th>Classe</Th><Th right>Pontualidade</Th><Th right>Assiduidade</Th><Th right>Jornada</Th><Th right>Atrasos</Th><Th right>Faltas</Th><Th right>Ocorr.</Th><Th right>Horas prev./real.</Th><Th right>Banco</Th></tr></thead><tbody>
          {[...linhas].sort((a, b) => (b.ic.ic ?? -1) - (a.ic.ic ?? -1)).map(l => { const c = classeIC(l.ic.ic); return <tr key={l.id} style={{ borderTop: '1px solid var(--border)' }}>
            <Td bold>{nome(l.id)}</Td><Td right bold cor={c.cor}>{l.ic.ic ?? '—'}</Td><Td cor={c.cor}>{c.nome}</Td><Td right>{fmtPct(l.ic.pontualidade, 0)}</Td><Td right>{fmtPct(l.ic.assiduidade, 0)}</Td><Td right>{fmtPct(l.ic.jornada, 0)}</Td>
            <Td right>{l.ic.atrasos ? `${l.ic.atrasos} (${l.ic.atrasoMin} min)` : '0'}</Td><Td right>{l.ic.faltasInj}{l.ic.faltasAbonadas ? <span style={{ color: 'var(--muted)' }}> +{l.ic.faltasAbonadas} abonada(s)</span> : ''}</Td>
            <Td right>{l.ic.ocorrencias}{l.ic.pendentes ? <span style={{ color: COR.vermelho }}> ({l.ic.pendentes} pend.)</span> : ''}</Td><Td right>{fmtMin(l.prev)} / {fmtMin(l.real)}</Td><Td right>{fmtMin(l.banco)}</Td></tr> })}
        </tbody></Table>}
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>Classes: 95–100 Excelente · 85–94 Muito bom · 70–84 Em desenvolvimento · 50–69 Atenção · abaixo de 50 Necessita acompanhamento. Cálculo: 30% pontualidade + 40% assiduidade + 30% cumprimento da jornada, −2 por ocorrência não justificada.</div>
      </Card>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(320px,1fr))', gap: 12 }}>
        <Card title="Ranking de pontualidade">{comIC.filter(l => l.ic.pontualidade != null).length ? <HBars items={comIC.filter(l => l.ic.pontualidade != null).sort((a, b) => b.ic.pontualidade! - a.ic.pontualidade!).slice(0, 10).map(l => ({ l: nome(l.id), v: l.ic.pontualidade!, t: fmtPct(l.ic.pontualidade, 0), c: COR.azul }))} max={100} /> : <Vazio>Sem dados.</Vazio>}</Card>
        <Card title="Histórico mensal (IC médio)">{hist.length > 1 ? <Linha pontos={hist} fmt={v => String(Math.round(v))} /> : <Vazio>O histórico aparece quando houver mais de um mês apurado.</Vazio>}</Card>
      </div>

      {lojas.length > 1 && <Card title="Comparativo entre lojas"><Table min={400}><thead><tr><Th>Loja</Th><Th right>IC médio</Th><Th>Classe</Th></tr></thead><tbody>{lojas.map(l => <tr key={l.u} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{l.u}</Td><Td right bold cor={classeIC(l.ic).cor}>{l.ic ?? '—'}</Td><Td>{classeIC(l.ic).nome}</Td></tr>)}</tbody></Table></Card>}

      <Card title="Saídas durante a jornada (saída da base)">
        {!saidas.length ? <Vazio>Nenhuma saída registrada neste mês.</Vazio> : <Table min={760}><thead><tr><Th>Data</Th><Th>Colaborador</Th><Th>Saída</Th><Th>Retorno</Th><Th right>Tempo fora</Th><Th>Motivo</Th><Th>Autorização</Th></tr></thead><tbody>
          {saidas.map(s => <tr key={s.id} style={{ borderTop: '1px solid var(--border)' }}><Td>{dmy(s.data)}</Td><Td bold>{nome(s.colaborador_id)}</Td><Td>{hm(s.saida)}</Td><Td>{s.retorno ? hm(s.retorno) : <b style={{ color: COR.vermelho }}>não voltou</b>}</Td><Td right>{fora(s) != null ? `${fora(s)} min` : '—'}</Td><Td>{s.destino}{s.motivo ? ` · ${s.motivo}` : ''}</Td>
            <Td>{s.autorizado_por ? <span style={{ color: COR.verde }}>autorizada por {s.autorizado_por}</span> : <b style={{ color: '#B45309' }}>sem autorização informada: analisar</b>}</Td></tr>)}
        </tbody></Table>}
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>Saída autorizada ou a serviço não é irregularidade. Saída sem autorização só vira pontuação negativa depois que o gestor registra a ocorrência “saída sem autorização” em Escala &amp; Jornada.</div>
      </Card>

      <Card title={`Ocorrências aguardando decisão (${pendentes.length})`}>
        {!pendentes.length ? <Vazio>Nada pendente.</Vazio> : <Table min={560}><thead><tr><Th>Data</Th><Th>Colaborador</Th><Th>Tipo</Th><Th>Justificativa</Th></tr></thead><tbody>{pendentes.slice(0, 40).map(o => <tr key={o.id} style={{ borderTop: '1px solid var(--border)' }}><Td>{dmy(o.data)}</Td><Td bold>{nome(o.colaborador_id)}</Td><Td>{o.tipo.replace(/_/g, ' ')}</Td><Td>{o.justificativa || '—'}</Td></tr>)}</tbody></Table>}
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>Decida (abonar / não justificada) em Escala &amp; Jornada → Ponto e banco. Enquanto estiver aberta, o dia não gera nem tira pontos.</div>
      </Card>
    </div>
  )
}
