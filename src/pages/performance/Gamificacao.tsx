import { useEffect, useState } from 'react'
import { EXPEDIENTE_PADRAO, SETORES, proporDesempenho, proporDisciplina, resumirVendas } from '../../lib/performance'
import { addDias } from '../../lib/jornada'
import { Card, Field, Kpi, KpiGrid, Modal, NumInp, Row, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { EIXO_DISCIPLINA, NOME_EVENTO, dmy, entre, intervalo, jornadasDe, ok, sb, setorKey } from './dados'
import type { PCtx } from './dados'

const MEDALHA = ['🥇', '🥈', '🥉']
void EXPEDIENTE_PADRAO

export default function GamificacaoTab({ j, p, unidade, hoje, editor, acao }: PCtx) {
  const m0 = intervalo('mes', hoje)
  const [ini, setIni] = useState(m0.ini)
  const [fim, setFim] = useState(m0.fim)
  const [rank, setRank] = useState<any[] | null>(null)
  const [recusa, setRecusa] = useState<{ ids: string[]; motivo: string } | null>(null)
  const [man, setMan] = useState({ colab: '', pontos: 0, motivo: '' })
  const [apur, setApur] = useState<{ n: number; sem: number; fora: number; pulados: number } | null>(null)
  const [resp, setResp] = useState<Record<string, string>>({})
  const [regras, setRegras] = useState<Record<string, number>>({})
  const gente = j.colaboradores.filter(c => c.unidade === unidade && c.ativo)
  const nome = (id: string) => j.colaboradores.find(c => c.id === id)?.nome || '—'

  useEffect(() => {
    let vivo = true; setRank(null)
    sb.rpc('perf_ranking', { p_unidade: unidade, p_inicio: ini, p_fim: fim }).then((r: any) => { if (vivo) setRank(r.data || []) })
    return () => { vivo = false }
  }, [unidade, ini, fim, p.pontos])

  const doPeriodo = p.pontos.filter(x => x.unidade === unidade && x.data >= ini && x.data <= fim)
  const pendentes = p.pontos.filter(x => x.unidade === unidade && x.status === 'pendente')
  const contest = p.contestacoes.filter(c => c.status === 'aberta' && gente.some(g => g.id === c.colab_id))
  const eventos = (id: string) => new Set(doPeriodo.filter(x => x.colab_id === id && x.status === 'confirmado').map(x => x.evento))
  const emblemas = (id: string) => { const e = eventos(id); return [e.has('meta_individual') && '🎯 Meta batida', e.has('venda_estrategica') && '⭐ Estratégico', e.has('zero_erros') && '✅ Zero erros', e.has('produtividade_padrao') && '⚙️ Produtividade', e.has('pontualidade') && '⏰ Pontual'].filter(Boolean) as string[] }
  const vendasPer = entre(p.vendas, ini, fim).filter(v => v.unidade === unidade)
  const campeao = (setor: string) => { let melhor: { id: string; v: number } | null = null; gente.filter(c => setorKey(j, c.id) === setor).forEach(c => { const v = resumirVendas(vendasPer.filter(x => x.colab_id === c.id)).faturamento; if (v > 0 && (!melhor || v > melhor.v)) melhor = { id: c.id, v } }); return melhor as { id: string; v: number } | null }
  const porSetor = (rank || []).reduce<Record<string, any[]>>((a, r) => { (a[r.setor || 'Sem setor'] ||= []).push(r); return a }, {})

  // apuração: propostas de pontos (sempre PENDENTES; o gestor valida)
  const apurar = () => acao(async () => {
    const ate = fim >= hoje ? hoje : addDias(fim, 1)   // disciplina só de dias encerrados
    const setorDe = (c: string) => setorKey(j, c)
    const ids = new Set(gente.map(c => c.id))
    const jorn = jornadasDe(j).filter(x => ids.has(x.colaborador_id))
    const regs = p.regras
    const d = proporDesempenho({ vendas: p.vendas.filter(v => v.unidade === unidade), produtos: p.produtos, indicadores: p.indicadores.filter(i => i.unidade === unidade), metas: p.metas.filter(m => m.unidade === unidade), jornadas: jorn, regras: regs, setorDe, desde: ini, ate: fim, unidade })
    const s = proporDisciplina({ jornadas: jorn, ocorrencias: j.ocorrencias.filter(o => ids.has(o.colaborador_id)), regras: regs, desde: ini, ate, tolerancia: p.config.tolerancia_min, setorDe })
    const linhas = [...d.pontos, ...s.pontos].filter(x => ids.has(x.colab_id)).map(x => ({ ...x, unidade, status: 'pendente' }))
    setApur({ n: linhas.length, sem: d.semAtribuicao, fora: d.foraDeRegra, pulados: s.puladosPorAnalise })
    for (let i = 0; i < linhas.length; i += 300) await ok(sb.from('perf_pontos').upsert(linhas.slice(i, i + 300), { onConflict: 'colab_id,data,evento,ref', ignoreDuplicates: true }))
  }, 'Apuração gerada: valide os pontos pendentes abaixo.')

  const decidir = (ids: string[], aprovar: boolean, motivo = '') => acao(async () => {
    for (let i = 0; i < ids.length; i += 400) await ok(sb.rpc('perf_decidir_lote', { p_ids: ids.slice(i, i + 400), p_aprovar: aprovar, p_motivo: motivo }))
    setRecusa(null)
  }, aprovar ? 'Pontos confirmados.' : 'Pontos anulados.')

  const lancarManual = () => acao(async () => {
    if (!man.colab || !man.pontos || !man.motivo.trim()) throw new Error('Informe colaborador, pontos e motivo.')
    await ok(sb.from('perf_pontos').insert({ colab_id: man.colab, unidade, data: hoje, evento: 'manual', pontos: Math.round(man.pontos), origem: 'manual', ref: String(Date.now()), descricao: man.motivo.trim(), status: 'pendente' }))
    setMan({ colab: '', pontos: 0, motivo: '' })
  }, 'Lançamento criado como pendente.')

  const [regrasAbertas, setRegrasAbertas] = useState(false)
  const salvarRegras = () => acao(async () => {
    const linhas = Object.entries(regras).map(([k, pontos]) => { const [evento, setor] = k.split('|'); return { evento, setor, pontos: Math.round(pontos), ativo: true } })
    if (linhas.length) await ok(sb.from('perf_regras').upsert(linhas, { onConflict: 'evento,setor' }))
    setRegras({}); setRegrasAbertas(false)
  }, 'Regras salvas.')

  const totalPend = pendentes.reduce((s, x) => s + x.pontos, 0)
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card title="Período">
        <Row>
          <Field label="De" w={160}><input className="inp" type="date" value={ini} onChange={e => e.target.value && setIni(e.target.value)} /></Field>
          <Field label="Até" w={160}><input className="inp" type="date" value={fim} onChange={e => e.target.value && setFim(e.target.value)} /></Field>
          {editor && <div style={{ alignSelf: 'end' }}><button className="btn bp" onClick={apurar}>⚙️ Apurar pontos do período</button></div>}
        </Row>
        {apur && <div style={{ fontSize: 12.5 }}>Apuração: <b>{apur.n}</b> propostas (as já existentes não duplicam). {apur.sem > 0 && <>⚠️ {apur.sem} venda(s) sem responsável não pontuam. </>}{apur.fora > 0 && <>⚠️ {apur.fora} venda(s) de produto sem estoque/abaixo do custo não pontuam. </>}{apur.pulados > 0 && <>⏸️ {apur.pulados} dia(s) com ocorrência em aberto aguardam análise.</>}</div>}
        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Toda pontuação nasce <b>pendente</b> e só conta no ranking e na premiação depois que o gestor valida. Pontos de disciplina não substituem medida disciplinar trabalhista nem geram desconto salarial.</div>
      </Card>

      <KpiGrid>
        <Kpi label="Pontos confirmados" value={doPeriodo.filter(x => x.status === 'confirmado').reduce((s, x) => s + x.pontos, 0)} cor={COR.verde} />
        <Kpi label="Pendentes de validação" value={pendentes.length} sub={`${totalPend} pts`} cor={COR.ouro} />
        <Kpi label="Contestações abertas" value={contest.length} cor={contest.length ? COR.vermelho : COR.cinza} />
      </KpiGrid>

      <Card title="Ranking por setor (funções diferentes não são comparadas entre si)">
        {rank === null ? <Vazio>Carregando…</Vazio> : !rank.length ? <Vazio>Sem colaboradores cadastrados nesta unidade.</Vazio> : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 12 }}>
            {Object.entries(porSetor).map(([s, l]) => <div key={s}><div style={{ fontWeight: 800, fontSize: 13, marginBottom: 4 }}>{SETORES.find(x => x.id === s)?.nome || s}</div>
              {l.map((r, i) => <div key={r.colab_id} style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '5px 0', borderTop: '1px solid var(--border)', fontSize: 13 }}>
                <span style={{ width: 26 }}>{r.pontos > 0 && MEDALHA[i] ? MEDALHA[i] : `${i + 1}º`}</span><span style={{ flex: 1 }}>{r.nome}<div style={{ fontSize: 10.5, color: 'var(--muted)' }}>{emblemas(r.colab_id).join(' · ') || ''}{(() => { const c = campeao(setorKey(j, r.colab_id) || ''); return c && c.id === r.colab_id ? ' 🏆 Campeão de vendas' : '' })()}</div></span><b>{r.pontos} pts</b></div>)}
            </div>)}
          </div>)}
      </Card>

      {editor && <Card title={`Validar pontuação (${pendentes.length} pendentes)`} right={pendentes.length > 0 && <><button className="btn bp bsm" onClick={() => confirm(`Confirmar os ${pendentes.length} pontos pendentes?`) && decidir(pendentes.map(x => x.id), true)}>✅ Confirmar todos</button> <button className="btn bo bsm" onClick={() => setRecusa({ ids: pendentes.map(x => x.id), motivo: '' })}>Recusar todos</button></>}>
        {!pendentes.length ? <Vazio>Nada pendente.</Vazio> : <Table min={720}><thead><tr><Th>Data</Th><Th>Colaborador</Th><Th>Evento</Th><Th>Detalhe</Th><Th right>Pts</Th><Th /></tr></thead><tbody>
          {[...pendentes].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 120).map(x => <tr key={x.id} style={{ borderTop: '1px solid var(--border)' }}>
            <Td>{dmy(x.data)}</Td><Td>{nome(x.colab_id)}</Td><Td>{NOME_EVENTO[x.evento] || x.evento}{EIXO_DISCIPLINA.includes(x.evento) ? ' 🕒' : ''}</Td><Td>{x.descricao}</Td>
            <Td right bold cor={x.pontos < 0 ? COR.vermelho : COR.verde}>{x.pontos > 0 ? '+' : ''}{x.pontos}</Td>
            <Td right><button className="btn bo bsm" onClick={() => decidir([x.id], true)}>✅</button> <button className="btn bo bsm" onClick={() => setRecusa({ ids: [x.id], motivo: '' })}>✖</button></Td></tr>)}
        </tbody></Table>}
        {pendentes.length > 120 && <div style={{ fontSize: 11, color: 'var(--muted)' }}>Mostrando 120 de {pendentes.length}; use “Confirmar todos”.</div>}
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>Você não valida a própria pontuação: o sistema barra. 🕒 = eixo Disciplina, Assiduidade e Comprometimento.</div>
      </Card>}

      {editor && contest.length > 0 && <Card title="Contestações dos colaboradores">
        {contest.map(c => { const pt = p.pontos.find(x => x.id === c.ponto_id); return <div key={c.id} style={{ borderTop: '1px solid var(--border)', padding: '8px 0', fontSize: 13 }}>
          <b>{nome(c.colab_id)}</b> contesta {pt ? `${NOME_EVENTO[pt.evento] || pt.evento} de ${dmy(pt.data)} (${pt.pontos} pts)` : 'uma pontuação'}: “{c.texto}”
          <div style={{ display: 'flex', gap: 6, marginTop: 6 }}><input className="inp" placeholder="Resposta ao colaborador (obrigatória)" value={resp[c.id] || ''} onChange={e => setResp({ ...resp, [c.id]: e.target.value })} />
            <button className="btn bo bsm" onClick={() => acao(() => ok(sb.rpc('perf_decidir_contestacao', { p_id: c.id, p_aceitar: true, p_resposta: resp[c.id] || '' })), 'Contestação aceita: pontuação anulada.')}>Aceitar</button>
            <button className="btn bo bsm" onClick={() => acao(() => ok(sb.rpc('perf_decidir_contestacao', { p_id: c.id, p_aceitar: false, p_resposta: resp[c.id] || '' })), 'Contestação recusada: pontuação mantida.')}>Recusar</button></div></div> })}
      </Card>}

      {editor && <Card title="Lançamento manual de pontos (ex.: desafio, reconhecimento)">
        <Row>
          <Field label="Colaborador" w={230}><select className="sel" value={man.colab} onChange={e => setMan({ ...man, colab: e.target.value })}><option value="">Escolha…</option>{gente.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
          <Field label="Pontos (use − para retirar)" w={170}><NumInp value={man.pontos} onChange={v => setMan({ ...man, pontos: v })} /></Field>
          <Field label="Motivo (obrigatório)"><input className="inp" value={man.motivo} onChange={e => setMan({ ...man, motivo: e.target.value })} /></Field>
          <div style={{ alignSelf: 'end' }}><button className="btn bp" onClick={lancarManual}>Lançar</button></div>
        </Row>
      </Card>}

      <Card title="Regras de pontuação" right={editor && <button className="btn bo bsm" onClick={() => setRegrasAbertas(true)}>✏️ Editar</button>}>
        <Table min={520}><thead><tr><Th>Evento</Th><Th>Setor</Th><Th right>Pontos</Th></tr></thead><tbody>
          {[...p.regras].sort((a, b) => (EIXO_DISCIPLINA.includes(a.evento) ? 1 : 0) - (EIXO_DISCIPLINA.includes(b.evento) ? 1 : 0)).map(r => <tr key={r.id} style={{ borderTop: '1px solid var(--border)' }}><Td>{NOME_EVENTO[r.evento] || r.evento}{EIXO_DISCIPLINA.includes(r.evento) ? ' 🕒' : ''}</Td><Td>{r.setor === '*' ? 'todos' : SETORES.find(s => s.id === r.setor)?.nome || r.setor}</Td><Td right bold cor={r.pontos < 0 ? COR.vermelho : COR.verde}>{r.pontos > 0 ? '+' : ''}{r.pontos}</Td></tr>)}
        </tbody></Table>
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>Parâmetros iniciais configuráveis por setor, para não favorecer um setor sobre outro. Não são penalidade trabalhista.</div>
      </Card>

      {recusa && <Modal title="Recusar pontuação" onClose={() => setRecusa(null)} footer={<><button className="btn bo" onClick={() => setRecusa(null)}>Cancelar</button><button className="btn bp" onClick={() => decidir(recusa.ids, false, recusa.motivo)}>Anular {recusa.ids.length}</button></>}>
        <Field label="Motivo (obrigatório, fica no histórico)"><input className="inp" value={recusa.motivo} onChange={e => setRecusa({ ...recusa, motivo: e.target.value })} /></Field></Modal>}

      {regrasAbertas && <Modal title="Editar pontos por evento" onClose={() => setRegrasAbertas(false)} footer={<><button className="btn bo" onClick={() => setRegrasAbertas(false)}>Cancelar</button><button className="btn bp" onClick={salvarRegras}>Salvar</button></>}>
        <div style={{ fontSize: 12, marginBottom: 8 }}>Valor geral de cada evento. Para um setor ter valor próprio, preencha a coluna do setor (vazio = usa o geral).</div>
        <Table min={520}><thead><tr><Th>Evento</Th><Th right>Geral</Th>{SETORES.map(s => <Th key={s.id} right>{s.nome}</Th>)}</tr></thead><tbody>
          {[...new Set(p.regras.map(r => r.evento))].map(ev => <tr key={ev} style={{ borderTop: '1px solid var(--border)' }}><Td>{NOME_EVENTO[ev] || ev}</Td>
            {['*', ...SETORES.map(s => s.id)].map(s => { const atual = p.regras.find(r => r.evento === ev && r.setor === s)?.pontos; const k = `${ev}|${s}`; return <Td key={s} right><input className="inp" type="number" style={{ width: 70, textAlign: 'right' }} value={regras[k] ?? atual ?? ''} placeholder="—" onChange={e => e.target.value !== '' && setRegras({ ...regras, [k]: Number(e.target.value) })} /></Td> })}</tr>)}
        </tbody></Table></Modal>}
    </div>
  )
}
