// Exportação Excel da Central de Beneficiamento — mesma lógica do painel, com FÓRMULAS vivas.
// Células amarelas = entrada; cinzas = cálculo. Recebe o módulo exceljs (dinâmico no painel / import no node).
import {
  LOJAS_BENEF, METODOS, alertas, colabDe, custoDiaColab, custoMensalColab, custosTodas, embalagemPorKg, mpDe, protDe, ratearMO, calcLinhas,
} from './beneficiamento.ts'
import type { BenefState } from './beneficiamento.ts'

const BORDO = 'FF800000', CINZA = 'FFF1EFEE', AMARELO = 'FFFFF8D6', CLARO = 'FFFBEAEA'
const FMT = { rs: '"R$" #,##0.00', pct: '0.0"%"', kg: '#,##0.0', n: '#,##0.00', int: '#,##0' }
const L = (n: number) => { let s = ''; while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26) } return s }
const n0 = (v: any) => { const x = Number(v); return Number.isFinite(x) ? x : 0 }

export function buildWorkbook(ExcelJS: any, s: BenefState, titulo = 'AMORE FOOD · CENTRAL DE BENEFICIAMENTO') {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Amore Food — Central de Beneficiamento'; wb.created = new Date()
  wb.calcProperties = { fullCalcOnLoad: true }

  const nomes = ['Dashboard Executivo', 'Premissas', 'Cadastro de Proteínas', 'MP e Cotações', 'Produção Diária', 'Perdas e Rendimentos', 'Mão de Obra', 'Embalagens e Insumos',
    'Custo por Proteína', 'Comprar × Beneficiar', 'Rateio por Loja', 'Produtividade', 'Análise Diária', 'Simulador', 'Ponto de Equilíbrio', 'Histórico e Auditoria', 'Relatório Gerencial']
  const W: Record<string, any> = {}
  nomes.forEach((n, i) => { W[n] = wb.addWorksheet(n, { properties: { tabColor: { argb: i === 0 ? BORDO : i < 9 ? 'FFE9A93A' : 'FF16277A' } }, views: [{ showGridLines: false }] }) })
  const q = (n: string) => `'${n}'!`

  // ── dimensões das tabelas (com folga p/ novos cadastros) ──
  const P0 = 5, PN = Math.max(40, s.proteinas.length + 15), P1 = P0 + PN - 1          // proteínas
  const C0 = 5, CN = Math.max(20, s.colaboradores.length + 8), C1 = C0 + CN - 1       // colaboradores
  const M0 = 5, MN = Math.max(20, s.materias.length + 8), M1 = M0 + MN - 1            // matérias-primas
  const E0 = 5, EN = Math.max(20, s.embalagens.length + 8)          // embalagens
  const R0 = 5, RN = Math.max(300, s.jornadas.reduce((a, j) => a + j.linhas.length, 0) + 200), R1 = R0 + RN - 1 // produção
  const K0 = 31, KN = 40, K1 = K0 + KN - 1                                            // cotações (MP)

  const CAD = q('Cadastro de Proteínas'), CUS = q('Custo por Proteína'), PRD = q('Produção Diária'), PRM = q('Premissas'), COL = q('Mão de Obra'), MPS = q('MP e Cotações')
  const rng = (sh: string, col: string, a: number, b: number) => `${sh}$${col}$${a}:$${col}$${b}`
  const cad = (col: string) => rng(CAD, col, P0, P1)
  const prd = (col: string) => rng(PRD, col, R0, R1)
  const cus = (col: string) => rng(CUS, col, P0, P1)

  // ── helpers de estilo ──
  const title = (ws: any, txt: string, sub: string, cols = 12) => {
    ws.mergeCells(1, 1, 1, cols); ws.mergeCells(2, 1, 2, cols)
    const a = ws.getCell(1, 1); a.value = txt; a.font = { bold: true, size: 15, color: { argb: 'FFFFFFFF' } }; a.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BORDO } }; a.alignment = { vertical: 'middle' }
    for (let c = 2; c <= cols; c++) ws.getCell(1, c).fill = a.fill
    ws.getRow(1).height = 26
    const b = ws.getCell(2, 1); b.value = sub; b.font = { italic: true, size: 10, color: { argb: 'FF6B5B5B' } }
  }
  const head = (ws: any, row: number, labels: string[], c0 = 1) => {
    labels.forEach((t, i) => { const c = ws.getCell(row, c0 + i); c.value = t; c.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BORDO } }; c.alignment = { wrapText: true, vertical: 'middle', horizontal: 'center' }; c.border = { bottom: { style: 'thin', color: { argb: 'FF400000' } } } })
    ws.getRow(row).height = 34
  }
  const inp = (c: any, fmt?: string) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: AMARELO } }; c.border = { top: { style: 'hair' }, left: { style: 'hair' }, bottom: { style: 'hair' }, right: { style: 'hair' } }; if (fmt) c.numFmt = fmt; c.protection = { locked: false } }
  const calc = (c: any, fmt?: string) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: CINZA } }; c.border = { top: { style: 'hair' }, left: { style: 'hair' }, bottom: { style: 'hair' }, right: { style: 'hair' } }; if (fmt) c.numFmt = fmt }
  const widths = (ws: any, w: number[]) => w.forEach((x, i) => { ws.getColumn(i + 1).width = x })
  const legenda = (ws: any, row: number) => {
    const a = ws.getCell(row, 1); a.value = 'Entrada'; inp(a); const b = ws.getCell(row, 2); b.value = 'Cálculo (fórmula)'; calc(b)
  }
  const F = (ws: any, ref: string, formula: string, fmt?: string) => { const c = ws.getCell(ref); c.value = { formula }; calc(c, fmt); return c }

  // ═══════════════ Premissas ═══════════════
  {
    const ws = W['Premissas']; title(ws, 'Premissas e parâmetros gerais', 'Altere apenas as células amarelas. Base inicial: Estudo de Beneficiamento de 30/11/2026.', 4); widths(ws, [46, 18, 4, 60]); legenda(ws, 3)
    const rows: [string, any, string?, string?][] = [
      ['Dias de produção por mês', s.params.diasMes, FMT.int], ['Dias de produção por semana', s.params.diasSemana, FMT.int], ['Semanas no período-base', s.params.semanas, FMT.int],
      ['Horas por jornada', s.params.jornadaHoras, FMT.n], ['Meta de produtividade (kg líquidos / colaborador / dia)', s.params.metaKgDia, FMT.n],
    ]
    rows.forEach((r, i) => { ws.getCell(`A${4 + i - 0}`).value = r[0]; const c = ws.getCell(`B${4 + i}`); c.value = r[1]; inp(c, r[2]) })
    // linhas 4..8 → B4..B8 ; mapeamento: B4 dias/mês, B5 dias/sem, B6 semanas, B7 horas, B8 meta kg/dia
  }
  // Para manter referências estáveis (usadas nas fórmulas), redefino o bloco com endereços fixos:
  const PR = { diasMes: 'B4', diasSem: 'B5', semanas: 'B6', horas: 'B7', meta: 'B8', margem: 'B9', tol: 'B10', nColab: 'B11', capDia: 'B12', capMes: 'B13', moMes: 'B14', demCot: 'B15', kgProd: 'B16', moKg: 'B17', validade: 'B18' }
  const pr = (k: keyof typeof PR) => `${PRM}$${PR[k][0]}$${PR[k].slice(1)}`
  {
    const ws = W['Premissas']
    const lab: [string, string][] = [
      ['Dias de produção por mês', 'diasMes'], ['Dias de produção por semana', 'diasSem'], ['Semanas no período-base', 'semanas'], ['Horas por jornada', 'horas'], ['Meta de produtividade (kg líquidos / colaborador / dia)', 'meta'],
      ['Margem estreita — economia % abaixo da qual a decisão é "margem estreita"', 'margem'], ['Tolerância de perda acima do padrão (pontos percentuais)', 'tol'],
      ['Colaboradores ativos (da aba Mão de Obra)', 'nColab'], ['Capacidade (kg/dia) = meta × colaboradores', 'capDia'], ['Capacidade (kg/mês)', 'capMes'],
      ['Custo total de mão de obra / mês', 'moMes'], ['Demanda cotada (kg/mês) — produtos com preço completo', 'demCot'], ['Kg beneficiados/mês estimados = MÍN(capacidade; demanda cotada)', 'kgProd'],
      ['Custo de mão de obra por kg (estimado)', 'moKg'], ['Validade da cotação (dias)', 'validade'],
    ]
    lab.forEach(([t, k]) => { ws.getCell('A' + PR[k as keyof typeof PR].slice(1)).value = t })
    const set = (k: keyof typeof PR, v: any, fmt: string, isInput: boolean) => { const c = ws.getCell(PR[k]); if (isInput) { c.value = v; inp(c, fmt) } else { c.value = { formula: v }; calc(c, fmt) } }
    set('diasMes', s.params.diasMes, FMT.int, true); set('diasSem', s.params.diasSemana, FMT.int, true); set('semanas', s.params.semanas, FMT.int, true); set('horas', s.params.jornadaHoras, FMT.n, true)
    set('meta', s.params.metaKgDia, FMT.n, true); set('margem', s.params.margemEstreitaPct, FMT.pct, true); set('tol', s.params.tolPerdaPP, FMT.n, true)
    set('nColab', `MAX(1,COUNTIF(${rng(COL, 'H', C0, C1)},"Sim"))`, FMT.int, false); set('capDia', `${PR.meta}*${PR.nColab}`, FMT.n, false); set('capMes', `${PR.capDia}*${PR.diasMes}`, FMT.kg, false)
    set('moMes', `${COL}$G$${C1 + 1}`, FMT.rs, false); set('demCot', `SUMPRODUCT(${cus('P')},${cus('U')})`, FMT.kg, false); set('kgProd', `MIN(${PR.capMes},${PR.demCot})`, FMT.kg, false)
    set('moKg', `IF(${PR.kgProd}>0,${PR.moMes}/${PR.kgProd},0)`, FMT.rs, false); set('validade', s.params.validadeCotacaoDias, FMT.int, true)
    ws.getCell('D4').value = 'Fórmulas do painel reproduzidas aqui: rendimento = líquido ÷ bruto; MP/kg final = preço ÷ rendimento; MO/kg = custo MO ÷ kg produzidos; custo unitário = custo/kg × gramatura ÷ 1000.'
    ws.getCell('D4').alignment = { wrapText: true, vertical: 'top' }; ws.mergeCells('D4:D10'); ws.getCell('D4').font = { size: 10, color: { argb: 'FF6B5B5B' } }
    ws.getCell('A20').value = 'Origem dos dados'; ws.getCell('A20').font = { bold: true }
    ws.getCell('A21').value = 'REAL = vindo de lançamentos de produção · ESTIMADO = vindo de cadastro/padrão · SIMULADO = aba Simulador.'
    ws.getCell('A22').value = 'Métodos de rateio de mão de obra disponíveis no painel: ' + METODOS.map(m => m.l).join(' · ')
  }

  // ═══════════════ Mão de Obra ═══════════════
  {
    const ws = W['Mão de Obra']; title(ws, 'Mão de obra — custo do colaborador e rateio por produto', 'O custo do dia é UM só por colaborador/data e é dividido entre os produtos (nunca duplicado).', 11); widths(ws, [38, 14, 14, 14, 14, 14, 16, 10, 14, 14, 4]); legenda(ws, 3)
    head(ws, 4, ['Colaborador', 'Salário', 'Encargos / provisões', 'Benefícios', 'Transporte', 'Outros (±)', 'Custo mensal total', 'Ativo?', 'Custo / dia', 'Custo / hora'])
    for (let i = 0; i < CN; i++) {
      const r = C0 + i, c = s.colaboradores[i]
      ;(['A', 'B', 'C', 'D', 'E', 'F'] as const).forEach((col, k) => { const cell = ws.getCell(`${col}${r}`); cell.value = c ? [c.nome, c.salario, c.encargos, c.beneficios, c.transporte, c.outros][k] : null; inp(cell, k ? FMT.rs : undefined) })
      F(ws, `G${r}`, `IF(A${r}="",0,SUM(B${r}:F${r}))`, FMT.rs)
      const ativo = ws.getCell(`H${r}`); ativo.value = c ? (c.ativo ? 'Sim' : 'Não') : null; inp(ativo); ativo.dataValidation = { type: 'list', allowBlank: true, formulae: ['"Sim,Não"'] }
      F(ws, `I${r}`, `IF(A${r}="",0,G${r}/${pr('diasMes')})`, FMT.rs); F(ws, `J${r}`, `IF(A${r}="",0,I${r}/${pr('horas')})`, FMT.rs)
    }
    const t = C1 + 1; ws.getCell(`A${t}`).value = 'TOTAL (apenas ativos)'; ws.getCell(`A${t}`).font = { bold: true }
    F(ws, `G${t}`, `SUMIFS(G${C0}:G${C1},H${C0}:H${C1},"Sim")`, FMT.rs).font = { bold: true }
    // rateio por produto (real)
    const b = t + 3; ws.getCell(`A${b - 1}`).value = 'Rateio real da mão de obra por produto (a partir de Produção Diária)'; ws.getCell(`A${b - 1}`).font = { bold: true, size: 12 }
    head(ws, b, ['Produto', 'Kg líquidos', 'MO rateada (R$)', 'MO / kg', '% do total'])
    for (let i = 0; i < PN; i++) {
      const r = b + 1 + i, pr_ = P0 + i
      F(ws, `A${r}`, `IF(${CAD}B${pr_}="","",${CAD}B${pr_})`); F(ws, `B${r}`, `IF(A${r}="",0,SUMIFS(${prd('G')},${prd('D')},A${r}))`, FMT.kg)
      F(ws, `C${r}`, `IF(A${r}="",0,SUMIFS(${prd('U')},${prd('D')},A${r}))`, FMT.rs); F(ws, `D${r}`, `IF(B${r}>0,C${r}/B${r},0)`, FMT.rs)
      F(ws, `E${r}`, `IF(C$${b + PN + 1}>0,C${r}/C$${b + PN + 1}*100,0)`, FMT.pct)
    }
    const tt = b + PN + 1; ws.getCell(`A${tt}`).value = 'TOTAL rateado'; ws.getCell(`A${tt}`).font = { bold: true }
    F(ws, `B${tt}`, `SUM(B${b + 1}:B${tt - 1})`, FMT.kg); F(ws, `C${tt}`, `SUM(C${b + 1}:C${tt - 1})`, FMT.rs)
    ws.getCell(`A${tt + 1}`).value = 'Custo dos dias trabalhados (colaborador × data, sem duplicar)'; F(ws, `C${tt + 1}`, `SUM(${prd('AB')})`, FMT.rs)
    ws.getCell(`A${tt + 2}`).value = 'Conferência (rateado − custo dos dias) — deve ser 0,00'; F(ws, `C${tt + 2}`, `ROUND(C${tt}-C${tt + 1},2)`, FMT.rs)
    ws.getCell(`D${tt + 2}`).value = { formula: `IF(C${tt + 2}=0,"✔ rateio fecha","⚠ rateio incompleto")` }
    ws.views = [{ state: 'frozen', ySplit: 4, showGridLines: false }]
  }

  // ═══════════════ MP e Cotações ═══════════════
  {
    const ws = W['MP e Cotações']; title(ws, 'Matéria-prima, cotações e histórico de preços', 'Uma matéria-prima pode alimentar vários produtos sem duplicar o custo. Cotações comparam pelo custo AJUSTADO ao rendimento.', 11); widths(ws, [38, 16, 16, 26, 18, 14, 14, 26, 4, 14, 38]); legenda(ws, 3)
    head(ws, 4, ['Matéria-prima', 'Preço / kg bruto', 'Atualizado em', 'Fornecedor da compra'])
    for (let i = 0; i < MN; i++) {
      const r = M0 + i, m = s.materias[i]
      const a = ws.getCell(`A${r}`); a.value = m ? m.nome : null; inp(a); const b = ws.getCell(`B${r}`); b.value = m ? m.preco : null; inp(b, FMT.rs); const c = ws.getCell(`C${r}`); c.value = m ? m.atualizadoEm : null; inp(c)
      const fo = ws.getCell(`D${r}`); fo.value = m ? (m.fornecedor || '') : null; inp(fo)
    }
    ws.getCell(`A${K0 - 3}`).value = 'Cotações por fornecedor'; ws.getCell(`A${K0 - 3}`).font = { bold: true, size: 12 }
    head(ws, K0 - 1, ['Matéria-prima', 'Fornecedor', 'Preço / kg', 'Rendimento %', 'Custo ajustado / kg final', 'Prazo', 'Data da cotação', 'Melhor custo ajustado?'])
    for (let i = 0; i < KN; i++) {
      const r = K0 + i, k = s.cotacoes[i]
      ;(['A', 'B', 'C', 'D', 'F', 'G'] as const).forEach((col, j) => { const cell = ws.getCell(`${col}${r}`); cell.value = k ? [mpDe(s, k.mpId)?.nome || '', k.fornecedor, k.preco, k.rendimento, k.prazo, k.data][j] : null; inp(cell, j === 2 ? FMT.rs : j === 3 ? FMT.pct : undefined) })
      F(ws, `E${r}`, `IF(OR(A${r}="",D${r}<=0),0,C${r}/(D${r}/100))`, FMT.rs)
      F(ws, `H${r}`, `IF(A${r}="","",IF(E${r}=MINIFS($E$${K0}:$E$${K1},$A$${K0}:$A$${K1},A${r}),"✔ menor custo ajustado",""))`)
    }
    ws.getCell('J3').value = 'Histórico de preços'; ws.getCell('J3').font = { bold: true }
    head(ws, 4, ['Data', 'Matéria-prima', 'Preço / kg'], 10)
    s.historico.slice(0, 200).forEach((h, i) => { const r = 5 + i; ws.getCell(`J${r}`).value = h.data; ws.getCell(`K${r}`).value = mpDe(s, h.mpId)?.nome || ''; const c = ws.getCell(`L${r}`); c.value = h.preco; c.numFmt = FMT.rs })
    ws.getColumn(12).width = 14
    ws.views = [{ state: 'frozen', ySplit: 4, showGridLines: false }]
  }

  // ═══════════════ Embalagens e Insumos ═══════════════
  {
    const ws = W['Embalagens e Insumos']; title(ws, 'Embalagens, etiquetas e insumos', 'Custo unitário = preço da compra ÷ quantidade da compra. O custo por kg de cada produto é lançado em Cadastro de Proteínas.', 8); widths(ws, [12, 30, 20, 22, 16, 16, 16, 14]); legenda(ws, 3)
    head(ws, 4, ['Código', 'Nome', 'Tipo', 'Fornecedor', 'Preço da compra', 'Qtd. por compra', 'Custo unitário', 'Unidade de custo'])
    for (let i = 0; i < EN; i++) {
      const r = E0 + i, e = s.embalagens[i]
      ;(['A', 'B', 'C', 'D', 'E', 'F'] as const).forEach((col, j) => { const cell = ws.getCell(`${col}${r}`); cell.value = e ? [e.codigo, e.nome, e.tipo, e.fornecedor, e.custo, e.qtdPorCompra][j] : null; inp(cell, j === 4 ? FMT.rs : undefined) })
      F(ws, `G${r}`, `IF(OR(B${r}="",F${r}<=0),0,E${r}/F${r})`, '"R$" #,##0.0000'); const u = ws.getCell(`H${r}`); u.value = e ? e.unidade : null; inp(u)
    }
  }

  // ═══════════════ Cadastro de Proteínas ═══════════════
  {
    const ws = W['Cadastro de Proteínas']; title(ws, 'Cadastro de proteínas, cortes e gramaturas', 'Custos adicionais em R$ por kg FINAL. "Embalagem R$/kg" = soma das embalagens/etiquetas do produto. Demanda em kg por semana, por loja.', 23)
    widths(ws, [11, 28, 12, 16, 11, 30, 13, 14, 12, 11, 14, 12, 14, 12, 12, 12, 12, 12, 12, 9, 13, 26, 26]); legenda(ws, 3)
    head(ws, 4, ['Código', 'Produto', 'Categoria', 'Corte', 'Gramatura (g)', 'Matéria-prima', 'Preço MP / kg', 'Preço comprado beneficiado / kg', 'Rendimento padrão %', 'Perda padrão %', 'Embalagem R$/kg', 'Energia R$/kg', 'Higienização R$/kg', 'Insumos R$/kg', 'Outros R$/kg', ...LOJAS_BENEF.map(l => `Demanda ${l} (kg/sem)`), 'Un. por embalagem', 'Ativo?', 'Cotado em', 'Fornecedor do beneficiado pronto', 'Fornecedor da matéria-prima'])
    for (let i = 0; i < PN; i++) {
      const r = P0 + i, p = s.proteinas[i]
      const v = (col: string, val: any, fmt?: string) => { const c = ws.getCell(`${col}${r}`); c.value = p ? val : null; inp(c, fmt) }
      v('A', p?.codigo); v('B', p?.nome); v('C', p?.categoria); v('D', p?.corte); v('E', p?.gramatura, FMT.int); v('F', p ? mpDe(s, p.mpId)?.nome || '' : null); ws.getCell('F'+r).dataValidation = { type: 'list', allowBlank: true, formulae: [rng(MPS, 'A', M0, M1)] }
      F(ws, `G${r}`, `IFERROR(INDEX(${rng(MPS, 'B', M0, M1)},MATCH(F${r},${rng(MPS, 'A', M0, M1)},0)),0)`, FMT.rs)
      v('H', p?.precoComprado, FMT.rs); v('I', p?.rendimento, FMT.pct); F(ws, `J${r}`, `IF(B${r}="","",100-I${r})`, FMT.pct)
      v('K', p ? +embalagemPorKg(s, p).toFixed(4) : null, FMT.rs); v('L', p?.energia, FMT.rs); v('M', p?.higienizacao, FMT.rs); v('N', p?.insumos, FMT.rs); v('O', p?.outros, FMT.rs)
      LOJAS_BENEF.forEach((lj, k) => v(L(16 + k), p ? n0(p.demanda?.[lj]) : null, FMT.kg))
      v('S', p?.qtdPorEmbalagem, FMT.int); v('T', p ? (p.ativo ? 'Sim' : 'Não') : null); ws.getCell(`T${r}`).dataValidation = { type: 'list', allowBlank: true, formulae: ['"Sim,Não"'] }; v('U', p?.cotadoEm); v('V', p?.fornecedorPronto || '')
      F(ws, `W${r}`, `IFERROR(INDEX(${rng(MPS, 'D', M0, M1)},MATCH(F${r},${rng(MPS, 'A', M0, M1)},0))&"","")`)
    }
    ws.views = [{ state: 'frozen', xSplit: 2, ySplit: 4, showGridLines: false }]
  }

  // ═══════════════ Produção Diária ═══════════════
  const rat = ratearMO(s)
  {
    const ws = W['Produção Diária']; title(ws, 'Produção diária — lançamentos por colaborador, lote e produto', 'Várias linhas no mesmo dia dividem UM custo de mão de obra por colaborador/data (peso = minutos; sem minutos → kg líquidos).', 31)
    widths(ws, [11, 28, 11, 28, 14, 10, 10, 9, 11, 11, 26, 10, 10, 9, 7, 7, 11, 12, 10, 12, 12, 12, 12, 12, 12, 12, 11, 12, 14, 14, 12, 14]); legenda(ws, 3)
    head(ws, 4, ['Data', 'Colaborador', 'Lote', 'Produto', 'Loja destino', 'Kg bruto', 'Kg líquido', 'Minutos', 'Embalagens R$ (opc.)', 'Insumos R$', 'Observações',
      'Rendimento %', 'Perda kg', 'Perda %', 'Idx prod.', 'Idx colab.', 'Preço MP/kg', 'Custo do dia (colab.)', 'Peso de rateio', 'Soma pesos (dia)', 'MO rateada', 'Matéria-prima R$', 'Embalagem R$', 'Extras R$', 'CUSTO TOTAL', 'Custo / kg', 'Perda R$', 'Custo dia único', 'Equiv. comprado R$', 'Economia R$', 'Custo de cada bife'])
    // colunas reais: A..K entrada | L Rend | M Perda kg | N Perda % | O idxP | P idxC | Q Preço MP | R Custo dia | S Peso | T Soma | U MO | V MP | W Emb | X Extras | Y Total | Z Custo/kg | AA Perda R$ | AB Custo dia único
    const linhas: any[] = []
    s.jornadas.slice().sort((a, b) => a.data.localeCompare(b.data)).forEach(j => j.linhas.forEach(l => linhas.push({ j, l })))
    for (let i = 0; i < RN; i++) {
      const r = R0 + i, it = linhas[i]
      const v = (col: string, val: any, fmt?: string) => { const c = ws.getCell(`${col}${r}`); c.value = it ? val : null; inp(c, fmt) }
      v('A', it ? new Date(it.j.data + 'T12:00:00') : null, 'dd/mm/yyyy'); v('B', it ? colabDe(s, it.j.colabId)?.nome || '' : null); v('C', it?.l.lote); v('D', it ? protDe(s, it.l.proteinaId)?.nome || '' : null); v('E', it?.l.loja); ws.getCell('B'+r).dataValidation = { type: 'list', allowBlank: true, formulae: [rng(COL, 'A', C0, C1)] }; ws.getCell('D'+r).dataValidation = { type: 'list', allowBlank: true, formulae: [cad('B')] }; ws.getCell('E'+r).dataValidation = { type: 'list', allowBlank: true, formulae: ['"' + [...LOJAS_BENEF, 'Compartilhado'].join(',') + '"'] }
      v('F', it?.l.kgBruto, FMT.n); v('G', it?.l.kgLiquido, FMT.n); v('H', it?.l.minutos, FMT.int); v('I', it && n0(it.l.embalagensRs) > 0 ? it.l.embalagensRs : null, FMT.rs); v('J', it && n0(it.l.insumosRs) > 0 ? it.l.insumosRs : null, FMT.rs); v('K', it?.l.obs)
      F(ws, `L${r}`, `IF(OR(A${r}="",N(F${r})<=0),"",G${r}/F${r}*100)`, FMT.pct); F(ws, `M${r}`, `IF(A${r}="",0,MAX(0,N(F${r})-N(G${r})))`, FMT.n); F(ws, `N${r}`, `IF(OR(A${r}="",N(F${r})<=0),"",M${r}/F${r}*100)`, FMT.pct)
      F(ws, `O${r}`, `IF(A${r}="",0,IFERROR(MATCH(D${r},${cad('B')},0),0))`); F(ws, `P${r}`, `IF(A${r}="",0,IFERROR(MATCH(B${r},${rng(COL, 'A', C0, C1)},0),0))`)
      const snap = it && n0(it.l.precoMP) > 0
      if (snap) { const c = ws.getCell(`Q${r}`); c.value = it.l.precoMP; inp(c, FMT.rs) } else F(ws, `Q${r}`, `IF(O${r}>0,INDEX(${cad('G')},O${r}),0)`, FMT.rs)
      F(ws, `R${r}`, `IF(P${r}>0,INDEX(${rng(COL, 'I', C0, C1)},P${r}),0)`, FMT.rs)
      if (it && it.j.metodo !== 'tempo') { const c = ws.getCell(`S${r}`); const rr = rat.get(it.l.id); c.value = rr ? +rr.pct.toFixed(6) : 0; inp(c, '0.0000') }
      else F(ws, `S${r}`, `IF(A${r}="","",IF(SUMIFS(${prd('H')},${prd('A')},A${r},${prd('B')},B${r})>0,N(H${r}),N(G${r})))`, FMT.n)
      F(ws, `T${r}`, `IF(A${r}="",0,SUMIFS(${prd('S')},${prd('A')},A${r},${prd('B')},B${r}))`, '0.0000')
      F(ws, `U${r}`, `IF(OR(A${r}="",T${r}<=0),0,R${r}*S${r}/T${r})`, FMT.rs); F(ws, `V${r}`, `IF(A${r}="",0,N(F${r})*Q${r})`, FMT.rs)
      F(ws, `W${r}`, `IF(A${r}="",0,IF(N(I${r})>0,I${r},N(G${r})*IF(O${r}>0,INDEX(${cad('K')},O${r}),0)))`, FMT.rs)
      F(ws, `X${r}`, `IF(A${r}="",0,N(G${r})*IF(O${r}>0,INDEX(${cad('L')},O${r})+INDEX(${cad('M')},O${r})+INDEX(${cad('N')},O${r})+INDEX(${cad('O')},O${r}),0)+N(J${r}))`, FMT.rs)
      F(ws, `Y${r}`, `U${r}+V${r}+W${r}+X${r}`, FMT.rs); F(ws, `Z${r}`, `IF(OR(A${r}="",N(G${r})<=0),"",Y${r}/G${r})`, FMT.rs); F(ws, `AA${r}`, `M${r}*Q${r}`, FMT.rs)
      F(ws, `AB${r}`, `IF(A${r}="",0,R${r}/COUNTIFS(${prd('A')},A${r},${prd('B')},B${r}))`, FMT.rs)
      F(ws, `AC${r}`, `IF(OR(A${r}="",O${r}=0),0,N(G${r})*N(INDEX(${cad('H')},O${r})))`, FMT.rs); F(ws, `AD${r}`, `IF(AC${r}>0,AC${r}-Y${r},0)`, FMT.rs)
      F(ws, `AE${r}`, `IF(OR(A${r}="",O${r}=0,N(G${r})<=0),0,IF(N(INDEX(${cad('E')},O${r}))>0,Y${r}/G${r}*INDEX(${cad('E')},O${r})/1000,0))`, FMT.rs)
    }
    ws.views = [{ state: 'frozen', xSplit: 4, ySplit: 4, showGridLines: false }]
  }

  // ═══════════════ Custo por Proteína ═══════════════
  {
    const ws = W['Custo por Proteína']; title(ws, 'Custo real por proteína — por kg, unidade e lote', 'REAL quando há produção lançada; senão ESTIMADO com rendimento padrão. Decisão nunca assume que beneficiar é mais barato.', 26)
    widths(ws, [28, 12, 11, 11, 11, 12, 11, 12, 11, 13, 11, 12, 11, 10, 20, 11, 14, 14, 14, 11, 8, 12, 14, 13, 14, 13]); legenda(ws, 3)
    head(ws, 4, ['Produto', 'MP ajustada ao rendimento (R$/kg)', 'Mão de obra (R$/kg)', 'Embalagem (R$/kg)', 'Energia + higien. + insumos + outros', 'Custo estimado / kg', 'Kg líquidos reais', 'Custo real / kg', 'Origem', 'CUSTO INTERNO / kg', 'Custo / unidade', 'Comprado / kg', 'Economia / kg', '% redução', 'Decisão', 'Volume / mês (kg)', 'Total comprando / mês', 'Total beneficiando / mês', 'Economia / mês', 'Perda máx. p/ compensar %', 'Cotado? (1/0)', 'Economia bruta/kg (s/ MO)', 'Economia bruta / mês', 'Mão de obra / kg usada', 'Preço do bife comprado', 'Economia por bife'])
    for (let i = 0; i < PN; i++) {
      const r = P0 + i, c = (col: string) => `${CAD}${col}${r}`
      F(ws, `A${r}`, `IF(${c('B')}="","",${c('B')})`)
      F(ws, `U${r}`, `IF(AND(${c('B')}<>"",${c('T')}="Sim",N(${c('H')})>0,${c('G')}>0,N(${c('I')})>0),1,0)`, '0')
      F(ws, `B${r}`, `IF(AND(${c('B')}<>"",N(${c('I')})>0),${c('G')}/(${c('I')}/100),0)`, FMT.rs)
      F(ws, `C${r}`, `IF(${c('B')}="",0,${pr('moKg')})`, FMT.rs); F(ws, `D${r}`, `IF(${c('B')}="",0,N(${c('K')}))`, FMT.rs)
      F(ws, `E${r}`, `IF(${c('B')}="",0,N(${c('L')})+N(${c('M')})+N(${c('N')})+N(${c('O')}))`, FMT.rs); F(ws, `F${r}`, `B${r}+C${r}+D${r}+E${r}`, FMT.rs)
      F(ws, `G${r}`, `IF(${c('B')}="",0,SUMIFS(${prd('G')},${prd('D')},${c('B')}))`, FMT.kg); F(ws, `H${r}`, `IF(G${r}>0,SUMIFS(${prd('Y')},${prd('D')},${c('B')})/G${r},0)`, FMT.rs)
      F(ws, `I${r}`, `IF(${c('B')}="","",IF(G${r}>0,"REAL","ESTIMADO"))`); F(ws, `J${r}`, `IF(G${r}>0,H${r},F${r})`, FMT.rs)
      F(ws, `K${r}`, `IF(AND(${c('B')}<>"",N(${c('E')})>0),J${r}*${c('E')}/1000,0)`, FMT.rs); F(ws, `L${r}`, `IF(${c('B')}="",0,N(${c('H')}))`, FMT.rs)
      F(ws, `M${r}`, `IF(U${r}=1,L${r}-J${r},0)`, FMT.rs); F(ws, `N${r}`, `IF(U${r}=1,M${r}/L${r}*100,0)`, FMT.pct)
      F(ws, `O${r}`, `IF(${c('B')}="","",IF(U${r}<>1,"SEM COTAÇÃO",IF(N${r}>=${pr('margem')},"VANTAGEM INTERNA",IF(N${r}>0,"MARGEM ESTREITA","COMPRAR PRONTO"))))`)
      F(ws, `P${r}`, `IF(${c('B')}="",0,(N(${c('P')})+N(${c('Q')})+N(${c('R')}))*${pr('semanas')})`, FMT.kg)
      F(ws, `Q${r}`, `IF(U${r}=1,L${r}*P${r},0)`, FMT.rs); F(ws, `R${r}`, `IF(U${r}=1,J${r}*P${r},0)`, FMT.rs); F(ws, `S${r}`, `Q${r}-R${r}`, FMT.rs)
      F(ws, `T${r}`, `IF(U${r}=1,IF(L${r}-(X${r}+D${r}+E${r})>0,(1-${c('G')}/(L${r}-(X${r}+D${r}+E${r})))*100,0),0)`, FMT.pct)
      F(ws, `Y${r}`, `IF(AND(${c('B')}<>"",N(${c('E')})>0),L${r}*${c('E')}/1000,0)`, FMT.rs); F(ws, `Z${r}`, `IF(AND(U${r}=1,Y${r}>0),Y${r}-K${r},0)`, FMT.rs)
      F(ws, `X${r}`, `IF(${c('B')}="",0,IF(G${r}>0,SUMIFS(${prd('U')},${prd('D')},${c('B')})/G${r},C${r}))`, FMT.rs)
      F(ws, `V${r}`, `IF(U${r}=1,L${r}-(J${r}-X${r}),0)`, FMT.rs); F(ws, `W${r}`, `V${r}*P${r}*U${r}`, FMT.rs)
    }
    const t = P1 + 1; ws.getCell(`A${t}`).value = 'TOTAL / MÉDIA'; ws.getCell(`A${t}`).font = { bold: true }
    ;['P', 'Q', 'R', 'S', 'W'].forEach(col => { F(ws, `${col}${t}`, `SUM(${col}${P0}:${col}${P1})`, col === 'P' ? FMT.kg : FMT.rs).font = { bold: true } })
    ws.addConditionalFormatting({ ref: `O${P0}:O${P1}`, rules: [
      { type: 'expression', formulae: [`$O${P0}="VANTAGEM INTERNA"`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFDCFCE7' } }, font: { bold: true, color: { argb: 'FF166534' } } } },
      { type: 'expression', formulae: [`$O${P0}="MARGEM ESTREITA"`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEF3C7' } }, font: { bold: true, color: { argb: 'FF92400E' } } } },
      { type: 'expression', formulae: [`$O${P0}="COMPRAR PRONTO"`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEE2E2' } }, font: { bold: true, color: { argb: 'FF991B1B' } } } },
      { type: 'expression', formulae: [`$O${P0}="SEM COTAÇÃO"`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFE5E7EB' } }, font: { color: { argb: 'FF4B5563' } } } },
    ] })
    ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 4, showGridLines: false }]
  }

  // ═══════════════ Perdas e Rendimentos ═══════════════
  {
    const ws = W['Perdas e Rendimentos']; title(ws, 'Perdas e rendimentos — real × padrão', 'Alerta quando a perda real supera o padrão acima da tolerância (Premissas).', 10); widths(ws, [28, 12, 12, 12, 11, 12, 12, 13, 14, 26])
    head(ws, 4, ['Produto', 'Kg bruto', 'Kg líquido', 'Perda (kg)', 'Perda real %', 'Rendimento real %', 'Perda padrão %', 'Desvio (p.p.)', 'Perda em R$', 'Alerta'])
    for (let i = 0; i < PN; i++) {
      const r = P0 + i, cr = P0 + i
      F(ws, `A${r}`, `IF(${CAD}B${cr}="","",${CAD}B${cr})`)
      F(ws, `B${r}`, `IF(A${r}="",0,SUMIFS(${prd('F')},${prd('D')},A${r}))`, FMT.kg); F(ws, `C${r}`, `IF(A${r}="",0,SUMIFS(${prd('G')},${prd('D')},A${r}))`, FMT.kg)
      F(ws, `D${r}`, `MAX(0,B${r}-C${r})`, FMT.kg); F(ws, `E${r}`, `IF(B${r}>0,D${r}/B${r}*100,0)`, FMT.pct); F(ws, `F${r}`, `IF(B${r}>0,C${r}/B${r}*100,0)`, FMT.pct)
      F(ws, `G${r}`, `IF(A${r}="",0,100-N(${CAD}I${cr}))`, FMT.pct); F(ws, `H${r}`, `IF(B${r}>0,E${r}-G${r},0)`, FMT.n)
      F(ws, `I${r}`, `IF(A${r}="",0,SUMIFS(${prd('AA')},${prd('D')},A${r}))`, FMT.rs); F(ws, `J${r}`, `IF(AND(B${r}>0,H${r}>${pr('tol')}),"⚠ perda acima do padrão",IF(B${r}>0,"✔ dentro do padrão",""))`)
    }
    const t = P1 + 1; ws.getCell(`A${t}`).value = 'TOTAL'; ws.getCell(`A${t}`).font = { bold: true }
    ;['B', 'C', 'D', 'I'].forEach(col => F(ws, `${col}${t}`, `SUM(${col}${P0}:${col}${P1})`, col === 'I' ? FMT.rs : FMT.kg).font = { bold: true })
    F(ws, `E${t}`, `IF(B${t}>0,D${t}/B${t}*100,0)`, FMT.pct); F(ws, `F${t}`, `IF(B${t}>0,C${t}/B${t}*100,0)`, FMT.pct)
    ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 4, showGridLines: false }]
  }

  // ═══════════════ Comprar × Beneficiar ═══════════════
  {
    const ws = W['Comprar × Beneficiar']; title(ws, 'Comprar beneficiado × beneficiar internamente', 'Positivo = economia ao beneficiar; negativo = comprar pronto. Projeção usa o volume mensal da demanda cadastrada.', 12); widths(ws, [28, 14, 14, 13, 11, 20, 13, 17, 17, 16, 16, 14]); 
    head(ws, 4, ['Produto', 'Comprado / kg', 'Interno / kg', 'Economia / kg', '% redução', 'Decisão', 'Volume / mês (kg)', 'Total comprando / mês', 'Total beneficiando / mês', 'Economia / mês', 'Economia / ano', 'Origem do custo'])
    for (let i = 0; i < PN; i++) {
      const r = P0 + i; const cu = (col: string) => `${CUS}${col}${r}`
      F(ws, `A${r}`, `${cu('A')}`); F(ws, `B${r}`, `IF(${cu('U')}=1,${cu('L')},0)`, FMT.rs); F(ws, `C${r}`, `IF(${cu('U')}=1,${cu('J')},0)`, FMT.rs); F(ws, `D${r}`, cu('M'), FMT.rs); F(ws, `E${r}`, cu('N'), FMT.pct)
      F(ws, `F${r}`, cu('O')); F(ws, `G${r}`, `IF(${cu('U')}=1,${cu('P')},0)`, FMT.kg); F(ws, `H${r}`, cu('Q'), FMT.rs); F(ws, `I${r}`, cu('R'), FMT.rs); F(ws, `J${r}`, cu('S'), FMT.rs); F(ws, `K${r}`, `J${r}*12`, FMT.rs); F(ws, `L${r}`, cu('I'))
    }
    const t = P1 + 1; ws.getCell(`A${t}`).value = 'TOTAL'; ws.getCell(`A${t}`).font = { bold: true }
    ;['G', 'H', 'I', 'J', 'K'].forEach(col => F(ws, `${col}${t}`, `SUM(${col}${P0}:${col}${P1})`, col === 'G' ? FMT.kg : FMT.rs).font = { bold: true })
    F(ws, `E${t}`, `IF(H${t}>0,J${t}/H${t}*100,0)`, FMT.pct).font = { bold: true }
    ws.addConditionalFormatting({ ref: `F${P0}:F${P1}`, rules: [
      { type: 'expression', formulae: [`$F${P0}="VANTAGEM INTERNA"`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFDCFCE7' } }, font: { bold: true, color: { argb: 'FF166534' } } } },
      { type: 'expression', formulae: [`$F${P0}="MARGEM ESTREITA"`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEF3C7' } }, font: { bold: true, color: { argb: 'FF92400E' } } } },
      { type: 'expression', formulae: [`$F${P0}="COMPRAR PRONTO"`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEE2E2' } }, font: { bold: true, color: { argb: 'FF991B1B' } } } },
    ] })
    ws.views = [{ state: 'frozen', xSplit: 1, ySplit: 4, showGridLines: false }]
  }

  // ═══════════════ Rateio por Loja ═══════════════
  {
    const ws = W['Rateio por Loja']; title(ws, 'Rateio por loja / centro de custo', 'Volume pela demanda cadastrada; custo e compra pelo custo/kg de cada produto. Produzido/MO real vêm dos lançamentos.', 12); widths(ws, [24, 14, 14, 16, 16, 15, 11, 13, 14, 16, 14, 12])
    head(ws, 4, ['Loja', 'Volume / mês (kg)', 'Kg cotados', 'Custo beneficiando', 'Custo comprando', 'Economia', '% redução', 'Custo médio / kg', 'Kg produzidos (real)', 'MO rateada (real)', '% do volume'])
    LOJAS_BENEF.forEach((lj, k) => {
      const r = 5 + k, dcol = L(16 + k) // P,Q,R do cadastro
      ws.getCell(`A${r}`).value = lj; ws.getCell(`A${r}`).font = { bold: true }
      F(ws, `B${r}`, `SUM(${cad(dcol)})*${pr('semanas')}`, FMT.kg); F(ws, `C${r}`, `SUMPRODUCT(${cad(dcol)},${cus('U')})*${pr('semanas')}`, FMT.kg)
      F(ws, `D${r}`, `SUMPRODUCT(${cad(dcol)},${cus('J')},${cus('U')})*${pr('semanas')}`, FMT.rs); F(ws, `E${r}`, `SUMPRODUCT(${cad(dcol)},${cus('L')},${cus('U')})*${pr('semanas')}`, FMT.rs)
      F(ws, `F${r}`, `E${r}-D${r}`, FMT.rs); F(ws, `G${r}`, `IF(E${r}>0,F${r}/E${r}*100,0)`, FMT.pct); F(ws, `H${r}`, `IF(C${r}>0,D${r}/C${r},0)`, FMT.rs)
      F(ws, `I${r}`, `SUMIFS(${prd('G')},${prd('E')},A${r})`, FMT.kg); F(ws, `J${r}`, `SUMIFS(${prd('U')},${prd('E')},A${r})`, FMT.rs); F(ws, `K${r}`, `IF(B$8>0,B${r}/B$8*100,0)`, FMT.pct)
    })
    ws.getCell('A8').value = 'TOTAL'; ws.getCell('A8').font = { bold: true }
    ;['B', 'C', 'D', 'E', 'F', 'I', 'J'].forEach(col => F(ws, `${col}8`, `SUM(${col}5:${col}7)`, col === 'B' || col === 'C' || col === 'I' ? FMT.kg : FMT.rs).font = { bold: true })
    F(ws, 'G8', 'IF(E8>0,F8/E8*100,0)', FMT.pct)
    ws.addConditionalFormatting({ ref: 'B5:B7', rules: [{ type: 'dataBar', cfvo: [{ type: 'min' }, { type: 'max' }], color: { argb: 'FFE9A93A' }, minLength: 0, maxLength: 100, gradient: true, border: false }] })
    ws.getCell('A11').value = 'Economia mensal por loja × produto (kg/mês da loja × economia/kg)'; ws.getCell('A11').font = { bold: true, size: 12 }
    head(ws, 12, ['Produto', ...LOJAS_BENEF, 'Total'])
    for (let i = 0; i < PN; i++) {
      const r = 13 + i, cr = P0 + i
      F(ws, `A${r}`, `${CUS}A${cr}`)
      LOJAS_BENEF.forEach((_, k) => F(ws, `${L(2 + k)}${r}`, `IF(${CUS}U${cr}=1,N(${CAD}${L(16 + k)}${cr})*${pr('semanas')}*${CUS}M${cr},0)`, FMT.rs))
      F(ws, `E${r}`, `SUM(B${r}:D${r})`, FMT.rs)
    }
  }

  // ═══════════════ Produtividade ═══════════════
  {
    const ws = W['Produtividade']; title(ws, 'Produtividade e capacidade — real × meta', 'Semáforo: 🟢 meta atingida · 🟡 até 15% abaixo · 🔴 abaixo disso. Datas em amarelo podem ser acrescentadas.', 9); widths(ws, [14, 14, 12, 12, 14, 14, 12, 12, 4]); legenda(ws, 3)
    head(ws, 4, ['Data', 'Colaboradores no dia', 'Kg líquidos', 'Minutos', 'Kg / hora', 'Meta do dia (kg)', '% da meta', 'Semáforo'])
    const dias = Array.from(new Set(s.jornadas.map(j => j.data))).sort()
    for (let i = 0; i < 60; i++) {
      const r = 5 + i, d = dias[i]
      const a = ws.getCell(`A${r}`); a.value = d ? new Date(d + 'T12:00:00') : null; inp(a, 'dd/mm/yyyy')
      const nc = d ? new Set(s.jornadas.filter(j => j.data === d).map(j => j.colabId)).size : null; const b = ws.getCell(`B${r}`); b.value = nc; inp(b, FMT.int)
      F(ws, `C${r}`, `IF(A${r}="",0,SUMIFS(${prd('G')},${prd('A')},A${r}))`, FMT.kg); F(ws, `D${r}`, `IF(A${r}="",0,SUMIFS(${prd('H')},${prd('A')},A${r}))`, FMT.int)
      F(ws, `E${r}`, `IF(D${r}>0,C${r}/(D${r}/60),0)`, FMT.n); F(ws, `F${r}`, `IF(A${r}="",0,${pr('meta')}*N(B${r}))`, FMT.kg); F(ws, `G${r}`, `IF(F${r}>0,C${r}/F${r}*100,0)`, FMT.pct)
      F(ws, `H${r}`, `IF(A${r}="","",IF(C${r}>=F${r},"🟢 meta",IF(C${r}>=F${r}*0.85,"🟡 tolerância","🔴 abaixo")))`)
    }
    ws.getCell('A67').value = 'Capacidade × demanda'; ws.getCell('A67').font = { bold: true, size: 12 }
    const cp: [string, string, string][] = [
      ['Capacidade (kg/dia)', pr('capDia'), FMT.kg], ['Capacidade (kg/semana)', `${pr('capDia')}*${pr('diasSem')}`, FMT.kg], ['Capacidade (kg/mês)', pr('capMes'), FMT.kg],
      ['Demanda cotada (kg/mês)', pr('demCot'), FMT.kg], ['Déficit (kg/mês)', `MAX(0,${pr('demCot')}-${pr('capMes')})`, FMT.kg], ['Capacidade ociosa (kg/mês)', `MAX(0,${pr('capMes')}-${pr('demCot')})`, FMT.kg],
      ['Colaboradores necessários', `ROUNDUP(${pr('demCot')}/(${pr('meta')}*${pr('diasMes')}),0)`, FMT.int], ['Horas extras necessárias / mês (aprox.)', `IF(${pr('meta')}>0,MAX(0,${pr('demCot')}-${pr('capMes')})/(${pr('meta')}/${pr('horas')}),0)`, FMT.n],
      ['Média real (kg líquidos / dia trabalhado)', `IF(COUNT(A5:A64)>0,SUM(C5:C64)/COUNT(A5:A64),0)`, FMT.kg],
    ]
    cp.forEach(([t, f, fm], i) => { ws.getCell(`A${68 + i}`).value = t; ws.mergeCells(`A${68 + i}:B${68 + i}`); F(ws, `C${68 + i}`, f, fm) })
    ws.addConditionalFormatting({ ref: 'G5:G64', rules: [{ type: 'dataBar', cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 120 }], color: { argb: 'FF6DC06A' }, minLength: 0, maxLength: 100, gradient: true, border: false }] })
    ws.views = [{ state: 'frozen', ySplit: 4, showGridLines: false }]
  }


  // ═══════════════ Análise Diária ═══════════════
  {
    const ws = W['Análise Diária']; title(ws, 'Análise diária — produtividade, custo e economia por dia', 'Qualquer período: acrescente datas na coluna A (amarela). Detalhe do custo de cada bife por lançamento em Produção Diária (coluna AE).', 15)
    widths(ws, [13, 11, 11, 10, 10, 10, 9, 11, 10, 14, 13, 14, 11, 14, 14]); legenda(ws, 3)
    head(ws, 4, ['Data', 'Kg bruto', 'Kg líquido', 'Perda %', 'Minutos', 'Kg / hora', 'Colab.', 'Meta do dia (kg)', '% da meta', 'Semáforo', 'Mão de obra', 'Custo total', 'Custo / kg', 'Equiv. comprado', 'Economia'])
    const dts = Array.from(new Set(s.jornadas.map(j => j.data))).sort()
    const ND = Math.max(120, dts.length + 40)
    for (let i = 0; i < ND; i++) {
      const r = 5 + i, d = dts[i]
      const a = ws.getCell('A' + r); a.value = d ? new Date(d + 'T12:00:00') : null; inp(a, 'dd/mm/yyyy')
      const nc = d ? new Set(s.jornadas.filter(j => j.data === d).map(j => j.colabId)).size : null; const g = ws.getCell('G' + r); g.value = nc; inp(g, FMT.int)
      const S = (col: string) => 'SUMIFS(' + prd(col) + ',' + prd('A') + ',A' + r + ')'
      F(ws, 'B' + r, 'IF(A' + r + '="",0,' + S('F') + ')', FMT.kg); F(ws, 'C' + r, 'IF(A' + r + '="",0,' + S('G') + ')', FMT.kg)
      F(ws, 'D' + r, 'IF(B' + r + '>0,MAX(0,B' + r + '-C' + r + ')/B' + r + '*100,0)', FMT.pct); F(ws, 'E' + r, 'IF(A' + r + '="",0,' + S('H') + ')', FMT.int)
      F(ws, 'F' + r, 'IF(E' + r + '>0,C' + r + '/(E' + r + '/60),0)', FMT.n); F(ws, 'H' + r, 'IF(A' + r + '="",0,' + pr('meta') + '*MAX(1,N(G' + r + ')))', FMT.kg)
      F(ws, 'I' + r, 'IF(H' + r + '>0,C' + r + '/H' + r + '*100,0)', FMT.pct)
      F(ws, 'J' + r, 'IF(A' + r + '="","",IF(C' + r + '>=H' + r + ',"🟢 meta",IF(C' + r + '>=H' + r + '*0.85,"🟡 tolerância","🔴 abaixo")))')
      F(ws, 'K' + r, 'IF(A' + r + '="",0,' + S('U') + ')', FMT.rs); F(ws, 'L' + r, 'IF(A' + r + '="",0,' + S('Y') + ')', FMT.rs); F(ws, 'M' + r, 'IF(C' + r + '>0,L' + r + '/C' + r + ',0)', FMT.rs)
      F(ws, 'N' + r, 'IF(A' + r + '="",0,' + S('AC') + ')', FMT.rs); F(ws, 'O' + r, 'IF(N' + r + '>0,' + S('AD') + ',0)', FMT.rs)
    }
    const tr = 5 + ND
    ws.getCell('A' + tr).value = 'TOTAL / MÉDIA'; ws.getCell('A' + tr).font = { bold: true }
    ;['B', 'C', 'E', 'K', 'L', 'N', 'O'].forEach(col => F(ws, col + tr, 'SUM(' + col + '5:' + col + (tr - 1) + ')', col === 'B' || col === 'C' ? FMT.kg : col === 'E' ? FMT.int : FMT.rs).font = { bold: true })
    F(ws, 'M' + tr, 'IF(C' + tr + '>0,L' + tr + '/C' + tr + ',0)', FMT.rs); F(ws, 'D' + tr, 'IF(B' + tr + '>0,MAX(0,B' + tr + '-C' + tr + ')/B' + tr + '*100,0)', FMT.pct)
    ws.addConditionalFormatting({ ref: 'I5:I' + (tr - 1), rules: [{ type: 'dataBar', cfvo: [{ type: 'num', value: 0 }, { type: 'num', value: 120 }], color: { argb: 'FF6DC06A' }, minLength: 0, maxLength: 100, gradient: true, border: false }] })
    ws.views = [{ state: 'frozen', ySplit: 4, showGridLines: false }]
  }

  // ═══════════════ Simulador ═══════════════
  {
    const ws = W['Simulador']; title(ws, 'Simulador de cenários', 'Altere as células amarelas. Cada linha da tabela é um cenário de produtividade; tudo recalcula (valores SIMULADOS, não reais).', 16); widths(ws, [30, 13, 13, 14, 12, 14, 12, 12, 16, 16, 14, 11, 13, 13, 13, 14]); legenda(ws, 3)
    const ent: [string, any, string][] = [
      ['Δ preço da matéria-prima (%)', 0, FMT.n], ['Δ preço do beneficiado comprado (%)', 0, FMT.n], ['Δ rendimento (pontos percentuais)', 0, FMT.n], ['Δ embalagem/energia/insumos (%)', 0, FMT.n],
      ['Custo mensal por colaborador (R$)', null, FMT.rs], ['Número de colaboradores', null, FMT.int], ['Dias de produção / mês', null, FMT.int], ['Gramatura média (g) p/ custo por unidade', null, FMT.n],
    ]
    const nAtivos = Math.max(1, s.colaboradores.filter(c => c.ativo).length)
    const moMes = s.colaboradores.filter(c => c.ativo).reduce((a, c) => a + custoMensalColab(c), 0)
    const gramMed = (() => { const g = s.proteinas.filter(p => p.gramatura > 0).map(p => p.gramatura); return g.length ? g.reduce((a, b) => a + b, 0) / g.length : 0 })()
    ent.forEach(([t, v, fm], i) => {
      const r = 4 + i; ws.getCell(`A${r}`).value = t; const c = ws.getCell(`B${r}`)
      if (i === 4) c.value = Math.round(moMes / nAtivos * 100) / 100; else if (i === 5) c.value = nAtivos; else if (i === 6) c.value = s.params.diasMes; else if (i === 7) c.value = Math.round(gramMed * 10) / 10; else c.value = v
      inp(c, fm)
    })
    // helper por produto (linhas 40+)
    const H0 = 40
    ws.getCell(`A${H0 - 2}`).value = 'Base dos produtos cotados (auxiliar do simulador)'; ws.getCell(`A${H0 - 2}`).font = { bold: true }
    head(ws, H0 - 1, ['Produto', 'Volume cotado / mês', 'Comprado simulado / kg', 'Custo variável simulado / kg'])
    for (let i = 0; i < PN; i++) {
      const r = H0 + i, cr = P0 + i
      F(ws, `A${r}`, `${CUS}A${cr}`); F(ws, `B${r}`, `${CUS}P${cr}*${CUS}U${cr}`, FMT.kg); F(ws, `C${r}`, `IF(${CUS}U${cr}=1,N(${CAD}H${cr})*(1+$B$5/100),0)`, FMT.rs)
      F(ws, `D${r}`, `IF(${CUS}U${cr}=1,${CAD}G${cr}*(1+$B$4/100)/(MIN(100,MAX(1,${CAD}I${cr}+$B$6))/100)+(N(${CAD}K${cr})+N(${CAD}L${cr})+N(${CAD}M${cr})+N(${CAD}N${cr})+N(${CAD}O${cr}))*(1+$B$7/100),0)`, FMT.rs)
    }
    const H1 = H0 + PN - 1
    ws.getCell('D4').value = 'Demanda cotada (kg/mês)'; F(ws, 'E4', `SUM(B${H0}:B${H1})`, FMT.kg)
    ws.getCell('D5').value = 'Total comprando / mês'; F(ws, 'E5', `SUMPRODUCT(B${H0}:B${H1},C${H0}:C${H1})`, FMT.rs)
    ws.getCell('D6').value = 'Custo variável interno / mês'; F(ws, 'E6', `SUMPRODUCT(B${H0}:B${H1},D${H0}:D${H1})`, FMT.rs)
    ws.getCell('D7').value = 'Economia bruta / kg (sem MO)'; F(ws, 'E7', `IF(E4>0,(E5-E6)/E4,0)`, FMT.rs)
    const heads = ['Kg/dia por colaborador', 'Kg/dia total', 'Kg/semana', 'Kg/mês beneficiados', 'Custo MO / kg', 'Custo interno / kg', 'Custo interno / unidade', 'Total comprar', 'Total beneficiar', 'Economia', '% redução', 'Colab. necessários', 'Déficit (kg/mês)', 'Capacidade excedente', 'Ponto de equilíbrio (kg/mês)']
    head(ws, 14, heads)
    const cen: any[] = [25, 30, 35, 40, 45, 50, { f: `IF(COUNT(${q('Produtividade')}A5:A64)>0,SUM(${q('Produtividade')}C5:C64)/COUNT(${q('Produtividade')}A5:A64)/MAX(1,$B$9),${pr('meta')})`, n: 'Produtividade real registrada' }, { f: `IF($B$10>0,E4/$B$10/MAX(1,$B$9),0)`, n: 'Necessária p/ atender a demanda' }]
    cen.forEach((cv, i) => {
      const r = 15 + i, a = ws.getCell(`A${r}`)
      if (typeof cv === 'number') { a.value = cv; inp(a, FMT.n) } else { a.value = { formula: cv.f }; calc(a, FMT.n); ws.getCell(`Q${r}`).value = cv.n; ws.getCell(`Q${r}`).font = { italic: true, size: 9 } }
      F(ws, `B${r}`, `A${r}*MAX(1,$B$9)`, FMT.kg); F(ws, `C${r}`, `B${r}*${pr('diasSem')}`, FMT.kg); F(ws, `D${r}`, `MIN(B${r}*$B$10,$E$4)`, FMT.kg)
      F(ws, `E${r}`, `IF(D${r}>0,$B$8*MAX(1,$B$9)/D${r},0)`, FMT.rs)
      F(ws, `F${r}`, `IF(D${r}>0,($E$6*D${r}/$E$4+$B$8*MAX(1,$B$9))/D${r},0)`, FMT.rs); F(ws, `G${r}`, `F${r}*$B$11/1000`, FMT.rs)
      F(ws, `H${r}`, '$E$5', FMT.rs); F(ws, `I${r}`, `IF($E$4>0,$E$6*D${r}/$E$4+$B$8*MAX(1,$B$9)+$E$5*(1-D${r}/$E$4),0)`, FMT.rs)
      F(ws, `J${r}`, `H${r}-I${r}`, FMT.rs); F(ws, `K${r}`, `IF(H${r}>0,J${r}/H${r}*100,0)`, FMT.pct)
      F(ws, `L${r}`, `IF(A${r}>0,ROUNDUP($E$4/(A${r}*$B$10),0),0)`, FMT.int); F(ws, `M${r}`, `MAX(0,$E$4-B${r}*$B$10)`, FMT.kg); F(ws, `N${r}`, `MAX(0,B${r}*$B$10-$E$4)`, FMT.kg)
      F(ws, `O${r}`, `IF($E$7>0,$B$8*MAX(1,$B$9)/$E$7,0)`, FMT.kg)
    })
    ws.getColumn(17).width = 32
    ws.addConditionalFormatting({ ref: 'J15:J22', rules: [{ type: 'dataBar', cfvo: [{ type: 'min' }, { type: 'max' }], color: { argb: 'FF6DC06A' }, minLength: 0, maxLength: 100, gradient: true, border: false }] })
  }
  // referências do simulador (linhas fixas)
  const SIM = q('Simulador')

  // ═══════════════ Ponto de Equilíbrio ═══════════════
  {
    const ws = W['Ponto de Equilíbrio']; title(ws, 'Ponto de equilíbrio do beneficiamento', 'Quantos kg/mês são necessários para a economia bruta pagar o custo do(s) colaborador(es).', 8); widths(ws, [46, 18, 16, 16, 16, 16, 16, 4])
    const items: [string, string, string][] = [
      ['Custo mensal total da mão de obra', pr('moMes'), FMT.rs], ['Economia bruta por kg (antes da MO)', `IF(SUMPRODUCT(${cus('P')},${cus('U')})>0,SUM(${cus('W')})/SUMPRODUCT(${cus('P')},${cus('U')}),0)`, FMT.rs],
      ['Kg mensais necessários para pagar a MO', 'IF(B5>0,B4/B5,0)', FMT.kg], ['Kg diários necessários', `B6/${pr('diasMes')}`, FMT.n], ['Volume atual / mês (kg cotados)', pr('demCot'), FMT.kg],
      ['Volume acima (+) / abaixo (−) do ponto de equilíbrio', 'B8-B6', FMT.kg], ['Economia líquida / mês (bruta − MO) no volume atual', `SUM(${cus('W')})-B4`, FMT.rs], ['Economia líquida por kg', 'IF(B8>0,B10/B8,0)', FMT.rs],
    ]
    items.forEach(([t, f, fm], i) => { ws.getCell(`A${4 + i}`).value = t; F(ws, `B${4 + i}`, f, fm) })
    ws.getCell('A13').value = 'Cenários de equipe'; ws.getCell('A13').font = { bold: true, size: 12 }
    head(ws, 14, ['Colaboradores', 'Custo MO / mês', 'PE (kg/mês)', 'PE (kg/dia)', 'Capacidade (kg/mês)', 'Atende a demanda?', 'Economia líquida / mês'])
    for (let k = 1; k <= 4; k++) {
      const r = 14 + k
      const a = ws.getCell(`A${r}`); a.value = k; inp(a, FMT.int)
      F(ws, `B${r}`, `${SIM}$B$8*A${r}`, FMT.rs); F(ws, `C${r}`, `IF($B$5>0,B${r}/$B$5,0)`, FMT.kg); F(ws, `D${r}`, `C${r}/${pr('diasMes')}`, FMT.n)
      F(ws, `E${r}`, `A${r}*${pr('meta')}*${pr('diasMes')}`, FMT.kg); F(ws, `F${r}`, `IF(E${r}>=${pr('demCot')},"✔ sim","✖ déficit de "&TEXT(${pr('demCot')}-E${r},"0")&" kg")`)
      F(ws, `G${r}`, `$B$5*MIN(E${r},${pr('demCot')})-B${r}`, FMT.rs)
    }
  }

  // ═══════════════ Histórico e Auditoria ═══════════════
  {
    const ws = W['Histórico e Auditoria']; title(ws, 'Histórico e auditoria', 'Registro de alterações de premissas, preços e produção (exportado do painel).', 5); widths(ws, [20, 24, 28, 90, 4])
    head(ws, 4, ['Data / hora', 'Responsável', 'Ação', 'Detalhe'])
    s.audit.slice(0, 500).forEach((a, i) => { const r = 5 + i; ws.getCell(`A${r}`).value = new Date(a.ts); ws.getCell(`A${r}`).numFmt = 'dd/mm/yyyy hh:mm'; ws.getCell(`B${r}`).value = a.user; ws.getCell(`C${r}`).value = a.acao; ws.getCell(`D${r}`).value = a.detalhe })
    ws.views = [{ state: 'frozen', ySplit: 4, showGridLines: false }]
  }

  // ═══════════════ Dashboard Executivo ═══════════════
  {
    const ws = W['Dashboard Executivo']; title(ws, titulo, 'Dashboard Executivo · tudo calculado por fórmulas a partir das demais abas · ' + new Date().toLocaleDateString('pt-BR'), 12); widths(ws, [30, 16, 16, 16, 16, 16, 16, 16, 16, 16, 16, 4])
    const kpi = (col: number, lab: string, f: string, fm: string, sub: string) => {
      const c1 = L(col), c2 = L(col + 1)
      ws.mergeCells(`${c1}4:${c2}4`); ws.mergeCells(`${c1}5:${c2}5`); ws.mergeCells(`${c1}6:${c2}6`)
      const a = ws.getCell(`${c1}4`); a.value = lab.toUpperCase(); a.font = { size: 9, bold: true, color: { argb: 'FF6B5B5B' } }
      const b = ws.getCell(`${c1}5`); b.value = { formula: f }; b.numFmt = fm; b.font = { size: 18, bold: true, color: { argb: BORDO } }; b.alignment = { horizontal: 'left' }
      const c = ws.getCell(`${c1}6`); c.value = sub; c.font = { size: 9, italic: true, color: { argb: 'FF8B7B7B' } }
      for (const r of [4, 5, 6]) for (const cc of [c1, c2]) { ws.getCell(`${cc}${r}`).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: CLARO } } }
    }
    const tot = (col: string) => `${CUS}${col}${P1 + 1}`
    kpi(1, 'Volume beneficiado (real)', `SUM(${prd('G')})`, '#,##0.0" kg"', 'soma dos lançamentos de produção')
    kpi(3, 'Rendimento médio (real)', `IF(SUM(${prd('F')})>0,SUM(${prd('G')})/SUM(${prd('F')})*100,0)`, FMT.pct, 'líquido ÷ bruto')
    kpi(5, 'Custo interno médio (real)', `IF(SUM(${prd('G')})>0,SUM(${prd('Y')})/SUM(${prd('G')}),0)`, FMT.rs + '"/kg"', 'MP + MO + embalagem + extras')
    kpi(7, 'Economia projetada / mês', tot('S'), FMT.rs, 'demanda cotada × economia/kg')
    kpi(9, 'Economia projetada / ano', `${tot('S')}*12`, FMT.rs, '12 meses · cenário atual')
    kpi(11, 'Ponto de equilíbrio', `${q('Ponto de Equilíbrio')}B6`, '#,##0" kg/mês"', 'p/ pagar a mão de obra')
    head(ws, 9, ['Produto', 'Comprado / kg', 'Interno / kg', 'Economia / kg', '% redução', 'Decisão', 'Volume / mês', 'Economia / mês'])
    for (let i = 0; i < Math.min(PN, 25); i++) {
      const r = 10 + i, cr = P0 + i, cb = q('Comprar × Beneficiar')
      F(ws, `A${r}`, `${cb}A${cr}`); F(ws, `B${r}`, `${cb}B${cr}`, FMT.rs); F(ws, `C${r}`, `${cb}C${cr}`, FMT.rs); F(ws, `D${r}`, `${cb}D${cr}`, FMT.rs); F(ws, `E${r}`, `${cb}E${cr}`, FMT.pct)
      F(ws, `F${r}`, `${cb}F${cr}`); F(ws, `G${r}`, `${cb}G${cr}`, FMT.kg); F(ws, `H${r}`, `${cb}J${cr}`, FMT.rs)
    }
    ws.addConditionalFormatting({ ref: 'B10:C34', rules: [{ type: 'dataBar', cfvo: [{ type: 'num', value: 0 }, { type: 'max' }], color: { argb: 'FFE9A93A' }, minLength: 0, maxLength: 100, gradient: true, border: false }] })
    ws.addConditionalFormatting({ ref: 'H10:H34', rules: [{ type: 'dataBar', cfvo: [{ type: 'min' }, { type: 'max' }], color: { argb: 'FF6DC06A' }, minLength: 0, maxLength: 100, gradient: true, border: false }] })
    ws.addConditionalFormatting({ ref: 'F10:F34', rules: [
      { type: 'expression', formulae: ['$F10="VANTAGEM INTERNA"'], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFDCFCE7' } }, font: { bold: true, color: { argb: 'FF166534' } } } },
      { type: 'expression', formulae: ['$F10="MARGEM ESTREITA"'], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEF3C7' } }, font: { bold: true, color: { argb: 'FF92400E' } } } },
      { type: 'expression', formulae: ['$F10="COMPRAR PRONTO"'], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: 'FFFEE2E2' } }, font: { bold: true, color: { argb: 'FF991B1B' } } } },
    ] })
    // economia por loja
    ws.getCell('J9').value = 'Economia por loja / mês'; ws.getCell('J9').font = { bold: true }
    LOJAS_BENEF.forEach((lj, k) => { ws.getCell(`J${10 + k}`).value = lj; F(ws, `K${10 + k}`, `${q('Rateio por Loja')}F${5 + k}`, FMT.rs) })
    ws.addConditionalFormatting({ ref: 'K10:K12', rules: [{ type: 'dataBar', cfvo: [{ type: 'num', value: 0 }, { type: 'max' }], color: { argb: 'FF16277A' }, minLength: 0, maxLength: 100, gradient: true, border: false }] })
    ws.getCell('J14').value = 'Contagem de decisões'; ws.getCell('J14').font = { bold: true }
    ;['VANTAGEM INTERNA', 'MARGEM ESTREITA', 'COMPRAR PRONTO', 'SEM COTAÇÃO'].forEach((t, k) => { ws.getCell(`J${15 + k}`).value = t; F(ws, `K${15 + k}`, `COUNTIF(${cus('O')},J${15 + k})`, FMT.int) })
    ws.getCell('A36').value = 'Capacidade × demanda: ' ; F(ws, 'B36', `${pr('capMes')}`, FMT.kg); ws.getCell('C36').value = 'kg/mês de capacidade vs'; F(ws, 'E36', pr('demCot'), FMT.kg); ws.getCell('F36').value = 'kg/mês de demanda cotada'
    ws.views = [{ showGridLines: false }]
  }

  // ═══════════════ Relatório Gerencial ═══════════════
  {
    const ws = W['Relatório Gerencial']; title(ws, titulo + ' — Relatório Gerencial', 'Versão consolidada para impressão e apresentação.', 6); widths(ws, [46, 20, 20, 20, 20, 4])
    ws.pageSetup = { orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 }
    const lin: [string, string, string][] = [
      ['Volume beneficiado (real, kg)', `SUM(${prd('G')})`, FMT.kg], ['Perda total (kg)', `SUM(${prd('M')})`, FMT.kg], ['Custo total da produção real (R$)', `SUM(${prd('Y')})`, FMT.rs],
      ['Custo interno médio (R$/kg, real)', `IF(SUM(${prd('G')})>0,SUM(${prd('Y')})/SUM(${prd('G')}),0)`, FMT.rs], ['Mão de obra / kg (estimada)', pr('moKg'), FMT.rs],
      ['Economia projetada / mês', `${CUS}S${P1 + 1}`, FMT.rs], ['Economia projetada / ano', `${CUS}S${P1 + 1}*12`, FMT.rs], ['Ponto de equilíbrio (kg/mês)', `${q('Ponto de Equilíbrio')}B6`, FMT.kg],
      ['Capacidade (kg/mês)', pr('capMes'), FMT.kg], ['Demanda cotada (kg/mês)', pr('demCot'), FMT.kg], ['Colaboradores necessários', `${q('Produtividade')}C74`, FMT.int],
    ]
    head(ws, 4, ['Indicador', 'Valor'])
    lin.forEach(([t, f, fm], i) => { ws.getCell(`A${5 + i}`).value = t; F(ws, `B${5 + i}`, f, fm) })
    const r0 = 5 + lin.length + 1
    ws.getCell(`A${r0}`).value = 'Decisão por produto'; ws.getCell(`A${r0}`).font = { bold: true, size: 12 }
    head(ws, r0 + 1, ['Produto', 'Comprado/kg', 'Interno/kg', '% redução', 'Decisão'])
    const ativos = s.proteinas.length
    for (let i = 0; i < ativos; i++) { const r = r0 + 2 + i, cr = P0 + i, cb = q('Comprar × Beneficiar'); F(ws, `A${r}`, `${cb}A${cr}`); F(ws, `B${r}`, `${cb}B${cr}`, FMT.rs); F(ws, `C${r}`, `${cb}C${cr}`, FMT.rs); F(ws, `D${r}`, `${cb}E${cr}`, FMT.pct); F(ws, `E${r}`, `${cb}F${cr}`) }
    const ra = r0 + 3 + ativos
    ws.getCell(`A${ra}`).value = 'Alertas e validações (no momento da exportação)'; ws.getCell(`A${ra}`).font = { bold: true, size: 12 }
    alertas(s).slice(0, 40).forEach((a, i) => { ws.mergeCells(`A${ra + 1 + i}:E${ra + 1 + i}`); ws.getCell(`A${ra + 1 + i}`).value = (a.nivel === 'erro' ? '🔴 ' : a.nivel === 'aviso' ? '🟡 ' : 'ℹ️ ') + a.msg; ws.getCell(`A${ra + 1 + i}`).alignment = { wrapText: true } })
  }

  // proteção leve (sem senha) nas abas só de cálculo; células amarelas ficam editáveis
  ;['Custo por Proteína', 'Comprar × Beneficiar', 'Rateio por Loja', 'Perdas e Rendimentos', 'Ponto de Equilíbrio', 'Dashboard Executivo', 'Relatório Gerencial'].forEach(n => {
    W[n].protect('', { selectLockedCells: true, selectUnlockedCells: true, formatColumns: true, formatRows: true, sort: false, autoFilter: true })
  })
  // referência cruzada de ratio para quem usar linhas calculadas (evita warnings de var não usada)
  void calcLinhas; void custosTodas; void custoDiaColab
  return wb
}
