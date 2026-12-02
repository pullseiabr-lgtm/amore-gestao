import { useMemo, useState } from 'react'
import { supabase } from '../../lib/supabase'
import { brl, calcLinhas, lojasDe, nfmt, LOJA_COMPARTILHADO } from '../../lib/beneficiamento'
import type { BenefState, Jornada } from '../../lib/beneficiamento'
import { Field, Modal, Row, Table, Td, Th } from './ui'
import type { Upd } from './Cadastros'

const sb = supabase as any
const r2 = (v: number) => Math.round(v * 100) / 100

// Gera uma Transferência (módulo Estoque → Transferências) por loja de destino, a partir das linhas da jornada.
// Não envia WhatsApp: a transferência nasce "Solicitada" e segue o fluxo normal de aprovação do módulo.
export default function TransferirModal({ s, j, upd, usuario, onClose }: { s: BenefState; j: Jornada; upd: Upd; usuario: string; onClose: () => void }) {
  const lojas = lojasDe(s)
  const [origem, setOrigem] = useState(lojas.includes('Amore CD') ? 'Amore CD' : lojas[0])
  const [frete, setFrete] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const calc = useMemo(() => new Map(calcLinhas(s).filter(c => c.jornada.id === j.id).map(c => [c.linha.id, c])), [s, j.id])
  const pend = j.linhas.filter(l => !l.transferencia && l.loja && l.loja !== LOJA_COMPARTILHADO && l.loja !== origem && l.kgLiquido > 0)
  const destinos = Array.from(new Set(pend.map(l => l.loja)))
  const jaFeitas = j.linhas.filter(l => l.transferencia)

  const gerar = async () => {
    if (!destinos.length) return
    if (!confirm(`Gerar ${destinos.length} transferência(s) a partir de ${origem}? Elas ficam "Solicitadas" (sem envio de WhatsApp) e seguem a aprovação normal.`)) return
    setBusy(true)
    const marcas: Record<string, { id: string; numero: number }> = {}
    try {
      for (const dest of destinos) {
        const ls = pend.filter(l => l.loja === dest)
        const itens = ls.map(l => { const c = calc.get(l.id); const p = c?.prot; return { l, nome: p?.nome || 'Produto beneficiado', custo: r2(c?.custoKg || 0) } })
        if (itens.some(i => i.custo <= 0)) throw new Error(`Há linha sem custo calculado para ${dest} (informe o preço da matéria-prima).`)
        const log = Number(String(frete[dest] || '0').replace(',', '.')) || 0
        const valorProd = r2(itens.reduce((a, i) => a + i.custo * i.l.kgLiquido, 0))
        const totQ = itens.reduce((a, i) => a + i.l.kgLiquido, 0) || 1
        const { data: t, error } = await sb.from('transferencias').insert({
          unidade_origem: origem, unidade_destino: dest, tipo: 'transferencia', solicitante_nome: usuario, solicitante_id: null,
          motivo: `Beneficiamento ${j.data.split('-').reverse().join('/')} — produção da Central`, status: 'solicitada',
          valor_produtos: valorProd, custo_logistico: log, valor_total: r2(valorProd + log), created_by: usuario,
        }).select('id, numero').single()
        if (error) throw error
        const rows = itens.map(i => {
          const rat = r2(log * i.l.kgLiquido / totQ)
          return { transferencia_id: t.id, produto_origem_id: null, produto_nome: i.nome + (i.l.lote ? ` (lote ${i.l.lote})` : ''), unidade: 'kg', qtd_solicitada: i.l.kgLiquido,
            saldo_origem_no_pedido: null, preco_unitario: i.custo, custo_compra_unit: i.custo, custo_fonte: 'manual', ultima_compra_data: null, fornecedor: null, nota_fiscal: null,
            logistica_rateada: rat, custo_unit_final: r2(i.custo + (i.l.kgLiquido > 0 ? rat / i.l.kgLiquido : 0)) }
        })
        const { error: e2 } = await sb.from('transferencia_itens').insert(rows)
        if (e2) throw e2
        await sb.from('transferencia_timeline').insert({ transferencia_id: t.id, evento: 'solicitada', descricao: `Gerada pela Central de Beneficiamento · ${itens.length} item(ns) · ${origem} → ${dest} · total ${brl(valorProd + log)}`, quem: usuario })
        ls.forEach(l => { marcas[l.id] = { id: t.id, numero: t.numero } })
      }
      upd(x => ({ ...x, jornadas: x.jornadas.map(k => (k.id === j.id ? { ...k, linhas: k.linhas.map(l => (marcas[l.id] ? { ...l, transferencia: marcas[l.id] } : l)) } : k)) }),
        'Transferências geradas', `${j.data} · ${Object.values(marcas).map(m => 'TR-' + m.numero).filter((v, i, a) => a.indexOf(v) === i).join(', ')}`)
      alert('Transferências criadas como "Solicitadas". Acompanhe em Compras & Estoque → Transferências.')
      onClose()
    } catch (e: any) {
      // desfaz marcação parcial: o que já foi criado fica registrado na timeline; avisa o usuário
      if (Object.keys(marcas).length) upd(x => ({ ...x, jornadas: x.jornadas.map(k => (k.id === j.id ? { ...k, linhas: k.linhas.map(l => (marcas[l.id] ? { ...l, transferencia: marcas[l.id] } : l)) } : k)) }), 'Transferências geradas (parcial)', j.data)
      alert('Não foi possível concluir: ' + (e?.message || e))
    }
    setBusy(false)
  }

  return (
    <Modal title={`Gerar transferências — jornada de ${j.data.split('-').reverse().join('/')}`} onClose={onClose} footer={<><button className="btn bo" onClick={onClose}>Fechar</button><button className="btn bp" disabled={busy || !destinos.length} onClick={gerar}>{busy ? 'Gerando…' : `Gerar ${destinos.length} transferência(s)`}</button></>}>
      <Row><Field label="Unidade de origem (onde a Central produz)"><select className="sel" value={origem} onChange={e => setOrigem(e.target.value)}>{lojas.map(l => <option key={l}>{l}</option>)}</select></Field></Row>
      {destinos.length === 0 ? <div style={{ fontSize: 13, color: 'var(--muted)', padding: 8 }}>Nada a transferir: as linhas desta jornada são da própria origem, “Compartilhado” ou já foram transferidas.</div> :
        destinos.map(dest => { const ls = pend.filter(l => l.loja === dest)
          return <div key={dest} style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 4 }}><b>{origem} → {dest}</b><span style={{ flex: 1 }} /><span style={{ fontSize: 11.5 }}>Frete/logística (R$)</span><input className="inp" style={{ width: 90 }} value={frete[dest] || ''} onChange={e => setFrete({ ...frete, [dest]: e.target.value })} placeholder="0,00" /></div>
            <Table min={480}><thead><tr style={{ color: 'var(--muted)' }}><Th>Produto</Th><Th>Lote</Th><Th right>Kg</Th><Th right>Custo/kg (real)</Th><Th right>Valor</Th></tr></thead>
              <tbody>{ls.map(l => { const c = calc.get(l.id); return <tr key={l.id} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{c?.prot?.nome}</Td><Td>{l.lote || '—'}</Td><Td right>{nfmt(l.kgLiquido, 2)}</Td><Td right>{brl(c?.custoKg || 0)}</Td><Td right>{brl((c?.custoKg || 0) * l.kgLiquido)}</Td></tr> })}</tbody></Table>
          </div> })}
      {jaFeitas.length > 0 && <div style={{ fontSize: 12, color: '#166534', marginTop: 6 }}>✔ Já transferidas: {Array.from(new Set(jaFeitas.map(l => 'TR-' + l.transferencia!.numero))).join(', ')}</div>}
      <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 8 }}>A transferência usa o custo real de produção (R$/kg) como custo do item e nasce “Solicitada”, sem disparar WhatsApp. No envio, o módulo dá entrada do produto na origem e baixa para o destino.</div>
    </Modal>
  )
}
