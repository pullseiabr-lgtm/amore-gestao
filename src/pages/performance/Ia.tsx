import { useState } from 'react'
import { addDias } from '../../lib/jornada'
import { brl } from '../../lib/beneficiamento'
import { CFG_IC_PADRAO, diagnosticar, indiceComprometimento, margemPctOf, porProduto, previsaoMes, relatorioFechamento, resumirVendas } from '../../lib/performance'
import { Card, Field, Row, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { dmy, diasDe, entre, fmtPct, horaDec, intervalo, jornadasDe, metaDoDia, ok, pesosUnidade, sb } from './dados'
import type { PCtx } from './dados'

const COR_SEV: Record<string, string> = { critico: '#B91C1C', atencao: '#B45309', info: '#16277A' }
const ROT_SEV: Record<string, string> = { critico: '🔴 Crítico', atencao: '🟠 Atenção', info: '🔵 Informação' }

export default function IaTab({ j, p, unidade, unidades, hoje, editor, acao }: PCtx) {
  const [dia, setDia] = useState(hoje)
  const [copiado, setCopiado] = useState(false)
  const pesos = pesosUnidade(p.vendas, unidade)
  const hora = dia === hoje ? horaDec() : 23.99
  const vend = (u: string, d: string) => p.vendas.filter(v => v.unidade === u && v.data === d)
  const metaDia = metaDoDia(p.metas, unidade, dia, 'loja', 'faturamento', () => true, pesos)
  const cfg = { ...CFG_IC_PADRAO, tolerancia_min: p.config.tolerancia_min ?? CFG_IC_PADRAO.tolerancia_min }
  const jor = jornadasDe(j)
  const gente = j.colaboradores.filter(c => c.unidade === unidade && c.ativo)
  const acompanhar = gente.map(c => ({ c, ic: indiceComprometimento(c.id, jor.filter(x => x.data >= addDias(dia, -30)), j.ocorrencias, dia, cfg) }))
    .filter(x => (x.ic.ic != null && x.ic.ic < 70) || x.ic.pendentes > 0)
    .map(x => ({ nome: x.c.nome, motivo: x.ic.ic != null && x.ic.ic < 70 ? `Índice de Comprometimento ${x.ic.ic} nos últimos 30 dias (atrasos: ${x.ic.atrasos}, faltas sem justificativa: ${x.ic.faltasInj}).` : `${x.ic.pendentes} ocorrência(s) aguardando decisão.` }))
  const alertas = diagnosticar({ unidade, data: dia, hora, vendasHoje: vend(unidade, dia), vendasMesmoDiaAnterior: vend(unidade, addDias(dia, -7)), metaFaturamentoDia: metaDia, metas: p.metas.filter(m => m.unidade === unidade), produtos: p.produtos, indicadoresHoje: p.indicadores.filter(i => i.unidade === unidade && i.data === dia), padraoPreparoMin: p.config.preparo_padrao_min, acompanhar })

  const mes = intervalo('mes', dia)
  const diasPass = diasDe(mes.ini, addDias(dia, -1)), diasRest = diasDe(dia, mes.fim)
  const fatAteOntem = entre(p.vendas, mes.ini, addDias(dia, -1)).filter(v => v.unidade === unidade && v.status === 'valida').reduce((s, v) => s + v.valor, 0)
  const prev = diasPass.length ? previsaoMes(fatAteOntem, diasPass, diasRest, pesos) : null
  const metaMes = diasDe(mes.ini, mes.fim).reduce((s, d) => s + (metaDoDia(p.metas, unidade, d, 'loja', 'faturamento', () => true, pesos) ?? 0), 0)
  const hojeR = resumirVendas(vend(unidade, dia)), ant = resumirVendas(vend(unidade, addDias(dia, -7)))
  const prods = porProduto(vend(unidade, dia), p.produtos)
  const texto = relatorioFechamento({ unidade, data: dia, hoje: hojeR, anterior: ant, metaDia, produtos: prods, alertas, previsaoMes: prev, metaMes: metaMes || null })

  const lojas = unidades.map(u => { const r = resumirVendas(vend(u, dia)); const m = metaDoDia(p.metas, u, dia, 'loja', 'faturamento', () => true, pesosUnidade(p.vendas, u)); return { u, r, m } })
  const catalogo = p.produtos.filter(x => x.ativo)
  const ult14 = porProduto(p.vendas.filter(v => v.unidade === unidade && v.data >= addDias(dia, -14) && v.data <= dia), p.produtos)
  const media = catalogo.length ? catalogo.reduce((s, x) => s + (ult14.find(l => l.produto.toLowerCase() === x.nome.toLowerCase())?.qtd || 0), 0) / catalogo.length : 0
  const crescer = catalogo.filter(x => (margemPctOf(x) ?? 0) >= 0.6 && x.disponivel && (ult14.find(l => l.produto.toLowerCase() === x.nome.toLowerCase())?.qtd || 0) < media)
  const abertos = p.alertas.filter(a => a.unidade === unidade && a.status === 'aberto')

  const salvar = () => acao(async () => {
    if (!alertas.length) throw new Error('Nenhum alerta para salvar.')
    await ok(sb.from('perf_alertas').upsert(alertas.map(a => ({ unidade, data: dia, tipo: a.tipo, severidade: a.severidade, titulo: a.titulo, detalhe: a.detalhe })), { onConflict: 'unidade,data,tipo,titulo', ignoreDuplicates: true }))
  }, 'Alertas registrados.')
  const copiar = async () => { try { await navigator.clipboard.writeText(texto); setCopiado(true); setTimeout(() => setCopiado(false), 2500) } catch { /* sem permissão de área de transferência */ } }

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card title="Amore Performance IA">
        <Row><Field label="Data analisada" w={170}><input className="inp" type="date" value={dia} onChange={e => e.target.value && setDia(e.target.value)} /></Field></Row>
        <div style={{ fontSize: 12, color: 'var(--muted)' }}>Diagnóstico por regras sobre vendas, metas, indicadores e jornada de <b>{unidade}</b>. Não usa modelo de linguagem: cada alerta mostra o número que o gerou. Nenhuma mensagem é disparada por aqui; o texto do fechamento é para você revisar e copiar.</div>
      </Card>

      <Card title={`Alertas e recomendações (${alertas.length})`} right={editor && alertas.length > 0 && <button className="btn bo bsm" onClick={salvar}>Registrar alertas do dia</button>}>
        {!alertas.length ? <Vazio>{hojeR.faturamento || p.vendas.some(v => v.unidade === unidade) ? 'Nenhum desvio relevante neste dia.' : 'Sem vendas lançadas: não há o que analisar ainda.'}</Vazio> : alertas.map((a, i) => (
          <div key={i} style={{ borderLeft: `4px solid ${COR_SEV[a.severidade]}`, padding: '6px 10px', marginBottom: 8, background: 'var(--bg)', borderRadius: 6 }}>
            <div style={{ fontWeight: 800, fontSize: 13 }}><span style={{ color: COR_SEV[a.severidade] }}>{ROT_SEV[a.severidade]}</span> · {a.titulo}</div>
            <div style={{ fontSize: 12.5 }}>{a.detalhe}</div></div>))}
      </Card>

      <Card title="Relatório de fechamento diário" right={<button className="btn bo bsm" onClick={copiar}>{copiado ? '✅ Copiado' : '📋 Copiar texto'}</button>}>
        <pre style={{ whiteSpace: 'pre-wrap', fontFamily: 'inherit', fontSize: 13, margin: 0 }}>{texto}</pre>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>Envio por WhatsApp: só depois de você validar o texto (regra do painel). Este botão apenas copia.</div>
      </Card>

      {lojas.length > 1 && <Card title="Comparativo entre lojas no dia"><Table min={520}><thead><tr><Th>Loja</Th><Th right>Faturamento</Th><Th right>% da meta</Th><Th right>Ticket</Th></tr></thead><tbody>
        {lojas.map(l => <tr key={l.u} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{l.u}</Td><Td right>{brl(l.r.faturamento)}</Td><Td right>{l.m ? fmtPct(l.r.faturamento / l.m * 100) : '—'}</Td><Td right>{l.r.ticket != null ? brl(l.r.ticket) : '—'}</Td></tr>)}
      </tbody></Table></Card>}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 12 }}>
        <Card title="Produtos do dia">
          {!prods.length ? <Vazio>Sem vendas.</Vazio> : <><div style={{ fontSize: 12.5 }}><b style={{ color: COR.verde }}>Melhores:</b> {prods.slice(0, 3).map(x => `${x.produto} (${x.qtd})`).join(', ')}</div>
            {prods.length > 3 && <div style={{ fontSize: 12.5 }}><b style={{ color: COR.vermelho }}>Menor saída:</b> {[...prods].reverse().slice(0, 3).map(x => `${x.produto} (${x.qtd})`).join(', ')}</div>}</>}
        </Card>
        <Card title="Previsão de fechamento do mês">
          {prev == null ? <Vazio>Precisa de ao menos 1 dia de vendas no mês.</Vazio> : <><div style={{ fontSize: 22, fontWeight: 800, color: COR.azul }}>{brl(prev)}</div>{metaMes > 0 && <div style={{ fontSize: 12.5 }}>{fmtPct(prev / metaMes * 100)} da meta de {brl(metaMes)}</div>}<div style={{ fontSize: 11, color: 'var(--muted)' }}>Ritmo dos dias já fechados, ponderado pelo dia da semana.</div></>}
        </Card>
        <Card title="Oportunidades de crescimento">
          {!crescer.length ? <Vazio>Nenhum produto de alta margem com saída abaixo da média nos últimos 14 dias.</Vazio> : <div style={{ fontSize: 12.5 }}>{crescer.slice(0, 5).map(x => `${x.nome} (${fmtPct((margemPctOf(x) ?? 0) * 100, 0)} de margem)`).join('; ')}. Vale campanha de venda adicional.</div>}
        </Card>
      </div>

      <Card title="Colaboradores que precisam de acompanhamento">
        {!acompanhar.length ? <Vazio>Ninguém com Índice de Comprometimento abaixo de 70 ou ocorrência pendente.</Vazio> : acompanhar.map(a => <div key={a.nome} style={{ borderTop: '1px solid var(--border)', padding: '6px 0', fontSize: 13 }}><b>{a.nome}</b> — {a.motivo}</div>)}
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>É um aviso para conversa e acompanhamento, não uma penalidade.</div>
      </Card>

      {abertos.length > 0 && <Card title="Alertas registrados em aberto (30 dias)">
        <Table min={560}><thead><tr><Th>Data</Th><Th>Gravidade</Th><Th>Alerta</Th>{editor && <Th />}</tr></thead><tbody>
          {abertos.slice(0, 30).map(a => <tr key={a.id} style={{ borderTop: '1px solid var(--border)' }}><Td>{dmy(a.data)}</Td><Td>{ROT_SEV[a.severidade]}</Td><Td>{a.titulo}</Td>{editor && <Td right><button className="btn bo bsm" onClick={() => acao(() => ok(sb.from('perf_alertas').update({ status: 'resolvido' }).eq('id', a.id)), 'Resolvido.')}>Marcar resolvido</button></Td>}</tr>)}
        </tbody></Table></Card>}
    </div>
  )
}
