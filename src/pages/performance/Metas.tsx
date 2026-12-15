import { useState } from 'react'
import { brl } from '../../lib/beneficiamento'
import { addDias, minutosItem } from '../../lib/jornada'
import { SETORES, TIPOS_META, distribuirEntrePessoas, distribuirMeta, margemPctOf, porProduto, r2 } from '../../lib/performance'
import { Card, Field, KpiGrid, Kpi, Modal, NumInp, Row, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { COR_ATING, NOME_META, diasDe, fmtPct, intervalo, jornadasDe, medirMeta, metaDoDia, ok, pesosUnidade, sb } from './dados'
import type { PCtx, ProdutoRow } from './dados'
import { itensPublicados } from '../jornada/dados'

const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']
const vazioMeta = { escopo: 'loja', setor: 'frente', colab_id: '', produto: '', categoria: '', tipo: 'faturamento', valor: 0, periodo: 'dia', inicio: '', fim: '', dia_semana: '' }
const vazioProd = { nome: '', categoria: '', setor: '', preco: 0, custo: 0, estrategico: false, pontos: 0, comissao: 0, disponivel: true }

export default function MetasTab({ j, p, unidade, hoje, editor, acao }: PCtx) {
  const [f, setF] = useState<any>(vazioMeta)
  const [aberto, setAberto] = useState(false)
  const [mes, setMes] = useState(hoje.slice(0, 7))
  const [metaMes, setMetaMes] = useState(0)
  const [fechados, setFechados] = useState('')
  const [eq, setEq] = useState({ ini: hoje, fim: addDias(hoje, 6), setor: 'frente' })
  const [prod, setProd] = useState<any>(null)
  const jor = jornadasDe(j)
  const gente = j.colaboradores.filter(c => c.unidade === unidade && c.ativo)
  const pesos = pesosUnidade(p.vendas, unidade)
  const metas = p.metas.filter(m => m.unidade === unidade)
  const { ini } = intervalo('mes', hoje)
  const colabsDoSetor = () => gente.map(c => c.id)
  const nomeAlvo = (m: (typeof metas)[number]) => m.escopo === 'loja' ? 'Loja toda' : m.escopo === 'setor' ? SETORES.find(s => s.id === m.setor)?.nome : m.escopo === 'colaborador' ? j.colaboradores.find(c => c.id === m.colab_id)?.nome : m.escopo === 'produto' ? m.produto : m.categoria

  const salvarMeta = () => acao(async () => {
    if (!(f.valor > 0)) throw new Error('Informe o valor da meta.')
    if (f.escopo === 'colaborador' && !f.colab_id) throw new Error('Escolha o colaborador.')
    if (f.escopo === 'produto' && !f.produto) throw new Error('Escolha o produto.')
    if (f.escopo === 'categoria' && !f.categoria.trim()) throw new Error('Informe a categoria.')
    await ok(sb.from('perf_metas').insert({
      unidade, escopo: f.escopo, setor: f.escopo === 'setor' ? f.setor : null, colab_id: f.escopo === 'colaborador' ? f.colab_id : null,
      produto: f.escopo === 'produto' ? f.produto : null, categoria: f.escopo === 'categoria' ? f.categoria.trim() : null,
      tipo: f.tipo, valor: f.valor, periodo: f.periodo, inicio: f.inicio || (f.periodo === 'mes' ? mes + '-01' : null), fim: f.fim || null, dia_semana: f.dia_semana === '' ? null : Number(f.dia_semana),
    }))
    setAberto(false); setF(vazioMeta)
  }, 'Meta cadastrada.')

  // distribuição automática da meta mensal pelos pesos do histórico
  const [ano, mm] = mes.split('-').map(Number)
  const fechadosL = fechados.split(/[\s,;]+/).filter(x => /^\d{4}-\d{2}-\d{2}$/.test(x))
  const dist = metaMes > 0 ? distribuirMeta(metaMes, ano, mm, pesos, {}, fechadosL) : {}
  const gravarMes = () => acao(async () => {
    const dias = Object.entries(dist); if (!dias.length) throw new Error('Informe a meta do mês.')
    const a = mes + '-01', z = mes + '-31'
    await ok(sb.from('perf_metas').delete().eq('unidade', unidade).eq('escopo', 'loja').eq('tipo', 'faturamento').eq('periodo', 'dia').gte('inicio', a).lte('inicio', z).not('fim', 'is', null))
    await ok(sb.from('perf_metas').insert(dias.map(([d, v]) => ({ unidade, escopo: 'loja', tipo: 'faturamento', valor: v, periodo: 'dia', inicio: d, fim: d }))))
  }, 'Metas diárias gravadas.')

  // distribuição entre a equipe, proporcional às horas escaladas
  const distribuirEquipe = () => acao(async () => {
    const pub = itensPublicados(j); const linhas: any[] = []
    for (const d of diasDe(eq.ini, eq.fim)) {
      const total = metaDoDia(p.metas, unidade, d, 'loja', 'faturamento', () => true, pesos); if (!total) continue
      const doDia = pub.filter(i => i.data === d && i.tipo === 'trabalho' && gente.some(c => c.id === i.colaborador_id)
        && (j.setores.find(s => s.id === (i as any).setor_id || s.id === gente.find(c => c.id === i.colaborador_id)?.setor_id)?.nome || '').toLowerCase().includes(eq.setor === 'frente' ? 'frente' : eq.setor === 'balcao' ? 'balc' : 'coz'))
      const r = distribuirEntrePessoas(total, doDia.map(i => ({ id: i.colaborador_id, min: minutosItem(i) })))
      Object.entries(r).forEach(([id, v]) => v > 0 && linhas.push({ unidade, escopo: 'colaborador', colab_id: id, tipo: 'faturamento', valor: v, periodo: 'dia', inicio: d, fim: d }))
    }
    if (!linhas.length) throw new Error('Nenhuma pessoa escalada (escala publicada) nesse setor e período, ou a loja não tem meta diária. Cadastre/gere a meta e publique a escala.')
    await ok(sb.from('perf_metas').delete().eq('unidade', unidade).eq('escopo', 'colaborador').eq('tipo', 'faturamento').eq('periodo', 'dia').gte('inicio', eq.ini).lte('inicio', eq.fim).in('colab_id', [...new Set(linhas.map(l => l.colab_id))]))
    await ok(sb.from('perf_metas').insert(linhas))
  }, 'Metas individuais distribuídas pelas horas escaladas.')

  const salvarProd = () => acao(async () => {
    if (!prod.nome.trim()) throw new Error('Informe o nome do produto.')
    const row = { unidade: 'Todas', nome: prod.nome.trim(), categoria: prod.categoria.trim() || null, setor: prod.setor || null, preco: prod.preco, custo: prod.custo, estrategico: prod.estrategico, pontos: prod.pontos, comissao: prod.comissao, disponivel: prod.disponivel, ativo: true }
    if (prod.id) await ok(sb.from('perf_produtos').update(row).eq('id', prod.id)); else await ok(sb.from('perf_produtos').insert(row))
    setProd(null)
  }, 'Produto salvo.')

  // inteligência comercial: últimos 14 dias
  const vendas14 = p.vendas.filter(v => v.unidade === unidade && v.data >= addDias(hoje, -14))
  const linhas = porProduto(vendas14, p.produtos)
  const catalogo = p.produtos.filter(x => x.ativo)
  const comMargem = catalogo.map(x => ({ x, m: margemPctOf(x), q: linhas.find(l => l.produto.toLowerCase() === x.nome.toLowerCase())?.qtd || 0 }))
  const maiorMargem = [...comMargem].filter(c => c.m != null).sort((a, b) => b.m! - a.m!).slice(0, 5)
  const baixaSaida = [...comMargem].sort((a, b) => a.q - b.q).slice(0, 5)
  const mediaQtd = comMargem.length ? comMargem.reduce((s, c) => s + c.q, 0) / comMargem.length : 0
  const oportunidades = comMargem.filter(c => c.m != null && c.m >= 0.6 && c.q < mediaQtd && c.x.disponivel).slice(0, 5)
  const metasProd = metas.filter(m => m.escopo === 'produto')

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card title="Metas cadastradas" right={editor && <button className="btn bp bsm" onClick={() => setAberto(true)}>➕ Nova meta</button>}>
        {!metas.length ? <Vazio>Nenhuma meta cadastrada para {unidade}. {editor ? 'Crie uma meta ou distribua a meta mensal abaixo.' : ''}</Vazio> : (
          <Table min={720}><thead><tr><Th>Meta</Th><Th>Alvo</Th><Th>Vigência</Th><Th right>Valor</Th><Th right>Mês até hoje</Th>{editor && <Th />}</tr></thead><tbody>
            {metas.filter(m => !(m.periodo === 'dia' && m.inicio && m.inicio === m.fim)).map(m => {
              const med = medirMeta(m, p.vendas, p.indicadores, jor, ini, hoje, colabsDoSetor, pesos)
              const un = m.tipo === 'faturamento' || m.tipo === 'ticket' ? 'R$' : ['venda_adicional', 'cmv'].includes(m.tipo) ? '%' : ''
              return <tr key={m.id} style={{ borderTop: '1px solid var(--border)' }}>
                <Td bold>{NOME_META[m.tipo] || m.tipo}</Td><Td>{nomeAlvo(m)}</Td>
                <Td>{m.periodo === 'dia' ? 'por dia' : m.periodo === 'mes' ? 'mensal' : 'campanha'}{m.dia_semana != null ? ` · ${DIAS[m.dia_semana]}` : ''}{m.inicio ? ` · ${m.inicio.split('-').reverse().join('/')}` : ''}{m.fim ? `–${m.fim.split('-').reverse().join('/')}` : ''}</Td>
                <Td right>{un === 'R$' ? brl(m.valor) : m.valor + (un === '%' ? '%' : '')}</Td>
                <Td right bold cor={COR_ATING(med.ating)}>{med.ating == null ? '—' : fmtPct(med.ating * 100, 0)}</Td>
                {editor && <Td right><button className="btn bo bsm" onClick={() => confirm('Remover esta meta?') && acao(() => ok(sb.from('perf_metas').delete().eq('id', m.id)), 'Meta removida.')}>🗑️</button></Td>}</tr>
            })}
          </tbody></Table>
        )}
        <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 6 }}>Metas diárias geradas pela distribuição mensal ({metas.filter(m => m.periodo === 'dia' && m.inicio && m.inicio === m.fim && m.escopo === 'loja').length} dias de loja, {metas.filter(m => m.periodo === 'dia' && m.inicio && m.inicio === m.fim && m.escopo === 'colaborador').length} individuais) não aparecem na lista.</div>
      </Card>

      {editor && <Card title="Distribuir a meta mensal em metas diárias">
        <Row>
          <Field label="Mês" w={150}><input className="inp" type="month" value={mes} onChange={e => e.target.value && setMes(e.target.value)} /></Field>
          <Field label="Meta de faturamento do mês (R$)" w={220}><NumInp value={metaMes} onChange={setMetaMes} /></Field>
          <Field label="Dias fechados (AAAA-MM-DD, separados por vírgula)" hint="não recebem meta"><input className="inp" value={fechados} onChange={e => setFechados(e.target.value)} /></Field>
        </Row>
        <div style={{ fontSize: 12, marginBottom: 8 }}>Pesos por dia da semana (histórico de {unidade}; sem histórico suficiente usa a referência padrão): {DIAS.map((d, i) => `${d} ${pesos[i]}`).join(' · ')}</div>
        {Object.keys(dist).length > 0 && <>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(112px,1fr))', gap: 6, marginBottom: 10 }}>
            {Object.entries(dist).map(([d, v]) => <div key={d} style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '4px 8px', fontSize: 12 }}><span style={{ color: 'var(--muted)' }}>{d.slice(8)} {DIAS[new Date(d + 'T12:00:00Z').getUTCDay()]}</span><br /><b>{brl(v, 0)}</b></div>)}
          </div>
          <button className="btn bp" onClick={gravarMes}>Gravar {Object.keys(dist).length} metas diárias</button>
          <span style={{ fontSize: 11.5, color: 'var(--muted)', marginLeft: 8 }}>Substitui as metas diárias de faturamento da loja neste mês. Capacidade operacional e sazonalidade: ajuste os dias manualmente após gravar.</span>
        </>}
      </Card>}

      {editor && <Card title="Distribuir a meta do dia entre a equipe (por horas escaladas)">
        <Row>
          <Field label="De" w={150}><input className="inp" type="date" value={eq.ini} onChange={e => e.target.value && setEq({ ...eq, ini: e.target.value })} /></Field>
          <Field label="Até" w={150}><input className="inp" type="date" value={eq.fim} onChange={e => e.target.value && setEq({ ...eq, fim: e.target.value })} /></Field>
          <Field label="Setor" w={160}><select className="sel" value={eq.setor} onChange={e => setEq({ ...eq, setor: e.target.value })}>{SETORES.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></Field>
          <div style={{ alignSelf: 'end' }}><button className="btn bp" onClick={() => confirm('Gerar metas individuais para o período? As metas individuais de faturamento desses dias serão substituídas.') && distribuirEquipe()}>Distribuir</button></div>
        </Row>
        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Quem trabalha menos horas na escala publicada recebe meta menor. Precisa de meta diária da loja e escala publicada.</div>
      </Card>}

      <Card title="Produtos estratégicos — meta × realizado hoje">
        {!metasProd.length ? <Vazio>Nenhuma meta por produto. Crie uma em “Nova meta → Produto”.</Vazio> : (
          <Table min={520}><thead><tr><Th>Produto</Th><Th right>Meta/dia</Th><Th right>Realizado hoje</Th><Th right>%</Th></tr></thead><tbody>
            {metasProd.filter(m => m.tipo === 'qtd_produto' || m.tipo === 'faturamento').map(m => { const med = medirMeta(m, p.vendas, p.indicadores, jor, hoje, hoje, colabsDoSetor, pesos); return <tr key={m.id} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{m.produto}</Td><Td right>{m.valor}</Td><Td right>{med.real ?? 0}</Td><Td right bold cor={COR_ATING(med.ating)}>{med.ating == null ? '—' : fmtPct(med.ating * 100, 0)}</Td></tr> })}
          </tbody></Table>)}
      </Card>

      <Card title="Cadastro de produtos (margem, pontos e disponibilidade)" right={editor && <button className="btn bp bsm" onClick={() => setProd({ ...vazioProd })}>➕ Produto</button>}>
        {!catalogo.length ? <Vazio>Nenhum produto cadastrado. O custo aqui alimenta margem e CMV quando a venda não traz custo.</Vazio> : (
          <Table min={760}><thead><tr><Th>Produto</Th><Th>Categoria</Th><Th right>Preço</Th><Th right>Custo</Th><Th right>Margem</Th><Th right>Pontos</Th><Th>Situação</Th>{editor && <Th />}</tr></thead><tbody>
            {catalogo.map(x => { const m = margemPctOf(x); return <tr key={x.id} style={{ borderTop: '1px solid var(--border)' }}>
              <Td bold>{x.estrategico ? '⭐ ' : ''}{x.nome}</Td><Td>{x.categoria || '—'}</Td><Td right>{brl(x.preco)}</Td><Td right>{brl(x.custo)}</Td>
              <Td right cor={m != null && m < 0.3 ? COR.vermelho : undefined}>{m != null ? fmtPct(m * 100, 0) : '—'}</Td><Td right>{x.pontos || '—'}</Td>
              <Td>{x.disponivel ? 'disponível' : <b style={{ color: COR.vermelho }}>sem estoque</b>}</Td>
              {editor && <Td right><button className="btn bo bsm" onClick={() => setProd({ ...x, categoria: x.categoria || '', setor: x.setor || '' })}>✏️</button></Td>}</tr> })}
          </tbody></Table>)}
      </Card>

      {linhas.length > 0 || catalogo.length > 0 ? <Card title="Inteligência comercial (últimos 14 dias)">
        <KpiGrid>
          <Kpi label="Maior margem" value={maiorMargem[0]?.x.nome || '—'} sub={maiorMargem[0]?.m != null ? fmtPct(maiorMargem[0].m * 100, 0) + ' de margem' : ''} cor={COR.verde} />
          <Kpi label="Menor saída" value={baixaSaida[0]?.x.nome || '—'} sub={baixaSaida[0] ? `${baixaSaida[0].q} un vendidas` : ''} cor={COR.vermelho} />
          <Kpi label="Oportunidades" value={oportunidades.length} sub="alta margem e baixa saída" cor={COR.ouro} />
        </KpiGrid>
        {oportunidades.length > 0 && <div style={{ fontSize: 12.5, marginTop: 8 }}>💡 Vale impulsionar com venda adicional e pontos de campanha: {oportunidades.map(o => `${o.x.nome} (${fmtPct(o.m! * 100, 0)} de margem, ${o.q} vendidos)`).join('; ')}.</div>}
        <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 6 }}>A premiação por produto não considera só faturamento: produto sem estoque ou vendido abaixo do custo não gera pontos.</div>
      </Card> : null}

      {aberto && <Modal title="Nova meta" onClose={() => setAberto(false)} footer={<><button className="btn bo" onClick={() => setAberto(false)}>Cancelar</button><button className="btn bp" onClick={salvarMeta}>Salvar</button></>}>
        <Row>
          <Field label="Para quem" w={170}><select className="sel" value={f.escopo} onChange={e => setF({ ...f, escopo: e.target.value })}><option value="loja">Loja toda</option><option value="setor">Setor</option><option value="colaborador">Colaborador</option><option value="produto">Produto</option><option value="categoria">Categoria</option></select></Field>
          {f.escopo === 'setor' && <Field label="Setor"><select className="sel" value={f.setor} onChange={e => setF({ ...f, setor: e.target.value })}>{SETORES.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></Field>}
          {f.escopo === 'colaborador' && <Field label="Colaborador"><select className="sel" value={f.colab_id} onChange={e => setF({ ...f, colab_id: e.target.value })}><option value="">Escolha…</option>{gente.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>}
          {f.escopo === 'produto' && <Field label="Produto"><select className="sel" value={f.produto} onChange={e => setF({ ...f, produto: e.target.value })}><option value="">Escolha…</option>{catalogo.map(x => <option key={x.id}>{x.nome}</option>)}</select></Field>}
          {f.escopo === 'categoria' && <Field label="Categoria"><input className="inp" value={f.categoria} onChange={e => setF({ ...f, categoria: e.target.value })} /></Field>}
        </Row>
        <Row>
          <Field label="Tipo"><select className="sel" value={f.tipo} onChange={e => setF({ ...f, tipo: e.target.value })}>{TIPOS_META.map(t => <option key={t.id} value={t.id}>{t.nome}</option>)}</select></Field>
          <Field label={`Valor (${TIPOS_META.find(t => t.id === f.tipo)?.un})`} w={150}><NumInp value={f.valor} onChange={v => setF({ ...f, valor: v })} /></Field>
          <Field label="Período" w={150}><select className="sel" value={f.periodo} onChange={e => setF({ ...f, periodo: e.target.value })}><option value="dia">Por dia</option><option value="mes">Mensal</option><option value="campanha">Campanha</option></select></Field>
        </Row>
        <Row>
          <Field label="Início (opcional)" w={160}><input className="inp" type="date" value={f.inicio} onChange={e => setF({ ...f, inicio: e.target.value })} /></Field>
          <Field label="Fim (opcional)" w={160}><input className="inp" type="date" value={f.fim} onChange={e => setF({ ...f, fim: e.target.value })} /></Field>
          <Field label="Só neste dia da semana" w={170}><select className="sel" value={f.dia_semana} onChange={e => setF({ ...f, dia_semana: e.target.value })}><option value="">Todos</option>{DIAS.map((d, i) => <option key={i} value={i}>{d}</option>)}</select></Field>
        </Row>
        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>A meta mais específica vence (dia exato &gt; dia da semana &gt; geral). Turno e campanhas especiais: use início/fim e o período “Campanha”.</div>
      </Modal>}

      {prod && <Modal title={prod.id ? 'Editar produto' : 'Novo produto'} onClose={() => setProd(null)} footer={<><button className="btn bo" onClick={() => setProd(null)}>Cancelar</button><button className="btn bp" onClick={salvarProd}>Salvar</button></>}>
        <Row><Field label="Nome"><input className="inp" value={prod.nome} onChange={e => setProd({ ...prod, nome: e.target.value })} /></Field><Field label="Categoria"><input className="inp" value={prod.categoria} onChange={e => setProd({ ...prod, categoria: e.target.value })} placeholder="Pratos, Bebidas, Sobremesas…" /></Field></Row>
        <Row>
          <Field label="Preço (R$)"><NumInp value={prod.preco} onChange={v => setProd({ ...prod, preco: v })} /></Field><Field label="Custo / CMV (R$)"><NumInp value={prod.custo} onChange={v => setProd({ ...prod, custo: v })} /></Field>
          <Field label="Pontos por venda" hint="0 usa a regra geral"><NumInp value={prod.pontos} onChange={v => setProd({ ...prod, pontos: Math.round(v) })} /></Field><Field label="Comissão (R$)"><NumInp value={prod.comissao} onChange={v => setProd({ ...prod, comissao: v })} /></Field>
        </Row>
        <Row>
          <Field label="Setor responsável" w={180}><select className="sel" value={prod.setor} onChange={e => setProd({ ...prod, setor: e.target.value })}><option value="">—</option>{SETORES.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></Field>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', alignSelf: 'end', fontSize: 13 }}><input type="checkbox" checked={prod.estrategico} onChange={e => setProd({ ...prod, estrategico: e.target.checked })} style={{ width: 'auto' }} /> Produto estratégico</label>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', alignSelf: 'end', fontSize: 13 }}><input type="checkbox" checked={prod.disponivel} onChange={e => setProd({ ...prod, disponivel: e.target.checked })} style={{ width: 'auto' }} /> Disponível em estoque</label>
        </Row>
        <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Disponibilidade é marcada à mão por enquanto (integração com o Estoque ainda não ligada).{prod.id && ` Produto: ${(prod as ProdutoRow).nome}.`}</div>
      </Modal>}
    </div>
  )
}
void r2
