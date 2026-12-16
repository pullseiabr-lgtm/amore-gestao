// Acesso a dados do Amore Performance (tabelas perf_*, com RLS). Reaproveita a base do módulo Escala & Jornada.
import { addDias, hojeRecife } from '../../lib/jornada'
import { PESO_DOW_PADRAO, dow, ehBebida, ehSobremesa, norm, num, pesosDoHistorico, distribuirMeta, resumirVendas } from '../../lib/performance'
import type { Indicador, JornadaDia, Meta, ProdutoCad, Venda } from '../../lib/performance'
import { sb } from '../jornada/dados'
import type { Base, Papel } from '../jornada/dados'

export { sb, ok } from '../jornada/dados'

export interface ProdutoRow extends ProdutoCad { id: string; unidade: string; ativo: boolean; comissao: number; setor: string | null }
export interface MetaRow extends Meta { id: string }
export interface VendaRow extends Venda { id: string }
export interface IndicadorRow extends Indicador { id: string; obs?: string | null }
export interface Regra { id: string; evento: string; setor: string; pontos: number; ativo: boolean }
export interface PontoRow { id: string; colab_id: string; unidade: string; data: string; evento: string; pontos: number; origem: string; ref: string; descricao: string | null; status: 'pendente' | 'confirmado' | 'contestado' | 'anulado'; decidido_por: string | null; decisao_motivo: string | null; created_at: string }
export interface Contestacao { id: string; ponto_id: string; colab_id: string; texto: string; status: string; resposta: string | null; created_at: string }
export interface Campanha { id: string; nome: string; unidade: string; tipo: string; setor: string | null; inicio: string; fim: string; tiers: { nome: string; min_pontos: number; valor: number }[]; modo: 'faixas' | 'diario' | 'coletivo_dia'; valor_dia: number; min_ic: number; min_perf: number; status: 'rascunho' | 'ativa' | 'encerrada'; obs: string | null }
export interface Premio { id: string; campanha_id: string; colab_id: string; valor_potencial: number; valor_conquistado: number; valor_pendente: number; detalhe: any; status: 'pendente_validacao' | 'aprovado' | 'pago' | 'negado'; decidido_por: string | null; motivo: string | null; pago_em: string | null; pago_ref: string | null; created_at: string }
export interface AlertaRow { id: string; unidade: string; data: string; tipo: string; severidade: string; titulo: string; detalhe: string | null; status: string }
export interface CfgPerf { expediente?: { ini: string; fim: string }; tolerancia_min?: number; preparo_padrao_min?: number; ic?: { pont: number; assid: number; jornada: number }; penal_ocorrencia?: number }

export interface PerfData {
  produtos: ProdutoRow[]; vendas: VendaRow[]; metas: MetaRow[]; indicadores: IndicadorRow[]; regras: Regra[]
  pontos: PontoRow[]; contestacoes: Contestacao[]; campanhas: Campanha[]; premios: Premio[]; alertas: AlertaRow[]; config: CfgPerf
}

async function tudo<T>(montar: () => any): Promise<T[]> {
  const out: T[] = []
  for (let i = 0; i < 60; i++) {
    const { data, error } = await montar().range(i * 1000, i * 1000 + 999)
    if (error) throw new Error(error.message)
    out.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  return out
}

/** vendas/indicadores: 70 dias (cobre o mês corrente + mesma semana anterior); pontos: 150 dias */
export async function carregarPerf(papel: Papel): Promise<PerfData> {
  const hoje = hojeRecife()
  const d70 = addDias(hoje, -70), d150 = addDias(hoje, -150)
  const t = <T,>(tabela: string, f: (q: any) => any = q => q, ordem = 'created_at') => tudo<T>(() => f(sb.from(tabela).select('*')).order(ordem))
  const [produtos, vendas, metas, indicadores, regras, pontos, contestacoes, campanhas, premios, alertas, cfg] = await Promise.all([
    papel === 'colaborador'
      ? sb.rpc('perf_produtos_publico').then((r: any) => (r.data || []).map((p: any) => ({ ...p, id: p.nome, unidade: 'Todas', ativo: true, preco: 0, custo: 0, comissao: 0, setor: null })) as ProdutoRow[])
      : t<ProdutoRow>('perf_produtos', q => q.eq('ativo', true), 'nome'),
    t<VendaRow>('perf_vendas', q => q.gte('data', d70), 'data'), t<MetaRow>('perf_metas', q => q.eq('ativo', true)),
    t<IndicadorRow>('perf_indicadores', q => q.gte('data', d70), 'data'), t<Regra>('perf_regras', q => q, 'evento'),
    t<PontoRow>('perf_pontos', q => q.gte('data', d150), 'data'), t<Contestacao>('perf_contestacoes'), t<Campanha>('perf_campanhas', q => q, 'inicio'),
    t<Premio>('perf_premios'), t<AlertaRow>('perf_alertas', q => q.gte('data', addDias(hoje, -30)), 'data'), t<{ dados: CfgPerf }>('perf_config', q => q, 'id'),
  ])
  const n = (r: any) => ({ ...r, qtd: num(r.qtd), valor: num(r.valor), custo: num(r.custo) })
  return {
    produtos: produtos.map((p: any) => ({ ...p, preco: num(p.preco), custo: num(p.custo), comissao: num(p.comissao) })),
    vendas: vendas.map(n), metas: metas.map((m: any) => ({ ...m, valor: num(m.valor) })), indicadores: indicadores.map((i: any) => ({ ...i, valor: num(i.valor) })),
    regras, pontos, contestacoes, campanhas: campanhas.map((c: any) => ({ ...c, tiers: c.tiers || [] })), premios: premios.map((p: any) => ({ ...p, valor_potencial: num(p.valor_potencial), valor_conquistado: num(p.valor_conquistado), valor_pendente: num(p.valor_pendente) })),
    alertas, config: cfg[0]?.dados || {},
  }
}

export interface PCtx {
  j: Base; p: PerfData; papel: Papel; unidade: string; unidades: string[]; hoje: string
  /** gerente/admin/RH cadastram metas, produtos, regras e premiações; líder só lança vendas e indicadores */
  editor: boolean; lanca: boolean
  acao: (fn: () => Promise<unknown>, sucesso?: string) => Promise<boolean>
  recarregar: () => Promise<void>
}

// ───────────── período ─────────────
export type Per = 'dia' | 'semana' | 'mes'
export function intervalo(per: Per, ref: string): { ini: string; fim: string; dias: number } {
  if (per === 'dia') return { ini: ref, fim: ref, dias: 1 }
  if (per === 'semana') { const d = dow(ref); const ini = addDias(ref, -((d + 6) % 7)); return { ini, fim: addDias(ini, 6), dias: 7 } }
  const ini = ref.slice(0, 8) + '01'
  const fim = addDias(addDias(ini, 32).slice(0, 8) + '01', -1)
  return { ini, fim, dias: Number(fim.slice(8)) }
}
export const entre = <T extends { data: string }>(l: T[], ini: string, fim: string) => l.filter(x => x.data >= ini && x.data <= fim)
export const diasDe = (ini: string, fim: string) => { const o: string[] = []; for (let d = ini; d <= fim; d = addDias(d, 1)) o.push(d); return o }

// ───────────── metas ─────────────
const especif = (m: Meta) => (m.dia_semana != null ? 2 : 0) + (m.inicio && m.inicio === m.fim ? 4 : 0) + (m.inicio ? 1 : 0)
/** meta diária aplicável (a mais específica vence); meta mensal de faturamento é distribuída pelo histórico de dias da semana */
export function metaDoDia(metas: Meta[], unidade: string, data: string, escopo: string, tipo: string, filtro: (m: Meta) => boolean = () => true, pesos: number[] = PESO_DOW_PADRAO): number | null {
  const base = metas.filter(m => m.ativo && m.unidade === unidade && m.escopo === escopo && m.tipo === tipo && filtro(m))
  const dia = base.filter(m => m.periodo === 'dia' && (!m.inicio || m.inicio <= data) && (!m.fim || m.fim >= data) && (m.dia_semana == null || m.dia_semana === dow(data))).sort((a, b) => especif(b) - especif(a))
  if (dia.length) return dia[0].valor
  const mes = base.find(m => m.periodo === 'mes' && m.inicio && data.slice(0, 7) === m.inicio.slice(0, 7))
  if (mes && tipo === 'faturamento') return distribuirMeta(mes.valor, Number(data.slice(0, 4)), Number(data.slice(5, 7)), pesos)[data] ?? null
  return mes && tipo !== 'faturamento' ? mes.valor : null
}
export const pesosUnidade = (vendas: Venda[], unidade: string) => {
  const porDia = new Map<string, number>()
  vendas.filter(v => v.unidade === unidade && v.status === 'valida').forEach(v => porDia.set(v.data, (porDia.get(v.data) || 0) + num(v.valor)))
  return pesosDoHistorico([...porDia].map(([data, valor]) => ({ data, valor })))
}

export interface Medida { real: number | null; meta: number; ating: number | null; un: string; menorMelhor: boolean }
/** realizado × meta de uma meta cadastrada, no intervalo. horasMin: horas efetivamente trabalhadas do escopo (para produtividade). */
export function medirMeta(m: Meta, vendas: Venda[], indicadores: Indicador[], jornadas: JornadaDia[], ini: string, fim: string, colabsDoSetor: (setor: string) => string[], pesos?: number[]): Medida {
  const dias = diasDe(ini, fim)
  const doEscopo = (v: { setor?: string | null; colab_id: string | null; produto?: string; categoria?: string | null }) =>
    m.escopo === 'loja' ? true : m.escopo === 'setor' ? v.setor === m.setor : m.escopo === 'colaborador' ? v.colab_id === m.colab_id
      : m.escopo === 'produto' ? norm((v as any).produto) === norm(m.produto) : norm(v.categoria) === norm(m.categoria)
  const vs = vendas.filter(v => v.unidade === m.unidade && v.data >= ini && v.data <= fim && doEscopo(v))
  const r = resumirVendas(vs)
  const t = m.tipo
  let real: number | null = null, un = 'un', menor = false
  const mult = m.periodo === 'dia' ? dias.length : m.periodo === 'mes' ? dias.length / Number(intervalo('mes', ini).dias) : 1
  let meta = m.valor
  if (t === 'faturamento') {
    real = r.faturamento; un = 'R$'
    if (m.escopo === 'loja') meta = dias.reduce((s, d) => s + (metaDoDia([m], m.unidade, d, 'loja', 'faturamento', () => true, pesos) ?? 0), 0)
    else meta = m.valor * mult
  } else if (t === 'ticket') { real = r.ticket; un = 'R$' }
  else if (t === 'venda_adicional') { real = r.pctAdicional == null ? null : r.pctAdicional * 100; un = '%' }
  else if (t === 'cmv') { real = r.cmvPct == null ? null : r.cmvPct * 100; un = '%'; menor = true }
  else if (t === 'qtd_produto') { real = vs.filter(v => v.status === 'valida').reduce((s, v) => s + num(v.qtd), 0); meta = m.valor * mult }
  else if (t === 'bebidas' || t === 'sobremesas') {
    real = vs.filter(v => v.status === 'valida' && (t === 'bebidas' ? ehBebida(v.categoria) : ehSobremesa(v.categoria))).reduce((s, v) => s + num(v.qtd), 0); meta = m.valor * mult
  } else if (t === 'erros') {
    const ids = m.escopo === 'colaborador' ? [m.colab_id] : null
    real = indicadores.filter(i => i.unidade === m.unidade && i.indicador === 'erros' && i.data >= ini && i.data <= fim && (m.escopo !== 'setor' || i.setor === m.setor) && (!ids || ids.includes(i.colab_id))).reduce((s, i) => s + i.valor, 0)
    menor = true; meta = m.valor * mult
  } else if (t === 'produtividade') {
    const colabs = m.escopo === 'colaborador' && m.colab_id ? [m.colab_id] : m.escopo === 'setor' && m.setor ? colabsDoSetor(m.setor) : null
    const min = jornadas.filter(j => j.data >= ini && j.data <= fim && (!colabs || colabs.includes(j.colaborador_id))).reduce((s, j) => s + j.trabalhado_min, 0)
    real = min > 0 ? r.pedidos / (min / 60) : null; un = 'ped/h'
  }
  let ating: number | null = null
  if (real != null && meta > 0) ating = menor ? (real <= meta ? 1 : meta / real) : real / meta
  return { real, meta, ating, un, menorMelhor: menor }
}

export const NOME_META: Record<string, string> = { faturamento: 'Faturamento', ticket: 'Ticket médio', qtd_produto: 'Quantidade de produto', venda_adicional: 'Venda adicional', bebidas: 'Bebidas', sobremesas: 'Sobremesas', cmv: 'CMV', produtividade: 'Produtividade', erros: 'Erros e devoluções' }
export const NOME_EVENTO: Record<string, string> = {
  meta_individual: 'Meta individual atingida', meta_coletiva: 'Meta coletiva da loja', venda_estrategica: 'Venda de produto estratégico', venda_adicional: 'Venda adicional',
  avaliacao_positiva: 'Avaliação positiva', zero_erros: 'Zero erros no período', produtividade_padrao: 'Produtividade dentro do padrão',
  pontualidade: 'Pontualidade', assiduidade: 'Assiduidade', cumprimento_jornada: 'Cumprimento da jornada', cumprimento_escala: 'Cumprimento de escala',
  atraso_leve: 'Atraso (até 15 min)', atraso_medio: 'Atraso (16 a 30 min)', atraso_grave: 'Atraso (mais de 30 min)', falta_injustificada: 'Falta injustificada',
  saida_antecipada: 'Saída antecipada', saida_nao_autorizada: 'Saída não autorizada', intervalo_irregular: 'Intervalo irregular', manual: 'Lançamento manual',
}
export const EIXO_DISCIPLINA = ['pontualidade', 'assiduidade', 'cumprimento_jornada', 'cumprimento_escala', 'atraso_leve', 'atraso_medio', 'atraso_grave', 'falta_injustificada', 'saida_antecipada', 'saida_nao_autorizada', 'intervalo_irregular']

export const jornadasDe = (j: Base): JornadaDia[] => j.jornadas.map(x => ({ colaborador_id: x.colaborador_id, data: x.data, previsto_min: x.previsto_min, trabalhado_min: x.trabalhado_min, atraso_min: x.atraso_min, saida_antecipada_min: x.saida_antecipada_min, falta: x.falta }))
export const primeiroNome = (n: string) => n.split(' ')[0]
/** hora atual em Recife como decimal (15.5 = 15:30) */
export const horaDec = () => { const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Recife', hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date()).split(':').map(Number); return h + m / 60 }
export const hojeMenos = (n: number) => addDias(hojeRecife(), -n)
export const fmtPct = (v: number | null | undefined, d = 1) => v == null ? '—' : v.toLocaleString('pt-BR', { minimumFractionDigits: d, maximumFractionDigits: d }) + '%'
export const COR_ATING = (a: number | null) => a == null ? '#6B7280' : a >= 1 ? '#15803D' : a >= 0.8 ? '#B45309' : '#B91C1C'
/** setor de desempenho (frente/balcao/cozinha) de um colaborador, pelo nome do setor no cadastro de Escala & Jornada */
export function setorKey(j: Base, colabId: string): string | null {
  const n = (j.setores.find(s => s.id === j.colaboradores.find(c => c.id === colabId)?.setor_id)?.nome || '').toLowerCase()
  return n.includes('coz') ? 'cozinha' : n.includes('balc') ? 'balcao' : n.includes('frente') || n.includes('sal') ? 'frente' : null
}
export const dmy = (d: string) => d.split('-').reverse().join('/')
