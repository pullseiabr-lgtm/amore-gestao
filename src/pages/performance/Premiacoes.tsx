import { useState } from 'react'
import { brl } from '../../lib/beneficiamento'
import { csv } from '../../lib/jornada'
import { CFG_IC_PADRAO, calcularPremios, indiceComprometimento } from '../../lib/performance'
import type { Tier } from '../../lib/performance'
import { Card, Field, KpiGrid, Kpi, Modal, NumInp, Row, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { baixar } from '../jornada/Indicadores'
import { dmy, jornadasDe, ok, sb } from './dados'
import type { PCtx } from './dados'

const TIPOS = [['individual', 'Individual'], ['equipe', 'Por equipe'], ['loja', 'Por loja'], ['produto', 'Por produto'], ['campanha', 'Por campanha'], ['produtividade', 'Por produtividade'], ['qualidade', 'Por qualidade']]
const ST: Record<string, string> = { pendente_validacao: 'pendente de validação', aprovado: 'aprovado', pago: 'pago', negado: 'negado' }
const tiersTxt = (t: Tier[]) => t.map(x => `${x.nome};${x.min_pontos};${x.valor}`).join('\n')
const parseTiers = (s: string): Tier[] => s.split('\n').map(l => l.split(';').map(x => x.trim())).filter(c => c.length >= 3 && c[0]).map(c => ({ nome: c[0], min_pontos: Number(c[1].replace(',', '.')) || 0, valor: Number(c[2].replace(',', '.')) || 0 }))

export default function PremiacoesTab({ j, p, unidade, hoje, editor, acao }: PCtx) {
  const camps = p.campanhas.filter(c => c.unidade === unidade || c.unidade === 'Todas')
  const [sel, setSel] = useState('')
  const [ed, setEd] = useState<any>(null)
  const [motivo, setMotivo] = useState<Record<string, string>>({})
  const gente = j.colaboradores.filter(c => c.unidade === unidade && c.ativo)
  const nome = (id: string) => j.colaboradores.find(c => c.id === id)?.nome || '—'
  const camp = camps.find(c => c.id === sel) || camps[0]

  const calculo = (() => {
    if (!camp) return []
    const pts = p.pontos.filter(x => x.unidade === unidade && x.data >= camp.inicio && x.data <= camp.fim)
    const soma = (st: string[]) => new Map(gente.map(c => [c.id, pts.filter(x => x.colab_id === c.id && st.includes(x.status)).reduce((s, x) => s + x.pontos, 0)]))
    const ate = camp.fim >= hoje ? hoje : addUm(camp.fim)
    const cfg = { ...CFG_IC_PADRAO, tolerancia_min: p.config.tolerancia_min ?? CFG_IC_PADRAO.tolerancia_min }
    const ic = new Map(gente.map(c => [c.id, indiceComprometimento(c.id, jornadasDe(j).filter(x => x.data >= camp.inicio), j.ocorrencias, ate, cfg).ic]))
    const base = gente.filter(c => !camp.setor || (j.setores.find(s => s.id === c.setor_id)?.nome || '').toLowerCase().includes(camp.setor === 'frente' ? 'frente' : camp.setor === 'balcao' ? 'balc' : 'coz'))
    return calcularPremios({ tiers: camp.tiers, min_ic: camp.min_ic, colabs: base, confirmados: soma(['confirmado']), pendentes: soma(['pendente']), ic }).map(r => ({ ...r, conf: soma(['confirmado']).get(r.colab_id) || 0, pend: soma(['pendente']).get(r.colab_id) || 0, ic: ic.get(r.colab_id) ?? null }))
  })()

  const salvarCamp = () => acao(async () => {
    const tiers = parseTiers(ed.tiersTxt)
    if (!ed.nome.trim() || !ed.inicio || !ed.fim) throw new Error('Informe nome e período de apuração.')
    if (!tiers.length) throw new Error('Informe ao menos uma faixa, no formato: nome;pontos mínimos;valor (uma por linha).')
    const row = { nome: ed.nome.trim(), unidade, tipo: ed.tipo, setor: ed.setor || null, inicio: ed.inicio, fim: ed.fim, tiers, min_ic: ed.min_ic, min_perf: 0, status: ed.status, obs: ed.obs?.trim() || null }
    if (ed.id) await ok(sb.from('perf_campanhas').update(row).eq('id', ed.id)); else await ok(sb.from('perf_campanhas').insert(row))
    setEd(null)
  }, 'Campanha salva.')

  const gravarCalculo = () => acao(async () => {
    if (!camp) return
    const jaDecididos = new Set(p.premios.filter(x => x.campanha_id === camp.id && x.status !== 'pendente_validacao').map(x => x.colab_id))
    const linhas = calculo.filter(r => !jaDecididos.has(r.colab_id) && (r.conquistado > 0 || r.pendente > 0)).map(r => ({ campanha_id: camp.id, colab_id: r.colab_id, valor_potencial: r.potencial, valor_conquistado: r.conquistado, valor_pendente: r.pendente, status: 'pendente_validacao', detalhe: { pontos_confirmados: r.conf, pontos_pendentes: r.pend, ic: r.ic, faixa: r.faixa, calculado_em: new Date().toISOString() } }))
    if (!linhas.length) throw new Error('Ninguém atingiu faixa ainda (ou todos já foram decididos).')
    await ok(sb.from('perf_premios').upsert(linhas, { onConflict: 'campanha_id,colab_id' }))
  }, 'Cálculo gravado: aprove cada premiação abaixo.')

  const decidir = (id: string, status: string, ref?: string) => acao(() => ok(sb.rpc('perf_decidir_premio', { p_id: id, p_status: status, p_motivo: motivo[id] || '', p_pago_ref: ref || null })), status === 'aprovado' ? 'Premiação aprovada.' : status === 'pago' ? 'Pagamento registrado.' : 'Premiação negada.')

  const premios = p.premios.filter(x => gente.some(g => g.id === x.colab_id))
  const tot = (st?: string) => premios.filter(x => !st || x.status === st).reduce((s, x) => s + (x.status === 'pendente_validacao' ? x.valor_conquistado + x.valor_pendente : x.valor_conquistado), 0)
  const exportar = () => baixar(`premiacoes-${unidade}-${hoje}.csv`, csv([['Campanha', 'Colaborador', 'Potencial', 'Conquistado', 'Pendente de validação', 'Status', 'Decidido por', 'Pago em', 'Referência'], ...premios.map(x => [camps.find(c => c.id === x.campanha_id)?.nome || p.campanhas.find(c => c.id === x.campanha_id)?.nome || '', nome(x.colab_id), x.valor_potencial, x.valor_conquistado, x.valor_pendente, ST[x.status], x.decidido_por || '', x.pago_em || '', x.pago_ref || '']) ]))

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ background: '#FEF3C7', border: '1px solid #F59E0B', borderRadius: 10, padding: '8px 12px', fontSize: 12.5 }}>⚖️ As regras trabalhistas, tributárias e de remuneração variável precisam ser validadas (contador/jurídico) antes de pagar premiação. Este módulo calcula e registra; <b>não paga</b> nem integra folha.</div>

      <Card title="Campanhas" right={editor && <button className="btn bp bsm" onClick={() => setEd({ nome: '', tipo: 'individual', setor: '', inicio: hoje.slice(0, 8) + '01', fim: hoje, min_ic: 70, status: 'ativa', obs: '', tiersTxt: 'Meta individual;200;50\nSupermeta;400;100\nMelhor do mês;600;150' })}>➕ Nova campanha</button>}>
        {!camps.length ? <Vazio>Nenhuma campanha. Crie uma com as faixas de pontos e valores.</Vazio> : <Table min={680}><thead><tr><Th>Campanha</Th><Th>Tipo</Th><Th>Período</Th><Th>Faixas</Th><Th right>IC mín.</Th><Th>Status</Th>{editor && <Th />}</tr></thead><tbody>
          {camps.map(c => <tr key={c.id} style={{ borderTop: '1px solid var(--border)', background: camp?.id === c.id ? '#fff7ed' : undefined, cursor: 'pointer' }} onClick={() => setSel(c.id)}>
            <Td bold>{c.nome}</Td><Td>{TIPOS.find(t => t[0] === c.tipo)?.[1]}</Td><Td>{dmy(c.inicio)} a {dmy(c.fim)}</Td><Td>{c.tiers.map(t => `${t.nome}: ${t.min_pontos} pts → ${brl(t.valor, 0)}`).join(' · ')}</Td><Td right>{c.min_ic}</Td><Td>{c.status}</Td>
            {editor && <Td right><button className="btn bo bsm" onClick={e => { e.stopPropagation(); setEd({ ...c, setor: c.setor || '', obs: c.obs || '', tiersTxt: tiersTxt(c.tiers) }) }}>✏️</button></Td>}</tr>)}
        </tbody></Table>}
      </Card>

      {camp && <Card title={`Cálculo — ${camp.nome}`} right={editor && <button className="btn bp bsm" onClick={gravarCalculo}>Gravar cálculo p/ aprovação</button>}>
        <div style={{ fontSize: 12, marginBottom: 8 }}>Critério: pontos <b>confirmados</b> no período e Índice de Comprometimento mínimo de <b>{camp.min_ic}</b>. Pontos ainda pendentes aparecem como “pendente de validação”.</div>
        {!calculo.length ? <Vazio>Sem colaboradores.</Vazio> : <Table min={820}><thead><tr><Th>Colaborador</Th><Th right>Pts confirmados</Th><Th right>Pts pendentes</Th><Th right>IC</Th><Th>Faixa</Th><Th right>Potencial</Th><Th right>Conquistado</Th><Th right>Pendente validação</Th></tr></thead><tbody>
          {[...calculo].sort((a, b) => b.conf - a.conf).map(r => <tr key={r.colab_id} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{nome(r.colab_id)}</Td><Td right>{r.conf}</Td><Td right>{r.pend}</Td>
            <Td right cor={r.elegivel ? undefined : COR.vermelho}>{r.ic ?? '—'}</Td><Td>{r.faixa || '—'}{!r.elegivel && <div style={{ fontSize: 10.5, color: COR.vermelho }}>{r.motivo}</div>}</Td>
            <Td right>{brl(r.potencial, 0)}</Td><Td right bold cor={COR.verde}>{brl(r.conquistado, 0)}</Td><Td right cor="#B45309">{brl(r.pendente, 0)}</Td></tr>)}
        </tbody></Table>}
      </Card>}

      <Card title="Aprovação e pagamento" right={<button className="btn bo bsm" onClick={exportar}>⬇️ CSV de custos</button>}>
        <KpiGrid>
          <Kpi label="Aguardando aprovação" value={brl(tot('pendente_validacao'), 0)} cor={COR.ouro} />
          <Kpi label="Aprovado a pagar" value={brl(tot('aprovado'), 0)} cor={COR.azul} />
          <Kpi label="Pago" value={brl(tot('pago'), 0)} cor={COR.verde} />
        </KpiGrid>
        {!premios.length ? <Vazio>Nenhuma premiação gravada ainda.</Vazio> : <div style={{ marginTop: 10 }}><Table min={820}><thead><tr><Th>Campanha</Th><Th>Colaborador</Th><Th right>Conquistado</Th><Th right>Pendente</Th><Th>Status</Th><Th>Histórico</Th>{editor && <Th />}</tr></thead><tbody>
          {[...premios].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(x => <tr key={x.id} style={{ borderTop: '1px solid var(--border)' }}>
            <Td>{p.campanhas.find(c => c.id === x.campanha_id)?.nome}</Td><Td bold>{nome(x.colab_id)}</Td><Td right>{brl(x.valor_conquistado, 0)}</Td><Td right>{brl(x.valor_pendente, 0)}</Td>
            <Td>{ST[x.status]}</Td><Td style={{ fontSize: 11 }}>{x.decidido_por ? `por ${x.decidido_por}` : ''}{x.pago_em ? ` · pago ${dmy(x.pago_em)}${x.pago_ref ? ` (${x.pago_ref})` : ''}` : ''}{x.motivo ? ` · ${x.motivo}` : ''}</Td>
            {editor && <Td right>{x.status === 'pendente_validacao' && <><input className="inp" placeholder="motivo (se negar)" value={motivo[x.id] || ''} onChange={e => setMotivo({ ...motivo, [x.id]: e.target.value })} style={{ width: 130, marginRight: 4 }} /><button className="btn bo bsm" onClick={() => decidir(x.id, 'aprovado')}>Aprovar</button> <button className="btn bo bsm" onClick={() => decidir(x.id, 'negado')}>Negar</button></>}
              {x.status === 'aprovado' && <><input className="inp" placeholder="ref. do pagamento" value={motivo[x.id] || ''} onChange={e => setMotivo({ ...motivo, [x.id]: e.target.value })} style={{ width: 130, marginRight: 4 }} /><button className="btn bp bsm" onClick={() => decidir(x.id, 'pago', motivo[x.id])}>Registrar pagamento</button></>}</Td>}</tr>)}
        </tbody></Table></div>}
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>Quem aprova não aprova a própria premiação. Cada decisão fica no histórico de auditoria.</div>
      </Card>

      {ed && <Modal title={ed.id ? 'Editar campanha' : 'Nova campanha'} onClose={() => setEd(null)} footer={<><button className="btn bo" onClick={() => setEd(null)}>Cancelar</button><button className="btn bp" onClick={salvarCamp}>Salvar</button></>}>
        <Row><Field label="Nome"><input className="inp" value={ed.nome} onChange={e => setEd({ ...ed, nome: e.target.value })} /></Field>
          <Field label="Modalidade" w={180}><select className="sel" value={ed.tipo} onChange={e => setEd({ ...ed, tipo: e.target.value })}>{TIPOS.map(t => <option key={t[0]} value={t[0]}>{t[1]}</option>)}</select></Field>
          <Field label="Setor (opcional)" w={150}><select className="sel" value={ed.setor} onChange={e => setEd({ ...ed, setor: e.target.value })}><option value="">Todos</option><option value="frente">Frente de loja</option><option value="balcao">Balcão</option><option value="cozinha">Cozinha</option></select></Field></Row>
        <Row><Field label="Início da apuração" w={160}><input className="inp" type="date" value={ed.inicio} onChange={e => setEd({ ...ed, inicio: e.target.value })} /></Field>
          <Field label="Fim da apuração" w={160}><input className="inp" type="date" value={ed.fim} onChange={e => setEd({ ...ed, fim: e.target.value })} /></Field>
          <Field label="Índice de Comprometimento mínimo" w={200} hint="0 = não exige"><NumInp value={ed.min_ic} onChange={v => setEd({ ...ed, min_ic: Math.round(v) })} /></Field>
          <Field label="Status" w={140}><select className="sel" value={ed.status} onChange={e => setEd({ ...ed, status: e.target.value })}><option value="rascunho">Rascunho</option><option value="ativa">Ativa</option><option value="encerrada">Encerrada</option></select></Field></Row>
        <Field label="Faixas de premiação (uma por linha: nome;pontos mínimos;valor em R$)"><textarea className="inp" rows={5} value={ed.tiersTxt} onChange={e => setEd({ ...ed, tiersTxt: e.target.value })} style={{ width: '100%', fontFamily: 'monospace' }} /></Field>
        <Field label="Critérios / observações (visíveis a quem tem acesso)"><textarea className="inp" rows={2} value={ed.obs} onChange={e => setEd({ ...ed, obs: e.target.value })} style={{ width: '100%' }} /></Field>
      </Modal>}
    </div>
  )
}
function addUm(d: string) { const t = new Date(d + 'T12:00:00Z'); t.setUTCDate(t.getUTCDate() + 1); return t.toISOString().slice(0, 10) }
