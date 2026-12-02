// Gera a planilha da Central de Beneficiamento a partir do estado-semente (ou de um JSON exportado do painel).
// Uso: node scripts/gerar-beneficiamento-xlsx.mjs [saida.xlsx] [estado.json] [--exemplo]
import ExcelJS from 'exceljs'
import fs from 'node:fs'
import { seedState, normalizar, exemploJornada } from '../src/lib/beneficiamento.ts'
import { buildWorkbook } from '../src/lib/beneficiamentoXlsx.ts'

const args = process.argv.slice(2).filter(a => !a.startsWith('--'))
const out = args[0] || 'Central-de-Beneficiamento-Amore.xlsx'
const s = args[1] ? normalizar(JSON.parse(fs.readFileSync(args[1], 'utf8'))) : seedState()
if (process.argv.includes('--exemplo')) s.jornadas.push(exemploJornada(s))
const wb = buildWorkbook(ExcelJS, s)
await wb.xlsx.writeFile(out)
console.log('Gerado:', out)
