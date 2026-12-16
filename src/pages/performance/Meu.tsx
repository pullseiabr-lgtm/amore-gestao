import { useEffect, useState } from 'react'
import { brl } from '../../lib/beneficiamento'
import { addDias } from '../../lib/jornada'
import { CFG_IC_PADRAO, atingimento, classeIC, indiceComprometimento, resumirVendas } from '../../lib/performance'
import { Card, Field, Kpi, KpiGrid, Linha, Modal, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { COR_ATING, NOME_EVENTO, NOME_META, dmy, fmtPct, intervalo, jornadasDe, ok, sb } from './dados'
import type { PCtx } from './dados'

const ST: Record<string, string> = { pendente: 'aguardando validação', confirmado: 'confirmado', contestado: 'em contestação', anulado: 'anulado' }
const ST_PREMIO: Record<string, string> = { pendente_validacao: 'pendente de validação', aprovado: 'aprovado', pago: 'pago', negado: 'negado' }

export default function MeuTab({ j, p, unidade, hoje, acao }: PCtx) {
  const c = j.meuColab
  const [rank, setRank] = useState<any[] | null>(null)
  const [cont, setCont] = useState<{ id: string; texto: string } | null>(null)
  const { ini, fim } = intervalo('mes', hoje)
  useEffect(() => {
    if (!c) return; let vivo = true
    sb.rpc('perf_ranking', { p_unidade: unidade, p_inicio: ini, p_fim: fim }).then((r: any) => { if (vivo) setRank(r.data || []) })
    return () => { vivo = false }
  }, [c?.id, unidade, ini, fim, p.pontos])
  if (!c) return <Card title="Minha performance"><Vazio>Seu login não está ligado a um cadastro de colaborador. Fale com o gestor.</Vazio></Card>

  const meus = p.pontos.filter(x => x.colab_id === c.id)
  const doMes = meus.filter(x => x.data >= ini && x.data <= fim)
  const pts = doMes.filter(x => x.status === 'confirmado').reduce((s, x) => s + x.pontos, 0)
  const pend = doMes.filter(x => x.status === 'pendente').reduce((s, x) => s + x.pontos, 0)
  const ic = indiceComprometimento(c.id, jornadasDe(j).filter(x => x.data >= addDias(hoje, -30)), j.ocorrencias, hoje, { ...CFG_IC_PADRAO, tolerancia_min: p.config.tolerancia_min ?? CFG_IC_PADRAO.tolerancia_min })
  const cls = classeIC(ic.ic)
  const vendasMes = p.vendas.filter(v => v.colab_id === c.id && v.data >= ini && v.data <= fim)
  const vendasHoje = p.vendas.filter(v => v.colab_id === c.id && v.data === hoje)
  const rv = resumirVendas(vendasMes)
  const metasInd = p.metas.filter(m => m.escopo === 'colaborador' && m.colab_id === c.id && m.tipo === 'faturamento' && m.periodo === 'dia')
  const vigentes = metasInd.filter(m => (!m.inicio || m.inicio <= hoje) && (!m.fim || m.fim >= hoje))
  const metaHoje = vigentes.find(m => m.inicio === hoje && m.fim === hoje)?.valor ?? vigentes[0]?.valor ?? null
  const realHoje = resumirVendas(vendasHoje).faturamento
  const estrategicos = p.produtos.filter(x => x.estrategico)
  const vendidosEstr = vendasMes.filter(v => v.status === 'valida' && estrategicos.some(x => x.nome.toLowerCase() === v.produto.toLowerCase())).reduce((s, v) => s + v.qtd, 0)
  const metasColetivas = p.metas.filter(m => m.unidade === unidade && ['loja', 'setor', 'produto', 'categoria'].includes(m.escopo) && !(m.periodo === 'dia' && m.inicio && m.inicio === m.fim))
  const ativas = p.campanhas.filter(x => x.status === 'ativa' && x.inicio <= hoje && x.fim >= hoje)
  const semanas = Array.from({ length: 8 }, (_, i) => { const f = addDias(hoje, -7 * (7 - i)), a = addDias(f, -6); return { x: f.slice(8) + '/' + f.slice(5, 7), y: meus.filter(m => m.status === 'confirmado' && m.data >= a && m.data <= f).reduce((s, m) => s + m.pontos, 0) } })
  const minhasPremios = p.premios.filter(x => x.colab_id === c.id)
  const minhasCont = p.contestacoes.filter(x => x.colab_id === c.id)

  const enviar = () => acao(async () => {
    if (!cont) return
    await ok(sb.rpc('perf_contestar', { p_ponto: cont.id, p_texto: cont.texto }))
    setCont(null)
  }, 'Contestação enviada ao gestor.')

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card title={`Minha performance — ${c.nome}`}>
        <KpiGrid>
          <Kpi label="Pontos no mês" value={pts} sub={pend ? `${pend > 0 ? '+' : ''}${pend} aguardando validação` : 'confirmados'} cor={COR.verde} />
          <Kpi label="Índice de Comprometimento" value={ic.ic ?? '—'} sub={cls.nome} cor={cls.cor} />
          <Kpi label="Meu faturamento no mês" value={brl(rv.faturamento)} sub={rv.ticket != null ? `ticket ${brl(rv.ticket)}` : undefined} cor={COR.azul} />
          <Kpi label="Produtos estratégicos" value={vendidosEstr} sub="unidades no mês" cor={COR.ouro} />
        </KpiGrid>
      </Card>

      <Card title="Minhas metas">
        {metaHoje != null && <div style={{ marginBottom: 10 }}>
          <div style={{ fontSize: 12.5, fontWeight: 700 }}>Meta de vendas de hoje: {brl(realHoje)} de {brl(metaHoje)} ({fmtPct((atingimento(realHoje, metaHoje) || 0) * 100, 0)})</div>
          <div style={{ background: 'var(--bg)', borderRadius: 8, height: 14, overflow: 'hidden' }}><div style={{ width: `${Math.min(100, (atingimento(realHoje, metaHoje) || 0) * 100)}%`, height: '100%', background: COR_ATING(atingimento(realHoje, metaHoje)) }} /></div>
          <div style={{ fontSize: 11, color: 'var(--muted)' }}>A meta considera as horas da sua escala.</div></div>}
        {!metaHoje && !metasColetivas.length && <Vazio>Seu gestor ainda não definiu metas para você.</Vazio>}
        {metasColetivas.length > 0 && <Table min={420}><thead><tr><Th>Meta da loja/setor</Th><Th>Alvo</Th><Th right>Meta</Th></tr></thead><tbody>
          {metasColetivas.slice(0, 10).map(m => <tr key={m.id} style={{ borderTop: '1px solid var(--border)' }}><Td>{NOME_META[m.tipo] || m.tipo}</Td><Td>{m.escopo === 'produto' ? m.produto : m.escopo === 'categoria' ? m.categoria : m.escopo === 'setor' ? m.setor : 'Loja'}</Td><Td right>{['faturamento', 'ticket'].includes(m.tipo) ? brl(m.valor, 0) : m.valor}</Td></tr>)}
        </tbody></Table>}
      </Card>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 12 }}>
        <Card title="Ranking do meu setor">
          {rank === null ? <Vazio>Carregando…</Vazio> : !rank.length ? <Vazio>Sem ranking.</Vazio> : rank.map((r, i) => <div key={r.colab_id} style={{ display: 'flex', gap: 8, padding: '5px 0', borderTop: i ? '1px solid var(--border)' : undefined, fontWeight: r.eu ? 800 : 400, background: r.eu ? '#fff7ed' : undefined }}>
            <span style={{ width: 28 }}>{['🥇', '🥈', '🥉'][i] && r.pontos > 0 ? ['🥇', '🥈', '🥉'][i] : `${i + 1}º`}</span><span style={{ flex: 1 }}>{r.nome}{r.eu ? ' (você)' : ''}</span><b>{r.pontos} pts</b></div>)}
          <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>Só colegas do mesmo setor, para a comparação ser justa.</div>
        </Card>
        <Card title="Desafios e próximas conquistas">
          {!ativas.length ? <Vazio>Nenhum desafio ativo agora.</Vazio> : ativas.map(a => { const proxima = [...a.tiers].sort((x, y) => x.min_pontos - y.min_pontos).find(t => t.min_pontos > pts); const ptsC = meus.filter(m => m.status === 'confirmado' && m.data >= a.inicio && m.data <= a.fim).reduce((s, m) => s + m.pontos, 0)
            const prox = [...a.tiers].sort((x, y) => x.min_pontos - y.min_pontos).find(t => t.min_pontos > ptsC)
            return <div key={a.id} style={{ borderTop: '1px solid var(--border)', padding: '8px 0', fontSize: 13 }}><b>{a.nome}</b> · até {dmy(a.fim)}<div>{a.tiers.map(t => `${t.nome}: ${t.min_pontos} pts → ${brl(t.valor, 0)}`).join(' · ')}</div>
              <div style={{ color: COR.azul }}>{prox ? `Faltam ${prox.min_pontos - ptsC} pontos para "${prox.nome}"` : 'Você já alcançou a última faixa 🎉'} (você tem {ptsC} nesta campanha){a.min_ic > 0 ? ` · exige Índice de Comprometimento ≥ ${a.min_ic}` : ''}</div>{void proxima}</div> })}
        </Card>
      </div>

      <Card title="Evolução semanal (pontos confirmados)">{semanas.some(s => s.y) ? <Linha pontos={semanas} fmt={v => String(Math.round(v))} /> : <Vazio>Ainda sem pontos confirmados.</Vazio>}</Card>

      <Card title="Meus pontos">
        {!meus.length ? <Vazio>Nenhum ponto lançado ainda.</Vazio> : <Table min={640}><thead><tr><Th>Data</Th><Th>Evento</Th><Th>Detalhe</Th><Th right>Pts</Th><Th>Situação</Th><Th /></tr></thead><tbody>
          {[...meus].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 60).map(x => <tr key={x.id} style={{ borderTop: '1px solid var(--border)', opacity: x.status === 'anulado' ? .5 : 1 }}>
            <Td>{dmy(x.data)}</Td><Td>{NOME_EVENTO[x.evento] || x.evento}</Td><Td>{x.descricao}</Td><Td right bold cor={x.pontos < 0 ? COR.vermelho : COR.verde}>{x.pontos > 0 ? '+' : ''}{x.pontos}</Td><Td>{ST[x.status]}{x.decisao_motivo ? <div style={{ fontSize: 10.5, color: 'var(--muted)' }}>{x.decisao_motivo}</div> : null}</Td>
            <Td right>{(x.status === 'pendente' || x.status === 'confirmado') && <button className="btn bo bsm" onClick={() => setCont({ id: x.id, texto: '' })}>Contestar</button>}</Td></tr>)}
        </tbody></Table>}
        {minhasCont.length > 0 && <div style={{ marginTop: 8, fontSize: 12 }}><b>Minhas contestações:</b>{minhasCont.map(m => <div key={m.id}>• “{m.texto}” — {m.status === 'aberta' ? 'aguardando o gestor' : `${m.status}: ${m.resposta}`}</div>)}</div>}
      </Card>

      <Card title="Minhas premiações">
        {!minhasPremios.length ? <Vazio>Nenhuma premiação ainda.</Vazio> : <Table min={460}><thead><tr><Th>Campanha</Th><Th right>Valor</Th><Th>Situação</Th></tr></thead><tbody>
          {minhasPremios.map(x => <tr key={x.id} style={{ borderTop: '1px solid var(--border)' }}><Td>{p.campanhas.find(c2 => c2.id === x.campanha_id)?.nome}</Td><Td right bold>{brl(x.valor_conquistado || x.valor_pendente, 0)}</Td><Td>{ST_PREMIO[x.status]}{x.pago_em ? ` em ${dmy(x.pago_em)}` : ''}</Td></tr>)}
        </tbody></Table>}
      </Card>

      {cont && <Modal title="Contestar pontuação" onClose={() => setCont(null)} footer={<><button className="btn bo" onClick={() => setCont(null)}>Cancelar</button><button className="btn bp" onClick={enviar}>Enviar ao gestor</button></>}>
        <Field label="Explique o motivo (o gestor responde)"><textarea className="inp" rows={4} value={cont.texto} onChange={e => setCont({ ...cont, texto: e.target.value })} style={{ width: '100%' }} /></Field></Modal>}
    </div>
  )
}
