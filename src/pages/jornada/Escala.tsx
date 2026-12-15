import { useMemo, useState } from 'react'
import { DIAS, addDias, datasEntre, ddmm, ddmmaaaa, diaSemana, faltasCobertura, demandaDoPeriodo, fmtMin, gerarEscala, hojeRecife, minutosItem, segundaDe, validarEscala } from '../../lib/jornada'
import type { Item } from '../../lib/jornada'
import { Card, Field, Modal, Row, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { entradaGerador, fatoresVenda, itensPublicados, linkEscala, ok, sb } from './dados'
import type { Escala } from './dados'
import type { Ctx } from './JornadaPage'

type Visao = 'dia' | 'semana' | 'mes'
const COR_TIPO: Record<string, string> = { trabalho: 'var(--card)', folga: '#E0F2FE', ferias: '#DCFCE7', afastamento: '#FEF3C7', indisponivel: '#F3F4F6' }
const SIGLA: Record<string, string> = { folga: 'Folga', ferias: 'Férias', afastamento: 'Afast.', indisponivel: 'Indisp.' }

export default function EscalaTab({ b, unidade, papel, acao }: Ctx) {
  const gere = ['admin', 'rh', 'gerente'].includes(papel)
  const prox = segundaDe(addDias(hojeRecife(), 7))
  const [ini, setIni] = useState(prox)
  const [fim, setFim] = useState(addDias(prox, 27))
  const [visao, setVisao] = useState<Visao>('semana')
  const [ref, setRef] = useState(hojeRecife())
  const [quem, setQuem] = useState('')
  const [setor, setSetor] = useState('')
  const [escId, setEscId] = useState('')
  const [edit, setEdit] = useState<{ colab: string; data: string } | null>(null)
  const [publicar, setPublicar] = useState(false)
  const [motivo, setMotivo] = useState('')
  const [envio, setEnvio] = useState(false)

  const escalas = b.escalas.filter(e => e.unidade === unidade && e.status !== 'substituida').sort((a, c) => c.inicio.localeCompare(a.inicio) || c.versao - a.versao)
  const esc: Escala | undefined = escalas.find(e => e.id === escId)
  const itens: Item[] = esc ? b.itens.filter(i => i.escala_id === esc.id) : itensPublicados(b).filter(i => b.colaboradores.find(c => c.id === i.colaborador_id)?.unidade === unidade)
  const gente = b.colaboradores.filter(c => c.ativo && c.unidade === unidade && (!quem || c.id === quem) && (!setor || c.setor_id === setor || itens.some(i => i.colaborador_id === c.id && i.setor_id === setor)))
  const conflitos = useMemo(() => esc ? validarEscala(b.itens.filter(i => i.escala_id === esc.id), entradaGerador(b, unidade, esc.inicio, esc.fim)) : [], [b, esc?.id, unidade])
  const erros = conflitos.filter(c => c.nivel === 'erro')
  const setoresU = b.setores.filter(s => s.unidade === unidade)

  const periodo = visao === 'dia' ? [ref] : visao === 'semana' ? datasEntre(segundaDe(ref), addDias(segundaDe(ref), 6))
    : datasEntre(ref.slice(0, 8) + '01', addDias(addDias(ref.slice(0, 8) + '01', 32).slice(0, 8) + '01', -1))
  const vagas = demandaDoPeriodo(periodo, b.dim, unidade, fatoresVenda(b, unidade))
  const faltas = faltasCobertura(itens, vagas, b.colaboradores)

  const gerar = () => acao(async () => {
    if (fim < ini || datasEntre(ini, fim).length > 62) throw new Error('Escolha um período de até 62 dias.')
    const ent = entradaGerador(b, unidade, ini, fim)
    if (!b.colaboradores.some(c => c.ativo && c.unidade === unidade)) throw new Error('Cadastre os colaboradores da unidade.')
    if (!b.turnos.some(t => t.unidade === unidade && t.ativo !== false)) throw new Error('Cadastre os turnos da unidade.')
    if (!b.dim.some(d => d.unidade === unidade && d.pessoas > 0)) throw new Error('Preencha o dimensionamento da unidade.')
    const r = gerarEscala(ent)
    const versao = 1 + Math.max(0, ...b.escalas.filter(e => e.unidade === unidade && e.inicio === ini && e.fim === fim).map(e => e.versao))
    const nova = await ok<any>(sb.from('jor_escalas').insert({ unidade, inicio: ini, fim, versao, conflitos: r.conflitos }).select().single())
    await ok(sb.from('jor_escala_itens').insert(r.itens.map(i => ({ ...i, escala_id: nova.id }))))
    setEscId(nova.id); setRef(ini)
  }, 'Rascunho gerado. Revise os conflitos antes de publicar.')

  const salvarDia = (turnoId: string, setorId: string, tipo: string) => acao(async () => {
    const t = b.turnos.find(x => x.id === turnoId)
    const novo = tipo === 'trabalho'
      ? { tipo, turno_id: turnoId, setor_id: setorId, inicio: t!.inicio, fim: t!.fim, intervalo_min: t!.intervalo_min }
      : { tipo, turno_id: null, setor_id: null, inicio: null, fim: null, intervalo_min: 0 }
    await ok(sb.from('jor_escala_itens').upsert({ escala_id: esc!.id, colaborador_id: edit!.colab, data: edit!.data, ...novo }, { onConflict: 'escala_id,colaborador_id,data' }))
    setEdit(null)
  }, 'Dia atualizado.')

  const confirmarPublicacao = () => acao(async () => {
    await ok(sb.rpc('jor_publicar', { p_escala: esc!.id, p_conflitos: conflitos, p_forcar: erros.length > 0, p_motivo: motivo || null }))
    await ok(sb.from('jor_notificacoes').insert(Array.from(new Set(b.itens.filter(i => i.escala_id === esc!.id).map(i => i.colaborador_id))).map(colaborador_id => ({ colaborador_id, escala_id: esc!.id }))))
    setPublicar(false); setMotivo(''); setEscId('')
  }, 'Escala publicada. Nada foi enviado: use "Comunicação individual" para disparar.')

  const imprimir = () => window.print()

  const celula = (cid: string, d: string) => {
    const i = itens.find(x => x.colaborador_id === cid && x.data === d)
    const ruim = esc && conflitos.some(c => c.colaborador_id === cid && c.data === d && c.nivel === 'erro')
    const editavel = esc?.status === 'rascunho' && gere && d >= esc.inicio && d <= esc.fim
    return (
      <td key={d} onClick={() => editavel && setEdit({ colab: cid, data: d })} style={{ padding: '4px 5px', textAlign: 'center', background: i ? COR_TIPO[i.tipo] : undefined, border: ruim ? `2px solid ${COR.vermelho}` : '1px solid var(--border)', cursor: editavel ? 'pointer' : 'default', fontSize: visao === 'mes' ? 10 : 11.5, whiteSpace: 'nowrap' }}>
        {!i ? '—' : i.tipo !== 'trabalho' ? (visao === 'mes' ? SIGLA[i.tipo][0] : SIGLA[i.tipo]) : visao === 'mes' ? i.inicio?.slice(0, 2) : <><b>{i.inicio}–{i.fim}</b><div style={{ color: 'var(--muted)' }}>{setoresU.find(s => s.id === i.setor_id)?.nome}</div></>}
      </td>
    )
  }

  const passo = visao === 'dia' ? 1 : visao === 'semana' ? 7 : 30
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {gere && (
        <Card title="Gerar escala 5x2">
          <Row>
            <Field label="De" w={150}><input className="inp" type="date" value={ini} onChange={e => setIni(e.target.value)} /></Field>
            <Field label="Até" w={150}><input className="inp" type="date" value={fim} onChange={e => setFim(e.target.value)} /></Field>
            <div style={{ alignSelf: 'end' }}><button className="btn bp" onClick={gerar}>⚙️ Gerar rascunho</button></div>
          </Row>
          <div style={{ fontSize: 11.5, color: 'var(--muted)' }}>Usa dimensionamento, contratos, habilitações, férias/afastamentos e a previsão de vendas. Folgas evitam sex–dom. Gerar de novo cria outra versão; a publicada não é sobrescrita.</div>
        </Card>
      )}

      <Card title="Calendário" right={<>
        {(['dia', 'semana', 'mes'] as Visao[]).map(v => <button key={v} className={'btn bsm ' + (visao === v ? 'bp' : 'bo')} onClick={() => setVisao(v)}>{v === 'mes' ? 'Mês' : v === 'dia' ? 'Dia' : 'Semana'}</button>)}
        <button className="btn bsm bo" onClick={imprimir}>🖨️</button>
      </>}>
        <Row>
          <Field label="Versão" w={300}><select className="sel" value={escId} onChange={e => { setEscId(e.target.value); const x = escalas.find(s => s.id === e.target.value); if (x) setRef(x.inicio) }}>
            <option value="">Vigente (publicada)</option>
            {gere && escalas.map(e => <option key={e.id} value={e.id}>{ddmm(e.inicio)}–{ddmm(e.fim)} · v{e.versao} · {e.status}{e.forcada ? ' (forçada)' : ''}</option>)}
          </select></Field>
          <Field label="Colaborador" w={190}><select className="sel" value={quem} onChange={e => setQuem(e.target.value)}><option value="">Todos</option>{b.colaboradores.filter(c => c.unidade === unidade && c.ativo).map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
          <Field label="Setor" w={160}><select className="sel" value={setor} onChange={e => setSetor(e.target.value)}><option value="">Todos</option>{setoresU.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></Field>
          <div style={{ alignSelf: 'end', display: 'flex', gap: 4 }}>
            <button className="btn bo" onClick={() => setRef(addDias(ref, -passo))}>‹</button>
            <input className="inp" style={{ width: 'auto' }} type="date" value={ref} onChange={e => e.target.value && setRef(e.target.value)} />
            <button className="btn bo" onClick={() => setRef(addDias(ref, passo))}>›</button>
          </div>
        </Row>

        {esc && (
          <div style={{ marginBottom: 10 }}>
            {erros.length > 0 && <div style={{ background: '#FEE2E2', color: '#991B1B', borderRadius: 8, padding: '8px 12px', fontSize: 12.5, maxHeight: 160, overflowY: 'auto' }}><b>{erros.length} conflito(s) bloqueiam a publicação</b>{erros.map((c, i) => <div key={i}>• {c.msg}</div>)}</div>}
            {conflitos.length > erros.length && <div style={{ background: '#FEF3C7', color: '#92400E', borderRadius: 8, padding: '6px 12px', fontSize: 12, marginTop: 6 }}>{conflitos.filter(c => c.nivel === 'aviso').map((c, i) => <div key={i}>• {c.msg}</div>)}</div>}
            {!erros.length && esc.status === 'rascunho' && <div style={{ color: COR.verde, fontWeight: 700, fontSize: 12.5 }}>✓ Sem conflitos.</div>}
            {esc.status === 'rascunho' && gere && <div style={{ display: 'flex', gap: 8, marginTop: 8, flexWrap: 'wrap' }}>
              <button className="btn bp" onClick={() => setPublicar(true)}>✅ Publicar</button>
              <button className="btn bo" onClick={() => acao(async () => { await ok(sb.from('jor_escalas').delete().eq('id', esc.id)); setEscId('') }, 'Rascunho descartado.')}>Descartar rascunho</button>
              <span style={{ fontSize: 11.5, color: 'var(--muted)', alignSelf: 'center' }}>Clique num dia para editar.</span>
            </div>}
          </div>
        )}

        {!gente.length ? <Vazio>Nenhum colaborador.</Vazio> : (
          <div style={{ overflowX: 'auto' }}>
            <table style={{ borderCollapse: 'collapse', width: '100%', fontSize: 12 }}>
              <thead><tr>
                <th style={{ textAlign: 'left', padding: 5, position: 'sticky', left: 0, background: 'var(--card)' }}>Colaborador</th>
                {periodo.map(d => <th key={d} style={{ padding: '3px 4px', fontSize: 10.5, color: b.regras.feriados.includes(d) ? COR.vermelho : diaSemana(d) % 6 === 0 ? 'var(--bordo)' : 'var(--muted)' }}>{DIAS[diaSemana(d)]}<br />{visao === 'mes' ? d.slice(8) : ddmm(d)}</th>)}
                <th style={{ padding: 5, fontSize: 11 }}>Horas</th>
              </tr></thead>
              <tbody>
                {gente.map(c => <tr key={c.id}>
                  <td style={{ padding: '4px 6px', fontWeight: 700, position: 'sticky', left: 0, background: 'var(--card)', whiteSpace: 'nowrap', border: '1px solid var(--border)' }}>{c.nome}</td>
                  {periodo.map(d => celula(c.id, d))}
                  <td style={{ textAlign: 'right', padding: '4px 6px', whiteSpace: 'nowrap' }}>{fmtMin(itens.filter(i => i.colaborador_id === c.id && periodo.includes(i.data)).reduce((s, i) => s + minutosItem(i), 0))}</td>
                </tr>)}
                {!quem && !setor && <tr><td style={{ padding: '4px 6px', fontSize: 11, color: 'var(--muted)', position: 'sticky', left: 0, background: 'var(--card)' }}>Falta de cobertura</td>
                  {periodo.map(d => { const f = faltas.filter(x => x.data === d).reduce((s, x) => s + x.falta, 0); return <td key={d} style={{ textAlign: 'center', fontWeight: 800, color: f ? COR.vermelho : COR.verde }}>{!vagas.some(v => v.data === d) ? '' : f ? `-${f}` : '✓'}</td> })}<td />
                </tr>}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {gere && <Comunicacao b={b} unidade={unidade} acao={acao} aberto={envio} setAberto={setEnvio} />}

      {edit && esc && <EditarDia b={b} unidade={unidade} item={itens.find(i => i.colaborador_id === edit.colab && i.data === edit.data)} titulo={`${b.colaboradores.find(c => c.id === edit.colab)?.nome} · ${ddmmaaaa(edit.data)}`} onClose={() => setEdit(null)} onSave={salvarDia} />}

      {publicar && esc && (
        <Modal title={`Publicar escala ${ddmm(esc.inicio)}–${ddmm(esc.fim)} (v${esc.versao})`} onClose={() => setPublicar(false)} footer={<button className="btn bp" disabled={erros.length > 0 && (!['admin', 'rh'].includes(papel) || motivo.trim().length < 5)} onClick={confirmarPublicacao}>{erros.length ? 'Forçar publicação' : 'Publicar'}</button>}>
          {erros.length === 0 ? <p>A escala passa a valer para a unidade. A versão anterior do mesmo período fica guardada no histórico.</p>
            : !['admin', 'rh'].includes(papel) ? <p style={{ color: COR.vermelho }}>Há {erros.length} conflito(s). Corrija, ou peça ao Administrador/RH para forçar com justificativa.</p>
              : <><p style={{ color: COR.vermelho }}>Há {erros.length} conflito(s). Publicar assim exige motivo, que fica na auditoria.</p><Field label="Motivo"><textarea className="inp" rows={3} value={motivo} onChange={e => setMotivo(e.target.value)} style={{ width: '100%' }} /></Field></>}
        </Modal>
      )}
    </div>
  )
}

function EditarDia({ b, unidade, item, titulo, onClose, onSave }: { b: Ctx['b']; unidade: string; item?: Item; titulo: string; onClose: () => void; onSave: (t: string, s: string, tipo: string) => void }) {
  const turnos = b.turnos.filter(t => t.unidade === unidade && t.ativo !== false)
  const setores = b.setores.filter(s => s.unidade === unidade && s.ativo)
  const [tipo, setTipo] = useState<string>(item?.tipo || 'trabalho')
  const [turno, setTurno] = useState(item?.turno_id || turnos[0]?.id || '')
  const [setor, setSetor] = useState(item?.setor_id || setores[0]?.id || '')
  return (
    <Modal title={titulo} onClose={onClose} footer={<button className="btn bp" disabled={tipo === 'trabalho' && (!turno || !setor)} onClick={() => onSave(turno, setor, tipo)}>Salvar</button>}>
      <Row>
        <Field label="Situação"><select className="sel" value={tipo} onChange={e => setTipo(e.target.value)}><option value="trabalho">Trabalho</option><option value="folga">Folga</option><option value="ferias">Férias</option><option value="afastamento">Afastamento</option><option value="indisponivel">Indisponível</option></select></Field>
        {tipo === 'trabalho' && <Field label="Turno"><select className="sel" value={turno} onChange={e => setTurno(e.target.value)}>{turnos.map(t => <option key={t.id} value={t.id}>{t.nome} ({t.inicio}–{t.fim})</option>)}</select></Field>}
        {tipo === 'trabalho' && <Field label="Setor"><select className="sel" value={setor} onChange={e => setSetor(e.target.value)}>{setores.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></Field>}
      </Row>
    </Modal>
  )
}

function Comunicacao({ b, unidade, acao, aberto, setAberto }: Pick<Ctx, 'b' | 'unidade' | 'acao'> & { aberto: boolean; setAberto: (v: boolean) => void }) {
  const [marcados, setMarcados] = useState<Record<string, boolean>>({})
  const [enviando, setEnviando] = useState(false)
  const lista = b.notificacoes.filter(n => b.colaboradores.find(c => c.id === n.colaborador_id)?.unidade === unidade).sort((a, c) => c.created_at.localeCompare(a.created_at)).slice(0, 80)
  const texto = (n: (typeof lista)[number]) => {
    const c = b.colaboradores.find(x => x.id === n.colaborador_id)!
    const e = b.escalas.find(x => x.id === n.escala_id)
    const abre = n.assunto === 'troca' ? 'Sua escala mudou (troca aprovada).' : 'Sua escala foi publicada.'
    return `Olá, ${c.nome.split(' ')[0]}! ${abre}\n📅 ${e ? `${ddmm(e.inicio)} a ${ddmm(e.fim)}` : ''} · ${c.unidade}\n\nVeja e confirme pelo link:\n${linkEscala(n.token)}`
  }
  const sel = lista.filter(n => marcados[n.id])
  const enviar = () => acao(async () => {
    if (!window.confirm(`Enviar ${sel.length} mensagem(ns) de WhatsApp agora?\n\nExemplo:\n${texto(sel[0])}`)) return
    setEnviando(true)
    try {
      for (let i = 0; i < sel.length; i++) {
        const n = sel[i]
        const c = b.colaboradores.find(x => x.id === n.colaborador_id)!
        let fone = (c.whatsapp || '').replace(/\D/g, ''); if (fone.length === 10 || fone.length === 11) fone = '55' + fone
        let erro = fone ? '' : 'Sem WhatsApp no cadastro', provedor = ''
        if (!erro) {
          try {
            const r = await fetch('/api/evolution-send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: fone, message: texto(n) }) })
            const j = await r.json().catch(() => ({}))
            if (!r.ok) erro = j.error || `HTTP ${r.status}`; else provedor = j.id || ''
          } catch (e: any) { erro = e.message }
        }
        await ok(sb.from('jor_notificacoes').update({ status: erro ? 'falha' : 'enviado', erro: erro || null, provedor_id: provedor || null, mensagem: texto(n), enviado_em: erro ? null : new Date().toISOString() }).eq('id', n.id))
        // intervalo variável entre envios (evita bloqueio do número)
        if (!erro && i < sel.length - 1) await new Promise(res => setTimeout(res, 4000 + Math.random() * 7000))
      }
      setMarcados({})
    } finally { setEnviando(false) }
  }, 'Envio registrado. Confira o status de cada um.')
  const hora = (v: string | null) => v ? new Date(v).toLocaleString('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'
  return (
    <Card title="Comunicação individual (WhatsApp)" right={<button className="btn bsm bo" onClick={() => setAberto(!aberto)}>{aberto ? 'Ocultar' : `Abrir (${lista.filter(n => n.status === 'pendente').length} pendentes)`}</button>}>
      {!aberto ? <span style={{ fontSize: 12, color: 'var(--muted)' }}>Nada é enviado sem você marcar e confirmar.</span> : !lista.length ? <Vazio>Publique uma escala para gerar as mensagens.</Vazio> : <>
        <div style={{ display: 'flex', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
          <button className="btn bo bsm" onClick={() => setMarcados(Object.fromEntries(lista.filter(n => n.status !== 'enviado').map(n => [n.id, true])))}>Marcar não enviados</button>
          <button className="btn bp bsm" disabled={!sel.length || enviando} onClick={enviar}>{enviando ? 'Enviando…' : `Enviar ${sel.length} selecionado(s)`}</button>
        </div>
        <Table min={640}>
          <thead><tr><Th /><Th>Colaborador</Th><Th>Assunto</Th><Th>Envio</Th><Th>Abriu o link</Th><Th>Confirmou</Th><Th>Link</Th></tr></thead>
          <tbody>{lista.map(n => <tr key={n.id} style={{ borderTop: '1px solid var(--border)' }}>
            <Td><input type="checkbox" checked={!!marcados[n.id]} onChange={e => setMarcados({ ...marcados, [n.id]: e.target.checked })} /></Td>
            <Td bold>{b.colaboradores.find(c => c.id === n.colaborador_id)?.nome}</Td><Td>{n.assunto}</Td>
            <Td cor={n.status === 'falha' ? COR.vermelho : undefined}>{n.status === 'enviado' ? hora(n.enviado_em) : n.status === 'falha' ? `Falha: ${n.erro}` : 'Pendente'}</Td>
            <Td>{hora(n.lido_em)}</Td><Td cor={n.confirmado_em ? COR.verde : undefined}>{hora(n.confirmado_em)}</Td>
            <Td><button className="btn bo bsm" onClick={() => navigator.clipboard.writeText(linkEscala(n.token))}>Copiar</button></Td>
          </tr>)}</tbody>
        </Table>
      </>}
    </Card>
  )
}
