import { supabase } from './supabase'

/** Pergunta ao banco se a loja pode vender estes itens (loja com controle de estoque ligado exige ficha técnica e saldo).
 *  Devolve a mensagem de bloqueio, ou null se pode vender. Em caso de falha de rede, não bloqueia (o banco ainda barra na gravação). */
export async function motivoBloqueioVenda(loja: string, itens: { nome: string; qtd: number }[]): Promise<string | null> {
  try {
    const { data, error } = await (supabase as any).rpc('venda_checar_estoque', { p_loja: loja, p_itens: itens.map(i => ({ nome: i.nome, qtd: i.qtd })) })
    if (error || !data) return null
    if (data.ok) return null
    const linhas = (data.problemas || []).map((p: { item: string; motivo: string }) => `• ${p.item}: ${p.motivo}`).join('\n')
    return `Venda bloqueada: sem estoque para vender nesta loja.\n${linhas}\n\nRegistre a compra/entrada no estoque e cadastre a ficha técnica do produto para liberar a venda.`
  } catch { return null }
}

/** Lojas com controle de estoque ligado: entrada só pelo Recebimento Inteligente e venda só com estoque. */
export async function lojasComControle(): Promise<Set<string>> {
  try {
    const { data } = await (supabase as any).from('estoque_controle_venda').select('loja').eq('ativo', true)
    return new Set<string>((data || []).map((r: { loja: string }) => r.loja))
  } catch { return new Set<string>() }
}
export const MSG_ENTRADA_SO_RECEBIMENTO = 'Nesta loja a entrada de estoque só é feita pelo Recebimento Inteligente (pedido → nota fiscal → conferência → aprovação). Não é possível lançar entrada ou aumentar saldo manualmente.'
