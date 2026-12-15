import { useState } from 'react'
import { DIAS, NOME_DESVIO, addDias, csv, datasEntre, ddmm, ddmmaaaa, diaSemana, fmtMin, hojeRecife, horaRecife, saldoBanco } from '../../lib/jornada'
import { Card, Field, Kpi, KpiGrid, Linha, Row, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { apurar, itensPublicados, ok, sb } from './dados'
import { BATIDAS } from './Ponto'
import { baixar } from './Indicadores'
import type { Ctx } from './JornadaPage'

export default function ColaboradorTab({ b, papel, unidade, acao }: Ctx) {
  const eu = papel === 'colaborador'
  const hoje = hojeRecife()
  const gente = b.colaboradores.filter(c => c.unidade === unidade)
  const [sel, setSel] = useState('')
  const [mes, setMes] = useState(hoje.slice(0, 7))
  const c = eu ? b.meuColab : gente.find(x => x.id === sel) || gente[0]
  if (!c) return <Card title="Colaborador"><Vazio>{eu ? 'Seu login não está ligado a um cadastro de colaborador.' : 'Nenhum colaborador nesta unidade.'}</Vazio></Card>

  const pub = itensPublicados(b)
  const fimMes = addDias(addDias(mes + '-01', 32).slice(0, 8) + '01', -1)
  const dias = datasEntre(mes + '-01', fimMes < hoje ? fimMes : hoje).map(d => ({ d, a: apurar(b, c.id, d, pub), item: pub.find(i => i.colaborador_id === c.id && i.data === d) }))
    .filter(x => x.a.score !== null || x.a.situacao === 'justificado' || x.a.entrada)
  const soma = (f: (x: (typeof dias)[number]) => number) => dias.reduce((s, x) => s + f(x), 0)
  const comScore = dias.filter(x => x.a.score !== null)
  const media = comScore.length ? Math.round(soma(x => x.a.score || 0) / comScore.length) : null
  const mov = b.banco.filter(m => m.colaborador_id === c.id).sort((a, x) => x.data.localeCompare(a.data))
  const saldo = saldoBanco(mov, hoje)
  const atestados = b.ocorrencias.filter(o => o.colaborador_id === c.id && o.tipo === 'atestado' && o.data.startsWith(mes))
  const setor = b.setores.find(s => s.id === c.setor_id)?.nome || '—'
  const ct = b.contratos.find(x => x.colaborador_id === c.id)
  const proximos = pub.filter(i => i.colaborador_id === c.id && i.data >= hoje && i.data <= addDias(hoje, 20)).sort((a, x) => a.data.localeCompare(x.data))
  const hojeMarc = b.marcacoes.filter(m => m.colaborador_id === c.id && m.ativo && (m.data_ref === hoje || (m.data_ref === addDias(hoje, -1) && !b.marcacoes.some(s => s.colaborador_id === c.id && s.data_ref === m.data_ref && s.tipo === 'saida' && s.ativo))))

  const exportar = () => baixar(`jornada-${c.nome}-${mes}.csv`, csv([
    ['Matrícula', 'Colaborador', 'Data', 'Previsto (min)', 'Trabalhado (min)', 'Intervalo (min)', 'Atraso (min)', 'Extra (min)', 'Déficit (min)', 'Falta', 'Score', 'Fatos'],
    ...dias.map(x => [c.matricula || '', c.nome, ddmmaaaa(x.d), x.a.previsto_min, x.a.trabalhado_min, x.a.intervalo_min, x.a.atraso_min, x.a.extra_min, x.a.deficit_min, x.a.falta ? 'sim' : '', x.a.score ?? '', x.a.desvios.map(d => d.fato).join(' | ')]),
  ]))

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card title={eu ? `Minha jornada — ${c.nome}` : 'Ficha 360º'} right={<><button className="btn bo bsm" onClick={exportar}>⬇️ CSV</button><button className="btn bo bsm" onClick={() => window.print()}>🖨️ Imprimir</button></>}>
        <Row>
          {!eu && <Field label="Colaborador" w={230}><select className="sel" value={c.id} onChange={e => setSel(e.target.value)}>{gente.map(x => <option key={x.id} value={x.id}>{x.nome}{x.ativo ? '' : ' (inativo)'}</option>)}</select></Field>}
          <Field label="Mês" w={160}><input className="inp" type="month" value={mes} onChange={e => e.target.value && setMes(e.target.value)} /></Field>
          <div style={{ alignSelf: 'end', fontSize: 12.5, paddingBottom: 6 }}>{c.cargo || 'Sem cargo'} · {setor} · {c.unidade}{ct ? ` · ${ct.tipo.toUpperCase()} ${ct.regime}, ${fmtMin(ct.jornada_semanal_min)}/semana` : ''}{c.admissao ? ` · desde ${ddmmaaaa(c.admissao)}` : ''}</div>
        </Row>
      </Card>

      {eu && (
        <Card title="Marcar ponto agora">
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>{BATIDAS.map(([t, l]) => {
            const m = hojeMarc.find(x => x.tipo === t)
            return <button key={t} className={'btn ' + (m ? 'bo' : 'bp')} disabled={!!m} onClick={() => acao(() => ok(sb.rpc('jor_marcar_ponto', { p_colab: c.id, p_tipo: t })), 'Ponto registrado.')}>{l}{m ? ` · ${horaRecife(m.instante)}` : ''}</button>
          })}</div>
        </Card>
      )}

      <KpiGrid>
        <Kpi label="Execução média" value={media ?? '—'} sub="0 a 100 · apoio à gestão" cor={media === null ? COR.cinza : media >= 85 ? COR.verde : media >= 65 ? '#B45309' : COR.vermelho} />
        <Kpi label="Horas realizadas" value={fmtMin(soma(x => x.a.trabalhado_min))} sub={`planejado ${fmtMin(soma(x => x.a.previsto_min))}`} />
        <Kpi label="Atrasos" value={dias.filter(x => x.a.atraso_min).length} sub={fmtMin(soma(x => x.a.atraso_min))} cor={COR.azul} />
        <Kpi label="Faltas no mês" value={dias.filter(x => x.a.falta).length} cor={COR.vermelho} />
        <Kpi label="Atestados no mês" value={atestados.length} sub={atestados.length ? `${atestados.reduce((s, o) => s + (o.dias || 1), 0)} dia(s)` : ''} cor={COR.azul} />
        <Kpi label="Banco de horas" value={fmtMin(saldo.saldo)} sub={saldo.vencendo30 ? `${fmtMin(saldo.vencendo30)} vencem em 30 dias` : ''} cor={saldo.saldo < 0 ? COR.vermelho : COR.verde} />
      </KpiGrid>

      <Card title="Próximos dias">
        {!proximos.length ? <Vazio>Sem escala publicada.</Vazio> : <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>{proximos.map(i => (
          <div key={i.data} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px', fontSize: 12, minWidth: 92, background: i.tipo === 'trabalho' ? undefined : 'var(--bg)' }}>
            <b>{DIAS[diaSemana(i.data)]} {ddmm(i.data)}</b><div>{i.tipo === 'trabalho' ? `${i.inicio}–${i.fim}` : i.tipo}</div>
          </div>
        ))}</div>}
      </Card>

      <Card title="Tendência de execução">
        <Linha pontos={comScore.map(x => ({ x: ddmm(x.d), y: x.a.score || 0 }))} fmt={v => v.toFixed(0)} />
      </Card>

      <Card title="Análise diária — planejado × realizado">
        {!dias.length ? <Vazio>Nada apurado no mês.</Vazio> : (
          <Table min={760}>
            <thead><tr><Th>Dia</Th><Th>Planejado</Th><Th>Realizado</Th><Th right>Trabalhado</Th><Th right>Score</Th><Th>Fatos</Th></tr></thead>
            <tbody>{[...dias].reverse().map(({ d, a, item }) => <tr key={d} style={{ borderTop: '1px solid var(--border)' }}>
              <Td bold>{DIAS[diaSemana(d)]} {ddmm(d)}</Td><Td>{item?.tipo === 'trabalho' ? `${item.inicio}–${item.fim}` : item?.tipo || '—'}</Td>
              <Td>{a.entrada ? `${a.entrada}–${a.saida || '…'}` : a.situacao}</Td><Td right>{fmtMin(a.trabalhado_min)}</Td><Td right bold>{a.score ?? '—'}</Td>
              <Td style={{ fontSize: 11.5 }}>{!a.desvios.length ? '✓ sem desvios' : a.desvios.map((x, i) => <div key={i}>• <b>{NOME_DESVIO[x.tipo]}</b> (−{x.peso}): {x.fato}{x.justificativa ? ` — ${x.justificativa}` : ''}</div>)}</Td>
            </tr>)}</tbody>
          </Table>
        )}
      </Card>

      <Card title="Extrato do banco de horas">
        {!mov.length ? <Vazio>Sem movimentos.</Vazio> : (
          <Table min={520}>
            <thead><tr><Th>Data</Th><Th>Tipo</Th><Th>Descrição</Th><Th right>Horas</Th><Th>Vence em</Th></tr></thead>
            <tbody>{mov.map(m => <tr key={m.id} style={{ borderTop: '1px solid var(--border)' }}><Td>{ddmmaaaa(m.data)}</Td><Td>{m.tipo}</Td><Td>{m.descricao || '—'}</Td><Td right bold cor={m.minutos < 0 ? COR.vermelho : COR.verde}>{fmtMin(m.minutos)}</Td><Td>{m.vence_em ? ddmmaaaa(m.vence_em) : '—'}</Td></tr>)}</tbody>
          </Table>
        )}
      </Card>
    </div>
  )
}
