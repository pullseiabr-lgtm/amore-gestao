// Testes do motor de Escala & Jornada: node scripts/test-jornada.mjs
import assert from 'node:assert/strict'
import { rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { rolldown } from 'rolldown'

const saida = join(tmpdir(), `jornada-${process.pid}.mjs`)
const b = await rolldown({ input: 'src/lib/jornada.ts' })
await b.write({ file: saida, format: 'esm' })
const J = await import(pathToFileURL(saida).href)

let n = 0
const teste = (nome, fn) => { fn(); n++; console.log('✔', nome) }

const U = 'Amore CD'
const turnos = [
  { id: 'M', unidade: U, nome: 'Manhã', inicio: '07:00', fim: '16:48', intervalo_min: 60 },
  { id: 'T', unidade: U, nome: 'Tarde', inicio: '13:00', fim: '22:48', intervalo_min: 60 },
]
const colaboradores = 'Ana Bia Caio Duda Edu Fábio Gil Hugo'.split(' ').map((nome, i) => ({ id: 'c' + i, nome, unidade: U, setor_id: 'coz', ativo: true }))
const contratos = colaboradores.map(c => ({ colaborador_id: c.id, regime: '5x2', jornada_semanal_min: 2640, jornada_diaria_min: 528, salario: 2200, encargos_pct: 30, beneficios: 0 }))
const dim = [0, 1, 2, 3, 4, 5, 6].flatMap(d => ['M', 'T'].map(t => ({ unidade: U, setor_id: 'coz', turno_id: t, dia_semana: d, pessoas: [5, 6].includes(d) ? 3 : 2 })))
const base = { unidade: U, inicio: '2027-01-04', fim: '2027-01-31', colaboradores, contratos, turnos, dimensionamento: dim }

teste('gera 4 semanas 5x2 sem conflito', () => {
  const r = J.gerarEscala(base)
  assert.deepEqual(r.conflitos.filter(c => c.nivel === 'erro'), [])
  assert.equal(r.itens.length, 8 * 28)
  for (const c of colaboradores) for (let s = 0; s < 4; s++) {
    const sem = r.itens.filter(i => i.colaborador_id === c.id && J.segundaDe(i.data) === J.addDias(base.inicio, 7 * s))
    assert.equal(sem.filter(i => i.tipo === 'trabalho').length, 5, `${c.nome} semana ${s + 1}`)
  }
})
teste('dois setores: folgas respeitam a demanda de cada um', () => {
  const equipe = colaboradores.map((c, i) => ({ ...c, setor_id: i < 5 ? 'coz' : 'sal' }))
  const d2 = [0, 1, 2, 3, 4, 5, 6].flatMap(d => [['coz', 'M', 2], ['coz', 'T', 1], ['sal', 'T', 1]].map(([setor_id, turno_id, pessoas]) => ({ unidade: U, setor_id, turno_id, dia_semana: d, pessoas })))
  for (let s = 0; s < 8; s++) {
    const inicio = J.addDias('2027-01-04', 7 * s)
    const r = J.gerarEscala({ ...base, inicio, fim: J.addDias(inicio, 27), colaboradores: equipe, dimensionamento: d2 })
    assert.deepEqual(r.conflitos.filter(c => c.nivel === 'erro').map(c => c.msg), [], 'início ' + inicio)
  }
})
teste('aponta falta de cobertura', () => {
  const r = J.gerarEscala({ ...base, fim: '2027-01-10', colaboradores: colaboradores.slice(0, 3) })
  assert.ok(r.conflitos.some(c => c.codigo === 'cobertura' && c.nivel === 'erro'))
})
teste('férias não são escaladas e folga continua proporcional', () => {
  const r = J.gerarEscala({ ...base, fim: '2027-01-17', indisponibilidades: [{ colaborador_id: 'c0', inicio: '2027-01-04', fim: '2027-01-10', tipo: 'ferias' }] })
  assert.ok(r.itens.filter(i => i.colaborador_id === 'c0' && i.data <= '2027-01-10').every(i => i.tipo === 'ferias'))
  assert.ok(!r.conflitos.some(c => c.codigo === 'indisponivel'))
})
teste('valida interjornada, sequência e intervalo', () => {
  const it = (data, inicio, fim, intervalo_min = 60) => ({ colaborador_id: 'c0', data, tipo: 'trabalho', turno_id: 'M', setor_id: 'coz', inicio, fim, intervalo_min })
  const itens = [it('2027-01-04', '14:00', '23:48'), it('2027-01-05', '07:00', '16:48', 30), ...[6, 7, 8, 9, 10].map(d => it(`2027-01-${String(d).padStart(2, '0')}`, '07:00', '16:48'))]
  const cods = new Set(J.validarEscala(itens, { ...base, dimensionamento: [], fim: '2027-01-10' }).map(c => c.codigo))
  for (const c of ['interjornada', 'intrajornada', 'dsr', 'regime', 'semana']) assert.ok(cods.has(c), c)
})
teste('substituto: só quem está de folga e sem violar descanso', () => {
  const r = J.gerarEscala(base)
  const alvo = r.itens.find(i => i.tipo === 'trabalho' && i.data === '2027-01-13')
  const rank = J.rankingSubstitutos(alvo, r.itens, base)
  assert.ok(rank.length > 0)
  for (const c of rank) assert.equal(r.itens.find(i => i.colaborador_id === c.colab.id && i.data === alvo.data).tipo, 'folga')
})

teste('substituto com histórico publicado anterior (sem contar dia em dobro)', () => {
  const r = J.gerarEscala(base)
  const alvo = r.itens.find(i => i.tipo === 'trabalho' && i.data === '2027-01-20')
  const antes = r.itens.filter(i => i.data < alvo.data)
  const semHist = J.rankingSubstitutos(alvo, r.itens, { ...base, inicio: alvo.data, fim: alvo.data })
  const comHist = J.rankingSubstitutos(alvo, r.itens, { ...base, inicio: alvo.data, fim: alvo.data, historico: antes })
  assert.ok(comHist.length > 0)
  assert.deepEqual(comHist.map(c => c.colab.id).sort(), comHist.map(c => c.colab.id).filter(id => semHist.some(s => s.colab.id === id)).sort())
})

const item = { colaborador_id: 'c0', data: '2027-01-04', tipo: 'trabalho', turno_id: 'M', setor_id: 'coz', inicio: '07:00', fim: '16:48', intervalo_min: 60 }
const mk = (tipo, hora, data = '2027-01-04', diaReal = data) => ({ colaborador_id: 'c0', data_ref: data, tipo, instante: `${diaReal}T${hora}:00-03:00`, ativo: true })
const dia = extra => J.apurarDia({ colaborador_id: 'c0', data: '2027-01-04', item, marcacoes: [], agora: new Date('2027-01-05T12:00:00-03:00'), ...extra })

teste('apura atraso, extra e score em minutos', () => {
  const a = dia({ marcacoes: [mk('entrada', '07:20'), mk('intervalo_ini', '12:00'), mk('intervalo_fim', '13:00'), mk('saida', '18:00')] })
  assert.equal(a.atraso_min, 20); assert.equal(a.trabalhado_min, 580); assert.equal(a.extra_min, 52); assert.equal(a.score, 100 - 10 - 5)
})
teste('tolerância de 5 minutos não gera atraso', () => {
  const a = dia({ marcacoes: [mk('entrada', '07:05'), mk('intervalo_ini', '12:00'), mk('intervalo_fim', '13:00'), mk('saida', '16:48')] })
  assert.equal(a.atraso_min, 0); assert.equal(a.score, 100)
})
teste('falta sem justificativa; atestado não penaliza', () => {
  assert.equal(dia({}).situacao, 'falta'); assert.equal(dia({}).score, 60)
  assert.equal(dia({ ocorrencias: [{ colaborador_id: 'c0', data: '2027-01-03', dias: 3, tipo: 'atestado', status: 'aberta' }] }).situacao, 'justificado')
})
teste('entrada sem saída e saída da base sem retorno', () => {
  const a = dia({ marcacoes: [mk('entrada', '07:00')], saidas: [{ colaborador_id: 'c0', data: '2027-01-04', saida: '2027-01-04T10:00:00-03:00', retorno: null, destino: 'Banco', autorizado_por: null }] })
  assert.equal(a.situacao, 'incompleto')
  assert.deepEqual(a.desvios.map(d => d.tipo).sort(), ['esquecimento_ponto', 'saida_sem_autorizacao', 'tempo_fora'])
})
teste('turno que cruza a meia-noite', () => {
  const noite = { ...item, inicio: '18:00', fim: '03:48' }
  const a = J.apurarDia({ colaborador_id: 'c0', data: '2027-01-04', item: noite, agora: new Date('2027-01-06T00:00:00-03:00'),
    marcacoes: [mk('entrada', '18:00'), mk('intervalo_ini', '22:00'), mk('intervalo_fim', '23:00'), mk('saida', '03:48', '2027-01-04', '2027-01-05')] })
  assert.equal(a.trabalhado_min, 528); assert.equal(a.score, 100)
})
teste('banco de horas: saldo, FIFO e vencimento', () => {
  const movs = [
    { colaborador_id: 'c0', data: '2026-07-01', minutos: 120, tipo: 'credito', vence_em: J.venceEm('2026-07-01', 6) },
    { colaborador_id: 'c0', data: '2026-09-01', minutos: 60, tipo: 'credito', vence_em: J.venceEm('2026-09-01', 6) },
    { colaborador_id: 'c0', data: '2026-10-01', minutos: -90, tipo: 'compensacao' },
  ]
  const s = J.saldoBanco(movs, '2027-01-04')
  assert.equal(s.saldo, 90); assert.equal(s.vencidos, 30); assert.equal(J.venceEm('2026-08-31', 6), '2027-02-28')
})
teste('custo, necessidade de contratação e CSV sem fórmula', () => {
  assert.equal(Math.round(J.custoMinutos(contratos[0], 528, 60)), Math.round(13 * (528 + 90) / 60))
  assert.equal(J.necessidadeContratacao(U, dim, colaboradores.slice(0, 5))[0].falta, 2)
  assert.ok(J.csv([['=1+1', -5]]).includes("'=1+1;-5"))
})

await rm(saida, { force: true })
console.log(`\n${n} testes OK`)
