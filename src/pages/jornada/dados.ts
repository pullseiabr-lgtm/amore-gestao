// Acesso a dados do módulo Escala & Jornada (tabelas jor_*, protegidas por RLS).
import { supabase } from '../../lib/supabase'
import { PESOS_PADRAO, REGRAS_PADRAO, addDias, apurarDia, hojeRecife } from '../../lib/jornada'
import type { Apuracao, Colab, Contrato, Dim, EntradaGerador, Indisp, Item, Marcacao, Mov, Ocorrencia, Regras, SaidaBase, Turno } from '../../lib/jornada'

export const sb = supabase as any

export type Papel = 'admin' | 'rh' | 'diretoria' | 'gerente' | 'lider' | 'colaborador'
export const NOME_PAPEL: Record<Papel, string> = { admin: 'Administrador', rh: 'RH/DP', diretoria: 'Diretoria', gerente: 'Gerente', lider: 'Líder', colaborador: 'Colaborador' }

export interface Acesso { user_id: string; papel: Papel; unidade: string | null; nome: string | null; ativo: boolean }
export interface Setor { id: string; unidade: string; nome: string; ativo: boolean }
export interface Competencia { id: string; nome: string }
export interface Colaborador extends Colab { matricula: string | null; cargo: string | null; whatsapp: string | null; user_id: string | null; admissao: string | null; setores_extras: string[]; competencias: string[] }
export interface ContratoRow extends Contrato { id?: string; tipo: string; acordo_banco?: string | null }
export interface Escala { id: string; unidade: string; inicio: string; fim: string; versao: number; status: 'rascunho' | 'publicada' | 'substituida'; conflitos: any[]; forcada: boolean; motivo: string | null; publicado_em: string | null; publicado_por: string | null; created_at: string }
export interface ItemRow extends Item { escala_id: string }
export interface Solicitacao { id: string; tipo: 'substituicao' | 'troca' | 'ajuste_ponto'; colaborador_id: string; substituto_id: string | null; data: string; data_troca: string | null; payload: any; motivo: string; status: string; decidido_por: string | null; decisao_motivo: string | null; created_at: string }
export interface Jornada { id?: string; colaborador_id: string; data: string; previsto_min: number; trabalhado_min: number; intervalo_min: number; atraso_min: number; saida_antecipada_min: number; extra_min: number; deficit_min: number; fora_min: number; falta: boolean; destino: string; score: number | null; desvios: any[] }
export interface Notificacao { id: string; colaborador_id: string; escala_id: string | null; assunto: string; status: string; token: string; enviado_em: string | null; lido_em: string | null; confirmado_em: string | null; erro: string | null; created_at: string }
export interface Fechamento { id: string; unidade: string; inicio: string; fim: string; status: string; motivo: string | null; fechado_em: string }
export interface VendaDia { id?: string; unidade: string; data: string; previsto: number | null; realizado: number | null }
export interface Config { regras?: Partial<Regras>; pesos?: Record<string, number>; ref_vendas?: Record<string, number[]> }

export interface Base {
  eu: Acesso | null; meuColab: Colaborador | null
  config: Config; regras: Regras; pesos: Record<string, number>
  setores: Setor[]; competencias: Competencia[]; turnos: Turno[]; colaboradores: Colaborador[]; contratos: ContratoRow[]
  indisp: (Indisp & { id: string })[]; dim: (Dim & { id: string })[]; vendas: VendaDia[]
  escalas: Escala[]; itens: ItemRow[]; solicitacoes: Solicitacao[]; marcacoes: (Marcacao & { id: string })[]
  jornadas: Jornada[]; banco: (Mov & { id: string })[]; ocorrencias: (Ocorrencia & { id: string })[]; saidas: (SaidaBase & { id: string })[]
  notificacoes: Notificacao[]; fechamentos: Fechamento[]
}

/** lê a tabela inteira em páginas (o PostgREST corta em 1000 linhas) */
async function tudo<T>(montar: () => any): Promise<T[]> {
  const out: T[] = []
  for (let i = 0; i < 40; i++) {
    const { data, error } = await montar().range(i * 1000, i * 1000 + 999)
    if (error) throw new Error(error.message)
    out.push(...(data || []))
    if (!data || data.length < 1000) break
  }
  return out
}

/** histórico carregado: 120 dias para trás (banco de horas e fechamentos vêm inteiros) */
export async function carregarBase(userId: string): Promise<Base> {
  const desde = addDias(hojeRecife(), -120)
  const t = <T,>(tabela: string, f: (q: any) => any = q => q, ordem = 'id') => tudo<T>(() => f(sb.from(tabela).select('*')).order(ordem))
  const [acessos, config, setores, competencias, turnos, colaboradores, contratos, indisp, dim, vendas, escalas, solicitacoes, marcacoes, jornadas, banco, ocorrencias, saidas, notificacoes, fechamentos] = await Promise.all([
    t<Acesso>('jor_acessos', q => q.eq('user_id', userId), 'user_id'), t<{ dados: Config }>('jor_config'), t<Setor>('jor_setores'), t<Competencia>('jor_competencias'), t<Turno>('jor_turnos'),
    t<Colaborador>('jor_colaboradores'), t<ContratoRow>('jor_contratos'), t<any>('jor_indisponibilidades'), t<any>('jor_dimensionamento'), t<VendaDia>('jor_vendas_dia', q => q.gte('data', desde)),
    t<Escala>('jor_escalas', q => q.gte('fim', desde)), t<Solicitacao>('jor_solicitacoes'), t<any>('jor_ponto_marcacoes', q => q.gte('data_ref', desde)),
    t<Jornada>('jor_jornada_diaria', q => q.gte('data', desde)), t<any>('jor_banco_horas_mov'), t<any>('jor_ocorrencias', q => q.gte('data', desde)),
    t<any>('jor_movimentacoes_base', q => q.gte('data', desde)), t<Notificacao>('jor_notificacoes', q => q.gte('created_at', desde)), t<Fechamento>('jor_fechamentos'),
  ])
  const ids = escalas.map(e => e.id)
  const itens: ItemRow[] = []
  for (let i = 0; i < ids.length; i += 60) itens.push(...await t<ItemRow>('jor_escala_itens', q => q.in('escala_id', ids.slice(i, i + 60))))
  // o colaborador não lê o cabeçalho das escalas: o RLS já só devolve os itens publicados dele
  if (acessos[0]?.papel === 'colaborador') itens.push(...await t<ItemRow>('jor_escala_itens', q => q.gte('data', desde)))
  const cfg = config[0]?.dados || {}
  const hhmm = (x: string | null) => x ? x.slice(0, 5) : x
  return {
    eu: acessos[0]?.ativo ? acessos[0] : null, meuColab: colaboradores.find(c => c.user_id === userId) || null,
    config: cfg, regras: { ...REGRAS_PADRAO, ...cfg.regras }, pesos: { ...PESOS_PADRAO, ...cfg.pesos },
    setores, competencias, turnos: turnos.map(x => ({ ...x, inicio: hhmm(x.inicio)!, fim: hhmm(x.fim)! })),
    colaboradores: colaboradores.sort((a, b) => a.nome.localeCompare(b.nome)), contratos, indisp, dim, vendas, escalas,
    itens: itens.map(i => ({ ...i, inicio: hhmm(i.inicio), fim: hhmm(i.fim) })), solicitacoes, marcacoes, jornadas, banco, ocorrencias, saidas, notificacoes, fechamentos,
  }
}

export async function ok<T = any>(p: PromiseLike<{ data: T; error: any }>): Promise<T> {
  const { data, error } = await p
  if (error) throw new Error(/row-level security/i.test(error.message) ? 'Seu perfil não tem permissão para esta ação.' : /duplicate key/i.test(error.message) ? 'Registro já existe.' : error.message)
  return data
}

// ───────────── consultas derivadas ─────────────
/** itens vigentes (só escalas publicadas). Sem cabeçalho visível = perfil colaborador, que só recebe publicados. */
export function itensPublicados(b: Base): ItemRow[] {
  if (b.eu?.papel === 'colaborador') return b.itens
  const pub = new Set(b.escalas.filter(e => e.status === 'publicada').map(e => e.id))
  return b.itens.filter(i => pub.has(i.escala_id))
}
export const fatoresVenda = (b: Base, unidade: string) => {
  const ref = b.config.ref_vendas?.[unidade]
  const out: Record<string, number> = {}
  if (ref) b.vendas.filter(v => v.unidade === unidade && v.previsto).forEach(v => {
    const r = ref[new Date(v.data + 'T12:00:00Z').getUTCDay()]
    if (r > 0) out[v.data] = Number(v.previsto) / r
  })
  return out
}
export const entradaGerador = (b: Base, unidade: string, inicio: string, fim: string): EntradaGerador => ({
  unidade, inicio, fim, colaboradores: b.colaboradores, contratos: b.contratos, turnos: b.turnos, dimensionamento: b.dim,
  indisponibilidades: b.indisp, regras: b.regras, fatores: fatoresVenda(b, unidade),
  historico: itensPublicados(b).filter(i => i.data < inicio && i.data >= addDias(inicio, -45)),
})

/** apuração ao vivo de um colaborador em um dia */
export function apurar(b: Base, colabId: string, data: string, pub = itensPublicados(b)): Apuracao {
  const j = b.jornadas.find(x => x.colaborador_id === colabId && x.data === data)
  return apurarDia({
    colaborador_id: colabId, data, item: pub.find(i => i.colaborador_id === colabId && i.data === data),
    marcacoes: b.marcacoes, saidas: b.saidas, ocorrencias: b.ocorrencias, regras: b.regras, pesos: b.pesos,
    extraAprovada: !!j && ['banco', 'pagamento'].includes(j.destino),
  })
}

export const paraJornada = (a: Apuracao): Omit<Jornada, 'destino'> => ({
  colaborador_id: a.colaborador_id, data: a.data, previsto_min: a.previsto_min, trabalhado_min: a.trabalhado_min, intervalo_min: a.intervalo_min,
  atraso_min: a.atraso_min, saida_antecipada_min: a.saida_antecipada_min, extra_min: a.extra_min, deficit_min: a.deficit_min, fora_min: a.fora_min,
  falta: a.falta, score: a.score, desvios: a.desvios,
})

export const linkEscala = (token: string) => {
  const origem = /localhost|127\.0\.0\.1/.test(location.hostname) ? 'https://painel.amorefood.com.br' : location.origin
  return `${origem}/escala-colaborador.html?t=${token}`
}
