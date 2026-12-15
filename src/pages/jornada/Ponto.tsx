import { useState } from 'react'
import { NOME_DESVIO, addDias, ddmm, ddmmaaaa, fmtMin, hojeRecife, horaRecife, saldoBanco, venceEm } from '../../lib/jornada'
import { Card, Field, Row, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { apurar, itensPublicados, ok, paraJornada, sb } from './dados'
import type { Ctx } from './JornadaPage'

export const BATIDAS = [['entrada', 'Entrada'], ['intervalo_ini', 'Saiu p/ intervalo'], ['intervalo_fim', 'Voltou'], ['saida', 'Saída']] as const

export default function PontoTab({ b, papel, unidade, acao }: Ctx) {
  const gere = ['admin', 'rh', 'gerente'].includes(papel)
  const hoje = hojeRecife()
  const [data, setData] = useState(hoje)
  const gente = b.colaboradores.filter(c => c.ativo && c.unidade === unidade)
  const pub = itensPublicados(b)
  const nome = (id: string) => b.colaboradores.find(c => c.id === id)?.nome || '—'
  const fechado = b.fechamentos.find(f => f.unidade === unidade && f.status === 'fechado' && data >= f.inicio && data <= f.fim)
  const linhas = gente.map(c => ({ c, a: apurar(b, c.id, data, pub), j: b.jornadas.find(j => j.colaborador_id === c.id && j.data === data) }))

  const marcar = (cid: string, tipo: string) => acao(async () => {
    const r = await ok<any>(sb.rpc('jor_marcar_ponto', { p_colab: cid, p_tipo: tipo }))
    if (r?.duplicada) throw new Error('Essa marcação já existe. Para corrigir, peça um ajuste.')
  }, 'Ponto registrado.')

  const apurarDiaTodo = () => acao(async () => {
    const regs = linhas.filter(l => l.a.score !== null || l.a.situacao === 'justificado').map(l => paraJornada(l.a))
    if (!regs.length) throw new Error('Nada para apurar nesse dia.')
    await ok(sb.from('jor_jornada_diaria').upsert(regs, { onConflict: 'colaborador_id,data' }))
  }, 'Dia apurado e gravado.')

  // destino do excedente/déficit: decisão do gestor — nada vai sozinho para o banco
  const destinar = (cid: string, destino: string) => acao(async () => {
    const l = linhas.find(x => x.c.id === cid)!
    const ct = b.contratos.find(x => x.colaborador_id === cid)
    const min = l.a.extra_min || -l.a.deficit_min
    if (destino === 'banco' && !ct?.usa_banco_horas) throw new Error('O contrato não prevê banco de horas. Ative em Cadastros se houver acordo.')
    if (destino === 'banco' && b.banco.some(m => m.colaborador_id === cid && m.origem_data === data && ['credito', 'debito'].includes(m.tipo))) throw new Error('Este dia já foi lançado no banco.')
    if (destino === 'banco') await ok(sb.from('jor_banco_horas_mov').insert({
      colaborador_id: cid, data, minutos: min, tipo: min > 0 ? 'credito' : 'debito', origem_data: data,
      vence_em: min > 0 ? venceEm(data, b.regras.banco_validade_meses) : null, descricao: `Jornada de ${ddmm(data)}`,
    }))
    await ok(sb.from('jor_jornada_diaria').upsert({ ...paraJornada(l.a), destino }, { onConflict: 'colaborador_id,data' }))
  }, 'Destino registrado.')

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card title="Ponto do dia" right={<>
        <input className="inp" style={{ width: 'auto' }} type="date" value={data} max={hoje} onChange={e => e.target.value && setData(e.target.value)} />
        {gere && <button className="btn bp bsm" onClick={apurarDiaTodo} disabled={!!fechado}>Apurar e gravar o dia</button>}
      </>}>
        {fechado && <div style={{ color: COR.vermelho, fontSize: 12.5, marginBottom: 8 }}>🔒 Período fechado ({ddmm(fechado.inicio)}–{ddmm(fechado.fim)}).</div>}
        {!linhas.length ? <Vazio>Nenhum colaborador.</Vazio> : (
          <Table min={900}>
            <thead><tr><Th>Colaborador</Th><Th>Previsto</Th><Th>Marcações</Th><Th right>Trabalhado</Th><Th right>Extra / falta</Th><Th>Desvios</Th><Th right>Score</Th><Th>Destino</Th></tr></thead>
            <tbody>{linhas.map(({ c, a, j }) => {
              const item = pub.find(i => i.colaborador_id === c.id && i.data === data)
              const marc = b.marcacoes.filter(m => m.colaborador_id === c.id && m.data_ref === data && m.ativo)
              const saldo = a.extra_min || -a.deficit_min
              return <tr key={c.id} style={{ borderTop: '1px solid var(--border)' }}>
                <Td bold>{c.nome}<div style={{ fontWeight: 400, fontSize: 11, color: 'var(--muted)' }}>{a.situacao}</div></Td>
                <Td>{item?.tipo === 'trabalho' ? `${item.inicio}–${item.fim}` : item?.tipo || '—'}</Td>
                <Td><div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>{BATIDAS.map(([t, l]) => {
                  const m = marc.find(x => x.tipo === t)
                  return m ? <span key={t} title={`${l}${m.origem === 'ajuste' ? ' (ajustado)' : ''}`} style={{ background: 'var(--bg)', borderRadius: 6, padding: '2px 7px', fontSize: 11.5 }}>{horaRecife(m.instante)}{m.origem === 'ajuste' ? '*' : ''}</span>
                    : data === hoje && !fechado ? <button key={t} className="btn bo bsm" onClick={() => marcar(c.id, t)}>{l}</button> : null
                })}</div></Td>
                <Td right>{a.trabalhado_min ? fmtMin(a.trabalhado_min) : '—'}</Td>
                <Td right cor={saldo < 0 ? COR.vermelho : saldo > 0 ? COR.verde : undefined}>{saldo ? fmtMin(saldo) : '—'}</Td>
                <Td style={{ fontSize: 11 }}>{a.desvios.map((d, i) => <div key={i} title={d.justificativa}>• {d.fato}{d.justificativa ? ` — ${d.justificativa}` : ''}</div>)}</Td>
                <Td right bold>{a.score ?? '—'}</Td>
                <Td>{gere && saldo && a.situacao === 'encerrado' ? (
                  <select className="sel" value={j?.destino || 'pendente'} disabled={!!fechado || j?.destino === 'banco'} onChange={e => destinar(c.id, e.target.value)}>
                    <option value="pendente">Decidir…</option><option value="banco">Banco de horas</option>
                    {saldo > 0 ? <option value="pagamento">Pagar como extra</option> : <><option value="desconto">Descontar</option><option value="abonado">Abonar</option></>}
                  </select>
                ) : j ? <span style={{ fontSize: 11 }}>{j.destino === 'pendente' ? 'gravado' : j.destino}</span> : '—'}</Td>
              </tr>
            })}</tbody>
          </Table>
        )}
      </Card>

      <Saidas b={b} unidade={unidade} acao={acao} nome={nome} />
      <Ocorrencias b={b} papel={papel} unidade={unidade} acao={acao} nome={nome} />
      <Banco b={b} gere={gere} unidade={unidade} acao={acao} />
    </div>
  )
}

function Saidas({ b, unidade, acao, nome }: Pick<Ctx, 'b' | 'unidade' | 'acao'> & { nome: (id: string) => string }) {
  const [f, setF] = useState({ colab: '', destino: '', motivo: '', autorizado: '', justificativa: '' })
  const gente = b.colaboradores.filter(c => c.ativo && c.unidade === unidade)
  const lista = b.saidas.filter(s => gente.some(c => c.id === s.colaborador_id) && (s.data >= addDias(hojeRecife(), -7) || !s.retorno)).sort((a, c) => c.saida.localeCompare(a.saida))
  const registrar = () => acao(async () => {
    await ok(sb.from('jor_movimentacoes_base').insert({ colaborador_id: f.colab, data: hojeRecife(), destino: f.destino.trim(), motivo: f.motivo.trim() || null, autorizado_por: f.autorizado.trim() || null, justificativa: f.justificativa.trim() || null }))
    setF({ colab: '', destino: '', motivo: '', autorizado: '', justificativa: '' })
  }, 'Saída registrada.')
  const campo = (k: keyof typeof f, label: string) => <Field label={label}><input className="inp" style={{ width: '100%' }} value={f[k]} onChange={e => setF({ ...f, [k]: e.target.value })} /></Field>
  return (
    <Card title="Saídas da base durante a jornada">
      <Row>
        <Field label="Colaborador" w={200}><select className="sel" value={f.colab} onChange={e => setF({ ...f, colab: e.target.value })}><option value="">Escolha…</option>{gente.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
        {campo('destino', 'Destino')}{campo('motivo', 'Motivo')}{campo('autorizado', 'Quem autorizou')}{campo('justificativa', 'Justificativa')}
        <div style={{ alignSelf: 'end' }}><button className="btn bp" disabled={!f.colab || !f.destino.trim() || !f.justificativa.trim()} onClick={registrar}>Registrar saída agora</button></div>
      </Row>
      {!lista.length ? <Vazio>Nenhuma saída nos últimos 7 dias.</Vazio> : (
        <Table min={760}>
          <thead><tr><Th>Dia</Th><Th>Colaborador</Th><Th>Saída</Th><Th>Retorno</Th><Th right>Fora</Th><Th>Destino / motivo</Th><Th>Autorizou</Th><Th>Justificativa</Th></tr></thead>
          <tbody>{lista.map(s => {
            const min = Math.round(((s.retorno ? new Date(s.retorno) : new Date()).getTime() - new Date(s.saida).getTime()) / 60000)
            const excesso = min > b.regras.max_fora_min
            return <tr key={s.id} style={{ borderTop: '1px solid var(--border)' }}>
              <Td>{ddmm(s.data)}</Td><Td bold>{nome(s.colaborador_id)}</Td><Td>{horaRecife(s.saida)}</Td>
              <Td>{s.retorno ? horaRecife(s.retorno) : <button className="btn bp bsm" onClick={() => acao(() => ok(sb.from('jor_movimentacoes_base').update({ retorno: new Date().toISOString() }).eq('id', s.id)), 'Retorno registrado.')}>Voltou</button>}</Td>
              <Td right bold cor={excesso ? COR.vermelho : undefined}>{fmtMin(min)}{excesso ? ' ⚠' : ''}</Td>
              <Td>{s.destino}{s.motivo ? ` — ${s.motivo}` : ''}</Td><Td cor={s.autorizado_por ? undefined : COR.vermelho}>{s.autorizado_por || 'sem autorização'}</Td><Td>{s.justificativa || '—'}</Td>
            </tr>
          })}</tbody>
        </Table>
      )}
    </Card>
  )
}

function Ocorrencias({ b, papel, unidade, acao, nome }: Pick<Ctx, 'b' | 'papel' | 'unidade' | 'acao'> & { nome: (id: string) => string }) {
  const sensivel = ['admin', 'rh', 'gerente'].includes(papel)
  const [f, setF] = useState({ colab: '', tipo: 'atraso', data: hojeRecife(), dias: 1, justificativa: '' })
  const gente = b.colaboradores.filter(c => c.ativo && c.unidade === unidade)
  const mes = hojeRecife().slice(0, 7)
  const lista = b.ocorrencias.filter(o => gente.some(c => c.id === o.colaborador_id) && o.data >= addDias(hojeRecife(), -45)).sort((a, c) => c.data.localeCompare(a.data))
  const doMes = lista.filter(o => o.data.startsWith(mes))
  const faltasMes = b.jornadas.filter(j => j.falta && j.data.startsWith(mes) && gente.some(c => c.id === j.colaborador_id)).length
  const registrar = () => acao(async () => {
    await ok(sb.from('jor_ocorrencias').insert({ colaborador_id: f.colab, data: f.data, dias: f.dias, tipo: f.tipo, justificativa: f.justificativa.trim() || null }))
    setF({ ...f, colab: '', justificativa: '', dias: 1 })
  }, 'Ocorrência registrada.')
  return (
    <Card title={`Ocorrências — no mês: ${faltasMes} falta(s) apurada(s)${sensivel ? ` · ${doMes.filter(o => o.tipo === 'atestado').length} atestado(s)` : ''}`}>
      <Row>
        <Field label="Colaborador" w={200}><select className="sel" value={f.colab} onChange={e => setF({ ...f, colab: e.target.value })}><option value="">Escolha…</option>{gente.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
        <Field label="Tipo" w={190}><select className="sel" value={f.tipo} onChange={e => setF({ ...f, tipo: e.target.value })}>{Object.entries(NOME_DESVIO).filter(([k]) => sensivel || k !== 'atestado').map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Data" w={150}><input className="inp" type="date" value={f.data} onChange={e => setF({ ...f, data: e.target.value })} /></Field>
        <Field label="Dias" w={70}><input className="inp" type="number" min={1} value={f.dias} onChange={e => setF({ ...f, dias: Math.max(1, Number(e.target.value)) })} /></Field>
        <Field label="Justificativa" hint={f.tipo === 'atestado' ? 'Não registre CID nem diagnóstico.' : undefined}><input className="inp" style={{ width: '100%' }} value={f.justificativa} onChange={e => setF({ ...f, justificativa: e.target.value })} /></Field>
        <div style={{ alignSelf: 'end' }}><button className="btn bp" disabled={!f.colab} onClick={registrar}>Registrar</button></div>
      </Row>
      {!lista.length ? <Vazio>Sem ocorrências nos últimos 45 dias.</Vazio> : (
        <Table min={620}>
          <thead><tr><Th>Data</Th><Th>Colaborador</Th><Th>Tipo</Th><Th>Justificativa</Th><Th>Situação</Th></tr></thead>
          <tbody>{lista.map(o => <tr key={o.id} style={{ borderTop: '1px solid var(--border)' }}>
            <Td>{ddmmaaaa(o.data)}{(o.dias || 1) > 1 ? ` (${o.dias} dias)` : ''}</Td><Td bold>{nome(o.colaborador_id)}</Td><Td>{NOME_DESVIO[o.tipo] || o.tipo}</Td><Td>{o.justificativa || '—'}</Td>
            <Td>{sensivel ? <select className="sel" value={o.status} onChange={e => acao(() => ok(sb.from('jor_ocorrencias').update({ status: e.target.value }).eq('id', o.id)), 'Situação atualizada.')}>
              <option value="aberta">Aberta</option><option value="justificada">Justificada</option><option value="abonada">Abonada</option><option value="nao_justificada">Não justificada</option>
            </select> : o.status}</Td>
          </tr>)}</tbody>
        </Table>
      )}
    </Card>
  )
}

function Banco({ b, gere, unidade, acao }: Pick<Ctx, 'b' | 'unidade' | 'acao'> & { gere: boolean }) {
  const hoje = hojeRecife()
  const [f, setF] = useState({ colab: '', tipo: 'compensacao', horas: '', desc: '' })
  const gente = b.colaboradores.filter(c => c.ativo && c.unidade === unidade)
  const lancar = () => acao(async () => {
    const v = Math.round(Number(f.horas.replace(',', '.')) * 60)
    if (!v) throw new Error('Informe as horas.')
    const minutos = f.tipo === 'ajuste' ? v : -Math.abs(v)
    await ok(sb.from('jor_banco_horas_mov').insert({ colaborador_id: f.colab, data: hoje, minutos, tipo: f.tipo, descricao: f.desc.trim(), vence_em: minutos > 0 ? venceEm(hoje, b.regras.banco_validade_meses) : null }))
    setF({ colab: '', tipo: 'compensacao', horas: '', desc: '' })
  }, 'Movimento lançado.')
  return (
    <Card title="Banco de horas — saldos">
      {gere && <Row>
        <Field label="Colaborador" w={200}><select className="sel" value={f.colab} onChange={e => setF({ ...f, colab: e.target.value })}><option value="">Escolha…</option>{gente.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
        <Field label="Movimento" w={170}><select className="sel" value={f.tipo} onChange={e => setF({ ...f, tipo: e.target.value })}><option value="compensacao">Compensação (folga)</option><option value="pagamento">Pagamento</option><option value="vencimento">Vencimento</option><option value="ajuste">Ajuste (+/-)</option></select></Field>
        <Field label="Horas (ex.: 4 ou 1,5)" w={140}><input className="inp" value={f.horas} onChange={e => setF({ ...f, horas: e.target.value })} /></Field>
        <Field label="Descrição"><input className="inp" style={{ width: '100%' }} value={f.desc} onChange={e => setF({ ...f, desc: e.target.value })} /></Field>
        <div style={{ alignSelf: 'end' }}><button className="btn bp" disabled={!f.colab || !f.horas || !f.desc.trim()} onClick={lancar}>Lançar</button></div>
      </Row>}
      <Table min={520}>
        <thead><tr><Th>Colaborador</Th><Th right>Saldo</Th><Th right>Vencidas</Th><Th right>Vencem em 30 dias</Th></tr></thead>
        <tbody>{gente.map(c => { const s = saldoBanco(b.banco.filter(m => m.colaborador_id === c.id), hoje); return <tr key={c.id} style={{ borderTop: '1px solid var(--border)' }}><Td bold>{c.nome}</Td><Td right bold cor={s.saldo < 0 ? COR.vermelho : undefined}>{fmtMin(s.saldo)}</Td><Td right cor={s.vencidos ? COR.vermelho : undefined}>{fmtMin(s.vencidos)}</Td><Td right>{fmtMin(s.vencendo30)}</Td></tr> })}</tbody>
      </Table>
      <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 6 }}>O extrato detalhado de cada pessoa fica na aba Colaborador. Lançamentos não são apagados: corrija com um ajuste.</div>
    </Card>
  )
}
