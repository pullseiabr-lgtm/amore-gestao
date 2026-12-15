import { useState } from 'react'
import { addDias, csv, custoMinutos, datasEntre, ddmmaaaa, demandaDoPeriodo, faltasCobertura, fmtMin, hojeRecife, minutosItem, necessidadeContratacao, saldoBanco } from '../../lib/jornada'
import { brl } from '../../lib/beneficiamento'
import { Card, Field, HBars, Kpi, KpiGrid, Row, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { apurar, fatoresVenda, itensPublicados } from './dados'
import type { Ctx } from './JornadaPage'

export function baixar(nome: string, conteudo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a'); a.href = url; a.download = nome.replace(/[\\/:*?"<>|]/g, '-'); a.click()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export default function IndicadoresTab({ b, unidade, unidades }: Ctx) {
  const hoje = hojeRecife()
  const [ini, setIni] = useState(hoje.slice(0, 8) + '01')
  const [fim, setFim] = useState(hoje)
  const datas = datasEntre(ini, fim > addDias(ini, 92) ? addDias(ini, 92) : fim)
  const pub = itensPublicados(b)

  const porColab = b.colaboradores.filter(c => unidades.includes(c.unidade)).map(c => {
    const ct = b.contratos.find(x => x.colaborador_id === c.id)
    const dias = datas.filter(d => d <= hoje).map(d => apurar(b, c.id, d, pub))
    const itens = pub.filter(i => i.colaborador_id === c.id && i.data >= ini && i.data <= (datas[datas.length - 1] || ini))
    const t = dias.reduce((s, a) => ({
      prev: s.prev + a.previsto_min, real: s.real + a.trabalhado_min, extra: s.extra + a.extra_min, atraso: s.atraso + a.atraso_min,
      faltas: s.faltas + (a.falta ? 1 : 0), aus: s.aus + (a.falta || a.situacao === 'justificado' ? 1 : 0),
      escal: s.escal + (a.previsto_min ? 1 : 0), pontual: s.pontual + (a.entrada && !a.atraso_min && a.previsto_min ? 1 : 0), comEntrada: s.comEntrada + (a.entrada && a.previsto_min ? 1 : 0),
    }), { prev: 0, real: 0, extra: 0, atraso: 0, faltas: 0, aus: 0, escal: 0, pontual: 0, comEntrada: 0 })
    return {
      c, ...t, planejado: itens.reduce((s, i) => s + minutosItem(i), 0), banco: saldoBanco(b.banco.filter(m => m.colaborador_id === c.id), hoje).saldo,
      custo: custoMinutos(ct, t.real - t.extra, t.extra, b.regras), custoPlan: custoMinutos(ct, itens.reduce((s, i) => s + minutosItem(i), 0), 0, b.regras),
    }
  })
  const daUnidade = porColab.filter(x => x.c.unidade === unidade)
  const soma = (l: typeof porColab, f: (x: (typeof porColab)[number]) => number) => l.reduce((s, x) => s + f(x), 0)
  const perc = (a: number, c: number) => c ? `${(a / c * 100).toFixed(1)}%` : '—'
  const vagas = demandaDoPeriodo(datas, b.dim, unidade, fatoresVenda(b, unidade))
  const nec = vagas.reduce((s, v) => s + v.pessoas, 0)
  const falta = faltasCobertura(pub.filter(i => b.colaboradores.find(c => c.id === i.colaborador_id)?.unidade === unidade), vagas, b.colaboradores).reduce((s, v) => s + v.falta, 0)
  const vendas = (u: string) => b.vendas.filter(v => v.unidade === u && v.data >= ini && v.data <= fim).reduce((s, v) => s + Number(v.realizado || 0), 0)
  const trocas = b.solicitacoes.filter(s => s.status === 'aprovada' && s.tipo !== 'ajuste_ponto' && s.data >= ini && s.data <= fim && b.colaboradores.find(c => c.id === s.colaborador_id)?.unidade === unidade).length
  const versoes = b.escalas.filter(e => e.unidade === unidade && e.versao > 1 && e.fim >= ini && e.inicio <= fim).length
  const setores = b.setores.filter(s => s.unidade === unidade)
  const contratar = necessidadeContratacao(unidade, b.dim, b.colaboradores, b.regras)

  const exportar = () => baixar(`folha-${unidade}-${ini}-a-${fim}.csv`, csv([
    ['Matrícula', 'Colaborador', 'Unidade', 'Setor', 'Início', 'Fim', 'Planejado (min)', 'Trabalhado (min)', 'Extra (min)', 'Atraso (min)', 'Faltas', 'Saldo banco (min)', 'Custo estimado'],
    ...daUnidade.map(x => [x.c.matricula || '', x.c.nome, x.c.unidade, setores.find(s => s.id === x.c.setor_id)?.nome || '', ddmmaaaa(ini), ddmmaaaa(fim), x.planejado, x.real, x.extra, x.atraso, x.faltas, x.banco, x.custo.toFixed(2).replace('.', ',')]),
  ]))

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card title="Período" right={<><button className="btn bo bsm" onClick={exportar}>⬇️ CSV para DP/folha</button><button className="btn bo bsm" onClick={() => window.print()}>🖨️ Imprimir</button></>}>
        <Row>
          <Field label="De" w={150}><input className="inp" type="date" value={ini} onChange={e => e.target.value && setIni(e.target.value)} /></Field>
          <Field label="Até" w={150}><input className="inp" type="date" value={fim} onChange={e => e.target.value && setFim(e.target.value)} /></Field>
        </Row>
      </Card>
      <KpiGrid>
        <Kpi label="Cobertura planejada" value={perc(nec - falta, nec)} sub={`${falta} posto(s)-dia descobertos`} cor={falta ? COR.vermelho : COR.verde} />
        <Kpi label="Absenteísmo" value={perc(soma(daUnidade, x => x.aus), soma(daUnidade, x => x.escal))} sub={`${soma(daUnidade, x => x.faltas)} falta(s)`} />
        <Kpi label="Pontualidade" value={perc(soma(daUnidade, x => x.pontual), soma(daUnidade, x => x.comEntrada))} cor={COR.azul} />
        <Kpi label="Horas realizadas" value={fmtMin(soma(daUnidade, x => x.real))} sub={`planejado até hoje ${fmtMin(soma(daUnidade, x => x.prev))}`} />
        <Kpi label="Horas extras" value={fmtMin(soma(daUnidade, x => x.extra))} cor="#B45309" />
        <Kpi label="Saldo de banco" value={fmtMin(soma(daUnidade, x => x.banco))} />
        <Kpi label="Substituições e trocas" value={trocas} sub={`${versoes} versão(ões) revisada(s)`} cor={COR.cinza} />
        <Kpi label="Custo de mão de obra" tag="ESTIMADO" value={brl(soma(daUnidade, x => x.custo))} sub={vendas(unidade) ? `R$ ${(soma(daUnidade, x => x.custo) / vendas(unidade)).toFixed(2).replace('.', ',')} por R$ 1 vendido` : 'informe o faturamento em Cadastros → Vendas'} />
      </KpiGrid>

      <Card title="Comparativo entre unidades">
        <Table min={640}>
          <thead><tr><Th>Unidade</Th><Th right>Pessoas</Th><Th right>Realizado</Th><Th right>Extras</Th><Th right>Faltas</Th><Th right>Custo estimado</Th><Th right>Faturamento</Th><Th right>Mão de obra / venda</Th></tr></thead>
          <tbody>{unidades.map(u => { const l = porColab.filter(x => x.c.unidade === u), v = vendas(u), custo = soma(l, x => x.custo); return <tr key={u} style={{ borderTop: '1px solid var(--border)' }}>
            <Td bold>{u}</Td><Td right>{l.filter(x => x.c.ativo).length}</Td><Td right>{fmtMin(soma(l, x => x.real))}</Td><Td right>{fmtMin(soma(l, x => x.extra))}</Td><Td right>{soma(l, x => x.faltas)}</Td><Td right>{brl(custo)}</Td><Td right>{v ? brl(v) : '—'}</Td><Td right>{v ? perc(custo, v) : '—'}</Td>
          </tr> })}</tbody>
        </Table>
      </Card>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 12 }}>
        <Card title="Horas extras por setor"><HBars items={setores.map(s => { const v = soma(daUnidade.filter(x => x.c.setor_id === s.id), x => x.extra); return { l: s.nome, v, t: fmtMin(v) } }).filter(i => i.v)} /></Card>
        <Card title="Necessidade de contratação (pelo dimensionamento)">
          {!contratar.length ? <Vazio>Preencha o dimensionamento.</Vazio> : (
            <Table min={300}>
              <thead><tr><Th>Setor</Th><Th right>Necessários</Th><Th right>Quadro</Th><Th right>Falta</Th></tr></thead>
              <tbody>{contratar.map(x => <tr key={x.setor_id} style={{ borderTop: '1px solid var(--border)' }}><Td>{setores.find(s => s.id === x.setor_id)?.nome}</Td><Td right>{x.necessarios}</Td><Td right>{x.quadro}</Td><Td right bold cor={x.falta > 0 ? COR.vermelho : COR.verde}>{x.falta > 0 ? x.falta : '✓'}</Td></tr>)}</tbody>
            </Table>
          )}
        </Card>
      </div>

      <Card title="Por colaborador">
        {!daUnidade.length ? <Vazio>Sem colaboradores.</Vazio> : (
          <Table min={860}>
            <thead><tr><Th>Colaborador</Th><Th right>Planejado</Th><Th right>Realizado</Th><Th right>Extra</Th><Th right>Atraso</Th><Th right>Faltas</Th><Th right>Banco</Th><Th right>Custo planejado</Th><Th right>Custo realizado</Th></tr></thead>
            <tbody>{daUnidade.map(x => <tr key={x.c.id} style={{ borderTop: '1px solid var(--border)' }}>
              <Td bold>{x.c.nome}</Td><Td right>{fmtMin(x.planejado)}</Td><Td right>{fmtMin(x.real)}</Td><Td right>{fmtMin(x.extra)}</Td><Td right>{fmtMin(x.atraso)}</Td><Td right>{x.faltas}</Td><Td right>{fmtMin(x.banco)}</Td><Td right>{brl(x.custoPlan)}</Td><Td right>{brl(x.custo)}</Td>
            </tr>)}</tbody>
          </Table>
        )}
        <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 6 }}>Custo estimado = (salário × (1 + encargos) + benefícios) ÷ {b.regras.divisor_horas} por hora; extra com +{b.regras.adicional_extra_pct}%. Não substitui o cálculo da folha. Histórico de ponto: últimos 120 dias.</div>
      </Card>
    </div>
  )
}
