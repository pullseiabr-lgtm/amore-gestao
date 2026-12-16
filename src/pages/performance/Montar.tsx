import { useEffect, useMemo, useState } from 'react'
import { brl } from '../../lib/beneficiamento'
import { addDias } from '../../lib/jornada'
import { SETORES, distribuirMeta, ehBebida, ehSobremesa, gerarPlano, resumirVendas } from '../../lib/performance'
import { Card, Field, Kpi, KpiGrid, NumInp, Row, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { entre, fmtPct, intervalo, ok, pesosUnidade, sb, setorKey } from './dados'
import type { PCtx } from './dados'

interface Dados {
  metaMes: number; fechados: string; horas: number
  ticketAtual: number; ticketMeta: number; pedidosDia: number; valorAdicional: number; cmvMeta?: number
  cap: { atendimento: number; cozinha: number }
  prod: Record<string, { on: boolean; share: number }>
}
const NOME_SETOR_CRIAR: Record<string, string> = { frente: 'Frente de loja', balcao: 'Balcão', cozinha: 'Cozinha' }
const REGEX_SETOR: Record<string, RegExp> = { frente: /frente|sal[aã]o/i, balcao: /balc/i, cozinha: /coz/i }

function Passo({ n, titulo, feito, children, dica }: { n: number; titulo: string; feito: boolean; children: React.ReactNode; dica?: string }) {
  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden', borderLeft: `5px solid ${feito ? COR.verde : COR.ouro}` }}>
      <div style={{ padding: '10px 14px', display: 'flex', gap: 10, alignItems: 'center', borderBottom: '1px solid var(--border)' }}>
        <span style={{ width: 26, height: 26, borderRadius: 13, background: feito ? COR.verde : COR.ouro, color: '#fff', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 13 }}>{feito ? '✓' : n}</span>
        <b style={{ fontSize: 14, flex: 1 }}>{titulo}</b>
        <span style={{ fontSize: 11.5, color: feito ? COR.verde : '#B45309', fontWeight: 700 }}>{feito ? 'completo' : 'falta preencher'}</span>
      </div>
      <div style={{ padding: 14 }}>{dica && <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 10 }}>{dica}</div>}{children}</div>
    </div>
  )
}

export default function MontarTab({ j, p, unidade, hoje, acao, recarregar }: PCtx) {
  const [mes, setMes] = useState(hoje.slice(0, 7))
  const [d, setD] = useState<Dados | null>(null)
  const [novoProd, setNovoProd] = useState({ nome: '', categoria: 'Pratos', preco: 0, custo: 0, estrategico: true })
  const [novoCol, setNovoCol] = useState({ nome: '', setor: 'frente', cargo: '' })
  const { ini, fim } = intervalo('mes', mes + '-01')
  const catalogo = p.produtos.filter(x => x.ativo)
  const pesos = pesosUnidade(p.vendas, unidade)
  const gente = j.colaboradores.filter(c => c.unidade === unidade && c.ativo)

  // sugestões a partir do histórico (últimos 30 dias de vendas válidas)
  const hist = useMemo(() => {
    const vs = entre(p.vendas, addDias(hoje, -30), hoje).filter(v => v.unidade === unidade && v.status === 'valida')
    const r = resumirVendas(vs)
    const dias = new Set(vs.map(v => v.data)).size
    const por = new Map<string, number>(); vs.forEach(v => por.set(v.produto.toLowerCase(), (por.get(v.produto.toLowerCase()) || 0) + v.valor))
    const tot = [...por.values()].reduce((s, x) => s + x, 0)
    return { ticket: r.ticket, pedidosDia: dias > 0 && r.pedidos > 0 ? Math.round(r.pedidos / dias) : null, share: (nome: string) => (tot > 0 ? (por.get(nome.toLowerCase()) || 0) / tot * 100 : 0), pedidos: r.pedidos, dias }
  }, [p.vendas, unidade, hoje])

  useEffect(() => {
    let vivo = true; setD(null)
    sb.from('perf_planos').select('dados').eq('unidade', unidade).eq('mes', mes).maybeSingle().then((r: any) => {
      if (!vivo) return
      const base = r.data?.dados || {}
      const adic = catalogo.filter(x => ehBebida(x.categoria) || ehSobremesa(x.categoria)).map(x => x.preco).filter(v => v > 0)
      setD({
        metaMes: 0, fechados: '', horas: 13, ticketAtual: 0, ticketMeta: 0, pedidosDia: 0,
        valorAdicional: adic.length ? Math.round(adic.reduce((s, v) => s + v, 0) / adic.length * 100) / 100 : 12,
        cap: { atendimento: 12, cozinha: 15 }, prod: {}, ...base,
      })
    })
    return () => { vivo = false }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unidade, mes])

  if (!d) return <Card title="Montar meta"><Vazio>Carregando…</Vazio></Card>
  const set = (patch: Partial<Dados>) => setD({ ...d, ...patch })
  const ticketAtual = d.ticketAtual > 0 ? d.ticketAtual : hist.ticket
  const pedidosAtual = d.pedidosDia > 0 ? d.pedidosDia : hist.pedidosDia
  const escolhidos = catalogo.filter(x => d.prod[x.nome]?.on)
  const somaShare = escolhidos.reduce((s, x) => s + (d.prod[x.nome]?.share || 0), 0)
  const fechadosL = d.fechados.split(/[\s,;]+/).map(x => { const m = x.match(/^(\d{2})[/-](\d{2})[/-](\d{4})$/); return m ? `${m[3]}-${m[2]}-${m[1]}` : x }).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x))
  const diasOp = Number(fim.slice(8)) - fechadosL.filter(f => f >= ini && f <= fim).length
  const equipe = gente.map(c => ({ id: c.id, nome: c.nome, setor: setorKey(j, c.id) }))

  const plano = gerarPlano({
    metaMes: d.metaMes, diasOperacao: diasOp, ticketAtual: ticketAtual ?? null, ticketMeta: d.ticketMeta, pedidosDiaAtual: pedidosAtual ?? null,
    valorAdicional: d.valorAdicional, horasOperacao: d.horas, capacidade: d.cap,
    produtos: escolhidos.map(x => ({ nome: x.nome, categoria: x.categoria, preco: x.preco, custo: x.custo, share: d.prod[x.nome]?.share || 0 })), equipe,
  })

  const feito = [d.metaMes > 0, d.ticketMeta > 0 && ticketAtual != null, escolhidos.some(x => x.preco > 0), equipe.some(e => e.setor), !plano.alertas.some(a => a.nivel === 'erro')]
  const concluidos = feito.filter(Boolean).length

  const salvarRascunho = () => acao(async () => {
    await ok(sb.from('perf_planos').upsert({ unidade, mes, dados: { ...d, ticketAtual, pedidosDia: pedidosAtual ?? 0 }, updated_at: new Date().toISOString() }, { onConflict: 'unidade,mes' }))
  }, 'Rascunho salvo.')

  const cadastrarProduto = () => acao(async () => {
    if (!novoProd.nome.trim() || !(novoProd.preco > 0)) throw new Error('Informe o nome e o preço do produto.')
    await ok(sb.from('perf_produtos').insert({ unidade: 'Todas', nome: novoProd.nome.trim(), categoria: novoProd.categoria, preco: novoProd.preco, custo: novoProd.custo, estrategico: novoProd.estrategico, disponivel: true, ativo: true }))
    setD({ ...d, prod: { ...d.prod, [novoProd.nome.trim()]: { on: true, share: 0 } } })
    setNovoProd({ nome: '', categoria: novoProd.categoria, preco: 0, custo: 0, estrategico: true })
  }, 'Produto cadastrado e incluído na meta.')

  const garantirSetor = async (key: string): Promise<string> => {
    const achado = j.setores.find(s => s.unidade === unidade && s.ativo && REGEX_SETOR[key].test(s.nome))
    if (achado) return achado.id
    const r = await ok<any[]>(sb.from('jor_setores').insert({ unidade, nome: NOME_SETOR_CRIAR[key] }).select('id'))
    return r[0].id
  }
  const cadastrarColab = () => acao(async () => {
    if (!novoCol.nome.trim()) throw new Error('Informe o nome do colaborador.')
    const setor_id = await garantirSetor(novoCol.setor)
    await ok(sb.from('jor_colaboradores').insert({ nome: novoCol.nome.trim(), unidade, setor_id, cargo: novoCol.cargo.trim() || null }))
    setNovoCol({ nome: '', setor: novoCol.setor, cargo: '' })
  }, 'Colaborador cadastrado. Complete contrato e jornada em Escala & Jornada.')
  const mudarSetor = (id: string, key: string) => acao(async () => { await ok(sb.from('jor_colaboradores').update({ setor_id: await garantirSetor(key) }).eq('id', id)) }, 'Setor atualizado.')

  const gravar = () => acao(async () => {
    const erros = plano.alertas.filter(a => a.nivel === 'erro')
    if (erros.length) throw new Error(erros[0].texto)
    const [ano, mm] = mes.split('-').map(Number)
    const origem = 'plano:' + mes
    const base = { unidade, origem, ativo: true }
    const rows: any[] = []
    const dist = distribuirMeta(d.metaMes, ano, mm, pesos, {}, fechadosL)
    rows.push({ ...base, escopo: 'loja', tipo: 'faturamento', valor: d.metaMes, periodo: 'mes', inicio: ini, fim })
    Object.entries(dist).forEach(([dia, v]) => rows.push({ ...base, escopo: 'loja', tipo: 'faturamento', valor: v, periodo: 'dia', inicio: dia, fim: dia }))
    rows.push({ ...base, escopo: 'loja', tipo: 'ticket', valor: d.ticketMeta, periodo: 'mes', inicio: ini, fim })
    if (plano.pctAdicional != null && plano.pctAdicional > 0) rows.push({ ...base, escopo: 'loja', tipo: 'venda_adicional', valor: Math.round(plano.pctAdicional * 1000) / 10, periodo: 'mes', inicio: ini, fim })
    const cmvFinal = d.cmvMeta && d.cmvMeta > 0 ? d.cmvMeta : plano.cmvLimite != null ? Math.round(plano.cmvLimite * 1000) / 10 : null
    if (cmvFinal != null) rows.push({ ...base, escopo: 'loja', tipo: 'cmv', valor: cmvFinal, periodo: 'mes', inicio: ini, fim })
    plano.produtos.forEach(l => rows.push({ ...base, escopo: 'produto', produto: l.nome, tipo: 'qtd_produto', valor: l.qtdDia, periodo: 'dia', inicio: ini, fim }))
    if (plano.bebidasDia > 0) rows.push({ ...base, escopo: 'loja', tipo: 'bebidas', valor: plano.bebidasDia, periodo: 'dia', inicio: ini, fim })
    if (plano.sobremesasDia > 0) rows.push({ ...base, escopo: 'loja', tipo: 'sobremesas', valor: plano.sobremesasDia, periodo: 'dia', inicio: ini, fim })
    if (plano.metaIndividual.atendimento) equipe.filter(e => e.setor === 'frente' || e.setor === 'balcao').forEach(e => rows.push({ ...base, escopo: 'colaborador', colab_id: e.id, tipo: 'faturamento', valor: plano.metaIndividual.atendimento, periodo: 'dia', inicio: ini, fim }))
    await ok(sb.from('perf_metas').delete().eq('unidade', unidade).eq('origem', origem))
    await ok(sb.from('perf_metas').delete().eq('unidade', unidade).eq('escopo', 'loja').eq('tipo', 'faturamento').eq('periodo', 'dia').gte('inicio', ini).lte('inicio', fim).not('fim', 'is', null).eq('origem', 'manual'))
    for (let i = 0; i < rows.length; i += 300) await ok(sb.from('perf_metas').insert(rows.slice(i, i + 300)))
    await ok(sb.from('perf_planos').upsert({ unidade, mes, dados: { ...d, ticketAtual, pedidosDia: pedidosAtual ?? 0 }, updated_at: new Date().toISOString() }, { onConflict: 'unidade,mes' }))
    await recarregar()
  }, 'Plano gravado: metas criadas. Veja o resultado no Dashboard.')

  const escalaPublicada = j.escalas.some(e => e.unidade === unidade && e.status === 'publicada' && e.fim >= ini && e.inicio <= fim)
  const checklist: [boolean, string, string][] = [
    [escolhidos.length > 0 && escolhidos.every(x => x.preco > 0 && x.custo > 0), 'Produtos da meta com preço e custo', 'o custo dá a margem e o CMV limite'],
    [equipe.some(e => e.setor === 'frente' || e.setor === 'balcao'), 'Equipe de Frente de loja/Balcão cadastrada', 'recebe a meta individual de vendas'],
    [equipe.some(e => e.setor === 'cozinha'), 'Equipe da Cozinha cadastrada', 'recebe a meta de pratos por dia'],
    [escalaPublicada, 'Escala do mês publicada (Escala & Jornada)', 'a meta individual é ajustada pelas horas escaladas e o disciplinar depende dela'],
    [hist.pedidos > 0, 'Vendas dos últimos 30 dias lançadas com nº do pedido', 'calcula o ticket e os pedidos por dia atuais'],
    [p.regras.length > 0, 'Regras de pontos definidas', 'definem quanto vale cada resultado'],
    [p.campanhas.some(c => c.status === 'ativa' && c.fim >= ini), 'Campanha de premiação ativa', 'sem ela a meta não vira reconhecimento'],
  ]

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card title="🧭 Montar a meta passo a passo" right={<><input className="inp" type="month" value={mes} onChange={e => e.target.value && setMes(e.target.value)} style={{ width: 'auto' }} /> <button className="btn bo bsm" onClick={salvarRascunho}>💾 Salvar rascunho</button></>}>
        <div style={{ background: 'var(--bg)', borderRadius: 8, height: 10, overflow: 'hidden', marginBottom: 6 }}><div style={{ width: `${concluidos / 5 * 100}%`, height: '100%', background: COR.verde }} /></div>
        <div style={{ fontSize: 12.5 }}>{concluidos} de 5 passos completos em <b>{unidade}</b>. Preencha na ordem: o passo 5 calcula tudo o que é preciso para a meta acontecer e cria as metas por loja, produto, colaborador e dia.</div>
      </Card>

      <Passo n={1} titulo="Meta de faturamento da loja" feito={feito[0]} dica="Quanto a loja precisa faturar no mês. O sistema divide por dia da semana usando o histórico de vendas.">
        <Row>
          <Field label="Meta do mês (R$)" w={200}><NumInp value={d.metaMes} onChange={v => set({ metaMes: v })} /></Field>
          <Field label="Dias fechados (DD/MM/AAAA, separe por vírgula)" hint="não entram na divisão; vazio = todos os dias operam"><input className="inp" value={d.fechados} onChange={e => set({ fechados: e.target.value })} /></Field>
          <Field label="Horas de operação por dia" w={170}><NumInp value={d.horas} onChange={v => set({ horas: v })} /></Field>
        </Row>
        {d.metaMes > 0 && <div style={{ fontSize: 13 }}>{diasOp} dias de operação → <b>{brl(plano.metaDia, 0)}</b> por dia em média.</div>}
      </Passo>

      <Passo n={2} titulo="Ticket médio: atual × meta" feito={feito[1]} dica="O ticket atual é o ponto de partida; o da meta é aonde queremos chegar. A diferença vira meta de venda adicional.">
        <Row>
          <Field label="Ticket médio ATUAL (R$)" w={200} hint={hist.ticket != null ? `histórico: ${brl(hist.ticket)} (${hist.pedidos} pedidos em 30 dias)` : 'sem histórico: informe à mão'}><NumInp value={d.ticketAtual || hist.ticket || 0} onChange={v => set({ ticketAtual: v })} /></Field>
          <Field label="Ticket médio da META (R$)" w={200}><NumInp value={d.ticketMeta} onChange={v => set({ ticketMeta: v })} /></Field>
          <Field label="Pedidos por dia hoje" w={170} hint={hist.pedidosDia != null ? `histórico: ${hist.pedidosDia}/dia` : undefined}><NumInp value={d.pedidosDia || hist.pedidosDia || 0} onChange={v => set({ pedidosDia: v })} /></Field>
          <Field label="Valor médio de 1 adicional (R$)" w={200} hint="bebida/sobremesa vendida a mais"><NumInp value={d.valorAdicional} onChange={v => set({ valorAdicional: v })} /></Field>
          <Field label="CMV da meta (%)" w={150} hint={plano.cmvLimite != null ? `pelos custos: ${fmtPct(plano.cmvLimite * 100)}` : 'defina a meta'}><NumInp value={d.cmvMeta || 0} onChange={v => set({ cmvMeta: v })} /></Field>
        </Row>
        {ticketAtual != null && d.ticketMeta > 0 && <div style={{ fontSize: 13 }}>Subir de <b>{brl(ticketAtual)}</b> para <b>{brl(d.ticketMeta)}</b> ({plano.crescimentoTicket != null ? (plano.crescimentoTicket >= 0 ? '+' : '') + fmtPct(plano.crescimentoTicket * 100) : ''}).</div>}
      </Passo>

      <Passo n={3} titulo="Produtos que entram na meta" feito={feito[2]} dica="Marque os produtos da meta e quanto cada um representa do faturamento (%). Produto novo? Cadastre abaixo: preço e custo dão margem e CMV.">
        {catalogo.length === 0 ? <Vazio>Nenhum produto cadastrado ainda. Cadastre o primeiro abaixo.</Vazio> : <Table min={640}><thead><tr><Th>Na meta</Th><Th>Produto</Th><Th>Categoria</Th><Th right>Preço</Th><Th right>Custo</Th><Th right>% do faturamento</Th></tr></thead><tbody>
          {catalogo.map(x => { const st = d.prod[x.nome] || { on: false, share: 0 }; return <tr key={x.id} style={{ borderTop: '1px solid var(--border)', background: st.on ? '#f0fdf4' : undefined }}>
            <Td><input type="checkbox" checked={st.on} onChange={e => set({ prod: { ...d.prod, [x.nome]: { on: e.target.checked, share: st.share || Math.round(hist.share(x.nome)) } } })} style={{ width: 'auto' }} /></Td>
            <Td bold>{x.estrategico ? '⭐ ' : ''}{x.nome}</Td><Td>{x.categoria || '—'}</Td><Td right>{brl(x.preco)}</Td><Td right cor={x.custo > 0 ? undefined : COR.vermelho}>{x.custo > 0 ? brl(x.custo) : 'sem custo'}</Td>
            <Td right>{st.on ? <input className="inp" type="number" min={0} max={100} value={st.share || ''} placeholder="%" onChange={e => set({ prod: { ...d.prod, [x.nome]: { on: true, share: Number(e.target.value) || 0 } } })} style={{ width: 80, textAlign: 'right' }} /> : '—'}</Td></tr> })}
        </tbody></Table>}
        {escolhidos.length > 0 && <div style={{ fontSize: 12.5, margin: '8px 0' }}>Soma dos percentuais: <b style={{ color: Math.round(somaShare) === 100 ? COR.verde : '#B45309' }}>{Math.round(somaShare)}%</b> {Math.round(somaShare) !== 100 && '(o sistema ajusta proporcionalmente, mas o ideal é fechar em 100%)'}
          {' '}<button className="btn bo bsm" onClick={() => set({ prod: { ...d.prod, ...Object.fromEntries(escolhidos.map(x => [x.nome, { on: true, share: Math.round(100 / escolhidos.length) }])) } })}>Dividir igualmente</button>
          {hist.pedidos > 0 && <> <button className="btn bo bsm" onClick={() => set({ prod: { ...d.prod, ...Object.fromEntries(escolhidos.map(x => [x.nome, { on: true, share: Math.round(hist.share(x.nome)) }])) } })}>Usar o mix das vendas</button></>}</div>}
        <div style={{ borderTop: '1px dashed var(--border)', paddingTop: 10, marginTop: 8 }}>
          <b style={{ fontSize: 12.5 }}>Cadastrar produto novo</b>
          <Row>
            <Field label="Nome"><input className="inp" value={novoProd.nome} onChange={e => setNovoProd({ ...novoProd, nome: e.target.value })} /></Field>
            <Field label="Categoria" w={150}><select className="sel" value={novoProd.categoria} onChange={e => setNovoProd({ ...novoProd, categoria: e.target.value })}><option>Pratos</option><option>Bebidas</option><option>Sobremesas</option><option>Pizzas</option><option>Outros</option></select></Field>
            <Field label="Preço (R$)" w={110}><NumInp value={novoProd.preco} onChange={v => setNovoProd({ ...novoProd, preco: v })} /></Field>
            <Field label="Custo (R$)" w={110}><NumInp value={novoProd.custo} onChange={v => setNovoProd({ ...novoProd, custo: v })} /></Field>
            <label style={{ display: 'flex', gap: 6, alignItems: 'center', alignSelf: 'end', fontSize: 13, paddingBottom: 6 }}><input type="checkbox" checked={novoProd.estrategico} onChange={e => setNovoProd({ ...novoProd, estrategico: e.target.checked })} style={{ width: 'auto' }} /> Estratégico (dá pontos)</label>
            <div style={{ alignSelf: 'end' }}><button className="btn bp" onClick={cadastrarProduto}>Cadastrar</button></div>
          </Row>
        </div>
      </Passo>

      <Passo n={4} titulo="Equipe (colaboradores e setor)" feito={feito[3]} dica="Cada colaborador precisa de um setor (Frente de loja, Balcão ou Cozinha) para receber meta e pontos. Contrato e jornada completos ficam em Escala & Jornada.">
        {!gente.length ? <Vazio>Nenhum colaborador em {unidade}. Cadastre abaixo.</Vazio> : <Table min={460}><thead><tr><Th>Colaborador</Th><Th>Cargo</Th><Th>Setor na performance</Th></tr></thead><tbody>
          {gente.map(c => { const k = setorKey(j, c.id); return <tr key={c.id} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{c.nome}</Td><Td>{c.cargo || '—'}</Td>
            <Td><select className="sel" value={k || ''} onChange={e => e.target.value && mudarSetor(c.id, e.target.value)} style={{ width: 'auto', borderColor: k ? undefined : COR.vermelho }}><option value="">escolha o setor…</option>{SETORES.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></Td></tr> })}
        </tbody></Table>}
        <div style={{ borderTop: '1px dashed var(--border)', paddingTop: 10, marginTop: 8 }}>
          <b style={{ fontSize: 12.5 }}>Cadastrar colaborador</b>
          <Row>
            <Field label="Nome completo"><input className="inp" value={novoCol.nome} onChange={e => setNovoCol({ ...novoCol, nome: e.target.value })} /></Field>
            <Field label="Setor" w={170}><select className="sel" value={novoCol.setor} onChange={e => setNovoCol({ ...novoCol, setor: e.target.value })}>{SETORES.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></Field>
            <Field label="Cargo (opcional)" w={170}><input className="inp" value={novoCol.cargo} onChange={e => setNovoCol({ ...novoCol, cargo: e.target.value })} /></Field>
            <div style={{ alignSelf: 'end' }}><button className="btn bp" onClick={cadastrarColab}>Cadastrar</button></div>
          </Row>
        </div>
      </Passo>

      <Passo n={5} titulo="O que é preciso para a meta acontecer" feito={feito[4] && concluidos === 5} dica="Tudo calculado a partir dos passos acima. Os parâmetros de capacidade são suposições suas: ajuste conforme a realidade da loja.">
        {plano.alertas.length > 0 && <div style={{ marginBottom: 10 }}>{plano.alertas.map((a, i) => <div key={i} style={{ fontSize: 12.5, padding: '4px 8px', marginBottom: 4, borderRadius: 6, background: a.nivel === 'erro' ? '#FEE2E2' : a.nivel === 'aviso' ? '#FEF3C7' : '#EFF6FF' }}>{a.nivel === 'erro' ? '⛔' : a.nivel === 'aviso' ? '⚠️' : 'ℹ️'} {a.texto}</div>)}</div>}
        {d.metaMes > 0 && d.ticketMeta > 0 && <>
          <KpiGrid>
            <Kpi label="Faturar por dia" value={brl(plano.metaDia, 0)} sub={`${diasOp} dias de operação`} cor={COR.azul} />
            <Kpi label="Pedidos por dia" value={plano.pedidosDia} sub={`${plano.pedidosHora.toLocaleString('pt-BR')} por hora${plano.crescimentoPedidos != null ? ` · ${plano.crescimentoPedidos >= 0 ? '+' : ''}${fmtPct(plano.crescimentoPedidos * 100, 0)} vs hoje` : ''}`} cor={COR.ouro} />
            <Kpi label="Ticket" value={`${ticketAtual != null ? brl(ticketAtual) : '?'} → ${brl(d.ticketMeta)}`} sub={plano.gapTicket > 0 ? `+${brl(plano.gapTicket)} por pedido` : 'sem aumento necessário'} cor={COR.verde} />
            <Kpi label="Venda adicional" value={plano.pctAdicional != null ? fmtPct(plano.pctAdicional * 100, 0) : '—'} sub={plano.adicionaisDia != null ? `${plano.adicionaisDia} adicionais por dia (${brl(d.valorAdicional)} cada)` : 'informe o ticket atual'} cor={COR.vermelho} />
            <Kpi label="CMV da meta" value={d.cmvMeta && d.cmvMeta > 0 ? fmtPct(d.cmvMeta) : plano.cmvLimite != null ? fmtPct(plano.cmvLimite * 100) : '—'} sub={d.cmvMeta && plano.cmvLimite != null && plano.cmvLimite * 100 > d.cmvMeta + 0.5 ? `custos cadastrados dão ${fmtPct(plano.cmvLimite * 100)}: confira os custos` : 'média ponderada dos produtos'} cor={d.cmvMeta && plano.cmvLimite != null && plano.cmvLimite * 100 > d.cmvMeta + 0.5 ? COR.vermelho : COR.cinza} />
          </KpiGrid>

          {plano.produtos.length > 0 && <div style={{ marginTop: 12 }}><b style={{ fontSize: 13 }}>Produtos: quanto vender por dia</b><Table min={560}><thead><tr><Th>Produto</Th><Th right>Unidades/dia</Th><Th right>Faturamento/dia</Th><Th right>Margem/dia</Th></tr></thead><tbody>
            {plano.produtos.map(l => <tr key={l.nome} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{l.nome}</Td><Td right>{l.qtdDia}</Td><Td right>{brl(l.valorDia, 0)}</Td><Td right>{brl(l.margemDia, 0)}</Td></tr>)}
            <tr style={{ borderTop: '2px solid var(--border)', fontWeight: 700 }}><Td>Total</Td><Td right>{plano.produtos.reduce((s, l) => s + l.qtdDia, 0)}</Td><Td right>{brl(plano.produtos.reduce((s, l) => s + l.valorDia, 0), 0)}</Td><Td right>{brl(plano.produtos.reduce((s, l) => s + l.margemDia, 0), 0)}</Td></tr>
          </tbody></Table><div style={{ fontSize: 12, marginTop: 4 }}>Bebidas: <b>{plano.bebidasDia}</b>/dia · Sobremesas: <b>{plano.sobremesasDia}</b>/dia · Pratos: <b>{plano.pratosDia}</b>/dia</div></div>}

          <div style={{ marginTop: 12 }}><b style={{ fontSize: 13 }}>Equipe necessária (5x2: cerca de 5/7 da equipe por dia)</b>
            <Row>
              <Field label="Pedidos por pessoa/hora (atendimento)" w={260}><NumInp value={d.cap.atendimento} onChange={v => set({ cap: { ...d.cap, atendimento: v } })} /></Field>
              <Field label="Pratos por pessoa/hora (cozinha)" w={240}><NumInp value={d.cap.cozinha} onChange={v => set({ cap: { ...d.cap, cozinha: v } })} /></Field>
            </Row>
            <Table min={560}><thead><tr><Th>Setor</Th><Th right>Cadastrados</Th><Th right>Necessário por dia</Th><Th>Situação</Th><Th>Meta individual por dia</Th></tr></thead><tbody>
              <tr style={{ borderTop: '1px solid var(--border)' }}><Td bold>Frente + Balcão</Td><Td right>{plano.pessoas.frente + plano.pessoas.balcao}</Td><Td right>{plano.necessarias.atendimento}</Td><Td cor={plano.faltam.atendimento ? COR.vermelho : COR.verde}>{plano.faltam.atendimento ? `faltam ~${plano.faltam.atendimento}` : 'equipe suficiente'}</Td><Td>{plano.metaIndividual.atendimento != null ? `${brl(plano.metaIndividual.atendimento, 0)} em vendas (por dia trabalhado, escala 5x2)` : '—'}</Td></tr>
              <tr style={{ borderTop: '1px solid var(--border)' }}><Td bold>Cozinha</Td><Td right>{plano.pessoas.cozinha}</Td><Td right>{plano.necessarias.cozinha}</Td><Td cor={plano.faltam.cozinha ? COR.vermelho : COR.verde}>{plano.faltam.cozinha ? `faltam ~${plano.faltam.cozinha}` : 'equipe suficiente'}</Td><Td>{plano.metaIndividual.cozinhaPratos != null ? `${plano.metaIndividual.cozinhaPratos} pratos` : '—'}</Td></tr>
            </tbody></Table></div>
        </>}

        <div style={{ marginTop: 12 }}><b style={{ fontSize: 13 }}>Além das vendas, o que precisa estar pronto</b>
          {checklist.map(([okk, t, h]) => <div key={t} style={{ fontSize: 12.5, padding: '3px 0' }}>{okk ? '✅' : '⬜'} <b>{t}</b> <span style={{ color: 'var(--muted)' }}>— {h}</span></div>)}</div>

        <div style={{ marginTop: 14, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="btn bp" disabled={plano.alertas.some(a => a.nivel === 'erro')} onClick={() => confirm(`Gravar o plano de ${mes} em ${unidade}? As metas geradas por este assistente neste mês serão substituídas (suas metas manuais continuam).`) && gravar()}>✅ Gravar plano e criar as metas</button>
          <span style={{ fontSize: 11.5, color: 'var(--muted)' }}>Cria metas de faturamento (mês e cada dia), ticket, venda adicional, CMV, bebidas, sobremesas, cada produto e cada colaborador de vendas.</span>
        </div>
      </Passo>
    </div>
  )
}
