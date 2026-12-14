// Colaboradores do beneficiamento (salário/custo) — tabela protegida por RLS, fora do app_config público.
import { supabase } from './supabase'
import type { Colaborador } from './beneficiamento'

const sb = supabase as any

/** null = usuário sem acesso (ou falha): o painel não deve gravar por cima. */
export async function carregarColaboradores(): Promise<Colaborador[] | null> {
  const pode = await sb.rpc('benef_pode')
  if (pode.error || !pode.data) return null
  const { data, error } = await sb.from('benef_colaboradores').select('dados')
  return error ? null : data.map((r: any) => r.dados as Colaborador)
}

export async function salvarColaboradores(novos: Colaborador[], antigos: Colaborador[]) {
  const mudou = novos.filter(c => JSON.stringify(c) !== JSON.stringify(antigos.find(a => a.id === c.id)))
  if (mudou.length) {
    const { error } = await sb.from('benef_colaboradores').upsert(mudou.map(c => ({ id: c.id, dados: c, updated_at: new Date().toISOString() })))
    if (error) throw error
  }
  const removidos = antigos.filter(a => !novos.some(c => c.id === a.id)).map(a => a.id)
  if (removidos.length) {
    const { error } = await sb.from('benef_colaboradores').delete().in('id', removidos)
    if (error) throw error
  }
}
