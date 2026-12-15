// Motor de Escala e Jornada — funções puras (sem React/Supabase), testadas em
// scripts/test-jornada.mjs. Todo tempo é calculado em MINUTOS; datas são
// 'YYYY-MM-DD' no fuso America/Recife (UTC-3, sem horário de verão).

export const FUSO = 'America/Recife'
export const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export interface Regras {
  interjornada_min: number; intrajornada_min: number; max_extra_dia: number
  max_dias_consecutivos: number; folgas_semana: number; max_domingos_seguidos: number
  tolerancia_marcacao: number; tolerancia_dia: number; max_fora_min: number
  banco_validade_meses: number; adicional_extra_pct: number; divisor_horas: number
  feriados: string[]
}
export const REGRAS_PADRAO: Regras = {
  interjornada_min: 660, intrajornada_min: 60, max_extra_dia: 120,
  max_dias_consecutivos: 6, folgas_semana: 2, max_domingos_seguidos: 2,
  tolerancia_marcacao: 5, tolerancia_dia: 10, max_fora_min: 30,
  banco_validade_meses: 6, adicional_extra_pct: 50, divisor_horas: 220,
  feriados: [],
}
export const PESOS_PADRAO: Record<string, number> = {
  atraso: 10, saida_antecipada: 10, intervalo_irregular: 8, tempo_fora: 8,
  saida_sem_autorizacao: 15, esquecimento_ponto: 5, falta: 40, extra_nao_aprovada: 5,
}
export const NOME_DESVIO: Record<string, string> = {
  atraso: 'Atraso', saida_antecipada: 'Saída antecipada', intervalo_irregular: 'Intervalo irregular',
  tempo_fora: 'Tempo fora excessivo', saida_sem_autorizacao: 'Saída sem autorização',
  esquecimento_ponto: 'Esquecimento de ponto', falta: 'Falta injustificada',
  extra_nao_aprovada: 'Extra não aprovada', atestado: 'Atestado', outro: 'Outro',
}

export interface Colab { id: string; nome: string; unidade: string; setor_id: string | null; setores_extras?: string[]; competencias?: string[]; ativo: boolean }
export interface Contrato { colaborador_id: string; regime?: string; jornada_semanal_min: number; jornada_diaria_min: number; salario?: number; encargos_pct?: number; beneficios?: number; usa_banco_horas?: boolean }
export interface Turno { id: string; unidade: string; nome: string; inicio: string; fim: string; intervalo_min: number; ativo?: boolean }
export interface Dim { unidade: string; setor_id: string; turno_id: string; dia_semana: number; pessoas: number; competencia_id?: string | null }
export interface Indisp { colaborador_id: string; inicio: string; fim: string; tipo: 'ferias' | 'afastamento' | 'indisponivel' }
export type TipoItem = 'trabalho' | 'folga' | 'ferias' | 'afastamento' | 'indisponivel'
export interface Item { id?: string; colaborador_id: string; data: string; tipo: TipoItem; turno_id: string | null; setor_id: string | null; inicio: string | null; fim: string | null; intervalo_min: number }
export interface Conflito { nivel: 'erro' | 'aviso'; codigo: string; msg: string; colaborador_id?: string; data?: string }

// ───────────── datas e horas ─────────────
const utc = (d: string) => Date.parse(d + 'T00:00:00Z')
export const addDias = (d: string, n: number) => new Date(utc(d) + n * 86400000).toISOString().slice(0, 10)
export const diaSemana = (d: string) => new Date(utc(d)).getUTCDay()
export const difDias = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 86400000)
export const datasEntre = (ini: string, fim: string) => Array.from({ length: Math.max(0, difDias(ini, fim) + 1) }, (_, i) => addDias(ini, i))
export const segundaDe = (d: string) => addDias(d, -((diaSemana(d) + 6) % 7))
export const hojeRecife = (agora = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: FUSO }).format(agora)
export const horaRecife = (iso: string | Date) => new Intl.DateTimeFormat('pt-BR', { timeZone: FUSO, hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
/** minutos desde 00:00 (Recife) do dia de referência — pode passar de 1440 */
export const minDoDia = (iso: string | Date, dataRef: string) => Math.floor((new Date(iso).getTime() - Date.parse(dataRef + 'T00:00:00-03:00')) / 60000)
export const hm = (t: string) => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0) }
export const fmtMin = (m: number) => { const a = Math.abs(Math.round(m)); return `${m < 0 ? '-' : ''}${Math.floor(a / 60)}h${String(a % 60).padStart(2, '0')}` }
export const ddmm = (d: string) => d ? `${d.slice(8, 10)}/${d.slice(5, 7)}` : '—'
export const ddmmaaaa = (d: string) => d ? d.split('-').reverse().join('/') : '—'

/** [início, fim] em minutos; turno que termina antes de começar vira o dia */
export function faixa(i: { inicio: string | null; fim: string | null }): [number, number] {
  const a = hm(i.inicio || '00:00'); let b = hm(i.fim || '00:00'); if (b <= a) b += 1440
  return [a, b]
}
export const minutosItem = (i: Item) => { if (i.tipo !== 'trabalho') return 0; const [a, b] = faixa(i); return b - a - (i.intervalo_min || 0) }
const habilitado = (c: Colab, setor: string | null, comp?: string | null) =>
  (!setor || c.setor_id === setor || !!c.setores_extras?.includes(setor)) && (!comp || !!c.competencias?.includes(comp))
const indispEm = (ind: Indisp[], id: string, d: string) => ind.find(x => x.colaborador_id === id && d >= x.inicio && d <= x.fim)
/** descanso (min) entre o fim do turno de um dia e o início do turno de um dia posterior */
export function descanso(ant: Item, prox: Item) { return difDias(ant.data, prox.data) * 1440 + faixa(prox)[0] - faixa(ant)[1] }

// ───────────── demanda (dimensionamento + previsão de vendas) ─────────────
export interface Vaga { data: string; setor_id: string; turno_id: string; pessoas: number; competencia_id?: string | null }
/** fator de vendas: previsto ÷ referência do mesmo dia da semana (limitado a 0,5–2) */
export function demandaDoPeriodo(datas: string[], dim: Dim[], unidade: string, fatores: Record<string, number> = {}): Vaga[] {
  const out: Vaga[] = []
  for (const data of datas) {
    const f = Math.min(2, Math.max(0.5, fatores[data] ?? 1))
    for (const d of dim) {
      if (d.unidade !== unidade || d.dia_semana !== diaSemana(data) || d.pessoas <= 0) continue
      out.push({ data, setor_id: d.setor_id, turno_id: d.turno_id, competencia_id: d.competencia_id, pessoas: Math.max(1, Math.round(d.pessoas * f)) })
    }
  }
  return out
}

// ───────────── gerador 5x2 ─────────────
export interface EntradaGerador {
  unidade: string; inicio: string; fim: string
  colaboradores: Colab[]; contratos: Contrato[]; turnos: Turno[]; dimensionamento: Dim[]
  indisponibilidades?: Indisp[]; regras?: Regras
  /** itens já publicados antes do início (continuidade de sequência, domingos e descanso) */
  historico?: Item[]; fatores?: Record<string, number>
}
const PESO_DIA = [3, 1, 1, 1, 1.2, 3, 3] // dom..sáb — sex, sáb e dom são pico

export function gerarEscala(e: EntradaGerador): { itens: Item[]; conflitos: Conflito[] } {
  const R = e.regras || REGRAS_PADRAO
  const gente = e.colaboradores.filter(c => c.ativo && c.unidade === e.unidade).sort((a, b) => a.nome.localeCompare(b.nome))
  const turnos = e.turnos.filter(t => t.unidade === e.unidade && t.ativo !== false)
  const ind = e.indisponibilidades || []
  const datas = datasEntre(e.inicio, e.fim)
  const vagas = demandaDoPeriodo(datas, e.dimensionamento, e.unidade, e.fatores)
  const hist = (e.historico || []).filter(i => i.data < e.inicio)
  const trabalha = new Map<string, boolean>() // "colab|data"
  const k = (c: string, d: string) => c + '|' + d
  hist.forEach(i => trabalha.set(k(i.colaborador_id, i.data), i.tipo === 'trabalho'))

  // 1) folgas, semana a semana (seg–dom)
  const semanas = new Map<string, string[]>()
  datas.forEach(d => { const s = segundaDe(d); semanas.set(s, [...(semanas.get(s) || []), d]) })
  /** dias seguidos / domingos seguidos respeitados olhando o que já foi montado */
  const sequenciaOk = (id: string, de: string, ate: string) => {
    let seq = 0, dom = 0
    for (let d = addDias(de, -10); d <= ate; d = addDias(d, 1)) {
      const t = !!trabalha.get(k(id, d))
      seq = t ? seq + 1 : 0
      if (seq > R.max_dias_consecutivos) return false
      if (diaSemana(d) === 0) { dom = t ? dom + 1 : 0; if (dom > R.max_domingos_seguidos) return false }
    }
    return true
  }
  const domingosSeguidos = (id: string, dom: string) => { let n = 0; while (n < 8 && trabalha.get(k(id, addDias(dom, -7 * (n + 1))))) n++; return n }

  // cada setor principal tem a própria conta de folgas: sobra num setor não cobre outro
  const grupos = Array.from(new Set(gente.map(c => c.setor_id)), setor => ({ setor, equipe: gente.filter(c => c.setor_id === setor) }))
  let indiceSemana = 0
  for (const dias of semanas.values()) for (const { setor, equipe } of grupos) {
    const demanda = new Map(dias.map(d => [d, vagas.filter(v => v.data === d && v.setor_id === setor).reduce((s, v) => s + v.pessoas, 0)]))
    const escalados = new Map(dias.map(d => [d, equipe.filter(c => !indispEm(ind, c.id, d)).length]))
    const dom = dias.find(d => diaSemana(d) === 0)
    // quem está há mais domingos sem folgar escolhe primeiro; empates rodam a cada semana
    const giro = Math.floor(indiceSemana++ / grupos.length) * 3
    const ordem = equipe.map((c, i) => ({ c, i: (i + giro) % equipe.length, s: dom ? domingosSeguidos(c.id, dom) : 0 })).sort((a, b) => b.s - a.s || a.i - b.i)
    const metaDomingo = Math.ceil(equipe.length / (R.max_domingos_seguidos + 1))
    let folgasDomingo = 0
    for (const { c, s: seguidos } of ordem) {
      const livres = dias.filter(d => !indispEm(ind, c.id, d))
      // semana parcial ou com ausência: folgas proporcionais
      const nFolgas = Math.min(livres.length, Math.round(R.folgas_semana * livres.length / 7))
      let melhor: string[] = [], nota = -Infinity
      for (const comb of combinacoes(livres, nFolgas)) {
        const fol = new Set(comb)
        let s = 0
        for (const d of comb) {
          const sobra = (escalados.get(d) || 0) - (demanda.get(d) || 0)
          s += (sobra > 0 ? Math.min(sobra, 10) * 2 : -8 * PESO_DIA[diaSemana(d)]) - PESO_DIA[diaSemana(d)]
        }
        dias.forEach(d => trabalha.set(k(c.id, d), !fol.has(d) && !indispEm(ind, c.id, d)))
        if (!sequenciaOk(c.id, dias[0], dias[dias.length - 1])) s -= 1000
        if (dom && fol.has(dom) && folgasDomingo < metaDomingo && (escalados.get(dom) || 0) > (demanda.get(dom) || 0)) s += 4 + seguidos * 4
        if (comb.length === 2 && Math.abs(difDias(comb[0], comb[1])) === 1) s += 1.5
        if (s > nota) { nota = s; melhor = comb }
      }
      const fol = new Set(melhor)
      if (dom && fol.has(dom)) folgasDomingo++
      melhor.forEach(d => escalados.set(d, (escalados.get(d) || 0) - 1))
      dias.forEach(d => trabalha.set(k(c.id, d), !fol.has(d) && !indispEm(ind, c.id, d)))
    }
    // reparo: troca a folga de um dia descoberto por um dia com sobra
    for (let passo = 0; passo < 50; passo++) {
      const falta = dias.find(d => (escalados.get(d) || 0) < (demanda.get(d) || 0))
      if (!falta) break
      const trocou = dias.filter(d => (escalados.get(d) || 0) > (demanda.get(d) || 0)).some(sobra => equipe.some(c => {
        if (trabalha.get(k(c.id, falta)) || !trabalha.get(k(c.id, sobra)) || indispEm(ind, c.id, falta)) return false
        trabalha.set(k(c.id, falta), true); trabalha.set(k(c.id, sobra), false)
        if (!sequenciaOk(c.id, dias[0], dias[dias.length - 1])) { trabalha.set(k(c.id, falta), false); trabalha.set(k(c.id, sobra), true); return false }
        escalados.set(falta, escalados.get(falta)! + 1); escalados.set(sobra, escalados.get(sobra)! - 1)
        return true
      }))
      if (!trocou) break
    }
  }

  // 2) turnos e setores, dia a dia
  const itens: Item[] = []
  const ultimo = new Map<string, Item>()
  hist.filter(i => i.tipo === 'trabalho').sort((a, b) => a.data.localeCompare(b.data)).forEach(i => ultimo.set(i.colaborador_id, i))
  const descansaOk = (id: string, data: string, t: Turno) => {
    const u = ultimo.get(id)
    return !u || descanso(u, { data, inicio: t.inicio, fim: t.fim } as Item) >= R.interjornada_min
  }
  const abertura = Math.min(...turnos.map(t => hm(t.inicio)), 1440)
  const travaAbertura = (t: Turno) => 1440 + abertura - faixa(t)[1] < R.interjornada_min
  const mk = (c: Colab, data: string, t: Turno, setor: string | null): Item =>
    ({ colaborador_id: c.id, data, tipo: 'trabalho', turno_id: t.id, setor_id: setor, inicio: t.inicio.slice(0, 5), fim: t.fim.slice(0, 5), intervalo_min: t.intervalo_min })

  for (const data of datas) {
    const disp = new Set(gente.filter(c => trabalha.get(k(c.id, data))).map(c => c.id))
    const slots = vagas.filter(v => v.data === data).flatMap(v => Array.from({ length: v.pessoas }, () => v))
    const aptos = (v: Vaga) => gente.filter(c => disp.has(c.id) && habilitado(c, v.setor_id, v.competencia_id))
    // vagas mais difíceis primeiro (contando o descanso desde o último turno); empate: a que começa mais cedo
    const inicioDe = (v: Vaga) => hm(turnos.find(x => x.id === v.turno_id)?.inicio || '00:00')
    const comDescanso = (v: Vaga) => { const t = turnos.find(x => x.id === v.turno_id); return t ? aptos(v).filter(c => descansaOk(c.id, data, t)).length : 0 }
    slots.sort((a, b) => comDescanso(a) - comDescanso(b) || inicioDe(a) - inicioDe(b))
    const doDia = new Map<string, Item>()
    for (const v of slots) {
      const t = turnos.find(x => x.id === v.turno_id); if (!t) continue
      const cand = aptos(v).filter(c => descansaOk(c.id, data, t)).sort((a, b) => nota(a) - nota(b))
      // turno que termina tarde vai de preferência para quem folga amanhã (não trava a abertura do dia seguinte)
      function nota(c: Colab) { return (c.setor_id === v.setor_id ? 0 : 10) + (ultimo.get(c.id)?.turno_id === t!.id ? 0 : 2) + (c.setores_extras?.length || 0) + (travaAbertura(t!) && trabalha.get(k(c.id, addDias(data, 1))) ? 5 : 0) }
      const c = cand[0]; if (!c) continue
      disp.delete(c.id); doDia.set(c.id, mk(c, data, t, v.setor_id))
    }
    // quem trabalha no dia e sobrou entra como reforço no turno habitual
    for (const id of disp) {
      const c = gente.find(x => x.id === id)!
      const habitual = ultimo.get(id)?.turno_id
      const amanha = !!trabalha.get(k(id, addDias(data, 1)))
      const preferencia = (x: Turno) => (amanha && travaAbertura(x) ? 2 : 0) + (x.id === habitual ? 0 : 1)
      const t = [...turnos].sort((a, b) => preferencia(a) - preferencia(b)).find(x => descansaOk(id, data, x))
      if (t) doDia.set(id, mk(c, data, t, c.setor_id))
    }
    for (const c of gente) {
      const i = doDia.get(c.id)
      if (i) { itens.push(i); ultimo.set(c.id, i); continue }
      const x = indispEm(ind, c.id, data)
      trabalha.set(k(c.id, data), false)
      itens.push({ colaborador_id: c.id, data, tipo: x ? x.tipo : 'folga', turno_id: null, setor_id: null, inicio: null, fim: null, intervalo_min: 0 })
    }
  }
  return { itens, conflitos: validarEscala(itens, { ...e, historico: hist }) }
}

function combinacoes<T>(arr: T[], n: number): T[][] {
  if (n <= 0) return [[]]
  if (arr.length < n) return []
  const [h, ...t] = arr
  return [...combinacoes(t, n - 1).map(c => [h, ...c]), ...combinacoes(t, n)]
}

// ───────────── validação antes de publicar ─────────────
export function validarEscala(itens: Item[], e: EntradaGerador): Conflito[] {
  const R = e.regras || REGRAS_PADRAO
  const out: Conflito[] = []
  const ind = e.indisponibilidades || []
  const hist = (e.historico || []).filter(i => i.data < e.inicio)
  const datas = datasEntre(e.inicio, e.fim)
  const porColab = new Map<string, Item[]>()
  // um registro por pessoa e dia: o que está sendo validado prevalece sobre o histórico
  const unicos = new Map([...hist, ...itens].map(i => [i.colaborador_id + '|' + i.data, i]))
  unicos.forEach(i => porColab.set(i.colaborador_id, [...(porColab.get(i.colaborador_id) || []), i]))

  for (const c of e.colaboradores.filter(c => c.unidade === e.unidade)) {
    const meus = (porColab.get(c.id) || []).sort((a, b) => a.data.localeCompare(b.data))
    if (!meus.some(i => i.data >= e.inicio)) continue
    const ct = e.contratos.find(x => x.colaborador_id === c.id)
    const add = (nivel: 'erro' | 'aviso', codigo: string, data: string, msg: string) => { if (data >= e.inicio) out.push({ nivel, codigo, colaborador_id: c.id, data, msg: `${c.nome} · ${ddmm(data)}: ${msg}` }) }
    if (!ct) add('aviso', 'sem_contrato', e.inicio, 'sem contrato cadastrado — limites de jornada não conferidos')
    let seq = 0, domingos = 0, ant: Item | null = null
    for (const i of meus) {
      if (ant && difDias(ant.data, i.data) > 1) seq = 0
      if (i.tipo !== 'trabalho') { seq = 0; if (diaSemana(i.data) === 0) domingos = 0; continue }
      seq++
      if (seq === R.max_dias_consecutivos + 1) add('erro', 'dsr', i.data, `${seq}º dia seguido sem descanso semanal`)
      if (diaSemana(i.data) === 0 && ++domingos > R.max_domingos_seguidos) add('erro', 'domingo', i.data, `${domingos}º domingo seguido trabalhado`)
      if (R.feriados.includes(i.data)) add('aviso', 'feriado', i.data, 'trabalho em feriado')
      if (indispEm(ind, c.id, i.data)) add('erro', 'indisponivel', i.data, 'escalado durante indisponibilidade')
      if (!habilitado(c, i.setor_id)) add('erro', 'habilitacao', i.data, 'não habilitado para o setor')
      if (ant) { const d = descanso(ant, i); if (d < R.interjornada_min) add('erro', 'interjornada', i.data, `descanso de ${fmtMin(d)} (mínimo ${fmtMin(R.interjornada_min)})`) }
      const liq = minutosItem(i), bruto = liq + i.intervalo_min
      const minInt = bruto > 360 ? R.intrajornada_min : bruto > 240 ? 15 : 0
      if (i.intervalo_min < minInt) add('erro', 'intrajornada', i.data, `intervalo de ${i.intervalo_min} min (mínimo ${minInt})`)
      if (ct && liq > ct.jornada_diaria_min + R.max_extra_dia) add('erro', 'extra_dia', i.data, `turno de ${fmtMin(liq)} passa do limite diário`)
      ant = i
    }
    const sem = new Map<string, Item[]>()
    meus.filter(i => i.data >= e.inicio).forEach(i => sem.set(segundaDe(i.data), [...(sem.get(segundaDe(i.data)) || []), i]))
    for (const [s, l] of sem) {
      const dias = l.filter(i => i.tipo === 'trabalho').length
      const min = l.reduce((a, i) => a + minutosItem(i), 0)
      if ((ct?.regime ?? '5x2') === '5x2' && dias > 7 - R.folgas_semana) add('erro', 'regime', l[0].data, `${dias} dias na semana de ${ddmm(s)} (regime 5x2)`)
      if (ct && min > ct.jornada_semanal_min + R.tolerancia_dia * 5) add('erro', 'semana', l[0].data, `${fmtMin(min)} na semana (contrato ${fmtMin(ct.jornada_semanal_min)})`)
    }
  }
  for (const f of faltasCobertura(itens, demandaDoPeriodo(datas, e.dimensionamento, e.unidade, e.fatores), e.colaboradores))
    out.push({ nivel: 'erro', codigo: 'cobertura', data: f.data, msg: `${ddmm(f.data)}: faltam ${f.falta} em ${e.turnos.find(t => t.id === f.turno_id)?.nome || 'turno'}`, ...{ setor_id: f.setor_id } })
  return out
}

export function faltasCobertura(itens: Item[], vagas: Vaga[], colabs: Colab[]) {
  const usados = new Set<string>()
  const out: (Vaga & { falta: number })[] = []
  // vagas com competência primeiro, para não consumir quem é especializado
  for (const v of [...vagas].sort((a, b) => Number(!!b.competencia_id) - Number(!!a.competencia_id))) {
    let tem = 0
    for (const i of itens) {
      const chave = i.colaborador_id + '|' + i.data
      if (tem >= v.pessoas || usados.has(chave) || i.tipo !== 'trabalho' || i.data !== v.data || i.turno_id !== v.turno_id || i.setor_id !== v.setor_id) continue
      if (v.competencia_id && !colabs.find(c => c.id === i.colaborador_id)?.competencias?.includes(v.competencia_id)) continue
      usados.add(chave); tem++
    }
    if (tem < v.pessoas) out.push({ ...v, falta: v.pessoas - tem })
  }
  return out
}

// ───────────── substituição ─────────────
export interface Candidato { colab: Colab; nota: number; motivos: string[] }
/** quem pode assumir o turno: de folga no dia, habilitado, sem violar descanso nem sequência */
export function rankingSubstitutos(alvo: Item, todos: Item[], e: EntradaGerador): Candidato[] {
  const sem = segundaDe(alvo.data)
  return e.colaboradores
    .filter(c => c.ativo && c.unidade === e.unidade && c.id !== alvo.colaborador_id && habilitado(c, alvo.setor_id))
    .flatMap(c => {
      const doDia = todos.find(i => i.colaborador_id === c.id && i.data === alvo.data)
      if (!doDia || doDia.tipo !== 'folga') return []
      const novo: Item = { ...alvo, colaborador_id: c.id }
      const sim = [...todos.filter(i => !(i.colaborador_id === c.id && i.data === alvo.data)), novo]
      const erros = (l: Item[]) => validarEscala(l.filter(i => i.colaborador_id === c.id), { ...e, colaboradores: [c], dimensionamento: [] }).filter(x => x.nivel === 'erro')
      const jaTinha = new Set(erros(todos).map(x => x.codigo + x.data))
      // só pesa o que a cobertura causaria, não o que já existia
      const conf = erros(sim).filter(x => !jaTinha.has(x.codigo + x.data))
      // passar de 5 dias na semana não impede a cobertura, mas pesa (vira hora extra/banco)
      const graves = conf.filter(x => x.codigo !== 'regime' && x.codigo !== 'semana' && Math.abs(difDias(alvo.data, x.data || alvo.data)) <= 7)
      if (graves.length) return []
      const min = todos.filter(i => i.colaborador_id === c.id && segundaDe(i.data) === sem).reduce((a, i) => a + minutosItem(i), 0)
      const ct = e.contratos.find(x => x.colaborador_id === c.id)
      const extra = Math.max(0, min + minutosItem(novo) - (ct?.jornada_semanal_min ?? 2640))
      const motivos = [c.setor_id === alvo.setor_id ? 'mesmo setor' : 'habilitado no setor', `${fmtMin(min)} na semana`, extra ? `gera ${fmtMin(extra)} além do contrato` : 'sem hora extra']
      return [{ colab: c, motivos, nota: extra + (c.setor_id === alvo.setor_id ? 0 : 60) + min / 100 }]
    })
    .sort((a, b) => a.nota - b.nota)
}

// ───────────── apuração diária ─────────────
export interface Marcacao { colaborador_id: string; data_ref: string; tipo: 'entrada' | 'intervalo_ini' | 'intervalo_fim' | 'saida'; instante: string; ativo: boolean; origem?: string }
export interface SaidaBase { id?: string; colaborador_id: string; data: string; saida: string; retorno: string | null; destino: string; motivo?: string | null; autorizado_por?: string | null; justificativa?: string | null }
export interface Ocorrencia { id?: string; colaborador_id: string; data: string; dias?: number; tipo: string; status: string; justificativa?: string | null }
export interface Desvio { tipo: string; min: number; fato: string; peso: number; justificativa?: string }
export interface Apuracao {
  colaborador_id: string; data: string; situacao: 'folga' | 'futuro' | 'aguardando' | 'trabalhando' | 'intervalo' | 'fora' | 'encerrado' | 'falta' | 'justificado' | 'incompleto'
  previsto_min: number; trabalhado_min: number; intervalo_min: number; atraso_min: number; saida_antecipada_min: number
  extra_min: number; deficit_min: number; fora_min: number; falta: boolean; score: number | null; desvios: Desvio[]
  entrada?: string; saida?: string
}
const cobre = (o: Ocorrencia, d: string) => d >= o.data && d <= addDias(o.data, (o.dias || 1) - 1)

export function apurarDia(x: { colaborador_id: string; data: string; item?: Item | null; marcacoes: Marcacao[]; saidas?: SaidaBase[]; ocorrencias?: Ocorrencia[]; extraAprovada?: boolean; regras?: Regras; pesos?: Record<string, number>; agora?: Date }): Apuracao {
  const R = x.regras || REGRAS_PADRAO, P = x.pesos || PESOS_PADRAO
  const agora = x.agora || new Date()
  const agoraMin = minDoDia(agora, x.data)
  const m = Object.fromEntries(x.marcacoes.filter(a => a.ativo && a.colaborador_id === x.colaborador_id && a.data_ref === x.data).map(a => [a.tipo, minDoDia(a.instante, x.data)])) as Partial<Record<Marcacao['tipo'], number>>
  const item = x.item && x.item.tipo === 'trabalho' ? x.item : null
  const [pIni, pFim] = item ? faixa(item) : [0, 0]
  const previsto = item ? minutosItem(item) : 0
  const ocs = (x.ocorrencias || []).filter(o => o.colaborador_id === x.colaborador_id && cobre(o, x.data))
  const abonado = ocs.some(o => o.tipo === 'atestado' || o.status === 'abonada')
  const r: Apuracao = { colaborador_id: x.colaborador_id, data: x.data, situacao: item ? 'aguardando' : 'folga', previsto_min: previsto, trabalhado_min: 0, intervalo_min: 0, atraso_min: 0, saida_antecipada_min: 0, extra_min: 0, deficit_min: 0, fora_min: 0, falta: false, score: null, desvios: [] }
  const desvio = (tipo: string, min: number, fato: string) => {
    const just = ocs.find(o => o.tipo === tipo && o.justificativa)?.justificativa || undefined
    const perdoado = abonado || ocs.some(o => o.tipo === tipo && (o.status === 'abonada' || o.status === 'justificada'))
    r.desvios.push({ tipo, min, fato, peso: perdoado ? 0 : (P[tipo] ?? 0), justificativa: just })
  }

  const saidas = (x.saidas || []).filter(s => s.colaborador_id === x.colaborador_id && s.data === x.data)
  for (const s of saidas) {
    const ini = minDoDia(s.saida, x.data), fim = s.retorno ? minDoDia(s.retorno, x.data) : agoraMin
    const dur = Math.max(0, fim - ini); r.fora_min += dur
    const info = `${s.destino} às ${horaRecife(s.saida)}`
    if (!s.autorizado_por) desvio('saida_sem_autorizacao', dur, `Saída sem autorização: ${info}`)
    if (!s.retorno && agoraMin > (item ? pFim : ini + R.max_fora_min)) desvio('tempo_fora', dur, `Saída sem retorno: ${info}`)
    else if (dur > R.max_fora_min) desvio('tempo_fora', dur, `${fmtMin(dur)} fora da base (${s.destino})`)
  }

  if (m.entrada === undefined) {
    if (!item) return r
    if (abonado) return { ...r, situacao: 'justificado' }
    if (agoraMin < pIni + R.tolerancia_marcacao) return { ...r, situacao: agoraMin < 0 ? 'futuro' : 'aguardando' }
    if (agoraMin < pFim) return { ...r, atraso_min: agoraMin - pIni, desvios: r.desvios }
    r.situacao = 'falta'; r.falta = true; r.deficit_min = previsto
    desvio('falta', previsto, `Sem nenhuma marcação (previsto ${item.inicio}–${item.fim})`)
  } else {
    r.entrada = horaDe(m.entrada)
    const fimParcial = m.saida ?? (agoraMin - m.entrada < 1080 ? agoraMin : undefined)
    const intIni = m.intervalo_ini, intFim = m.intervalo_fim ?? (m.saida === undefined && intIni !== undefined ? agoraMin : undefined)
    r.intervalo_min = intIni !== undefined && intFim !== undefined ? Math.max(0, intFim - intIni) : 0
    r.trabalhado_min = fimParcial !== undefined ? Math.max(0, fimParcial - m.entrada - r.intervalo_min) : 0
    if (item && m.entrada - pIni > R.tolerancia_marcacao) { r.atraso_min = m.entrada - pIni; desvio('atraso', r.atraso_min, `Entrou ${horaDe(m.entrada)}, previsto ${item.inicio} (${r.atraso_min} min)`) }
    if (m.saida === undefined) {
      const passou = item ? agoraMin > pFim + R.max_extra_dia : agoraMin - m.entrada > 1080
      if (passou) { r.situacao = 'incompleto'; r.trabalhado_min = 0; desvio('esquecimento_ponto', 0, 'Entrada sem saída registrada') }
      else r.situacao = saidas.some(s => !s.retorno) ? 'fora' : intIni !== undefined && m.intervalo_fim === undefined ? 'intervalo' : 'trabalhando'
    } else {
      r.situacao = 'encerrado'; r.saida = horaDe(m.saida)
      if (item && pFim - m.saida > R.tolerancia_marcacao) { r.saida_antecipada_min = pFim - m.saida; desvio('saida_antecipada', r.saida_antecipada_min, `Saiu ${horaDe(m.saida)}, previsto ${item.fim}`) }
      if ((intIni === undefined) !== (m.intervalo_fim === undefined)) desvio('esquecimento_ponto', 0, 'Intervalo sem início ou fim')
      const bruto = m.saida - m.entrada, minimo = bruto > 360 ? R.intrajornada_min : bruto > 240 ? 15 : 0
      if (r.intervalo_min < minimo) desvio('intervalo_irregular', minimo - r.intervalo_min, `Intervalo de ${r.intervalo_min} min (mínimo ${minimo})`)
      const saldo = r.trabalhado_min - previsto
      if (saldo > R.tolerancia_dia) { r.extra_min = saldo; if (!x.extraAprovada) desvio('extra_nao_aprovada', saldo, `${fmtMin(saldo)} além do previsto, sem aprovação`) }
      else if (saldo < -R.tolerancia_dia) r.deficit_min = abonado ? 0 : -saldo
    }
  }
  if (item || m.entrada !== undefined) r.score = Math.max(0, 100 - r.desvios.reduce((s, d) => s + d.peso, 0))
  return r
}
const horaDe = (min: number) => { const v = ((min % 1440) + 1440) % 1440; return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}` }

// ───────────── banco de horas ─────────────
export interface Mov { colaborador_id: string; data: string; minutos: number; tipo: string; origem_data?: string | null; vence_em?: string | null; descricao?: string | null }
export function venceEm(data: string, meses: number) {
  const d = new Date(utc(data)); const dia = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + meses)
  d.setUTCDate(Math.min(dia, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()))
  return d.toISOString().slice(0, 10)
}
/** saldo e créditos em aberto: débitos abatem os créditos mais antigos primeiro (FIFO) */
export function saldoBanco(movs: Mov[], hoje: string) {
  const creditos = movs.filter(m => m.minutos > 0).sort((a, b) => a.data.localeCompare(b.data)).map(m => ({ data: m.data, resta: m.minutos, vence_em: m.vence_em || null }))
  let debito = -movs.filter(m => m.minutos < 0).reduce((s, m) => s + m.minutos, 0)
  for (const c of creditos) { const u = Math.min(c.resta, debito); c.resta -= u; debito -= u }
  const abertos = creditos.filter(c => c.resta > 0)
  return {
    saldo: movs.reduce((s, m) => s + m.minutos, 0),
    abertos,
    vencidos: abertos.filter(c => c.vence_em && c.vence_em < hoje).reduce((s, c) => s + c.resta, 0),
    vencendo30: abertos.filter(c => c.vence_em && c.vence_em >= hoje && c.vence_em <= addDias(hoje, 30)).reduce((s, c) => s + c.resta, 0),
  }
}

// ───────────── custo e dimensionamento ─────────────
export const custoHora = (ct: Contrato | undefined, R: Regras = REGRAS_PADRAO) => ct ? ((Number(ct.salario) || 0) * (1 + (Number(ct.encargos_pct) || 0) / 100) + (Number(ct.beneficios) || 0)) / R.divisor_horas : 0
export const custoMinutos = (ct: Contrato | undefined, normais: number, extras: number, R: Regras = REGRAS_PADRAO) => custoHora(ct, R) * (normais + extras * (1 + R.adicional_extra_pct / 100)) / 60
/** pessoas necessárias (turnos da semana ÷ dias de trabalho por pessoa) × quadro atual, por setor */
export function necessidadeContratacao(unidade: string, dim: Dim[], colabs: Colab[], R: Regras = REGRAS_PADRAO) {
  const porSetor = new Map<string, number>()
  dim.filter(d => d.unidade === unidade).forEach(d => porSetor.set(d.setor_id, (porSetor.get(d.setor_id) || 0) + d.pessoas))
  return Array.from(porSetor, ([setor_id, turnosSemana]) => {
    const necessarios = Math.ceil(turnosSemana / (7 - R.folgas_semana))
    const quadro = colabs.filter(c => c.ativo && c.unidade === unidade && c.setor_id === setor_id).length
    return { setor_id, turnosSemana, necessarios, quadro, falta: necessarios - quadro }
  })
}

export function csv(linhas: (string | number)[][]) {
  return '﻿' + linhas.map(l => l.map(v => { let s = String(v ?? ''); if (/^[=+\-@\t]/.test(s) && typeof v === 'string') s = "'" + s; return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }).join(';')).join('\n')
}
