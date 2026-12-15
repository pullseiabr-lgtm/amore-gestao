import { useState } from 'react'
import { ddmm, ddmmaaaa, hojeRecife, rankingSubstitutos } from '../../lib/jornada'
import { Card, Field, Row, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { entradaGerador, itensPublicados, ok, sb } from './dados'
import type { Ctx } from './JornadaPage'

const TIPO = { substituicao: 'Substituição', troca: 'Troca', ajuste_ponto: 'Ajuste de ponto' }
const BATIDA: Record<string, string> = { entrada: 'Entrada', intervalo_ini: 'Início do intervalo', intervalo_fim: 'Fim do intervalo', saida: 'Saída' }

export default function SolicitacoesTab({ b, papel, unidade, acao }: Ctx) {
  const euColab = papel === 'colaborador'
  const [tipo, setTipo] = useState<'substituicao' | 'troca' | 'ajuste_ponto'>('substituicao')
  const [quem, setQuem] = useState(euColab ? b.meuColab?.id || '' : '')
  const [data, setData] = useState(hojeRecife())
  const [sub, setSub] = useState('')
  const [devolve, setDevolve] = useState('')
  const [motivo, setMotivo] = useState('')
  const [batida, setBatida] = useState('entrada')
  const [hora, setHora] = useState('')
  const [seguinte, setSeguinte] = useState(false)

  const gente = b.colaboradores.filter(c => c.ativo && c.unidade === unidade)
  const nome = (id: string | null) => b.colaboradores.find(c => c.id === id)?.nome || '—'
  const pub = itensPublicados(b)
  const alvo = pub.find(i => i.colaborador_id === quem && i.data === data && i.tipo === 'trabalho')
  const ranking = !euColab && alvo && tipo !== 'ajuste_ponto' ? rankingSubstitutos(alvo, pub, entradaGerador(b, unidade, data, data)) : []
  const pode = !!quem && !!motivo.trim() && (tipo === 'ajuste_ponto' ? !!hora : !!alvo && (euColab || !!sub) && (tipo !== 'troca' || !!devolve))

  const criar = () => acao(async () => {
    await ok(sb.from('jor_solicitacoes').insert({
      tipo, colaborador_id: quem, data, motivo: motivo.trim(),
      substituto_id: tipo === 'ajuste_ponto' ? null : sub || null, data_troca: tipo === 'troca' ? devolve : null,
      payload: tipo === 'ajuste_ponto' ? { tipo: batida, hora, dia_seguinte: seguinte } : {},
    }))
    setMotivo(''); setSub(''); setHora('')
  }, 'Solicitação registrada. Só vale depois da aprovação.')

  const decidir = (id: string, aprovar: boolean) => {
    const m = window.prompt(aprovar ? 'Observação da aprovação (opcional):' : 'Motivo da recusa:')
    if (m === null) return
    acao(() => ok(sb.rpc('jor_decidir', { p_id: id, p_aprovar: aprovar, p_motivo: m || null })), aprovar ? 'Aprovada: calendário atualizado.' : 'Recusada.')
  }

  const lista = b.solicitacoes.filter(s => euColab ? true : b.colaboradores.find(c => c.id === s.colaborador_id)?.unidade === unidade)
    .sort((a, c) => Number(c.status === 'pendente') - Number(a.status === 'pendente') || c.created_at.localeCompare(a.created_at)).slice(0, 100)

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card title="Nova solicitação">
        {euColab && !b.meuColab ? <Vazio>Seu login não está ligado a um cadastro de colaborador.</Vazio> : <>
          <Row>
            <Field label="Tipo" w={170}><select className="sel" value={tipo} onChange={e => setTipo(e.target.value as any)}><option value="substituicao">Substituição</option><option value="troca">Troca de dias</option><option value="ajuste_ponto">Ajuste de ponto</option></select></Field>
            {!euColab && <Field label="Colaborador" w={210}><select className="sel" value={quem} onChange={e => { setQuem(e.target.value); setSub('') }}><option value="">Escolha…</option>{gente.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>}
            <Field label="Dia" w={150}><input className="inp" type="date" value={data} onChange={e => { setData(e.target.value); setSub('') }} /></Field>
            {tipo === 'troca' && <Field label="Dia da devolução" w={150}><input className="inp" type="date" value={devolve} onChange={e => setDevolve(e.target.value)} /></Field>}
            {tipo === 'ajuste_ponto' && <>
              <Field label="Marcação" w={170}><select className="sel" value={batida} onChange={e => setBatida(e.target.value)}>{Object.entries(BATIDA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
              <Field label="Horário correto" w={120}><input className="inp" type="time" value={hora} onChange={e => setHora(e.target.value)} /></Field>
              <label style={{ fontSize: 12, alignSelf: 'end', paddingBottom: 8 }}><input type="checkbox" checked={seguinte} onChange={e => setSeguinte(e.target.checked)} /> já no dia seguinte</label>
            </>}
          </Row>
          {tipo !== 'ajuste_ponto' && quem && !alvo && <div style={{ color: COR.vermelho, fontSize: 12.5, marginBottom: 8 }}>Não há turno publicado nesse dia.</div>}
          {tipo !== 'ajuste_ponto' && alvo && !euColab && (
            <div style={{ marginBottom: 10 }}>
              <b style={{ fontSize: 12 }}>Substitutos possíveis (folga, habilitados, sem violar descanso)</b>
              {!ranking.length ? <Vazio>Ninguém atende às regras nesse dia.</Vazio> : ranking.map((r, k) => (
                <label key={r.colab.id} style={{ display: 'flex', gap: 8, padding: '5px 0', borderBottom: '1px solid var(--border)', fontSize: 12.5 }}>
                  <input type="radio" name="sub" checked={sub === r.colab.id} onChange={() => setSub(r.colab.id)} />
                  <b>{k + 1}. {r.colab.nome}</b><span style={{ color: 'var(--muted)' }}>{r.motivos.join(' · ')}</span>
                </label>
              ))}
            </div>
          )}
          {tipo !== 'ajuste_ponto' && euColab && alvo && <div style={{ fontSize: 12, color: 'var(--muted)', marginBottom: 8 }}>O gerente escolhe quem assume o turno. Combinar direto com um colega não efetiva a troca.</div>}
          <Row>
            <Field label="Motivo"><input className="inp" style={{ width: '100%' }} value={motivo} onChange={e => setMotivo(e.target.value)} /></Field>
            <div style={{ alignSelf: 'end' }}><button className="btn bp" disabled={!pode} onClick={criar}>Enviar para aprovação</button></div>
          </Row>
        </>}
      </Card>

      <Card title="Solicitações">
        {!lista.length ? <Vazio>Nenhuma solicitação.</Vazio> : (
          <Table min={720}>
            <thead><tr><Th>Dia</Th><Th>Tipo</Th><Th>Colaborador</Th><Th>Detalhe</Th><Th>Motivo</Th><Th>Situação</Th><Th /></tr></thead>
            <tbody>{lista.map(s => <tr key={s.id} style={{ borderTop: '1px solid var(--border)' }}>
              <Td>{ddmmaaaa(s.data)}</Td><Td>{TIPO[s.tipo]}</Td><Td bold>{nome(s.colaborador_id)}</Td>
              <Td>{s.tipo === 'ajuste_ponto' ? `${BATIDA[s.payload?.tipo]} → ${s.payload?.hora}` : <>
                {s.substituto_id ? nome(s.substituto_id) : <i>substituto a definir</i>}{s.data_troca ? ` · devolve ${ddmm(s.data_troca)}` : ''}</>}</Td>
              <Td>{s.motivo}</Td>
              <Td cor={s.status === 'aprovada' ? COR.verde : s.status === 'recusada' ? COR.vermelho : '#B45309'} bold>{s.status}{s.decidido_por && <div style={{ fontWeight: 400, fontSize: 11 }}>{s.decidido_por}{s.decisao_motivo ? `: ${s.decisao_motivo}` : ''}</div>}</Td>
              <Td>{s.status === 'pendente' && ['admin', 'rh', 'gerente'].includes(papel) && <div style={{ display: 'flex', gap: 4 }}>
                {s.tipo !== 'ajuste_ponto' && !s.substituto_id
                  ? <DefinirSubstituto b={b} unidade={unidade} acao={acao} s={s} />
                  : <button className="btn bp bsm" onClick={() => decidir(s.id, true)}>Aprovar</button>}
                <button className="btn bo bsm" onClick={() => decidir(s.id, false)}>Recusar</button>
              </div>}</Td>
            </tr>)}</tbody>
          </Table>
        )}
      </Card>
    </div>
  )
}

/** pedido aberto pelo próprio colaborador: o gerente escolhe o substituto, abrindo um pedido completo */
function DefinirSubstituto({ b, unidade, acao, s }: Pick<Ctx, 'b' | 'unidade' | 'acao'> & { s: Ctx['b']['solicitacoes'][number] }) {
  const pub = itensPublicados(b)
  const alvo = pub.find(i => i.colaborador_id === s.colaborador_id && i.data === s.data && i.tipo === 'trabalho')
  const rank = alvo ? rankingSubstitutos(alvo, pub, entradaGerador(b, unidade, s.data, s.data)) : []
  return (
    <select className="sel" value="" onChange={e => {
      const id = e.target.value
      if (!id || !window.confirm('Aprovar com este substituto?')) return
      acao(() => ok(sb.rpc('jor_decidir', { p_id: s.id, p_aprovar: true, p_motivo: null, p_substituto: id })), 'Aprovada: calendário atualizado.')
    }}>
      <option value="">Aprovar com…</option>
      {rank.map(r => <option key={r.colab.id} value={r.colab.id}>{r.colab.nome}</option>)}
    </select>
  )
}
