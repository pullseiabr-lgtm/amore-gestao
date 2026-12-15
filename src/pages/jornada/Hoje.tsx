import { addDias, ddmm, faltasCobertura, demandaDoPeriodo, fmtMin, hojeRecife, horaRecife, saldoBanco, NOME_DESVIO } from '../../lib/jornada'
import { Card, Kpi, KpiGrid, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { apurar, fatoresVenda, itensPublicados } from './dados'
import type { Ctx } from './JornadaPage'

export default function HojeTab({ b, unidade, papel }: Ctx) {
  const hoje = hojeRecife(), amanha = addDias(hoje, 1)
  const gente = b.colaboradores.filter(c => c.ativo && c.unidade === unidade)
  const pub = itensPublicados(b)
  const doDia = (d: string) => pub.filter(i => i.data === d && gente.some(c => c.id === i.colaborador_id))
  const hojeItens = doDia(hoje)
  const escalados = hojeItens.filter(i => i.tipo === 'trabalho')
  const folgas = hojeItens.filter(i => i.tipo !== 'trabalho')
  const apur = gente.map(c => ({ c, a: apurar(b, c.id, hoje, pub), item: hojeItens.find(i => i.colaborador_id === c.id) }))
  const trabalhando = apur.filter(x => ['trabalhando', 'intervalo', 'fora'].includes(x.a.situacao))
  const atrasados = apur.filter(x => x.a.atraso_min > b.regras.tolerancia_marcacao && x.a.situacao !== 'encerrado')
  const semEntrada = apur.filter(x => x.item?.tipo === 'trabalho' && !x.a.entrada && x.a.situacao !== 'justificado' && x.a.situacao !== 'futuro')
  const passou = apur.filter(x => x.a.previsto_min && x.a.trabalhado_min > x.a.previsto_min + b.regras.tolerancia_dia && x.a.situacao !== 'encerrado')
  const disponiveis = apur.filter(x => x.item?.tipo === 'folga')
  const cobertura = (d: string) => {
    const vagas = demandaDoPeriodo([d], b.dim, unidade, fatoresVenda(b, unidade))
    const faltas = faltasCobertura(doDia(d), vagas, b.colaboradores)
    return { vagas, faltas, pessoas: vagas.reduce((s, v) => s + v.pessoas, 0), falta: faltas.reduce((s, v) => s + v.falta, 0) }
  }
  const cob = cobertura(hoje), cobAm = cobertura(amanha)
  const setores = b.setores.filter(s => s.unidade === unidade && s.ativo)
  const nomeSetor = (id: string | null) => b.setores.find(s => s.id === id)?.nome || '—'

  // alertas de gestão
  const alertas: { cor: string; t: string }[] = []
  const temEscala = (d: string) => b.escalas.some(e => e.unidade === unidade && e.status === 'publicada' && d >= e.inicio && d <= e.fim)
  if (!temEscala(hoje)) alertas.push({ cor: COR.vermelho, t: 'Não há escala publicada para hoje nesta unidade.' })
  if (!temEscala(amanha)) alertas.push({ cor: COR.vermelho, t: 'Não há escala publicada para amanhã.' })
  else if (cobAm.falta) alertas.push({ cor: COR.vermelho, t: `Amanhã (${ddmm(amanha)}) faltam ${cobAm.falta} pessoa(s): ${cobAm.faltas.map(f => `${f.falta} em ${nomeSetor(f.setor_id)}`).join(', ')}.` })
  b.saidas.filter(s => !s.retorno && gente.some(c => c.id === s.colaborador_id)).forEach(s => alertas.push({ cor: COR.vermelho, t: `${gente.find(c => c.id === s.colaborador_id)!.nome} saiu às ${horaRecife(s.saida)} (${s.destino}) e não registrou retorno.` }))
  const ini30 = addDias(hoje, -30)
  for (const c of gente) {
    const faltas = b.jornadas.filter(j => j.colaborador_id === c.id && j.falta && j.data >= ini30).length
    const atest = b.ocorrencias.filter(o => o.colaborador_id === c.id && o.tipo === 'atestado' && o.data >= ini30).length
    if (faltas >= 3) alertas.push({ cor: '#B45309', t: `${c.nome}: ${faltas} faltas nos últimos 30 dias.` })
    if (atest >= 3 && ['admin', 'rh', 'gerente'].includes(papel)) alertas.push({ cor: '#B45309', t: `${c.nome}: ${atest} atestados nos últimos 30 dias.` })
    const extra = b.jornadas.filter(j => j.colaborador_id === c.id && j.data >= addDias(hoje, -7)).reduce((s, j) => s + j.extra_min, 0)
    if (extra >= 360) alertas.push({ cor: '#B45309', t: `${c.nome}: ${fmtMin(extra)} extras em 7 dias.` })
    const s = saldoBanco(b.banco.filter(m => m.colaborador_id === c.id), hoje)
    if (s.vencidos) alertas.push({ cor: COR.vermelho, t: `${c.nome}: ${fmtMin(s.vencidos)} de banco de horas vencidas.` })
    else if (s.vencendo30) alertas.push({ cor: '#B45309', t: `${c.nome}: ${fmtMin(s.vencendo30)} vencem em 30 dias — programar compensação.` })
    else if (s.saldo >= 600) alertas.push({ cor: COR.azul, t: `${c.nome}: saldo de ${fmtMin(s.saldo)} — há oportunidade de compensação.` })
  }
  const pendentes = b.solicitacoes.filter(s => s.status === 'pendente' && gente.some(c => c.id === s.colaborador_id)).length
  if (pendentes) alertas.push({ cor: COR.azul, t: `${pendentes} solicitação(ões) aguardando aprovação.` })

  const lista = (titulo: string, l: typeof apur, extra: (x: (typeof apur)[number]) => string) => (
    <Card title={`${titulo} (${l.length})`} pad={10}>
      {!l.length ? <Vazio>Ninguém.</Vazio> : l.map(x => (
        <div key={x.c.id} style={{ display: 'flex', justifyContent: 'space-between', gap: 8, padding: '5px 4px', borderBottom: '1px solid var(--border)', fontSize: 12.5 }}>
          <span>{x.c.nome} <span style={{ color: 'var(--muted)' }}>· {nomeSetor(x.item?.setor_id || x.c.setor_id)}</span></span><b style={{ whiteSpace: 'nowrap' }}>{extra(x)}</b>
        </div>
      ))}
    </Card>
  )

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <KpiGrid>
        <Kpi label="Cadastrados" value={gente.length} />
        <Kpi label="Escalados hoje" value={escalados.length} sub={`de ${cob.pessoas} necessários`} cor={COR.azul} />
        <Kpi label="Folgas / ausências" value={folgas.length} cor={COR.cinza} />
        <Kpi label="Pendência de cobertura" value={cob.falta} sub={cobAm.falta ? `amanhã: ${cobAm.falta}` : 'amanhã: ok'} cor={cob.falta ? COR.vermelho : COR.verde} />
        <Kpi label="Trabalhando agora" value={trabalhando.length} cor={COR.verde} />
        <Kpi label="Atrasados" value={atrasados.length} cor={atrasados.length ? COR.vermelho : COR.verde} />
      </KpiGrid>
      <Card title="Alertas">{!alertas.length ? <Vazio>Nada pedindo atenção agora.</Vazio> : <div style={{ display: 'grid', gap: 5 }}>{alertas.map((a, i) => <div key={i} style={{ borderLeft: `4px solid ${a.cor}`, padding: '4px 10px', fontSize: 12.5, background: 'var(--bg)' }}>{a.t}</div>)}</div>}</Card>
      <Card title={`Cobertura por setor — ${ddmm(hoje)}`}>
        {!setores.length ? <Vazio>Cadastre os setores e o dimensionamento em Cadastros.</Vazio> : (
          <Table min={420}>
            <thead><tr><Th>Setor</Th><Th right>Necessários</Th><Th right>Escalados</Th><Th right>Presentes</Th><Th right>Falta</Th></tr></thead>
            <tbody>{setores.map(s => {
              const nec = cob.vagas.filter(v => v.setor_id === s.id).reduce((a, v) => a + v.pessoas, 0)
              const esc = escalados.filter(i => i.setor_id === s.id)
              const pres = trabalhando.filter(x => esc.some(i => i.colaborador_id === x.c.id)).length
              const falta = cob.faltas.filter(f => f.setor_id === s.id).reduce((a, f) => a + f.falta, 0)
              return <tr key={s.id} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{s.nome}</Td><Td right>{nec}</Td><Td right>{esc.length}</Td><Td right>{pres}</Td><Td right bold cor={falta ? COR.vermelho : COR.verde}>{falta || '✓'}</Td></tr>
            })}</tbody>
          </Table>
        )}
      </Card>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 12 }}>
        {lista('Quem está trabalhando', trabalhando, x => `${x.a.entrada} · ${x.a.situacao === 'intervalo' ? 'em intervalo' : x.a.situacao === 'fora' ? 'fora da base' : fmtMin(x.a.trabalhado_min)}`)}
        {lista('Sem entrada', semEntrada, x => `previsto ${x.item!.inicio}`)}
        {lista('Atrasados', atrasados, x => `+${x.a.atraso_min} min`)}
        {lista('Disponíveis para cobertura (folga)', disponiveis, x => x.c.cargo || '')}
        {lista('Passaram da jornada', passou, x => `+${fmtMin(x.a.trabalhado_min - x.a.previsto_min)}`)}
        {lista('Ocorrências do dia', apur.filter(x => x.a.desvios.length), x => x.a.desvios.map(d => NOME_DESVIO[d.tipo]).join(', '))}
      </div>
    </div>
  )
}
