// Amore Performance — motor de cálculo (puro, sem acesso a banco). Testado em scripts/test-performance.mjs.
import { addDias, datasEntre } from './jornada'

export const SETORES = [
  { id: 'frente', nome: 'Frente de loja' },
  { id: 'balcao', nome: 'Balcão' },
  { id: 'cozinha', nome: 'Cozinha' },
] as const
export const nomeSetor = (id?: string | null) => SETORES.find(s => s.id === id)?.nome || id || '—'

/** Tipos de meta oferecidos no cadastro (unidade → como é medido) */
export const TIPOS_META: { id: string; nome: string; un: 'R$' | 'un' | '%' | 'min' | 'pts'; menorMelhor?: boolean }[] = [
  { id: 'faturamento', nome: 'Faturamento', un: 'R$' },
  { id: 'ticket', nome: 'Ticket médio', un: 'R$' },
  { id: 'qtd_produto', nome: 'Quantidade de produto', un: 'un' },
  { id: 'venda_adicional', nome: 'Venda adicional (% dos pedidos)', un: '%' },
  { id: 'bebidas', nome: 'Bebidas (unidades)', un: 'un' },
  { id: 'sobremesas', nome: 'Sobremesas (unidades)', un: 'un' },
  { id: 'cmv', nome: 'CMV (limite %)', un: '%', menorMelhor: true },
  { id: 'produtividade', nome: 'Produtividade (pedidos por hora)', un: 'un' },
  { id: 'erros', nome: 'Erros e devoluções (limite)', un: 'un', menorMelhor: true },
]

/** Indicadores operacionais lançáveis por setor */
export const INDICADORES: Record<string, { id: string; nome: string; un: string; menorMelhor?: boolean }[]> = {
  frente: [
    { id: 'atendimentos', nome: 'Atendimentos', un: 'un' },
    { id: 'tempo_atendimento', nome: 'Tempo de atendimento', un: 'min', menorMelhor: true },
    { id: 'avaliacao_positiva', nome: 'Avaliações positivas', un: 'un' },
    { id: 'erros', nome: 'Erros de atendimento', un: 'un', menorMelhor: true },
  ],
  balcao: [
    { id: 'pedidos', nome: 'Pedidos realizados', un: 'un' },
    { id: 'atendimentos', nome: 'Atendimentos (para conversão)', un: 'un' },
    { id: 'tempo_espera', nome: 'Tempo de espera', un: 'min', menorMelhor: true },
    { id: 'erros', nome: 'Erros de lançamento', un: 'un', menorMelhor: true },
    { id: 'avaliacao_positiva', nome: 'Avaliações positivas', un: 'un' },
  ],
  cozinha: [
    { id: 'pratos', nome: 'Pratos produzidos', un: 'un' },
    { id: 'tempo_preparo', nome: 'Tempo médio de preparo', un: 'min', menorMelhor: true },
    { id: 'pedidos_no_prazo', nome: 'Pedidos no prazo', un: 'un' },
    { id: 'pedidos_total', nome: 'Pedidos total (para % no prazo)', un: 'un' },
    { id: 'retrabalho', nome: 'Retrabalho', un: 'un', menorMelhor: true },
    { id: 'desperdicio', nome: 'Desperdício (R$)', un: 'R$', menorMelhor: true },
    { id: 'fichas_cumpridas', nome: 'Fichas técnicas cumpridas (%)', un: '%' },
    { id: 'produtividade_ok', nome: 'Produtividade dentro do padrão (1 = sim)', un: 'un' },
    { id: 'erros', nome: 'Erros', un: 'un', menorMelhor: true },
  ],
}

export interface Venda { id?: string; unidade: string; data: string; colab_id: string | null; setor: string | null; canal: string | null; pedido_ref: string | null; produto: string; categoria: string | null; qtd: number; valor: number; custo: number; adicional: boolean; status: string }
export interface ProdutoCad { nome: string; categoria: string | null; setor?: string | null; preco: number; custo: number; estrategico: boolean; pontos: number; comissao?: number; disponivel: boolean; unidade?: string }
export interface Meta { id?: string; unidade: string; escopo: string; setor: string | null; colab_id: string | null; produto: string | null; categoria: string | null; tipo: string; valor: number; periodo: string; inicio: string | null; fim: string | null; dia_semana: number | null; turno?: string | null; campanha_id?: string | null; ativo: boolean }
export interface Indicador { id?: string; unidade: string; data: string; colab_id: string | null; setor: string; indicador: string; valor: number }
export interface JornadaDia { colaborador_id: string; data: string; previsto_min: number; trabalhado_min: number; atraso_min: number; saida_antecipada_min: number; falta: boolean }
export interface OcorrenciaP { colaborador_id: string; data: string; dias?: number; tipo: string; status: string }
export interface PontoProposto { colab_id: string; data: string; evento: string; pontos: number; origem: 'venda' | 'disciplina' | 'indicador' | 'meta'; ref: string; descricao: string }

export const num = (x: unknown) => { const v = Number(x); return Number.isFinite(v) ? v : 0 }
export const r2 = (x: number) => Math.round(x * 100) / 100
export const pct = (a: number, b: number) => (b > 0 ? a / b : null)
export const dow = (d: string) => new Date(d + 'T12:00:00Z').getUTCDay()
export const norm = (s: string | null | undefined) => (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').trim()

// ═══ METAS ═════════════════════════════════════════════════════════════════
export const PESO_DOW_PADRAO = [1.15, 0.8, 0.8, 0.9, 1, 1.25, 1.4] // dom..sáb (referência até haver histórico)

/** peso de cada dia da semana (média = 1) a partir do histórico diário; dia da semana sem dado usa o padrão */
export function pesosDoHistorico(diario: { data: string; valor: number }[]): number[] {
  const soma = Array(7).fill(0), n = Array(7).fill(0)
  for (const d of diario) if (d.valor > 0) { soma[dow(d.data)] += d.valor; n[dow(d.data)]++ }
  const med = soma.map((s, i) => (n[i] >= 2 ? s / n[i] : 0))
  const base = med.filter(m => m > 0)
  if (base.length < 7) return PESO_DOW_PADRAO
  const mean = base.reduce((a, b) => a + b, 0) / 7
  return med.map(m => r2(m / mean))
}

/** distribui a meta mensal entre os dias (soma exata, em centavos). sazonal: multiplicador por data; fechados: dias sem meta */
export function distribuirMeta(metaMes: number, ano: number, mes: number, pesos: number[] = PESO_DOW_PADRAO, sazonal: Record<string, number> = {}, fechados: string[] = []): Record<string, number> {
  const ini = `${ano}-${String(mes).padStart(2, '0')}-01`
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate()
  const dias = datasEntre(ini, `${ano}-${String(mes).padStart(2, '0')}-${String(ultimo).padStart(2, '0')}`).filter(d => !fechados.includes(d))
  const w = dias.map(d => Math.max(0, (pesos[dow(d)] ?? 1) * (sazonal[d] ?? 1)))
  const tot = w.reduce((a, b) => a + b, 0)
  const out: Record<string, number> = {}
  if (!dias.length || tot <= 0 || metaMes <= 0) return out
  const cent = Math.round(metaMes * 100)
  let usado = 0
  dias.forEach((d, i) => { const c = Math.floor(cent * w[i] / tot); out[d] = c; usado += c })
  // sobra de arredondamento: vai para os dias de maior peso
  let resto = cent - usado
  const ordem = dias.map((d, i) => [d, w[i]] as const).sort((a, b) => b[1] - a[1])
  for (let i = 0; resto > 0; i = (i + 1) % ordem.length, resto--) out[ordem[i][0]]++
  for (const d of dias) out[d] = out[d] / 100
  return out
}

/** reparte a meta entre pessoas proporcional às horas previstas (quem trabalha menos recebe meta menor) */
export function distribuirEntrePessoas(metaTotal: number, horas: { id: string; min: number }[]): Record<string, number> {
  const tot = horas.reduce((s, h) => s + Math.max(0, h.min), 0)
  const out: Record<string, number> = {}
  if (tot <= 0) return out
  let usado = 0
  const cent = Math.round(metaTotal * 100)
  horas.forEach(h => { const c = Math.floor(cent * Math.max(0, h.min) / tot); out[h.id] = c; usado += c })
  const ordem = [...horas].sort((a, b) => b.min - a.min)
  for (let i = 0, resto = cent - usado; resto > 0 && ordem.length; i = (i + 1) % ordem.length, resto--) out[ordem[i].id]++
  for (const k of Object.keys(out)) out[k] = out[k] / 100
  return out
}

export const atingimento = (real: number, meta: number, menorMelhor = false): number | null => {
  if (!(meta > 0)) return null
  if (menorMelhor) return real <= meta ? 1 : Math.max(0, meta / real)
  return real / meta
}

export function classePerf(p: number | null): { nome: string; cor: string } {
  if (p == null) return { nome: 'Sem meta', cor: '#6B7280' }
  if (p >= 100) return { nome: 'Meta superada', cor: '#15803D' }
  if (p >= 85) return { nome: 'Bom desempenho', cor: '#15803D' }
  if (p >= 70) return { nome: 'Em desenvolvimento', cor: '#B45309' }
  if (p >= 50) return { nome: 'Atenção', cor: '#B91C1C' }
  return { nome: 'Crítico', cor: '#B91C1C' }
}

/** nota geral (0–100): média dos atingimentos com teto de 120% para uma meta não encobrir as outras */
export function performanceGeral(ating: (number | null)[], pesos?: number[]): number | null {
  let s = 0, p = 0
  ating.forEach((a, i) => { if (a == null) return; const w = pesos?.[i] ?? 1; s += Math.min(a, 1.2) * w; p += w })
  return p > 0 ? Math.round(s / p * 100) : null
}

export interface Expediente { ini: string; fim: string }
export const EXPEDIENTE_PADRAO: Expediente = { ini: '10:00', fim: '23:00' }
const hmDec = (t: string) => { const [h, m] = t.split(':').map(Number); return h + (m || 0) / 60 }

/** fração do expediente já decorrida (0–1), pela hora atual (decimal, ex.: 15.5) */
export function fracaoExpediente(hora: number, ex: Expediente = EXPEDIENTE_PADRAO): number {
  const a = hmDec(ex.ini), f = hmDec(ex.fim)
  return Math.max(0, Math.min(1, (hora - a) / (f - a)))
}
/** projeção do fechamento do dia pelo ritmo atual. Antes de 15% do expediente não projeta (ruído) */
export function projecaoDia(realizado: number, hora: number, ex: Expediente = EXPEDIENTE_PADRAO): number | null {
  const fr = fracaoExpediente(hora, ex)
  if (fr >= 1) return realizado
  if (fr < 0.15) return null
  return r2(realizado / fr)
}
/** previsão do mês: realizado + ritmo médio por unidade de peso × peso dos dias que faltam */
export function previsaoMes(realizadoAteOntem: number, diasDecorridos: string[], diasRestantes: string[], pesos: number[] = PESO_DOW_PADRAO): number | null {
  const wDec = diasDecorridos.reduce((s, d) => s + (pesos[dow(d)] ?? 1), 0)
  if (!diasDecorridos.length || wDec <= 0) return null
  const wRest = diasRestantes.reduce((s, d) => s + (pesos[dow(d)] ?? 1), 0)
  return r2(realizadoAteOntem + realizadoAteOntem / wDec * wRest)
}

// ═══ VENDAS ════════════════════════════════════════════════════════════════
export interface ResumoVendas { faturamento: number; custo: number; margem: number; margemPct: number | null; cmvPct: number | null; pedidos: number; ticket: number | null; itens: number; pedidosComAdicional: number; pctAdicional: number | null; canceladoValor: number; canceladoQtd: number; semAtribuicaoValor: number }

/** só vendas válidas contam; canceladas/devolvidas nunca entram em resultado ou pontuação */
export function resumirVendas(vendas: Venda[]): ResumoVendas {
  let fat = 0, custo = 0, itens = 0, cv = 0, cq = 0, sem = 0
  const ped = new Set<string>(), pedAd = new Set<string>()
  for (const v of vendas) {
    if (v.status !== 'valida') { cv += num(v.valor); cq++; continue }
    fat += num(v.valor); custo += num(v.custo); itens += num(v.qtd)
    if (!v.colab_id) sem += num(v.valor)
    const k = v.pedido_ref ? `${v.data}|${v.pedido_ref}` : ''
    if (k) { ped.add(k); if (v.adicional) pedAd.add(k) }
  }
  return {
    faturamento: r2(fat), custo: r2(custo), margem: r2(fat - custo), margemPct: fat > 0 ? (fat - custo) / fat : null,
    cmvPct: fat > 0 && custo > 0 ? custo / fat : null, pedidos: ped.size, ticket: ped.size ? r2(fat / ped.size) : null, itens,
    pedidosComAdicional: pedAd.size, pctAdicional: ped.size ? pedAd.size / ped.size : null,
    canceladoValor: r2(cv), canceladoQtd: cq, semAtribuicaoValor: r2(sem),
  }
}

export function porColaborador(vendas: Venda[]): Map<string, ResumoVendas> {
  const g = new Map<string, Venda[]>()
  for (const v of vendas) if (v.colab_id) g.set(v.colab_id, [...(g.get(v.colab_id) || []), v])
  return new Map([...g].map(([k, l]) => [k, resumirVendas(l)]))
}

export interface LinhaProduto { produto: string; categoria: string | null; qtd: number; valor: number; custo: number; margem: number; margemPct: number | null; margemUnit: number | null; estrategico: boolean; disponivel: boolean }
export function porProduto(vendas: Venda[], cad: ProdutoCad[]): LinhaProduto[] {
  const mp = new Map<string, LinhaProduto>()
  const ficha = new Map(cad.map(p => [norm(p.nome), p]))
  for (const v of vendas) {
    if (v.status !== 'valida') continue
    const k = norm(v.produto), c = ficha.get(k)
    const l = mp.get(k) || { produto: v.produto, categoria: v.categoria || c?.categoria || null, qtd: 0, valor: 0, custo: 0, margem: 0, margemPct: null, margemUnit: null, estrategico: !!c?.estrategico, disponivel: c ? c.disponivel : true }
    l.qtd += num(v.qtd); l.valor += num(v.valor)
    // custo: o da venda; se vazio, o custo cadastrado do produto × quantidade
    l.custo += num(v.custo) > 0 ? num(v.custo) : c ? c.custo * num(v.qtd) : 0
    mp.set(k, l)
  }
  return [...mp.values()].map(l => ({ ...l, valor: r2(l.valor), custo: r2(l.custo), margem: r2(l.valor - l.custo), margemPct: l.valor > 0 ? (l.valor - l.custo) / l.valor : null, margemUnit: l.qtd > 0 ? r2((l.valor - l.custo) / l.qtd) : null })).sort((a, b) => b.valor - a.valor)
}

/** categoria de bebida/sobremesa para as metas dedicadas (por nome da categoria) */
export const ehBebida = (c?: string | null) => /bebida|refri|suco|cerveja|agua|água|drink/.test(norm(c))
export const ehSobremesa = (c?: string | null) => /sobremesa|doce|brownie|sorvete|pudim/.test(norm(c))

// ═══ DISCIPLINA & COMPROMETIMENTO ══════════════════════════════════════════
export const CLASSES_IC = [
  { min: 95, nome: 'Excelente', cor: '#15803D' }, { min: 85, nome: 'Muito bom', cor: '#16A34A' },
  { min: 70, nome: 'Em desenvolvimento', cor: '#B45309' }, { min: 50, nome: 'Atenção', cor: '#C2410C' },
  { min: 0, nome: 'Necessita acompanhamento', cor: '#B91C1C' },
]
export const classeIC = (ic: number | null) => ic == null ? { nome: 'Sem dados', cor: '#6B7280' } : CLASSES_IC.find(c => ic >= c.min)!
export interface CfgIC { tolerancia_min: number; pesos: { pont: number; assid: number; jornada: number }; penal_ocorrencia: number }
export const CFG_IC_PADRAO: CfgIC = { tolerancia_min: 5, pesos: { pont: 0.3, assid: 0.4, jornada: 0.3 }, penal_ocorrencia: 2 }

const cobre = (o: OcorrenciaP, d: string) => d >= o.data && d <= addDias(o.data, Math.max(1, o.dias || 1) - 1)
const ABONA = ['justificada', 'abonada']
/** dia abonado: atestado/falta com justificativa aceita — não gera nem perde pontos */
const abonado = (os: OcorrenciaP[]) => os.some(o => ABONA.includes(o.status) || o.tipo === 'atestado')

export interface IC { ic: number | null; pontualidade: number | null; assiduidade: number | null; jornada: number | null; ocorrencias: number; diasPrevistos: number; faltasInj: number; faltasAbonadas: number; atrasos: number; atrasoMin: number; pendentes: number }
/** Índice de Comprometimento de um colaborador no período (só dias já encerrados) */
export function indiceComprometimento(colab: string, jornadas: JornadaDia[], ocorrencias: OcorrenciaP[], ate: string, cfg: CfgIC = CFG_IC_PADRAO): IC {
  const js = jornadas.filter(j => j.colaborador_id === colab && j.data < ate && j.previsto_min > 0)
  const oc = ocorrencias.filter(o => o.colaborador_id === colab)
  let presentes = 0, pontuais = 0, previstos = 0, minPrev = 0, minReal = 0, fInj = 0, fAb = 0, atrasos = 0, atrasoMin = 0
  for (const j of js) {
    const doDia = oc.filter(o => cobre(o, j.data))
    if (doDia.some(o => o.status === 'aberta')) continue   // depende de análise do gestor: fora do cálculo até decidir
    if (j.falta && abonado(doDia)) { fAb++; continue }
    previstos++; minPrev += j.previsto_min
    if (j.falta) { fInj++; continue }
    presentes++; minReal += Math.min(j.trabalhado_min, j.previsto_min)
    if (j.atraso_min <= cfg.tolerancia_min) pontuais++; else { atrasos++; atrasoMin += j.atraso_min }
  }
  const pont = presentes ? pontuais / presentes * 100 : null
  const assid = previstos ? presentes / previstos * 100 : null
  const jorn = minPrev ? minReal / minPrev * 100 : null
  const ocN = oc.filter(o => o.data < ate && o.status === 'nao_justificada' && o.tipo !== 'atestado').length
  const pend = oc.filter(o => o.data < ate && o.status === 'aberta').length
  let ic: number | null = null
  if (pont != null && assid != null && jorn != null) {
    const p = cfg.pesos
    ic = Math.max(0, Math.min(100, Math.round((p.pont * pont + p.assid * assid + p.jornada * jorn) / (p.pont + p.assid + p.jornada) - cfg.penal_ocorrencia * ocN)))
  } else if (previstos > 0 && presentes === 0) ic = 0
  return { ic, pontualidade: pont, assiduidade: assid, jornada: jorn, ocorrencias: ocN, diasPrevistos: previstos, faltasInj: fInj, faltasAbonadas: fAb, atrasos, atrasoMin, pendentes: pend }
}

export const regraPontos = (regras: { evento: string; setor: string; pontos: number; ativo: boolean }[], evento: string, setor?: string | null): number | null => {
  const r = regras.find(x => x.ativo && x.evento === evento && x.setor === (setor || '*')) || regras.find(x => x.ativo && x.evento === evento && x.setor === '*')
  return r ? r.pontos : null
}

/** Propostas de pontos de disciplina. Tudo nasce PENDENTE: o gestor valida. Dia com ocorrência em aberto é pulado (depende de análise). */
export function proporDisciplina(p: {
  jornadas: JornadaDia[]; ocorrencias: OcorrenciaP[]; regras: { evento: string; setor: string; pontos: number; ativo: boolean }[]
  ate: string; desde: string; tolerancia?: number; setorDe: (colab: string) => string | null
}): { pontos: PontoProposto[]; puladosPorAnalise: number } {
  const tol = p.tolerancia ?? CFG_IC_PADRAO.tolerancia_min
  const out: PontoProposto[] = []
  let pulados = 0
  const add = (j: JornadaDia, evento: string, desc: string) => {
    const v = regraPontos(p.regras, evento, p.setorDe(j.colaborador_id))
    if (v) out.push({ colab_id: j.colaborador_id, data: j.data, evento, pontos: v, origem: 'disciplina', ref: '', descricao: desc })
  }
  for (const j of p.jornadas) {
    if (j.data >= p.ate || j.data < p.desde || j.previsto_min <= 0) continue
    const doDia = p.ocorrencias.filter(o => o.colaborador_id === j.colaborador_id && cobre(o, j.data))
    if (doDia.some(o => o.status === 'aberta')) { pulados++; continue }
    if (j.falta) { if (!abonado(doDia)) add(j, 'falta_injustificada', 'Falta sem justificativa válida'); continue }
    add(j, 'assiduidade', 'Compareceu no dia')
    const atrasoAbonado = doDia.some(o => o.tipo === 'atraso' && ABONA.includes(o.status))
    if (j.atraso_min <= tol || atrasoAbonado) add(j, 'pontualidade', 'Entrada no horário')
    else add(j, j.atraso_min <= 15 ? 'atraso_leve' : j.atraso_min <= 30 ? 'atraso_medio' : 'atraso_grave', `Atraso de ${j.atraso_min} min`)
    const intervaloIrreg = doDia.some(o => o.tipo === 'intervalo_irregular' && o.status === 'nao_justificada')
    const saidaNaoAut = doDia.some(o => o.tipo === 'saida_sem_autorizacao' && o.status === 'nao_justificada')
    const saidaAntAbonada = doDia.some(o => o.tipo === 'saida_antecipada' && ABONA.includes(o.status))
    if (j.saida_antecipada_min > tol && !saidaAntAbonada) add(j, 'saida_antecipada', `Saiu ${j.saida_antecipada_min} min antes do horário`)
    if (intervaloIrreg) add(j, 'intervalo_irregular', 'Retorno do intervalo fora do horário')
    if (saidaNaoAut) add(j, 'saida_nao_autorizada', 'Ausência do posto sem autorização')
    if (j.trabalhado_min >= j.previsto_min - tol && !intervaloIrreg) add(j, 'cumprimento_jornada', 'Jornada cumprida')
    if (!saidaNaoAut && !doDia.some(o => o.status === 'nao_justificada')) add(j, 'cumprimento_escala', 'Escala respeitada')
  }
  return { pontos: out, puladosPorAnalise: pulados }
}

// ═══ PONTOS DE DESEMPENHO (vendas / indicadores) ═══════════════════════════
export function proporDesempenho(p: {
  vendas: Venda[]; produtos: ProdutoCad[]; indicadores: Indicador[]; metas: Meta[]; jornadas: JornadaDia[]
  regras: { evento: string; setor: string; pontos: number; ativo: boolean }[]
  setorDe: (colab: string) => string | null; desde: string; ate: string; unidade: string
}): { pontos: PontoProposto[]; semAtribuicao: number; foraDeRegra: number } {
  const out: PontoProposto[] = []
  const ficha = new Map(p.produtos.map(x => [norm(x.nome), x]))
  const validas = p.vendas.filter(v => v.status === 'valida' && v.data >= p.desde && v.data <= p.ate)
  const semAtribuicao = validas.filter(v => !v.colab_id).length
  let foraDeRegra = 0
  const reg = (ev: string, colab: string) => regraPontos(p.regras, ev, p.setorDe(colab))

  // produto estratégico e venda adicional, por colaborador/dia
  const g = new Map<string, Venda[]>()
  for (const v of validas) if (v.colab_id) { const k = `${v.colab_id}|${v.data}`; g.set(k, [...(g.get(k) || []), v]) }
  for (const [k, linhas] of g) {
    const [colab, data] = k.split('|')
    const porProd = new Map<string, number>()
    let adic = 0
    for (const v of linhas) {
      const c = ficha.get(norm(v.produto))
      if (v.adicional) adic += num(v.qtd)
      if (!c?.estrategico) continue
      // não premia produto sem estoque nem venda abaixo do custo
      if (!c.disponivel || (num(v.qtd) > 0 && num(v.valor) / num(v.qtd) < c.custo)) { foraDeRegra++; continue }
      porProd.set(c.nome, (porProd.get(c.nome) || 0) + num(v.qtd))
    }
    for (const [nome, q] of porProd) {
      const c = ficha.get(norm(nome))!
      const un = c.pontos > 0 ? c.pontos : reg('venda_estrategica', colab)
      if (un) out.push({ colab_id: colab, data, evento: 'venda_estrategica', pontos: Math.round(un * q), origem: 'venda', ref: nome, descricao: `${q} un de ${nome}` })
    }
    const ua = reg('venda_adicional', colab)
    if (adic > 0 && ua) out.push({ colab_id: colab, data, evento: 'venda_adicional', pontos: Math.round(ua * adic), origem: 'venda', ref: 'adicional', descricao: `${adic} venda(s) adicional(is)` })
  }

  // meta individual de faturamento no dia, ajustada pelas horas trabalhadas
  const fator = (colab: string, data: string) => {
    const j = p.jornadas.find(x => x.colaborador_id === colab && x.data === data)
    if (!j || j.previsto_min <= 0) return 1
    return Math.max(0, Math.min(1.2, j.trabalhado_min / j.previsto_min))
  }
  for (const m of p.metas.filter(x => x.ativo && x.escopo === 'colaborador' && x.tipo === 'faturamento' && x.colab_id && x.periodo === 'dia')) {
    for (const [k, linhas] of g) {
      const [colab, data] = k.split('|')
      if (colab !== m.colab_id) continue
      if (m.dia_semana != null && dow(data) !== m.dia_semana) continue
      if (m.inicio && data < m.inicio) continue
      if (m.fim && data > m.fim) continue
      const meta = m.valor * fator(colab, data)
      const real = resumirVendas(linhas).faturamento
      const pts = reg('meta_individual', colab)
      if (meta > 0 && real >= meta && pts) out.push({ colab_id: colab, data, evento: 'meta_individual', pontos: pts, origem: 'meta', ref: '', descricao: `Faturou ${real.toFixed(2)} (meta ajustada ${meta.toFixed(2)})` })
    }
  }

  // meta coletiva da loja: quem trabalhou no dia recebe
  for (const m of p.metas.filter(x => x.ativo && x.escopo === 'loja' && x.tipo === 'faturamento' && x.unidade === p.unidade && x.periodo === 'dia')) {
    const datas = [...new Set(validas.map(v => v.data))]
    for (const data of datas) {
      if (m.dia_semana != null && dow(data) !== m.dia_semana) continue
      if (m.inicio && data < m.inicio) continue
      if (m.fim && data > m.fim) continue
      if (resumirVendas(validas.filter(v => v.data === data)).faturamento < m.valor) continue
      for (const j of p.jornadas.filter(x => x.data === data && x.trabalhado_min > 0)) {
        const pts = reg('meta_coletiva', j.colaborador_id)
        if (pts) out.push({ colab_id: j.colaborador_id, data, evento: 'meta_coletiva', pontos: pts, origem: 'meta', ref: 'loja', descricao: 'Loja bateu a meta do dia' })
      }
    }
  }

  // indicadores: avaliação positiva, produtividade no padrão, zero erros no período
  const ind = p.indicadores.filter(i => i.colab_id && i.data >= p.desde && i.data <= p.ate)
  for (const i of ind) {
    const colab = i.colab_id!
    if (i.indicador === 'avaliacao_positiva' && i.valor > 0) { const u = reg('avaliacao_positiva', colab); if (u) out.push({ colab_id: colab, data: i.data, evento: 'avaliacao_positiva', pontos: Math.round(u * i.valor), origem: 'indicador', ref: '', descricao: `${i.valor} avaliação(ões) positiva(s)` }) }
    if (i.indicador === 'produtividade_ok' && i.valor >= 1) { const u = reg('produtividade_padrao', colab); if (u) out.push({ colab_id: colab, data: i.data, evento: 'produtividade_padrao', pontos: u, origem: 'indicador', ref: '', descricao: 'Produtividade dentro do padrão' }) }
  }
  const colabsInd = new Set(ind.map(i => i.colab_id!))
  for (const c of colabsInd) {
    const trabalhou = p.jornadas.some(j => j.colaborador_id === c && j.data >= p.desde && j.data <= p.ate && j.trabalhado_min > 0)
    const erros = ind.filter(i => i.colab_id === c && i.indicador === 'erros').reduce((s, i) => s + i.valor, 0)
    const lancouErros = ind.some(i => i.colab_id === c && i.indicador === 'erros')
    const u = reg('zero_erros', c)
    if (trabalhou && lancouErros && erros === 0 && u) out.push({ colab_id: c, data: p.ate, evento: 'zero_erros', pontos: u, origem: 'indicador', ref: `${p.desde}..${p.ate}`, descricao: 'Nenhum erro no período' })
  }
  return { pontos: out, semAtribuicao, foraDeRegra }
}

// ═══ PREMIAÇÃO ═════════════════════════════════════════════════════════════
export interface Tier { nome: string; min_pontos: number; valor: number }
export interface PremioCalc { colab_id: string; potencial: number; conquistado: number; pendente: number; faixa: string | null; elegivel: boolean; motivo: string | null }
export function calcularPremios(p: { tiers: Tier[]; min_ic: number; colabs: { id: string }[]; confirmados: Map<string, number>; pendentes: Map<string, number>; ic: Map<string, number | null> }): PremioCalc[] {
  const tiers = [...p.tiers].sort((a, b) => b.min_pontos - a.min_pontos)
  const faixa = (pts: number) => tiers.find(t => pts >= t.min_pontos)
  const maximo = tiers.reduce((m, t) => Math.max(m, t.valor), 0)
  return p.colabs.map(c => {
    const ic = p.ic.get(c.id) ?? null
    const elegivel = p.min_ic <= 0 || (ic != null && ic >= p.min_ic)
    const conf = p.confirmados.get(c.id) || 0, pend = p.pendentes.get(c.id) || 0
    const fc = faixa(conf), fp = faixa(conf + pend)
    const conquistado = elegivel ? fc?.valor || 0 : 0
    const comPend = elegivel ? fp?.valor || 0 : 0
    return { colab_id: c.id, potencial: maximo, conquistado, pendente: Math.max(0, comPend - conquistado), faixa: (fc || fp)?.nome || null, elegivel,
      motivo: elegivel ? null : ic == null ? 'Sem Índice de Comprometimento no período' : `Índice de Comprometimento ${ic} abaixo do mínimo ${p.min_ic}` }
  })
}

/** premiação diluída na meta diária: cada dia em que a meta individual (ajustada pela escala) foi batida paga valor_dia; o potencial é dias escalados × valor_dia */
export function calcularPremioDiario(p: { valor_dia: number; min_ic: number; colabs: { id: string }[]; diasConf: Map<string, number>; diasPend: Map<string, number>; diasPrevistos: Map<string, number>; ic: Map<string, number | null> }): PremioCalc[] {
  return p.colabs.map(c => {
    const ic = p.ic.get(c.id) ?? null
    const elegivel = p.min_ic <= 0 || (ic != null && ic >= p.min_ic)
    const conf = p.diasConf.get(c.id) || 0, pend = p.diasPend.get(c.id) || 0
    return { colab_id: c.id, potencial: r2((p.diasPrevistos.get(c.id) || 0) * p.valor_dia), conquistado: elegivel ? r2(conf * p.valor_dia) : 0, pendente: elegivel ? r2(pend * p.valor_dia) : 0,
      faixa: conf + pend > 0 ? `${conf} dia(s) de meta${pend ? ` (+${pend} em validação)` : ''}` : null, elegivel,
      motivo: elegivel ? null : ic == null ? 'Sem Índice de Comprometimento no período' : `Índice de Comprometimento ${ic} abaixo do mínimo ${p.min_ic}` }
  })
}

// ═══ PLACAR DIÁRIO DE 100 PONTOS + PREMIAÇÃO COLETIVA ═══════════════════════
export const PESOS_PLACAR = { vendas: 40, produtos: 20, produtividade: 20, disciplina: 20 } as const
export interface PlacarEntrada {
  data: string
  colabs: { id: string; setor: string | null }[]
  vendasDia: Venda[]                         // todas as vendas da unidade no dia
  metaDiaLoja: number
  metaIndividual: Map<string, number>        // meta de faturamento do dia por colaborador (por dia trabalhado)
  metaAdicionalPct: number | null            // % dos pedidos com adicional (meta da loja)
  metaEstrategicos: number | null            // unidades de produtos estratégicos por colaborador no dia
  estrategicos: Set<string>                  // nomes normalizados dos produtos estratégicos
  jornadas: JornadaDia[]                     // do dia
  indicadores: Indicador[]                   // do dia
  tolerancia: number
}
export interface PlacarColab { colab_id: string; presente: boolean; vendas: number; produtos: number; produtividade: number; disciplina: number; total: number; notas: string[] }
export interface PlacarDia { data: string; atingLoja: number | null; faturamento: number; meta: number; colabs: PlacarColab[] }

/** Nota do dia (0 a 100) de cada colaborador: vendas 40 · produtos e adicionais 20 · produtividade e execução 20 · disciplina 20.
 *  Sem dado lançado (indicador ou ponto), o item conta cheio e a nota registra isso: ausência de registro não pune ninguém. */
export function placarDia(e: PlacarEntrada): PlacarDia {
  const validas = e.vendasDia.filter(v => v.status === 'valida')
  const fat = r2(validas.reduce((s, v) => s + num(v.valor), 0))
  const colabs: PlacarColab[] = e.colabs.map(c => {
    const notas: string[] = []
    const jo = e.jornadas.find(j => j.colaborador_id === c.id)
    const vs = validas.filter(v => v.colab_id === c.id)
    const presente = !!(vs.length || (jo && jo.previsto_min > 0 && !jo.falta && jo.trabalhado_min > 0) || (jo && !jo.falta && jo.trabalhado_min > 0))
    if (!presente) return { colab_id: c.id, presente: false, vendas: 0, produtos: 0, produtividade: 0, disciplina: 0, total: 0, notas: ['não trabalhou no dia'] }
    // vendas (40): meta individual do dia, ajustada pelas horas trabalhadas
    const fator = jo && jo.previsto_min > 0 ? Math.max(0, Math.min(1.2, jo.trabalhado_min / jo.previsto_min)) : 1
    const mi = (e.metaIndividual.get(c.id) || 0) * fator
    const real = vs.reduce((s, v) => s + num(v.valor), 0)
    const pv = mi > 0 ? PESOS_PLACAR.vendas * Math.min(1, real / mi) : PESOS_PLACAR.vendas
    if (!(mi > 0)) notas.push('sem meta individual: vendas contam cheio')
    // produtos e adicionais (20): 10 estratégicos + 10 adicional
    const est = vs.filter(v => e.estrategicos.has(norm(v.produto))).reduce((s, v) => s + num(v.qtd), 0)
    const pe = e.metaEstrategicos && e.metaEstrategicos > 0 ? 10 * Math.min(1, est / e.metaEstrategicos) : 10
    const peds = new Set(vs.filter(v => v.pedido_ref).map(v => v.pedido_ref)), pAd = new Set(vs.filter(v => v.pedido_ref && v.adicional).map(v => v.pedido_ref))
    const pctAd = peds.size ? pAd.size / peds.size : 0
    const pa = e.metaAdicionalPct && e.metaAdicionalPct > 0 ? 10 * Math.min(1, pctAd / (e.metaAdicionalPct / 100)) : 10
    // produtividade e execução (20): começa cheio; cada erro ou retrabalho lançado tira 5
    const ind = e.indicadores.filter(i => i.colab_id === c.id)
    const falhas = ind.filter(i => i.indicador === 'erros' || i.indicador === 'retrabalho').reduce((s, i) => s + num(i.valor), 0)
    const pp = Math.max(0, PESOS_PLACAR.produtividade - 5 * falhas)
    if (!ind.length) notas.push('sem indicador lançado: execução conta cheia')
    // disciplina (20): pontualidade 10 + cumprimento da jornada 10
    let pd = PESOS_PLACAR.disciplina
    if (jo && jo.previsto_min > 0) {
      const pont = jo.atraso_min <= e.tolerancia ? 10 : jo.atraso_min <= 15 ? 5 : 0
      const cumpr = 10 * Math.min(1, jo.trabalhado_min / jo.previsto_min)
      pd = pont + cumpr
    } else notas.push('sem ponto registrado: disciplina conta cheia')
    const total = Math.round(pv + pe + pa + pp + pd)
    return { colab_id: c.id, presente: true, vendas: Math.round(pv), produtos: Math.round(pe + pa), produtividade: Math.round(pp), disciplina: Math.round(pd), total, notas }
  })
  return { data: e.data, atingLoja: e.metaDiaLoja > 0 ? fat / e.metaDiaLoja : null, faturamento: fat, meta: e.metaDiaLoja, colabs }
}

/** Prêmio coletivo do dia: o valor da faixa de atingimento da loja é dividido entre as pessoas elegíveis, proporcional à nota do dia. */
export function premioColetivoDia(placar: PlacarDia, tiers: Tier[], elegiveis: Set<string>): { pool: number; faixa: string | null; partes: Map<string, number> } {
  const partes = new Map<string, number>()
  const ating = placar.atingLoja == null ? 0 : placar.atingLoja * 100
  const faixa = [...tiers].sort((a, b) => b.min_pontos - a.min_pontos).find(t => ating + 1e-9 >= t.min_pontos)
  if (!faixa) return { pool: 0, faixa: null, partes }
  const quem = placar.colabs.filter(c => c.presente && elegiveis.has(c.colab_id) && c.total > 0)
  const soma = quem.reduce((s, c) => s + c.total, 0)
  if (soma <= 0) return { pool: faixa.valor, faixa: faixa.nome, partes }
  let usado = 0
  quem.forEach(c => { const v = Math.floor(faixa.valor * 100 * c.total / soma) / 100; partes.set(c.colab_id, v); usado += v })
  const resto = Math.round((faixa.valor - usado) * 100)   // centavos que sobraram vão para a maior nota
  if (resto > 0 && quem.length) { const top = [...quem].sort((a, b) => b.total - a.total)[0]; partes.set(top.colab_id, r2((partes.get(top.colab_id) || 0) + resto / 100)) }
  return { pool: faixa.valor, faixa: faixa.nome, partes }
}

/** Soma o prêmio coletivo no período: dias anteriores a hoje contam como conquistado; o dia de hoje fica pendente (vendas ainda abertas). */
export function calcularPremioColetivo(p: { datas: string[]; hoje: string; tiers: Tier[]; min_ic: number; colabs: { id: string }[]; ic: Map<string, number | null>; entradaDia: (data: string) => PlacarEntrada }): (PremioCalc & { dias: number; media: number | null })[] {
  const elegivel = (id: string) => p.min_ic <= 0 || ((p.ic.get(id) ?? null) != null && (p.ic.get(id) as number) >= p.min_ic)
  const ok = new Set(p.colabs.filter(c => elegivel(c.id)).map(c => c.id))
  const conq = new Map<string, number>(), pend = new Map<string, number>(), pot = new Map<string, number>(), dias = new Map<string, number>(), soma = new Map<string, number>(), nd = new Map<string, number>()
  const maximo = p.tiers.reduce((m, t) => Math.max(m, t.valor), 0)
  for (const data of p.datas) {
    if (data > p.hoje) continue
    const pl = placarDia(p.entradaDia(data))
    const pres = pl.colabs.filter(c => c.presente)
    if (!pres.length) continue
    const r = premioColetivoDia(pl, p.tiers, ok)
    pres.forEach(c => {
      pot.set(c.colab_id, r2((pot.get(c.colab_id) || 0) + maximo / pres.length))
      soma.set(c.colab_id, (soma.get(c.colab_id) || 0) + c.total); nd.set(c.colab_id, (nd.get(c.colab_id) || 0) + 1)
    })
    r.partes.forEach((v, id) => {
      const alvo = data < p.hoje ? conq : pend
      alvo.set(id, r2((alvo.get(id) || 0) + v)); if (v > 0) dias.set(id, (dias.get(id) || 0) + 1)
    })
  }
  return p.colabs.map(c => {
    const el = elegivel(c.id), ic = p.ic.get(c.id) ?? null
    return { colab_id: c.id, potencial: pot.get(c.id) || 0, conquistado: el ? conq.get(c.id) || 0 : 0, pendente: el ? pend.get(c.id) || 0 : 0,
      faixa: (dias.get(c.id) || 0) > 0 ? `${dias.get(c.id)} dia(s) com prêmio` : null, elegivel: el, dias: dias.get(c.id) || 0, media: nd.get(c.id) ? Math.round((soma.get(c.id) || 0) / (nd.get(c.id) as number)) : null,
      motivo: el ? null : ic == null ? 'Sem Índice de Comprometimento no período' : `Índice de Comprometimento ${ic} abaixo do mínimo ${p.min_ic}` }
  })
}

// ═══ AMORE PERFORMANCE IA (regras determinísticas, sem modelo de linguagem) ═
export interface Alerta { tipo: string; severidade: 'info' | 'atencao' | 'critico'; titulo: string; detalhe: string }
export function diagnosticar(p: {
  unidade: string; data: string; hora: number; ex?: Expediente
  vendasHoje: Venda[]; vendasMesmoDiaAnterior: Venda[]; metaFaturamentoDia: number | null
  metas: Meta[]; produtos: ProdutoCad[]; indicadoresHoje: Indicador[]; padraoPreparoMin?: number
  acompanhar: { nome: string; motivo: string }[]
}): Alerta[] {
  const out: Alerta[] = []
  const ex = p.ex || EXPEDIENTE_PADRAO
  const fr = fracaoExpediente(p.hora, ex)
  const hoje = resumirVendas(p.vendasHoje)
  const brl = (v: number) => 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

  if (p.metaFaturamentoDia && fr >= 0.15) {
    const proporcional = p.metaFaturamentoDia * fr
    const desvio = proporcional > 0 ? (hoje.faturamento - proporcional) / proporcional : 0
    if (desvio <= -0.1) {
      const porCat = (l: Venda[]) => { const m = new Map<string, number>(); l.filter(v => v.status === 'valida').forEach(v => m.set(v.categoria || 'Sem categoria', (m.get(v.categoria || 'Sem categoria') || 0) + num(v.valor))); return m }
      const a = porCat(p.vendasHoje), b = porCat(p.vendasMesmoDiaAnterior)
      const quedas = [...new Set([...a.keys(), ...b.keys()])].map(c => ({ c, d: (a.get(c) || 0) - (b.get(c) || 0) * fr })).filter(x => x.d < 0).sort((x, y) => x.d - y.d).slice(0, 2)
      out.push({ tipo: 'vendas', severidade: desvio <= -0.18 ? 'critico' : 'atencao', titulo: `Loja ${Math.abs(Math.round(desvio * 100))}% abaixo da meta proporcional`,
        detalhe: `Faturou ${brl(hoje.faturamento)} contra ${brl(proporcional)} esperados até agora (meta do dia ${brl(p.metaFaturamentoDia)}).` + (quedas.length ? ` Categorias que mais puxam para baixo (vs. mesmo dia da semana anterior, no mesmo ponto do expediente): ${quedas.map(q => q.c).join(', ')}.` : '') })
    }
  }
  // metas de categoria (bebidas/sobremesas) e de produto, proporcionais ao tempo decorrido
  if (fr >= 0.3) {
    const bebidas = p.vendasHoje.filter(v => v.status === 'valida' && ehBebida(v.categoria)).reduce((s, v) => s + num(v.qtd), 0)
    const sobremesas = p.vendasHoje.filter(v => v.status === 'valida' && ehSobremesa(v.categoria)).reduce((s, v) => s + num(v.qtd), 0)
    for (const [tipo, real, nome] of [['bebidas', bebidas, 'bebidas'], ['sobremesas', sobremesas, 'sobremesas']] as const) {
      const m = p.metas.find(x => x.ativo && x.escopo === 'loja' && x.tipo === tipo && x.unidade === p.unidade)
      if (m && real < m.valor * fr * 0.8) out.push({ tipo: 'oportunidade', severidade: 'atencao', titulo: `Vendas de ${nome} abaixo da meta`, detalhe: `${real} un vendidas; o esperado até agora era ${Math.round(m.valor * fr)} de ${m.valor}. Recomendação: reforçar a oferta de ${nome} na frente de loja e no balcão em cada atendimento.` })
    }
    for (const m of p.metas.filter(x => x.ativo && x.escopo === 'produto' && x.tipo === 'qtd_produto' && x.unidade === p.unidade && x.produto)) {
      const real = p.vendasHoje.filter(v => v.status === 'valida' && norm(v.produto) === norm(m.produto)).reduce((s, v) => s + num(v.qtd), 0)
      const c = p.produtos.find(x => norm(x.nome) === norm(m.produto))
      if (real < m.valor * fr * 0.6) out.push({ tipo: 'produto', severidade: 'info', titulo: `${m.produto}: ${real} de ${m.valor}`, detalhe: c && !c.disponivel ? 'Produto marcado como indisponível: revise a meta ou o estoque.' : 'Ritmo abaixo do esperado para a meta do produto.' })
    }
  }
  // cozinha
  const tempos = p.indicadoresHoje.filter(i => i.indicador === 'tempo_preparo')
  const padrao = p.padraoPreparoMin ?? 20
  if (tempos.length) {
    const med = tempos.reduce((s, i) => s + i.valor, 0) / tempos.length
    if (med > padrao) out.push({ tipo: 'operacional', severidade: med > padrao * 1.3 ? 'critico' : 'atencao', titulo: `Tempo de preparo em ${med.toFixed(0)} min (padrão ${padrao})`, detalhe: `Pedidos no dia: ${hoje.pedidos}. Verifique equipe escalada na cozinha e gargalos de produção antes de pressionar velocidade (qualidade e retrabalho também contam).` })
  }
  if (hoje.canceladoQtd > 0 && hoje.faturamento > 0 && hoje.canceladoValor / (hoje.faturamento + hoje.canceladoValor) > 0.05) out.push({ tipo: 'operacional', severidade: 'atencao', titulo: 'Cancelamentos acima de 5% do faturamento', detalhe: `${hoje.canceladoQtd} lançamentos cancelados/devolvidos somam ${brl(hoje.canceladoValor)}.` })
  if (hoje.semAtribuicaoValor > 0 && hoje.faturamento > 0 && hoje.semAtribuicaoValor / hoje.faturamento > 0.2) out.push({ tipo: 'dados', severidade: 'info', titulo: 'Vendas sem responsável', detalhe: `${brl(hoje.semAtribuicaoValor)} sem colaborador atribuído não entram em ranking nem premiação.` })
  p.acompanhar.slice(0, 5).forEach(a => out.push({ tipo: 'pessoas', severidade: 'info', titulo: `Acompanhar: ${a.nome}`, detalhe: a.motivo }))
  return out
}

/** texto do relatório de fechamento diário (para copiar/enviar depois de validado) */
export function relatorioFechamento(p: { unidade: string; data: string; hoje: ResumoVendas; anterior: ResumoVendas; metaDia: number | null; produtos: LinhaProduto[]; alertas: Alerta[]; previsaoMes: number | null; metaMes: number | null }): string {
  const brl = (v: number) => 'R$ ' + v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  const pc = (x: number) => x.toFixed(1).replace('.', ',') + '%'
  const L: string[] = [`*Fechamento do dia — ${p.unidade} — ${p.data.split('-').reverse().join('/')}*`, '']
  L.push(`Faturamento: ${brl(p.hoje.faturamento)}` + (p.metaDia ? ` (${pc(p.hoje.faturamento / p.metaDia * 100)} da meta de ${brl(p.metaDia)})` : ''))
  if (p.hoje.ticket) L.push(`Ticket médio: ${brl(p.hoje.ticket)} · Pedidos: ${p.hoje.pedidos}`)
  if (p.anterior.faturamento > 0) L.push(`Mesmo dia da semana anterior: ${brl(p.anterior.faturamento)} (${pc((p.hoje.faturamento / p.anterior.faturamento - 1) * 100)})`)
  if (p.hoje.margemPct != null) L.push(`Margem: ${pc(p.hoje.margemPct * 100)}`)
  if (p.previsaoMes != null) L.push(`Previsão do mês: ${brl(p.previsaoMes)}` + (p.metaMes ? ` (meta ${brl(p.metaMes)})` : ''))
  const top = p.produtos.slice(0, 3), baixo = [...p.produtos].reverse().slice(0, 3)
  if (top.length) L.push('', '*Melhores:* ' + top.map(x => `${x.produto} (${x.qtd})`).join(', '))
  if (baixo.length && p.produtos.length > 3) L.push('*Menor saída:* ' + baixo.map(x => `${x.produto} (${x.qtd})`).join(', '))
  if (p.alertas.length) { L.push('', '*Pontos de atenção*'); p.alertas.forEach(a => L.push(`• ${a.titulo} — ${a.detalhe}`)) }
  return L.join('\n')
}

/** margem de contribuição percentual do cadastro (preço × custo) */
export const margemPctOf = (p: { preco: number; custo: number }): number | null => (p.preco > 0 ? (p.preco - p.custo) / p.preco : null)

// ═══ MONTAR META: o que é preciso para compor a meta além de "vender" ═══════
export interface PlanoProduto { nome: string; categoria: string | null; preco: number; custo: number; share: number }
export interface PlanoEntrada {
  metaMes: number; diasOperacao: number
  ticketAtual: number | null; ticketMeta: number; pedidosDiaAtual: number | null
  valorAdicional: number                 // valor médio de um item adicional (bebida/sobremesa)
  horasOperacao: number
  capacidade: { atendimento: number; cozinha: number }   // pedidos / pratos por pessoa por hora (parâmetros editáveis)
  produtos: PlanoProduto[]               // share = fatia do faturamento (soma normalizada)
  equipe: { id: string; nome: string; setor: string | null }[]
}
export interface PlanoLinhaProduto { nome: string; categoria: string | null; qtdDia: number; valorDia: number; margemDia: number }
export interface Plano {
  metaDia: number; pedidosDia: number; pedidosHora: number
  crescimentoPedidos: number | null; crescimentoTicket: number | null
  gapTicket: number; pctAdicional: number | null; adicionaisDia: number | null
  produtos: PlanoLinhaProduto[]; bebidasDia: number; sobremesasDia: number; pratosDia: number; cmvLimite: number | null
  pessoas: { frente: number; balcao: number; cozinha: number }
  necessarias: { atendimento: number; cozinha: number }
  faltam: { atendimento: number; cozinha: number }
  metaIndividual: { atendimento: number | null; cozinhaPratos: number | null }
  alertas: { nivel: 'erro' | 'aviso' | 'info'; texto: string }[]
}

/** Transforma a meta de faturamento em tudo o que precisa acontecer: pedidos, ticket, adicionais, produtos, pessoas. Parâmetros de capacidade são suposições editáveis. */
export function gerarPlano(e: PlanoEntrada): Plano {
  const alertas: Plano['alertas'] = []
  const metaDia = e.diasOperacao > 0 ? r2(e.metaMes / e.diasOperacao) : 0
  const pedidosDia = e.ticketMeta > 0 ? metaDia / e.ticketMeta : 0
  const pedidosHora = e.horasOperacao > 0 ? pedidosDia / e.horasOperacao : 0
  const gap = e.ticketAtual != null ? Math.max(0, e.ticketMeta - e.ticketAtual) : 0
  const pctAd = e.valorAdicional > 0 && e.ticketAtual != null ? Math.min(1, gap / e.valorAdicional) : null
  const tot = e.produtos.reduce((s, p) => s + Math.max(0, p.share), 0)
  const linhas: PlanoLinhaProduto[] = e.produtos.filter(p => p.preco > 0).map(p => {
    const sh = tot > 0 ? Math.max(0, p.share) / tot : 1 / e.produtos.length
    const valorDia = metaDia * sh
    return { nome: p.nome, categoria: p.categoria, qtdDia: Math.ceil(valorDia / p.preco - 1e-9), valorDia: r2(valorDia), margemDia: r2(valorDia * (1 - p.custo / p.preco)) }
  })
  const soma = (f: (l: PlanoLinhaProduto) => boolean) => linhas.filter(f).reduce((s, l) => s + l.qtdDia, 0)
  const bebidasDia = soma(l => ehBebida(l.categoria)), sobremesasDia = soma(l => ehSobremesa(l.categoria))
  const pratosDia = soma(l => !ehBebida(l.categoria) && !ehSobremesa(l.categoria))
  const precoPorNome = new Map(e.produtos.map(p => [p.nome, p]))
  const cmv = tot > 0 ? e.produtos.filter(p => p.preco > 0).reduce((s, p) => s + Math.max(0, p.share) / tot * (p.custo / p.preco), 0) : null
  const pessoas = { frente: 0, balcao: 0, cozinha: 0 }
  for (const m of e.equipe) if (m.setor === 'frente' || m.setor === 'balcao' || m.setor === 'cozinha') pessoas[m.setor]++
  // 5x2: em um dia comum só 5/7 da equipe está presente
  const presAtend = (pessoas.frente + pessoas.balcao) * 5 / 7, presCoz = pessoas.cozinha * 5 / 7
  const nAtend = e.capacidade.atendimento > 0 ? Math.ceil(pedidosHora / e.capacidade.atendimento) : 0
  const nCoz = e.capacidade.cozinha > 0 && e.horasOperacao > 0 ? Math.ceil(pratosDia / e.horasOperacao / e.capacidade.cozinha) : 0
  const faltam = { atendimento: Math.max(0, nAtend - Math.round(presAtend)), cozinha: Math.max(0, nCoz - Math.round(presCoz)) }
  const nAt = pessoas.frente + pessoas.balcao

  if (!(e.metaMes > 0)) alertas.push({ nivel: 'erro', texto: 'Informe a meta de faturamento do mês.' })
  if (!(e.ticketMeta > 0)) alertas.push({ nivel: 'erro', texto: 'Informe o ticket médio da meta.' })
  if (e.ticketAtual == null) alertas.push({ nivel: 'aviso', texto: 'Sem ticket médio atual: não dá para saber quanto precisa subir. Informe-o ou lance vendas com nº do pedido.' })
  else if (e.ticketMeta > 0 && e.ticketMeta < e.ticketAtual) alertas.push({ nivel: 'info', texto: `O ticket da meta (R$ ${e.ticketMeta.toFixed(2)}) está abaixo do atual (R$ ${e.ticketAtual.toFixed(2)}): a meta será cumprida só com mais pedidos.` })
  if (e.produtos.length === 0) alertas.push({ nivel: 'erro', texto: 'Escolha os produtos que entram na meta.' })
  else if (e.produtos.some(p => !(p.preco > 0))) alertas.push({ nivel: 'aviso', texto: 'Há produto sem preço: ele fica de fora das quantidades.' })
  if (e.produtos.length && e.produtos.some(p => p.preco > 0 && p.custo <= 0)) alertas.push({ nivel: 'aviso', texto: 'Há produto sem custo: o CMV limite e a margem ficam subestimados.' })
  if (nAt === 0 && pessoas.cozinha === 0) alertas.push({ nivel: 'erro', texto: 'Nenhum colaborador cadastrado nos setores. Cadastre a equipe.' })
  else if (e.equipe.length && (pessoas.frente + pessoas.balcao === 0)) alertas.push({ nivel: 'aviso', texto: 'Ninguém em Frente de loja ou Balcão: as metas individuais de venda ficam sem responsável.' })
  if (pctAd != null && pctAd > 0.6) alertas.push({ nivel: 'aviso', texto: `Para chegar ao ticket da meta, ${Math.round(pctAd * 100)}% dos pedidos precisariam de um adicional: meta agressiva. Considere subir o preço médio dos combos ou reduzir o ticket da meta.` })
  if (e.pedidosDiaAtual != null && e.pedidosDiaAtual > 0 && pedidosDia / e.pedidosDiaAtual > 1.5) alertas.push({ nivel: 'aviso', texto: `A meta exige ${Math.round((pedidosDia / e.pedidosDiaAtual - 1) * 100)}% mais pedidos por dia do que hoje: confirme se é realista.` })
  if (faltam.atendimento > 0) alertas.push({ nivel: 'aviso', texto: `Atendimento: seriam necessárias ~${nAtend} pessoas por turno de pico e a equipe cobre ~${Math.round(presAtend)} por dia (5x2). Faltam ~${faltam.atendimento}.` })
  if (faltam.cozinha > 0) alertas.push({ nivel: 'aviso', texto: `Cozinha: seriam necessárias ~${nCoz} pessoas e a equipe cobre ~${Math.round(presCoz)} por dia (5x2). Faltam ~${faltam.cozinha}.` })
  void precoPorNome
  return {
    metaDia, pedidosDia: Math.ceil(pedidosDia - 1e-9), pedidosHora: r2(pedidosHora),
    crescimentoPedidos: e.pedidosDiaAtual && e.pedidosDiaAtual > 0 ? pedidosDia / e.pedidosDiaAtual - 1 : null,
    crescimentoTicket: e.ticketAtual && e.ticketAtual > 0 ? e.ticketMeta / e.ticketAtual - 1 : null,
    gapTicket: r2(gap), pctAdicional: pctAd, adicionaisDia: pctAd != null ? Math.ceil(pedidosDia * pctAd) : null,
    produtos: linhas, bebidasDia, sobremesasDia, pratosDia, cmvLimite: cmv,
    pessoas, necessarias: { atendimento: nAtend, cozinha: nCoz }, faltam,
    // escala 5x2: cada pessoa trabalha ~5 de 7 dias, então a meta por DIA TRABALHADO é a meta do dia ÷ (pessoas × 5/7)
    metaIndividual: { atendimento: nAt > 0 ? r2(metaDia / (nAt * 5 / 7)) : null, cozinhaPratos: pessoas.cozinha > 0 ? Math.ceil(pratosDia / (pessoas.cozinha * 5 / 7) - 1e-9) : null },
    alertas,
  }
}
