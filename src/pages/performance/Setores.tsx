import { useState } from 'react'
import { brl } from '../../lib/beneficiamento'
import { INDICADORES, SETORES, ehBebida, ehSobremesa, resumirVendas } from '../../lib/performance'
import { Card, Field, Kpi, KpiGrid, NumInp, Row, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { entre, fmtPct, intervalo, jornadasDe, ok, sb } from './dados'
import type { PCtx, Per } from './dados'

export default function SetoresTab({ j, p, unidade, hoje, lanca, acao }: PCtx) {
  const [setor, setSetor] = useState<'frente' | 'balcao' | 'cozinha'>('frente')
  const [per, setPer] = useState<Per>('dia')
  const [ref, setRef] = useState(hoje)
  const [f, setF] = useState<any>({ data: hoje, colab: '', indicador: '', valor: 0, obs: '' })
  const { ini, fim } = intervalo(per, ref)
  const setorDoColab = (id: string) => { const n = (j.setores.find(s => s.id === j.colaboradores.find(c => c.id === id)?.setor_id)?.nome || '').toLowerCase(); return n.includes('coz') ? 'cozinha' : n.includes('balc') ? 'balcao' : n.includes('frente') || n.includes('sal') ? 'frente' : '' }
  const equipe = j.colaboradores.filter(c => c.unidade === unidade && c.ativo && setorDoColab(c.id) === setor)
  const jor = jornadasDe(j).filter(x => x.data >= ini && x.data <= fim)
  const horasDe = (ids: string[]) => jor.filter(x => ids.includes(x.colaborador_id)).reduce((s, x) => s + x.trabalhado_min, 0) / 60
  const vendas = entre(p.vendas, ini, fim).filter(v => v.unidade === unidade && (v.setor === setor || (v.colab_id && equipe.some(c => c.id === v.colab_id))))
  const inds = entre(p.indicadores, ini, fim).filter(i => i.unidade === unidade && i.setor === setor)
  const soma = (id: string, colab?: string) => inds.filter(i => i.indicador === id && (!colab || i.colab_id === colab)).reduce((s, i) => s + i.valor, 0)
  const media = (id: string, colab?: string) => { const l = inds.filter(i => i.indicador === id && (!colab || i.colab_id === colab)); return l.length ? l.reduce((s, i) => s + i.valor, 0) / l.length : null }
  const r = resumirVendas(vendas)
  const horas = horasDe(equipe.map(c => c.id))
  const det = INDICADORES[setor]

  const lancar = () => acao(async () => {
    if (!f.indicador) throw new Error('Escolha o indicador.')
    await ok(sb.from('perf_indicadores').insert({ unidade, data: f.data, colab_id: f.colab || null, setor, indicador: f.indicador, valor: f.valor, obs: f.obs.trim() || null }))
    setF({ ...f, valor: 0, obs: '' })
  }, 'Indicador lançado.')

  const pedidosPrazo = soma('pedidos_no_prazo'), pedidosTot = soma('pedidos_total')
  const linhaColab = (c: (typeof equipe)[number]) => {
    const vs = vendas.filter(v => v.colab_id === c.id), rr = resumirVendas(vs)
    const beb = vs.filter(v => v.status === 'valida' && ehBebida(v.categoria)).reduce((s, v) => s + v.qtd, 0)
    const sob = vs.filter(v => v.status === 'valida' && ehSobremesa(v.categoria)).reduce((s, v) => s + v.qtd, 0)
    const h = horasDe([c.id])
    return { c, rr, beb, sob, h, pratos: soma('pratos', c.id), erros: soma('erros', c.id), retr: soma('retrabalho', c.id), tempo: media('tempo_preparo', c.id) }
  }
  const linhas = equipe.map(linhaColab)

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card title="Setor">
        <Row>
          <Field label="Setor" w={170}><select className="sel" value={setor} onChange={e => setSetor(e.target.value as any)}>{SETORES.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></Field>
          <Field label="Período" w={130}><select className="sel" value={per} onChange={e => setPer(e.target.value as Per)}><option value="dia">Diário</option><option value="semana">Semanal</option><option value="mes">Mensal</option></select></Field>
          <Field label="Data" w={160}><input className="inp" type="date" value={ref} onChange={e => e.target.value && setRef(e.target.value)} /></Field>
        </Row>
        <div style={{ fontSize: 12, color: 'var(--muted)' }}>{setor === 'frente' ? 'Vender mais e proporcionar melhor experiência: atendimento que vira venda, fidelização e ticket.' : setor === 'balcao' ? 'Aumentar conversão, agilidade e vendas adicionais no atendimento presencial e na retirada.' : 'Produzir com eficiência, qualidade e controle de custo. Não se premia só velocidade: retrabalho, erros e desperdício pesam junto.'}</div>
        {!equipe.length && <div style={{ marginTop: 8, fontSize: 12.5, color: '#B45309' }}>Nenhum colaborador deste setor em {unidade}. O setor é reconhecido pelo nome do setor no cadastro de Escala &amp; Jornada (contendo “frente/salão”, “balcão” ou “cozinha”).</div>}
      </Card>

      <KpiGrid>
        {setor !== 'cozinha' && <><Kpi label="Faturamento" value={brl(r.faturamento)} tag="REAL" /><Kpi label="Ticket médio" value={r.ticket != null ? brl(r.ticket) : '—'} sub={`${r.pedidos} pedidos`} cor={COR.ouro} />
          <Kpi label="Venda adicional" value={r.pctAdicional != null ? fmtPct(r.pctAdicional * 100, 0) : '—'} cor={COR.azul} /></>}
        {setor === 'balcao' && <><Kpi label="Conversão" value={soma('atendimentos') > 0 ? fmtPct(Math.min(100, (soma('pedidos') || r.pedidos) / soma('atendimentos') * 100), 0) : '—'} sub="pedidos ÷ atendimentos" cor={COR.verde} />
          <Kpi label="Cancelados" value={r.canceladoQtd} sub={brl(r.canceladoValor)} cor={COR.vermelho} /></>}
        {setor === 'cozinha' && <>
          <Kpi label="Pratos produzidos" value={soma('pratos') || '—'} sub={horas > 0 && soma('pratos') ? `${(soma('pratos') / horas).toFixed(1)} por hora trabalhada` : 'lance pratos e escale a equipe'} cor={COR.azul} />
          <Kpi label="Tempo médio de preparo" value={media('tempo_preparo') != null ? media('tempo_preparo')!.toFixed(0) + ' min' : '—'} cor={COR.ouro} />
          <Kpi label="No prazo" value={pedidosTot > 0 ? fmtPct(pedidosPrazo / pedidosTot * 100, 0) : '—'} sub="pedidos entregues no prazo" cor={COR.verde} />
          <Kpi label="Retrabalho" value={soma('retrabalho')} cor={COR.vermelho} /><Kpi label="Desperdício" value={brl(soma('desperdicio'))} cor={COR.vermelho} />
          <Kpi label="CMV" value={r.cmvPct != null ? fmtPct(r.cmvPct * 100) : '—'} cor={COR.cinza} />
        </>}
        {setor !== 'cozinha' && <><Kpi label="Tempo" value={media(setor === 'frente' ? 'tempo_atendimento' : 'tempo_espera') != null ? media(setor === 'frente' ? 'tempo_atendimento' : 'tempo_espera')!.toFixed(1) + ' min' : '—'} sub={setor === 'frente' ? 'atendimento' : 'espera'} cor={COR.cinza} />
          <Kpi label="Erros" value={soma('erros')} cor={COR.vermelho} /></>}
      </KpiGrid>

      <Card title="Por colaborador (comparação só dentro do mesmo setor)">
        {!linhas.length ? <Vazio>Sem equipe neste setor.</Vazio> : setor === 'cozinha' ? (
          <Table min={720}><thead><tr><Th>Colaborador</Th><Th right>Horas</Th><Th right>Pratos</Th><Th right>Pratos/h</Th><Th right>Tempo médio</Th><Th right>Retrabalho</Th><Th right>Erros</Th></tr></thead><tbody>
            {linhas.map(l => <tr key={l.c.id} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{l.c.nome}</Td><Td right>{l.h.toFixed(1)}</Td><Td right>{l.pratos || '—'}</Td><Td right>{l.h > 0 && l.pratos ? (l.pratos / l.h).toFixed(1) : '—'}</Td><Td right>{l.tempo != null ? l.tempo.toFixed(0) + ' min' : '—'}</Td><Td right>{l.retr}</Td><Td right>{l.erros}</Td></tr>)}
          </tbody></Table>
        ) : (
          <Table min={760}><thead><tr><Th>Colaborador</Th><Th right>Faturamento</Th><Th right>Pedidos</Th><Th right>Ticket</Th><Th right>Adicional</Th><Th right>Bebidas</Th><Th right>Sobremesas</Th><Th right>Erros</Th></tr></thead><tbody>
            {[...linhas].sort((a, b) => b.rr.faturamento - a.rr.faturamento).map(l => <tr key={l.c.id} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{l.c.nome}</Td><Td right>{brl(l.rr.faturamento)}</Td><Td right>{l.rr.pedidos}</Td><Td right>{l.rr.ticket != null ? brl(l.rr.ticket) : '—'}</Td><Td right>{l.rr.pctAdicional != null ? fmtPct(l.rr.pctAdicional * 100, 0) : '—'}</Td><Td right>{l.beb}</Td><Td right>{l.sob}</Td><Td right>{l.erros}</Td></tr>)}
          </tbody></Table>
        )}
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>Quem trabalhou menos horas aparece com menos volume: a meta e a pontuação são ajustadas pelas horas efetivamente trabalhadas.</div>
      </Card>

      {lanca && <Card title={`Lançar indicador — ${SETORES.find(s => s.id === setor)?.nome}`}>
        <Row>
          <Field label="Data" w={150}><input className="inp" type="date" value={f.data} onChange={e => setF({ ...f, data: e.target.value })} /></Field>
          <Field label="Indicador" w={260}><select className="sel" value={f.indicador} onChange={e => setF({ ...f, indicador: e.target.value })}><option value="">Escolha…</option>{det.map(d => <option key={d.id} value={d.id}>{d.nome} ({d.un})</option>)}</select></Field>
          <Field label="Colaborador (opcional)" w={220}><select className="sel" value={f.colab} onChange={e => setF({ ...f, colab: e.target.value })}><option value="">Setor todo</option>{equipe.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
          <Field label="Valor" w={110}><NumInp value={f.valor} onChange={v => setF({ ...f, valor: v })} /></Field>
          <Field label="Observação"><input className="inp" value={f.obs} onChange={e => setF({ ...f, obs: e.target.value })} /></Field>
          <div style={{ alignSelf: 'end' }}><button className="btn bp" onClick={lancar}>Lançar</button></div>
        </Row>
        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>“Zero erros” só pontua se houver lançamento de erros no período (valor 0). Avaliações positivas e “produtividade dentro do padrão” (1 = sim) viram pontos na apuração.</div>
      </Card>}
    </div>
  )
}
