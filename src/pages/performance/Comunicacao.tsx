import { useEffect, useMemo, useState } from 'react'
import { brl } from '../../lib/beneficiamento'
import { Card, Field, Kpi, KpiGrid, Modal, Row, Table, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { dmy, metaDoDia, ok, primeiroNome, sb } from './dados'
import type { PCtx } from './dados'

const TIPOS: [string, string][] = [['comunicado', 'Comunicado'], ['food', 'Food (orientação)'], ['rnc', 'RNC (não conformidade)'], ['tarefa', 'Tarefa'], ['operacao_padrao', 'Operação padrão'], ['observacao', 'Observação da liderança']]
const NOME_TIPO = Object.fromEntries(TIPOS)
const SETORES_COM = [['', 'Todos os setores'], ['Frente de loja', 'Frente de loja'], ['Balcão', 'Balcão'], ['Cozinha', 'Cozinha']]
interface Acesso { id: string; portal_token: string; portal_ativo: boolean; whatsapp: string | null; whatsapp_consent_em: string | null }
interface Item { id: string; tipo: string; titulo: string; texto: string | null; unidade: string; setor: string | null; colaborador_id: string | null; prazo: string | null; status: string; registrado_por: string | null; created_at: string }
interface Leitura { item_id: string; colaborador_id: string }

const linkPortal = (t: string) => `${location.origin}/portal.html?t=${t}`
const foneBR = (v: string | null) => { let f = (v || '').replace(/\D/g, ''); if (f.length === 10 || f.length === 11) f = '55' + f; return f.length >= 12 ? f : '' }
const hora = (v: string | null) => v ? new Date(v).toLocaleString('pt-BR', { timeZone: 'America/Recife', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'

export default function ComunicacaoTab({ j, p, unidade, hoje, acao, editor }: PCtx) {
  const [acessos, setAcessos] = useState<Acesso[]>([])
  const [itens, setItens] = useState<Item[]>([])
  const [leituras, setLeituras] = useState<Leitura[]>([])
  const [novo, setNovo] = useState<any>(null)
  const [tipoMsg, setTipoMsg] = useState<'performance' | 'tarefas' | 'comunicado' | 'apresentacao'>('performance')
  const [itemMsg, setItemMsg] = useState('')
  const [marcados, setMarcados] = useState<Record<string, boolean>>({})
  const [enviando, setEnviando] = useState(false)
  const [v, setV] = useState(0)
  const gente = useMemo(() => j.colaboradores.filter(c => c.unidade === unidade && c.ativo), [j.colaboradores, unidade])

  useEffect(() => {
    let vivo = true
    ;(async () => {
      const [a, i, l] = await Promise.all([
        sb.from('jor_colaboradores').select('id,portal_token,portal_ativo,whatsapp,whatsapp_consent_em').eq('unidade', unidade),
        sb.from('com_itens').select('*').eq('unidade', unidade).order('created_at', { ascending: false }).limit(300),
        sb.from('com_leituras').select('item_id,colaborador_id').limit(5000),
      ])
      if (!vivo) return
      setAcessos((a.data || []) as Acesso[]); setItens((i.data || []) as Item[]); setLeituras((l.data || []) as Leitura[])
    })()
    return () => { vivo = false }
  }, [unidade, v])
  const refresh = () => setV(x => x + 1)
  const ac = (id: string) => acessos.find(a => a.id === id)

  // ── indicadores
  const abertos = itens.filter(i => i.status === 'aberto')
  const destinatarios = (i: Item) => i.colaborador_id ? [i.colaborador_id] : gente.filter(c => !i.setor || setorNome(c.id) === i.setor).map(c => c.id)
  function setorNome(id: string) { const c = j.colaboradores.find(x => x.id === id); return j.setores.find(s => s.id === c?.setor_id)?.nome || '' }
  const lidoPor = (i: Item) => leituras.filter(l => l.item_id === i.id).length
  const naoLidos = abertos.reduce((s, i) => s + Math.max(0, destinatarios(i).length - lidoPor(i)), 0)
  const tarefasPend = abertos.filter(i => i.tipo === 'tarefa').length
  const msgs = j.notificacoes.filter(n => ['performance', 'tarefas', 'comunicado'].includes(n.assunto) && j.colaboradores.find(c => c.id === n.colaborador_id)?.unidade === unidade)
  const comFone = gente.filter(c => foneBR(ac(c.id)?.whatsapp ?? c.whatsapp)).length
  const comConsent = gente.filter(c => ac(c.id)?.whatsapp_consent_em).length

  // ── ações de cadastro
  const consentimento = (id: string, dar: boolean) => acao(async () => {
    await ok(sb.from('jor_colaboradores').update({ whatsapp_consent_em: dar ? new Date().toISOString() : null }).eq('id', id)); refresh()
  }, dar ? 'Consentimento registrado.' : 'Consentimento removido: ele deixa de receber mensagens.')
  const alternarPortal = (id: string, ativo: boolean) => acao(async () => { await ok(sb.from('jor_colaboradores').update({ portal_ativo: ativo }).eq('id', id)); refresh() }, ativo ? 'Acesso liberado.' : 'Acesso bloqueado.')
  const novoLink = (id: string) => acao(async () => {
    if (!window.confirm('Gerar um novo link? O link atual deixa de funcionar e o colaborador precisa receber o novo.')) return
    await ok(sb.rpc('portal_novo_link', { p_colab: id })); refresh()
  }, 'Novo link gerado.')
  const copiar = (t: string) => { navigator.clipboard.writeText(linkPortal(t)); }

  const salvarItem = () => acao(async () => {
    if (!novo.titulo.trim()) throw new Error('Informe o título.')
    if (novo.tipo === 'tarefa' && !novo.colaborador_id) throw new Error('Tarefa precisa de um colaborador responsável.')
    if (['rnc', 'observacao'].includes(novo.tipo) && !novo.colaborador_id) throw new Error('RNC e observação são individuais: escolha o colaborador.')
    await ok(sb.from('com_itens').insert({ tipo: novo.tipo, titulo: novo.titulo.trim(), texto: novo.texto?.trim() || null, unidade, setor: novo.colaborador_id ? null : novo.setor || null, colaborador_id: novo.colaborador_id || null, prazo: novo.prazo || null, registrado_por: j.eu?.nome || null }))
    setNovo(null); refresh()
  }, 'Registro criado. Ele já aparece no portal do colaborador.')
  const cancelar = (id: string) => acao(async () => { if (!window.confirm('Cancelar este registro? Ele some do portal.')) return; await ok(sb.from('com_itens').update({ status: 'cancelado' }).eq('id', id)); refresh() }, 'Registro cancelado.')

  // ── mensagens de WhatsApp (sempre conferidas e confirmadas antes de enviar)
  const texto = (cid: string): string | null => {
    const c = j.colaboradores.find(x => x.id === cid); const a = ac(cid); if (!c || !a) return null
    const nome = primeiroNome(c.nome), link = linkPortal(a.portal_token)
    if (tipoMsg === 'performance') {
      const vs = p.vendas.filter(x => x.colab_id === cid && x.data === hoje && x.status === 'valida')
      const vend = vs.reduce((s, x) => s + x.valor, 0), ped = new Set(vs.map(x => x.pedido_ref || x.id)).size
      const meta = metaDoDia(p.metas, unidade, hoje, 'colaborador', 'faturamento', m => m.colab_id === cid)
      if (meta) {
        const pct = Math.round(vend / meta * 100), falta = Math.max(0, meta - vend)
        const fim = pct >= 100 ? 'Meta batida! Parabéns pelo resultado de hoje.' : pct >= 60 ? 'Você está no caminho! Continue focado para alcançar sua meta e conquistar sua premiação.' : 'Ainda dá tempo de reagir hoje. Foque no atendimento e nas vendas adicionais.'
        return `Olá, ${nome}! Confira sua performance de hoje no Amore.\n\nMeta diária: ${brl(meta)}\nVendido até agora: ${brl(vend)}\nAtingimento: ${pct}%\n${falta > 0 ? `Falta para sua meta: ${brl(falta)}` : 'Meta atingida!'}${ped ? `\nVendas: ${ped} · Ticket médio: ${brl(vend / ped)}` : ''}\n\n${fim}\n\nVeja tudo no seu portal:\n${link}`
      }
      return `Olá, ${nome}! Seu resultado de hoje no Amore: ${brl(vend)}${ped ? ` em ${ped} venda(s)` : ''}.\n\nAinda não há meta diária cadastrada para você.\n\nSeu portal:\n${link}`
    }
    if (tipoMsg === 'tarefas') {
      const t = abertos.filter(i => i.tipo === 'tarefa' && i.colaborador_id === cid)
      if (!t.length) return null
      return `Olá, ${nome}! Você tem ${t.length} tarefa(s) pendente(s):\n${t.slice(0, 5).map(x => `• ${x.titulo}${x.prazo ? ` (até ${dmy(x.prazo)})` : ''}`).join('\n')}\n\nVeja e conclua no portal:\n${link}`
    }
    if (tipoMsg === 'apresentacao') return `Olá, ${nome}! Preparamos uma apresentação do ${/flow/i.test(String(c.unidade || '')) ? 'Flow' : 'Amore'} Performance só para você: sua meta, como funcionam os 100 pontos do dia e a premiação da equipe, com um simulador para você entender sua parte.\n\nVeja aqui:\n${location.origin}/apresentacao-performance.html?t=${a.portal_token}`
    const it = itens.find(x => x.id === itemMsg); if (!it || !destinatarios(it).includes(cid)) return null
    return `Olá, ${nome}! Novo ${NOME_TIPO[it.tipo]?.toLowerCase() || 'registro'}: *${it.titulo}*.\n\nLeia no seu portal:\n${link}`
  }
  const elegiveis = gente.filter(c => { const a = ac(c.id); return a && a.portal_ativo && a.whatsapp_consent_em && foneBR(a.whatsapp || c.whatsapp) })
  const lista = elegiveis.map(c => ({ c, t: texto(c.id) })).filter(x => x.t)
  const sel = lista.filter(x => marcados[x.c.id])
  const assunto = tipoMsg

  const enviar = () => acao(async () => {
    if (!window.confirm(`Enviar ${sel.length} mensagem(ns) de WhatsApp agora?\n\nExemplo (${sel[0].c.nome}):\n\n${sel[0].t}`)) return
    setEnviando(true)
    try {
      for (let i = 0; i < sel.length; i++) {
        const { c, t } = sel[i]; const a = ac(c.id)!
        const fone = foneBR(a.whatsapp || c.whatsapp)
        const reg = await ok<any[]>(sb.from('jor_notificacoes').insert({ colaborador_id: c.id, assunto, mensagem: t, status: 'pendente' }).select('id'))
        let erro = '', provedor = ''
        try {
          const r = await fetch('/api/evolution-send', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ phone: fone, message: t }) })
          const jj = await r.json().catch(() => ({}))
          if (!r.ok) erro = jj.error || `HTTP ${r.status}`; else provedor = jj.id || ''
        } catch (e: any) { erro = e.message }
        await ok(sb.from('jor_notificacoes').update({ status: erro ? 'falha' : 'enviado', erro: erro || null, provedor_id: provedor || null, enviado_em: erro ? null : new Date().toISOString() }).eq('id', reg[0].id))
        if (!erro && i < sel.length - 1) await new Promise(res => setTimeout(res, 4000 + Math.random() * 7000))   // intervalo variável anti-bloqueio
      }
      setMarcados({})
    } finally { setEnviando(false) }
  }, 'Envio registrado. Confira o status de cada mensagem no histórico.')

  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div style={{ background: '#EFF6FF', border: '1px solid #BFDBFE', borderRadius: 10, padding: '10px 14px', fontSize: 12.5 }}>
        🔒 Cada colaborador tem um <b>link pessoal</b> (portal) que mostra só os dados dele: performance, escala, banco de horas e as informações que você registra aqui. O WhatsApp avisa e leva o link, mas <b>o portal é a fonte oficial</b>. Mensagens só saem para quem tem WhatsApp e <b>consentimento registrado</b>, e só depois da sua conferência e confirmação.
      </div>

      <KpiGrid>
        <Kpi label="Colaboradores" value={gente.length} sub={`${comFone} com WhatsApp · ${gente.length - comFone} sem telefone`} cor={COR.azul} />
        <Kpi label="Consentimento WhatsApp" value={comConsent} sub={`${gente.length - comConsent} sem consentimento`} cor={COR.verde} />
        <Kpi label="Mensagens enviadas" value={msgs.filter(m => m.status === 'enviado').length} sub={`${msgs.filter(m => m.status === 'falha').length} falhas · ${msgs.filter(m => m.status === 'pendente').length} pendentes`} cor={COR.ouro} />
        <Kpi label="Tarefas pendentes" value={tarefasPend} cor={COR.vermelho} />
        <Kpi label="Leituras pendentes" value={naoLidos} sub="registros ainda não vistos" cor={COR.cinza} />
      </KpiGrid>

      <Card title="Portal do colaborador (cadastro e acesso)">
        {!gente.length ? <Vazio>Nenhum colaborador ativo em {unidade}. Cadastre em Montar meta ou em Escala &amp; Jornada.</Vazio> : <Table min={820}><thead><tr><Th>Colaborador</Th><Th>WhatsApp</Th><Th>Consentimento</Th><Th>Acesso</Th><Th>Link pessoal</Th></tr></thead><tbody>
          {gente.map(c => { const a = ac(c.id); const fone = foneBR(a?.whatsapp ?? c.whatsapp); return <tr key={c.id} style={{ borderTop: '1px solid var(--border)' }}>
            <Td bold>{c.nome}<div style={{ fontSize: 10.5, color: 'var(--muted)' }}>{setorNome(c.id) || 'sem setor'}{c.cargo ? ` · ${c.cargo}` : ''}</div></Td>
            <Td cor={fone ? undefined : COR.vermelho}>{fone ? `+${fone.slice(0, 2)} ${fone.slice(2, 4)} ${fone.slice(4)}` : 'sem número'}</Td>
            <Td>{a?.whatsapp_consent_em ? <><span style={{ color: COR.verde }}>✓ {dmy(a.whatsapp_consent_em.slice(0, 10))}</span> {editor && <button className="btn bo bsm" onClick={() => consentimento(c.id, false)}>Retirar</button>}</> : editor ? <button className="btn bo bsm" disabled={!fone} title={fone ? '' : 'Cadastre o WhatsApp primeiro'} onClick={() => window.confirm(`Confirma que ${primeiroNome(c.nome)} autorizou receber mensagens de trabalho por WhatsApp?`) && consentimento(c.id, true)}>Registrar</button> : '—'}</Td>
            <Td>{a?.portal_ativo === false ? <span style={{ color: COR.vermelho }}>bloqueado</span> : 'ativo'} {editor && a && <button className="btn bo bsm" onClick={() => alternarPortal(c.id, a.portal_ativo === false)}>{a.portal_ativo === false ? 'Liberar' : 'Bloquear'}</button>}</Td>
            <Td>{a ? <><button className="btn bo bsm" onClick={() => copiar(a.portal_token)}>Copiar link</button> {editor && <button className="btn bo bsm" onClick={() => novoLink(c.id)}>Novo link</button>}</> : '—'}</Td></tr> })}
        </tbody></Table>}
        <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 6 }}>O número do WhatsApp é editado em Escala &amp; Jornada → Cadastros. Quem não tem consentimento registrado não recebe mensagens, mas ainda pode abrir o portal pelo link que você entregar pessoalmente.</div>
      </Card>

      <Card title="Comunicados, RNC, tarefas e observações" right={editor && <button className="btn bp bsm" onClick={() => setNovo({ tipo: 'comunicado', titulo: '', texto: '', setor: '', colaborador_id: '', prazo: '' })}>➕ Novo registro</button>}>
        {!itens.length ? <Vazio>Nada registrado ainda. Crie um comunicado, tarefa, RNC ou observação: ele aparece no portal do colaborador.</Vazio> : <Table min={820}><thead><tr><Th>Data</Th><Th>Tipo</Th><Th>Título</Th><Th>Para</Th><Th>Prazo</Th><Th>Status</Th><Th right>Lido</Th>{editor && <Th />}</tr></thead><tbody>
          {itens.slice(0, 80).map(i => { const dest = destinatarios(i).length; return <tr key={i.id} style={{ borderTop: '1px solid var(--border)', opacity: i.status === 'cancelado' ? .5 : 1 }}>
            <Td>{hora(i.created_at)}<div style={{ fontSize: 10.5, color: 'var(--muted)' }}>{i.registrado_por || ''}</div></Td><Td>{NOME_TIPO[i.tipo]}</Td><Td bold>{i.titulo}{i.texto && <div style={{ fontSize: 11, color: 'var(--muted)', fontWeight: 400 }}>{i.texto.slice(0, 90)}</div>}</Td>
            <Td>{i.colaborador_id ? j.colaboradores.find(c => c.id === i.colaborador_id)?.nome || '—' : `Todos${i.setor ? ` · ${i.setor}` : ''}`}</Td><Td>{i.prazo ? dmy(i.prazo) : '—'}</Td>
            <Td cor={i.status === 'concluido' ? COR.verde : i.status === 'cancelado' ? COR.cinza : undefined}>{i.status}</Td><Td right>{lidoPor(i)}/{dest}</Td>
            {editor && <Td right>{i.status === 'aberto' && <button className="btn bo bsm" onClick={() => cancelar(i.id)}>Cancelar</button>}</Td>}</tr> })}
        </tbody></Table>}
      </Card>

      <Card title="Enviar por WhatsApp (você confere antes)">
        <Row>
          <Field label="Mensagem" w={240}><select className="sel" value={tipoMsg} onChange={e => { setTipoMsg(e.target.value as any); setMarcados({}) }}><option value="performance">Performance do dia</option><option value="tarefas">Tarefas pendentes</option><option value="comunicado">Aviso de novo registro</option><option value="apresentacao">Apresentação do Amore Performance (após aprovação)</option></select></Field>
          {tipoMsg === 'apresentacao' && gente[0] && ac(gente[0].id) && <div style={{ alignSelf: 'end' }}><button className="btn bo bsm" onClick={() => { navigator.clipboard.writeText(`${location.origin}/apresentacao-performance.html?t=${ac(gente[0].id)!.portal_token}&prev=1`) }}>Copiar link da prévia (para aprovação)</button></div>}
          {tipoMsg === 'comunicado' && <Field label="Qual registro"><select className="sel" value={itemMsg} onChange={e => { setItemMsg(e.target.value); setMarcados({}) }}><option value="">Escolha…</option>{abertos.map(i => <option key={i.id} value={i.id}>{NOME_TIPO[i.tipo]}: {i.titulo}</option>)}</select></Field>}
        </Row>
        {!editor ? <Vazio>Somente gestor envia mensagens.</Vazio> : !elegiveis.length ? <Vazio>Ninguém elegível: é preciso WhatsApp cadastrado, consentimento registrado e acesso ativo.</Vazio> : !lista.length ? <Vazio>Nada a enviar para esta mensagem{tipoMsg === 'comunicado' && !itemMsg ? ': escolha o registro' : ''}.</Vazio> : <>
          <div style={{ display: 'flex', gap: 8, margin: '8px 0', flexWrap: 'wrap' }}>
            <button className="btn bo bsm" onClick={() => setMarcados(Object.fromEntries(lista.map(x => [x.c.id, true])))}>Marcar todos</button>
            <button className="btn bp bsm" disabled={!sel.length || enviando} onClick={enviar}>{enviando ? 'Enviando…' : `Enviar ${sel.length} selecionado(s)`}</button>
          </div>
          <Table min={640}><thead><tr><Th /><Th>Colaborador</Th><Th>Prévia da mensagem</Th></tr></thead><tbody>
            {lista.map(({ c, t }) => <tr key={c.id} style={{ borderTop: '1px solid var(--border)' }}><Td><input type="checkbox" checked={!!marcados[c.id]} onChange={e => setMarcados({ ...marcados, [c.id]: e.target.checked })} style={{ width: 'auto' }} /></Td><Td bold>{c.nome}</Td><Td><div style={{ whiteSpace: 'pre-wrap', fontSize: 12 }}>{t}</div></Td></tr>)}
          </tbody></Table></>}
        <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 6 }}>Intervalo aleatório entre os envios para não bloquear o número. Aviso de escala e de início de jornada continuam em Escala &amp; Jornada. Lembretes automáticos agendados ainda não existem: o envio é sempre por você.</div>
      </Card>

      <Card title="Histórico de mensagens">
        {!msgs.length ? <Vazio>Nenhuma mensagem enviada por aqui ainda.</Vazio> : <Table min={640}><thead><tr><Th>Quando</Th><Th>Colaborador</Th><Th>Assunto</Th><Th>Situação</Th></tr></thead><tbody>
          {[...msgs].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 40).map(m => <tr key={m.id} style={{ borderTop: '1px solid var(--border)' }}><Td>{hora(m.enviado_em || m.created_at)}</Td><Td>{j.colaboradores.find(c => c.id === m.colaborador_id)?.nome}</Td><Td>{m.assunto}</Td><Td cor={m.status === 'falha' ? COR.vermelho : m.status === 'enviado' ? COR.verde : undefined}>{m.status === 'falha' ? `falha: ${m.erro}` : m.status}</Td></tr>)}
        </tbody></Table>}
      </Card>

      {novo && <Modal title="Novo registro" onClose={() => setNovo(null)} footer={<><button className="btn bo" onClick={() => setNovo(null)}>Cancelar</button><button className="btn bp" onClick={salvarItem}>Salvar</button></>}>
        <Row><Field label="Tipo" w={220}><select className="sel" value={novo.tipo} onChange={e => setNovo({ ...novo, tipo: e.target.value })}>{TIPOS.map(t => <option key={t[0]} value={t[0]}>{t[1]}</option>)}</select></Field>
          <Field label="Prazo (opcional)" w={170}><input className="inp" type="date" value={novo.prazo} onChange={e => setNovo({ ...novo, prazo: e.target.value })} /></Field></Row>
        <Field label="Título"><input className="inp" value={novo.titulo} onChange={e => setNovo({ ...novo, titulo: e.target.value })} /></Field>
        <Field label="Descrição"><textarea className="inp" rows={4} value={novo.texto} onChange={e => setNovo({ ...novo, texto: e.target.value })} style={{ width: '100%' }} /></Field>
        <Row><Field label="Para quem" hint="tarefa, RNC e observação são individuais"><select className="sel" value={novo.colaborador_id} onChange={e => setNovo({ ...novo, colaborador_id: e.target.value })}><option value="">Coletivo (toda a unidade ou setor)</option>{gente.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Field>
          {!novo.colaborador_id && <Field label="Setor" w={180}><select className="sel" value={novo.setor} onChange={e => setNovo({ ...novo, setor: e.target.value })}>{SETORES_COM.map(s => <option key={s[0]} value={s[0]}>{s[1]}</option>)}</select></Field>}</Row>
      </Modal>}
    </div>
  )
}
