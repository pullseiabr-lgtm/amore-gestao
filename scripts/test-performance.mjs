// Testes do motor do Amore Performance: node scripts/test-performance.mjs
import assert from 'node:assert/strict'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { rolldown } from 'rolldown'

const saida = join(tmpdir(), `performance-${process.pid}.mjs`)
const b = await rolldown({ input: 'src/lib/performance.ts' })
await b.write({ file: saida, format: 'esm' })
const P = await import(pathToFileURL(saida).href)

let n = 0
const teste = (nome, fn) => { fn(); n++; console.log('✔', nome) }
const soma = o => Object.values(o).reduce((a, b) => a + b, 0)

teste('meta mensal distribuída soma exatamente e respeita o peso do dia da semana', () => {
  const d = P.distribuirMeta(300000, 2027, 1)
  assert.equal(Object.keys(d).length, 31)
  assert.equal(Math.round(soma(d) * 100), 30000000)
  assert.ok(d['2027-01-09'] > d['2027-01-05'], 'sábado > terça')
  const f = P.distribuirMeta(300000, 2027, 1, undefined, {}, ['2027-01-01'])
  assert.equal(f['2027-01-01'], undefined); assert.equal(Math.round(soma(f) * 100), 30000000)
  assert.deepEqual(P.distribuirMeta(0, 2027, 1), {})
})

teste('pesos vêm do histórico quando há dados em todos os dias da semana', () => {
  const diario = []
  for (let i = 0; i < 28; i++) { const d = new Date(Date.UTC(2026, 10, 1 + i)); const data = d.toISOString().slice(0, 10); diario.push({ data, valor: d.getUTCDay() === 6 ? 2000 : 1000 }) }
  const w = P.pesosDoHistorico(diario)
  assert.ok(w[6] > 1.5 && w[2] < 1)
  assert.deepEqual(P.pesosDoHistorico([{ data: '2026-11-02', valor: 10 }]), P.PESO_DOW_PADRAO)
})

teste('meta repartida entre pessoas é proporcional às horas e fecha o total', () => {
  const r = P.distribuirEntrePessoas(1000, [{ id: 'a', min: 480 }, { id: 'b', min: 240 }, { id: 'c', min: 0 }])
  assert.equal(Math.round(soma(r) * 100), 100000)
  assert.ok(r.a > r.b * 1.9 && r.a < r.b * 2.1); assert.equal(r.c, 0)
})

teste('atingimento, nota geral e classes', () => {
  assert.equal(P.atingimento(8450, 10000), 0.845)
  assert.equal(P.atingimento(0, 0), null)
  assert.equal(P.atingimento(8, 10, true), 1)
  assert.ok(P.atingimento(20, 10, true) === 0.5)
  assert.equal(P.performanceGeral([1.5, 0.5]), 85) // 1.5 vira 1.2
  assert.equal(P.performanceGeral([null, null]), null)
  assert.equal(P.classePerf(87).nome, 'Bom desempenho')
})

teste('projeção do dia pelo ritmo e previsão do mês', () => {
  assert.equal(P.projecaoDia(1000, 10.2), null) // cedo demais
  assert.equal(P.projecaoDia(5000, 16.5), 10000) // metade do expediente 10–23
  assert.equal(P.projecaoDia(9000, 23), 9000)
  const dec = ['2027-01-04', '2027-01-05'], rest = ['2027-01-06', '2027-01-07']
  const p = P.previsaoMes(2000, dec, rest, [1, 1, 1, 1, 1, 1, 1])
  assert.equal(p, 4000)
})

const V = (o) => ({ unidade: 'Amore CD', data: '2027-01-10', colab_id: 'c1', setor: 'frente', canal: 'salao', pedido_ref: null, produto: 'Parmegiana frango', categoria: 'Pratos', qtd: 1, valor: 50, custo: 20, adicional: false, status: 'valida', ...o })

teste('cancelada e devolvida não entram; ticket por pedido; adicional; sem atribuição', () => {
  const r = P.resumirVendas([
    V({ pedido_ref: '1', valor: 100 }), V({ pedido_ref: '1', valor: 20, adicional: true, produto: 'Suco', categoria: 'Bebidas', custo: 5 }),
    V({ pedido_ref: '2', valor: 60 }), V({ pedido_ref: '3', valor: 999, status: 'cancelada' }), V({ pedido_ref: '4', valor: 999, status: 'devolvida' }),
    V({ pedido_ref: '5', valor: 40, colab_id: null }),
  ])
  assert.equal(r.faturamento, 220); assert.equal(r.pedidos, 3); assert.equal(r.ticket, 73.33)
  assert.equal(r.pedidosComAdicional, 1); assert.equal(Math.round(r.pctAdicional * 100), 33)
  assert.equal(r.canceladoQtd, 2); assert.equal(r.semAtribuicaoValor, 40)
  const m = P.porColaborador([V({ valor: 10 }), V({ valor: 5, colab_id: null })])
  assert.equal(m.size, 1); assert.equal(m.get('c1').faturamento, 10)
})

teste('margem por produto usa o custo cadastrado quando a venda não traz custo', () => {
  const l = P.porProduto([V({ qtd: 2, valor: 100, custo: 0 })], [{ nome: 'parmegiana FRANGO', categoria: 'Pratos', preco: 50, custo: 18, estrategico: true, pontos: 0, disponivel: true }])
  assert.equal(l[0].custo, 36); assert.equal(l[0].margem, 64); assert.equal(l[0].margemUnit, 32); assert.ok(l[0].estrategico)
})

// ───── disciplina
const regras = [['pontualidade', 10], ['assiduidade', 20], ['cumprimento_jornada', 15], ['cumprimento_escala', 15], ['atraso_leve', -5], ['atraso_medio', -10], ['atraso_grave', -15], ['falta_injustificada', -40], ['saida_antecipada', -15], ['saida_nao_autorizada', -15], ['intervalo_irregular', -10]].map(([evento, pontos]) => ({ evento, setor: '*', pontos, ativo: true }))
const J = (o) => ({ colaborador_id: 'c1', data: '2027-01-04', previsto_min: 528, trabalhado_min: 528, atraso_min: 0, saida_antecipada_min: 0, falta: false, ...o })
const disc = (jornadas, ocorrencias = []) => P.proporDisciplina({ jornadas, ocorrencias, regras, desde: '2027-01-01', ate: '2027-02-01', setorDe: () => null })
const total = r => r.pontos.reduce((s, p) => s + p.pontos, 0)

teste('dia perfeito rende pontualidade + assiduidade + jornada + escala (60)', () => assert.equal(total(disc([J()])), 60))

teste('atraso dentro da tolerância é pontual; fora dela perde pela faixa', () => {
  assert.ok(disc([J({ atraso_min: 5 })]).pontos.some(p => p.evento === 'pontualidade'))
  const r = disc([J({ atraso_min: 20, trabalhado_min: 508 })])
  assert.ok(r.pontos.some(p => p.evento === 'atraso_medio')); assert.ok(!r.pontos.some(p => p.evento === 'pontualidade'))
})

teste('falta: sem justificativa perde 40; atestado/abonada não gera nem perde nada', () => {
  assert.equal(total(disc([J({ falta: true, trabalhado_min: 0 })])), -40)
  assert.equal(disc([J({ falta: true, trabalhado_min: 0 })], [{ colaborador_id: 'c1', data: '2027-01-04', tipo: 'atestado', status: 'justificada' }]).pontos.length, 0)
  assert.equal(disc([J({ falta: true, trabalhado_min: 0 })], [{ colaborador_id: 'c1', data: '2027-01-04', tipo: 'falta', status: 'abonada' }]).pontos.length, 0)
})

teste('ocorrência em aberto depende de análise humana: dia é pulado', () => {
  const r = disc([J({ atraso_min: 30 })], [{ colaborador_id: 'c1', data: '2027-01-04', tipo: 'atraso', status: 'aberta' }])
  assert.equal(r.pontos.length, 0); assert.equal(r.puladosPorAnalise, 1)
})

teste('atraso abonado conta como pontual; saída sem autorização e intervalo só com ocorrência não justificada', () => {
  assert.ok(disc([J({ atraso_min: 40 })], [{ colaborador_id: 'c1', data: '2027-01-04', tipo: 'atraso', status: 'abonada' }]).pontos.some(p => p.evento === 'pontualidade'))
  const r = disc([J()], [{ colaborador_id: 'c1', data: '2027-01-04', tipo: 'saida_sem_autorizacao', status: 'nao_justificada' }, { colaborador_id: 'c1', data: '2027-01-04', tipo: 'intervalo_irregular', status: 'nao_justificada' }])
  assert.ok(r.pontos.some(p => p.evento === 'saida_nao_autorizada')); assert.ok(r.pontos.some(p => p.evento === 'intervalo_irregular'))
  assert.ok(!r.pontos.some(p => p.evento === 'cumprimento_escala'))
  // saída autorizada (sem ocorrência) não penaliza
  assert.ok(!disc([J()]).pontos.some(p => p.pontos < 0))
})

teste('hoje e folga não pontuam', () => {
  assert.equal(disc([J({ data: '2027-02-01' })]).pontos.length, 0)
  assert.equal(disc([J({ previsto_min: 0, trabalhado_min: 0 })]).pontos.length, 0)
})

teste('Índice de Comprometimento: perfeito=100; atrasos e falta reduzem; abonada fica fora', () => {
  const dias = (n, f = {}) => Array.from({ length: n }, (_, i) => J({ data: `2027-01-${String(4 + i).padStart(2, '0')}`, ...f }))
  assert.equal(P.indiceComprometimento('c1', dias(10), [], '2027-02-01').ic, 100)
  const mix = [...dias(8), J({ data: '2027-01-12', atraso_min: 30, trabalhado_min: 498 }), J({ data: '2027-01-13', falta: true, trabalhado_min: 0 })]
  const r = P.indiceComprometimento('c1', mix, [], '2027-02-01')
  assert.ok(r.ic < 95 && r.ic > 70, 'ic=' + r.ic); assert.equal(r.faltasInj, 1); assert.equal(r.atrasos, 1)
  const ab = P.indiceComprometimento('c1', mix, [{ colaborador_id: 'c1', data: '2027-01-13', tipo: 'atestado', status: 'justificada' }], '2027-02-01')
  assert.ok(ab.ic > r.ic); assert.equal(ab.faltasAbonadas, 1)
  const aberta = P.indiceComprometimento('c1', mix, [{ colaborador_id: 'c1', data: '2027-01-13', tipo: 'falta', status: 'aberta' }], '2027-02-01')
  assert.equal(aberta.faltasInj, 0); assert.equal(aberta.pendentes, 1); assert.ok(aberta.ic > r.ic, 'dia em análise não pesa no índice')
  assert.equal(P.indiceComprometimento('c1', [], [], '2027-02-01').ic, null)
  assert.equal(P.classeIC(96).nome, 'Excelente'); assert.equal(P.classeIC(72).nome, 'Em desenvolvimento'); assert.equal(P.classeIC(30).nome, 'Necessita acompanhamento')
})

// ───── pontos de desempenho
const produtos = [
  { nome: 'Parmegiana frango', categoria: 'Pratos', preco: 50, custo: 20, estrategico: true, pontos: 0, disponivel: true },
  { nome: 'Brownie', categoria: 'Sobremesas', preco: 15, custo: 5, estrategico: true, pontos: 30, disponivel: false },
  { nome: 'Combo prejuízo', categoria: 'Pratos', preco: 10, custo: 20, estrategico: true, pontos: 0, disponivel: true },
]
const regrasD = [['venda_estrategica', 20], ['venda_adicional', 10], ['meta_individual', 200], ['meta_coletiva', 100], ['avaliacao_positiva', 15], ['zero_erros', 50], ['produtividade_padrao', 50]].map(([evento, pontos]) => ({ evento, setor: '*', pontos, ativo: true }))
const desemp = (o) => P.proporDesempenho({ vendas: [], produtos, indicadores: [], metas: [], jornadas: [], regras: regrasD, setorDe: () => null, desde: '2027-01-01', ate: '2027-01-31', unidade: 'Amore CD', ...o })

teste('produto estratégico pontua; sem estoque, abaixo do custo, cancelada e sem responsável não pontuam', () => {
  const r = desemp({ vendas: [
    V({ qtd: 3, valor: 150 }), V({ produto: 'Brownie', qtd: 2, valor: 30 }), V({ produto: 'Combo prejuízo', qtd: 1, valor: 10 }),
    V({ qtd: 5, valor: 250, status: 'cancelada' }), V({ qtd: 4, valor: 200, colab_id: null }),
    V({ qtd: 1, valor: 20, adicional: true, produto: 'Suco', categoria: 'Bebidas' }),
  ] })
  const est = r.pontos.filter(p => p.evento === 'venda_estrategica')
  assert.equal(est.length, 1); assert.equal(est[0].pontos, 60); assert.equal(r.foraDeRegra, 2); assert.equal(r.semAtribuicao, 1)
  assert.equal(r.pontos.find(p => p.evento === 'venda_adicional').pontos, 10)
})

teste('meta individual é ajustada pelas horas trabalhadas', () => {
  const meta = { unidade: 'Amore CD', escopo: 'colaborador', setor: null, colab_id: 'c1', produto: null, categoria: null, tipo: 'faturamento', valor: 1000, periodo: 'dia', inicio: null, fim: null, dia_semana: null, ativo: true }
  const vendas = [V({ valor: 600 })]
  assert.ok(!desemp({ vendas, metas: [meta] }).pontos.some(p => p.evento === 'meta_individual'))
  const meia = [{ colaborador_id: 'c1', data: '2027-01-10', previsto_min: 480, trabalhado_min: 240, atraso_min: 0, saida_antecipada_min: 0, falta: false }]
  assert.ok(desemp({ vendas, metas: [meta], jornadas: meia }).pontos.some(p => p.evento === 'meta_individual' && p.pontos === 200))
})

teste('meta coletiva paga quem trabalhou; zero erros e avaliações vêm dos indicadores', () => {
  const metaL = { unidade: 'Amore CD', escopo: 'loja', setor: null, colab_id: null, produto: null, categoria: null, tipo: 'faturamento', valor: 500, periodo: 'dia', inicio: null, fim: null, dia_semana: null, ativo: true }
  const jor = [{ colaborador_id: 'c1', data: '2027-01-10', previsto_min: 480, trabalhado_min: 480, atraso_min: 0, saida_antecipada_min: 0, falta: false }, { colaborador_id: 'c2', data: '2027-01-10', previsto_min: 480, trabalhado_min: 0, atraso_min: 0, saida_antecipada_min: 0, falta: true }]
  const r = desemp({ vendas: [V({ valor: 700 })], metas: [metaL], jornadas: jor, indicadores: [
    { unidade: 'Amore CD', data: '2027-01-10', colab_id: 'c1', setor: 'frente', indicador: 'erros', valor: 0 },
    { unidade: 'Amore CD', data: '2027-01-10', colab_id: 'c1', setor: 'frente', indicador: 'avaliacao_positiva', valor: 3 },
  ] })
  const col = r.pontos.filter(p => p.evento === 'meta_coletiva'); assert.equal(col.length, 1); assert.equal(col[0].colab_id, 'c1')
  assert.equal(r.pontos.find(p => p.evento === 'avaliacao_positiva').pontos, 45)
  assert.ok(r.pontos.some(p => p.evento === 'zero_erros'))
  // com erro lançado, não há zero erros
  assert.ok(!desemp({ jornadas: jor, indicadores: [{ unidade: 'Amore CD', data: '2027-01-10', colab_id: 'c1', setor: 'frente', indicador: 'erros', valor: 2 }] }).pontos.some(p => p.evento === 'zero_erros'))
})

// ───── premiação
teste('premiação: conquistado só com pontos confirmados; pendente mostra o que depende de validação; IC mínimo barra', () => {
  const tiers = [{ nome: 'Meta', min_pontos: 200, valor: 50 }, { nome: 'Supermeta', min_pontos: 400, valor: 100 }]
  const r = P.calcularPremios({ tiers, min_ic: 80, colabs: [{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }],
    confirmados: new Map([['a', 250], ['b', 100], ['c', 500], ['d', 500]]), pendentes: new Map([['a', 200], ['b', 120]]),
    ic: new Map([['a', 95], ['b', 90], ['c', 60], ['d', null]]) })
  const por = Object.fromEntries(r.map(x => [x.colab_id, x]))
  assert.equal(por.a.conquistado, 50); assert.equal(por.a.pendente, 50); assert.equal(por.a.potencial, 100)
  assert.equal(por.b.conquistado, 0); assert.equal(por.b.pendente, 50)
  assert.equal(por.c.conquistado, 0); assert.equal(por.c.elegivel, false); assert.match(por.c.motivo, /abaixo do mínimo/)
  assert.equal(por.d.elegivel, false)
})

// ───── IA
teste('IA: alerta de vendas aponta a categoria que cai e a oportunidade de sobremesa', () => {
  const hoje = [V({ valor: 800, categoria: 'Pratos', qtd: 10 })]
  const ant = [V({ valor: 2000, categoria: 'Pratos' }), V({ valor: 400, categoria: 'Bebidas', qtd: 20 })]
  const metas = [{ unidade: 'Amore CD', escopo: 'loja', setor: null, colab_id: null, produto: null, categoria: null, tipo: 'sobremesas', valor: 40, periodo: 'dia', inicio: null, fim: null, dia_semana: null, ativo: true }]
  const a = P.diagnosticar({ unidade: 'Amore CD', data: '2027-01-10', hora: 16.5, vendasHoje: hoje, vendasMesmoDiaAnterior: ant, metaFaturamentoDia: 4000, metas, produtos: [], indicadoresHoje: [{ unidade: 'Amore CD', data: '2027-01-10', colab_id: null, setor: 'cozinha', indicador: 'tempo_preparo', valor: 30 }], acompanhar: [{ nome: 'Fulano', motivo: 'IC 62' }] })
  const v = a.find(x => x.tipo === 'vendas'); assert.ok(v && v.severidade === 'critico'); assert.match(v.detalhe, /Pratos/)
  assert.ok(a.some(x => x.tipo === 'oportunidade' && /sobremesas/.test(x.titulo)))
  assert.ok(a.some(x => x.tipo === 'operacional' && x.severidade === 'critico'))
  assert.ok(a.some(x => x.tipo === 'pessoas'))
  // loja no ritmo: nenhum alerta de vendas
  assert.ok(!P.diagnosticar({ unidade: 'Amore CD', data: '2027-01-10', hora: 16.5, vendasHoje: [V({ valor: 2100 })], vendasMesmoDiaAnterior: [], metaFaturamentoDia: 4000, metas: [], produtos: [], indicadoresHoje: [], acompanhar: [] }).some(x => x.tipo === 'vendas'))
})

teste('relatório de fechamento traz meta, comparativo e previsão', () => {
  const h = P.resumirVendas([V({ pedido_ref: '1', valor: 8450 })]), a = P.resumirVendas([V({ valor: 7000 })])
  const t = P.relatorioFechamento({ unidade: 'Amore CD', data: '2027-01-10', hoje: h, anterior: a, metaDia: 10000, produtos: P.porProduto([V({ valor: 8450 })], []), alertas: [], previsaoMes: 250000, metaMes: 300000 })
  assert.match(t, /84,5% da meta/); assert.match(t, /20,7%/); assert.match(t, /Previsão do mês/)
})

console.log(`\n${n} testes ok`)

// ───── Montar meta
{
  const entrada = (o = {}) => ({ metaMes: 310000, diasOperacao: 31, ticketAtual: 45, ticketMeta: 52, pedidosDiaAtual: 180, valorAdicional: 14, horasOperacao: 13, capacidade: { atendimento: 12, cozinha: 15 },
    produtos: [{ nome: 'Parmegiana', categoria: 'Pratos', preco: 50, custo: 20, share: 0.7 }, { nome: 'Suco', categoria: 'Bebidas', preco: 10, custo: 3, share: 0.2 }, { nome: 'Brownie', categoria: 'Sobremesas', preco: 15, custo: 5, share: 0.1 }],
    equipe: [...'abcd'].map(id => ({ id, nome: id, setor: 'frente' })).concat([...'ef'].map(id => ({ id, nome: id, setor: 'cozinha' }))), ...o })
  teste('plano: pedidos, ticket, adicional, produtos e CMV saem da meta', () => {
    const p = P.gerarPlano(entrada())
    assert.equal(p.metaDia, 10000); assert.equal(p.pedidosDia, Math.ceil(10000 / 52))
    assert.equal(p.gapTicket, 7); assert.equal(p.pctAdicional, 0.5); assert.equal(p.adicionaisDia, Math.ceil(p.pedidosDia * 0.5))
    assert.equal(p.produtos.find(x => x.nome === 'Parmegiana').qtdDia, 140); assert.equal(p.produtos.find(x => x.nome === 'Suco').qtdDia, 200)
    assert.equal(p.bebidasDia, 200); assert.equal(p.sobremesasDia, Math.ceil(1000 / 15)); assert.equal(p.pratosDia, 140)
    assert.ok(Math.abs(p.cmvLimite - (0.7 * 0.4 + 0.2 * 0.3 + 0.1 * (1 / 3))) < 1e-9)
    assert.ok(p.crescimentoPedidos > 0 && Math.abs(p.crescimentoTicket - (52 / 45 - 1)) < 1e-9)
  })
  teste('plano: capacidade da equipe 5x2 acusa falta de gente; metas individuais', () => {
    const p = P.gerarPlano(entrada())
    assert.ok(p.necessarias.atendimento >= 1); assert.equal(p.pessoas.frente, 4); assert.equal(p.pessoas.cozinha, 2)
    assert.equal(p.metaIndividual.atendimento, 3500); assert.equal(p.metaIndividual.cozinhaPratos, 98)   // 5x2: meta por dia trabalhado
    const pouca = P.gerarPlano(entrada({ equipe: [{ id: 'a', nome: 'a', setor: 'frente' }, { id: 'e', nome: 'e', setor: 'cozinha' }] }))
    assert.ok(pouca.faltam.atendimento > 0 && pouca.alertas.some(a => /Faltam/.test(a.texto)))
  })
  teste('plano: entradas incompletas viram alertas, não números enganosos', () => {
    const p = P.gerarPlano(entrada({ metaMes: 0, ticketAtual: null, produtos: [], equipe: [] }))
    const txt = p.alertas.map(a => a.texto).join('|')
    assert.match(txt, /meta de faturamento/); assert.match(txt, /ticket médio atual/); assert.match(txt, /produtos/); assert.match(txt, /Nenhum colaborador/)
    assert.equal(p.pctAdicional, null)
    assert.ok(P.gerarPlano(entrada({ ticketMeta: 40 })).alertas.some(a => /abaixo do atual/.test(a.texto)))
  })
}
console.log(`\n${n} testes ok (com plano)`)

// ───── Premiação diluída por dia de meta batida
teste('premiação diária: dias batidos × valor, potencial pela escala, IC mínimo e folga', () => {
  const r = P.calcularPremioDiario({ valor_dia: 18, min_ic: 70, colabs: [{ id: 'a' }, { id: 'b' }, { id: 'c' }],
    diasConf: new Map([['a', 5], ['b', 5], ['c', 0]]), diasPend: new Map([['a', 2]]), diasPrevistos: new Map([['a', 12], ['b', 12], ['c', 12]]), ic: new Map([['a', 95], ['b', 60], ['c', 90]]) })
  const a = r.find(x => x.colab_id === 'a'), b = r.find(x => x.colab_id === 'b'), c = r.find(x => x.colab_id === 'c')
  assert.equal(a.conquistado, 90); assert.equal(a.pendente, 36); assert.equal(a.potencial, 216); assert.match(a.faixa, /5 dia\(s\) de meta \(\+2 em validação\)/)
  assert.equal(b.conquistado, 0); assert.equal(b.elegivel, false); assert.match(b.motivo, /abaixo do mínimo 70/)
  assert.equal(c.conquistado, 0); assert.equal(c.faixa, null)
})
console.log(`\n${n} testes ok (com premiação diária)`)

// ───── Placar diário de 100 pontos e prêmio coletivo
{
  const D = '2027-03-10'
  const v = (colab, valor, o = {}) => ({ unidade: 'L', data: D, colab_id: colab, setor: 'frente', canal: null, pedido_ref: o.ped ?? null, produto: o.prod ?? 'X', categoria: null, qtd: o.qtd ?? 1, valor, custo: 0, adicional: !!o.ad, status: o.st ?? 'valida' })
  const entrada = (vendasDia, extra = {}) => ({ data: D, colabs: [{ id: 'a', setor: 'frente' }, { id: 'b', setor: 'frente' }], vendasDia, metaDiaLoja: 2250,
    metaIndividual: new Map([['a', 787.5], ['b', 787.5]]), metaAdicionalPct: 50, metaEstrategicos: 10, estrategicos: new Set(['prato']), jornadas: [], indicadores: [], tolerancia: 5, ...extra })
  const tiers = [{ nome: '100%', min_pontos: 100, valor: 50 }, { nome: '110%', min_pontos: 110, valor: 75 }, { nome: '120%', min_pontos: 120, valor: 100 }]
  teste('placar: 40 vendas + 20 produtos + 20 execução + 20 disciplina somam 100 no dia perfeito', () => {
    const vs = [v('a', 787.5, { ped: '1', ad: true, prod: 'Prato', qtd: 10 }), v('b', 787.5, { ped: '2', ad: true, prod: 'Prato', qtd: 10 })]
    const pl = P.placarDia(entrada(vs))
    assert.equal(pl.colabs[0].total, 100); assert.equal(pl.colabs[0].vendas, 40); assert.equal(pl.colabs[0].produtos, 20)
    assert.ok(Math.abs(pl.atingLoja - 1575 / 2250) < 1e-9)
  })
  teste('placar: proporcional à meta, cancelado não conta, erro tira 5, atraso derruba pontualidade', () => {
    const vs = [v('a', 393.75, { ped: '1' }), v('a', 5000, { ped: '2', st: 'cancelada' })]
    const pl = P.placarDia(entrada(vs, { indicadores: [{ unidade: 'L', data: D, colab_id: 'a', setor: 'frente', indicador: 'erros', valor: 2 }], jornadas: [{ colaborador_id: 'a', data: D, previsto_min: 480, trabalhado_min: 480, atraso_min: 20, saida_antecipada_min: 0, falta: false }] }))
    const a = pl.colabs.find(c => c.colab_id === 'a')
    assert.equal(a.vendas, 20); assert.equal(a.produtividade, 10); assert.equal(a.disciplina, 10); assert.equal(pl.faturamento, 393.75)
    assert.equal(pl.colabs.find(c => c.colab_id === 'b').presente, false)
  })
  teste('prêmio coletivo: faixa pelo atingimento da loja e divisão proporcional à nota', () => {
    const mk = (a, b) => ({ data: D, atingLoja: 1.1, faturamento: 2475, meta: 2250, colabs: [{ colab_id: 'a', presente: true, total: a, vendas: 0, produtos: 0, produtividade: 0, disciplina: 0, notas: [] }, { colab_id: 'b', presente: true, total: b, vendas: 0, produtos: 0, produtividade: 0, disciplina: 0, notas: [] }] })
    const r = P.premioColetivoDia(mk(100, 50), tiers, new Set(['a', 'b']))
    assert.equal(r.pool, 75); assert.equal(r.faixa, '110%'); assert.equal(r.partes.get('a'), 50); assert.equal(r.partes.get('b'), 25)
    assert.equal([...r.partes.values()].reduce((s, x) => s + x, 0), 75)
    assert.equal(P.premioColetivoDia({ ...mk(100, 100), atingLoja: 0.99 }, tiers, new Set(['a', 'b'])).pool, 0)
    assert.equal(P.premioColetivoDia({ ...mk(100, 100), atingLoja: 1.2 }, tiers, new Set(['a', 'b'])).pool, 100)
    const so = P.premioColetivoDia(mk(100, 100), tiers, new Set(['a']))   // b inelegível: tudo para a
    assert.equal(so.partes.get('a'), 75); assert.equal(so.partes.has('b'), false)
  })
  teste('prêmio coletivo no período: ontem conquistado, hoje pendente, IC mínimo', () => {
    const ent = d => ({ ...entrada([v('a', 1200, { ped: d + '1', ad: true, prod: 'Prato', qtd: 10 }), v('b', 1200, { ped: d + '2', ad: true, prod: 'Prato', qtd: 10 })]), data: d })
    const r = P.calcularPremioColetivo({ datas: ['2027-03-09', '2027-03-10'], hoje: '2027-03-10', tiers, min_ic: 70, colabs: [{ id: 'a' }, { id: 'b' }], ic: new Map([['a', 95], ['b', 60]]), entradaDia: ent })
    const a = r.find(x => x.colab_id === 'a'), b = r.find(x => x.colab_id === 'b')
    assert.equal(a.conquistado, 50); assert.equal(a.pendente, 50)   // b é inelegível: a leva a faixa 100% (2.400 de 2.250 = 106%)
    assert.equal(b.conquistado, 0); assert.equal(b.elegivel, false); assert.equal(a.dias, 2)
  })
  console.log(`\n${n} testes ok (com placar de 100 pontos)`)
}
