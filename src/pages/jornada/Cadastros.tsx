import { useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { DIAS, ddmm, ddmmaaaa, hojeRecife, segundaDe, addDias, datasEntre } from '../../lib/jornada'
import { Card, Field, Modal, Row, Table, Tabs, Td, Th, Vazio, COR } from '../beneficiamento/ui'
import { NOME_PAPEL, ok, sb } from './dados'
import type { Colaborador, ContratoRow, Papel } from './dados'
import type { Ctx } from './JornadaPage'

type Sec = 'pessoas' | 'estrutura' | 'dimensionamento' | 'vendas' | 'regras' | 'acessos' | 'fechamento' | 'auditoria'

export default function CadastrosTab(ctx: Ctx) {
  const { papel } = ctx
  const [sec, setSec] = useState<Sec>('pessoas')
  const rh = papel === 'admin' || papel === 'rh'
  const secs: { id: Sec; l: string }[] = [
    { id: 'pessoas', l: 'Colaboradores' }, { id: 'estrutura', l: 'Setores e turnos' }, { id: 'dimensionamento', l: 'Dimensionamento' }, { id: 'vendas', l: 'Vendas' },
    ...(rh ? [{ id: 'regras' as Sec, l: 'Regras e pesos' }] : []), ...(papel === 'admin' ? [{ id: 'acessos' as Sec, l: 'Acessos' }] : []),
    ...(rh ? [{ id: 'fechamento' as Sec, l: 'Fechamento' }, { id: 'auditoria' as Sec, l: 'Auditoria' }] : []),
  ]
  return (
    <div>
      <Tabs tabs={secs} value={sec} onChange={setSec} />
      {sec === 'pessoas' && <Pessoas {...ctx} />}
      {sec === 'estrutura' && <Estrutura {...ctx} />}
      {sec === 'dimensionamento' && <Dimensionamento key={ctx.unidade} {...ctx} />}
      {sec === 'vendas' && <Vendas key={ctx.unidade} {...ctx} />}
      {sec === 'regras' && <Regras {...ctx} />}
      {sec === 'acessos' && <Acessos {...ctx} />}
      {sec === 'fechamento' && <Fechamentos {...ctx} />}
      {sec === 'auditoria' && <Auditoria {...ctx} />}
    </div>
  )
}

const Txt = ({ label, v, set, type = 'text', w }: { label: string; v: string | number; set: (v: string) => void; type?: string; w?: number }) =>
  <Field label={label} w={w}><input className="inp" type={type} style={{ width: '100%' }} value={v} onChange={e => set(e.target.value)} /></Field>
const Check = ({ v, set, children }: { v: boolean; set: (v: boolean) => void; children: ReactNode }) =>
  <label style={{ fontSize: 12.5, display: 'flex', gap: 5, alignItems: 'center', alignSelf: 'end', paddingBottom: 8 }}><input type="checkbox" checked={v} onChange={e => set(e.target.checked)} />{children}</label>

// ───────────── colaboradores + contrato + indisponibilidade ─────────────
function Pessoas({ b, papel, unidade, unidades, acao }: Ctx) {
  const rh = papel === 'admin' || papel === 'rh'
  const [edit, setEdit] = useState<Colaborador | 'novo' | null>(null)
  const gente = b.colaboradores.filter(c => c.unidade === unidade)
  const importar = () => acao(async () => {
    const lista = await ok<any[]>(sb.from('colaboradores').select('nome,func,setor,loja').eq('loja', unidade))
    const novos = (lista || []).filter(x => x.nome && !b.colaboradores.some(c => c.nome.trim().toLowerCase() === x.nome.trim().toLowerCase()))
    if (!novos.length) throw new Error('Nenhum nome novo desta unidade no cadastro da Gamificação.')
    if (!window.confirm(`Importar ${novos.length} colaborador(es): ${novos.map(n => n.nome).join(', ')}?`)) return
    await ok(sb.from('jor_colaboradores').insert(novos.map(n => ({ nome: n.nome.trim(), cargo: n.func, unidade, setor_id: b.setores.find(s => s.unidade === unidade && s.nome.toLowerCase() === String(n.setor || '').toLowerCase())?.id || null }))))
  }, 'Importação concluída. Complete setor e contrato.')
  return (
    <Card title={`Colaboradores — ${unidade} (${gente.filter(c => c.ativo).length} ativos)`} right={<>
      <button className="btn bo bsm" onClick={importar}>Importar da Gamificação</button>
      <button className="btn bp bsm" onClick={() => setEdit('novo')}>+ Novo</button>
    </>}>
      {!gente.length ? <Vazio>Nenhum colaborador. Comece por setores e turnos, depois cadastre a equipe.</Vazio> : (
        <Table min={680}>
          <thead><tr><Th>Nome</Th><Th>Cargo</Th><Th>Setor</Th><Th>Contrato</Th><Th>WhatsApp</Th><Th>Login</Th><Th /></tr></thead>
          <tbody>{gente.map(c => { const ct = b.contratos.find(x => x.colaborador_id === c.id); return <tr key={c.id} style={{ borderTop: '1px solid var(--border)', opacity: c.ativo ? 1 : .5 }}>
            <Td bold>{c.nome}</Td><Td>{c.cargo || '—'}</Td><Td>{b.setores.find(s => s.id === c.setor_id)?.nome || <span style={{ color: COR.vermelho }}>sem setor</span>}</Td>
            <Td>{ct ? `${ct.tipo} ${ct.regime}` : <span style={{ color: '#B45309' }}>pendente</span>}</Td><Td>{c.whatsapp ? '✓' : '—'}</Td><Td>{c.user_id ? '✓' : '—'}</Td>
            <Td><button className="btn bo bsm" onClick={() => setEdit(c)}>Editar</button></Td>
          </tr> })}</tbody>
        </Table>
      )}
      {edit && <FichaColab b={b} rh={rh} unidade={unidade} unidades={unidades} acao={acao} c={edit === 'novo' ? null : edit} onClose={() => setEdit(null)} />}
    </Card>
  )
}

function FichaColab({ b, rh, unidade, unidades, acao, c, onClose }: Pick<Ctx, 'b' | 'unidade' | 'unidades' | 'acao'> & { rh: boolean; c: Colaborador | null; onClose: () => void }) {
  const [f, setF] = useState<any>(c || { nome: '', unidade, matricula: '', cargo: '', setor_id: '', setores_extras: [], competencias: [], whatsapp: '', admissao: '', user_id: '', ativo: true })
  const atual = c ? b.contratos.find(x => x.colaborador_id === c.id) : undefined
  const [ct, setCt] = useState<Omit<ContratoRow, 'colaborador_id'>>(atual || { tipo: 'clt', regime: '5x2', jornada_semanal_min: 2640, jornada_diaria_min: 528, salario: 0, encargos_pct: 0, beneficios: 0, usa_banco_horas: false, acordo_banco: '' })
  const [perfis, setPerfis] = useState<{ id: string; name: string }[]>([])
  const [ind, setInd] = useState({ inicio: '', fim: '', tipo: 'ferias' })
  useEffect(() => { sb.from('profiles').select('id,name').eq('status', 'active').order('name').then(({ data }: any) => setPerfis(data || [])) }, [])
  const set = (k: string) => (v: any) => setF((x: any) => ({ ...x, [k]: v }))
  const setores = b.setores.filter(s => s.unidade === f.unidade && s.ativo)
  const alterna = (k: 'setores_extras' | 'competencias', id: string) => set(k)(f[k].includes(id) ? f[k].filter((x: string) => x !== id) : [...f[k], id])

  const salvar = () => acao(async () => {
    const reg = { nome: f.nome.trim(), unidade: f.unidade, matricula: f.matricula || null, cargo: f.cargo || null, setor_id: f.setor_id || null, setores_extras: f.setores_extras, competencias: f.competencias, whatsapp: f.whatsapp || null, admissao: f.admissao || null, user_id: f.user_id || null, ativo: f.ativo }
    const salvo = await ok<any>(c ? sb.from('jor_colaboradores').update(reg).eq('id', c.id).select().single() : sb.from('jor_colaboradores').insert(reg).select().single())
    if (rh) {
      const { id: _id, ...dados } = ct as any
      await ok(sb.from('jor_contratos').upsert({ ...dados, colaborador_id: salvo.id }, { onConflict: 'colaborador_id' }))
    }
    onClose()
  }, 'Cadastro salvo.')

  const indisp = c ? b.indisp.filter(i => i.colaborador_id === c.id && i.fim >= hojeRecife()) : []
  const num = (k: 'salario' | 'encargos_pct' | 'beneficios', label: string) => <Txt label={label} type="number" w={130} v={ct[k] || ''} set={v => setCt({ ...ct, [k]: Number(v) })} />
  return (
    <Modal title={c ? c.nome : 'Novo colaborador'} onClose={onClose} footer={<button className="btn bp" disabled={!f.nome.trim()} onClick={salvar}>Salvar</button>}>
      <Row><Txt label="Nome" v={f.nome} set={set('nome')} /><Txt label="Matrícula" w={110} v={f.matricula || ''} set={set('matricula')} /><Txt label="Cargo" v={f.cargo || ''} set={set('cargo')} /></Row>
      <Row>
        <Field label="Unidade"><select className="sel" value={f.unidade} onChange={e => setF({ ...f, unidade: e.target.value, setor_id: '', setores_extras: [] })}>{unidades.map(u => <option key={u}>{u}</option>)}</select></Field>
        <Field label="Setor principal"><select className="sel" value={f.setor_id || ''} onChange={e => set('setor_id')(e.target.value)}><option value="">—</option>{setores.map(s => <option key={s.id} value={s.id}>{s.nome}</option>)}</select></Field>
        <Txt label="WhatsApp (DDD + número)" v={f.whatsapp || ''} set={set('whatsapp')} />
        <Txt label="Admissão" type="date" w={150} v={f.admissao || ''} set={set('admissao')} />
      </Row>
      <Row>
        <Field label="Login no painel (para marcar o próprio ponto)"><select className="sel" value={f.user_id || ''} onChange={e => set('user_id')(e.target.value)}><option value="">Sem login</option>{perfis.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        <Check v={f.ativo} set={set('ativo')}>Ativo</Check>
      </Row>
      {setores.length > 1 && <Row><Field label="Também habilitado em"><div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 12.5 }}>{setores.filter(s => s.id !== f.setor_id).map(s => <label key={s.id}><input type="checkbox" checked={f.setores_extras.includes(s.id)} onChange={() => alterna('setores_extras', s.id)} /> {s.nome}</label>)}</div></Field></Row>}
      {b.competencias.length > 0 && <Row><Field label="Competências"><div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', fontSize: 12.5 }}>{b.competencias.map(s => <label key={s.id}><input type="checkbox" checked={f.competencias.includes(s.id)} onChange={() => alterna('competencias', s.id)} /> {s.nome}</label>)}</div></Field></Row>}

      {rh ? <>
        <b style={{ fontSize: 13 }}>Contrato</b>
        <Row>
          <Field label="Tipo" w={140}><select className="sel" value={ct.tipo} onChange={e => setCt({ ...ct, tipo: e.target.value })}>{['clt', 'experiencia', 'parcial', 'intermitente', 'estagio', 'diarista'].map(t => <option key={t}>{t}</option>)}</select></Field>
          <Field label="Regime" w={100}><select className="sel" value={ct.regime} onChange={e => setCt({ ...ct, regime: e.target.value })}><option>5x2</option><option>6x1</option><option>outro</option></select></Field>
          <Txt label="Horas por semana" type="number" w={130} v={ct.jornada_semanal_min / 60} set={v => setCt({ ...ct, jornada_semanal_min: Math.round(Number(v) * 60) })} />
          <Txt label="Minutos por dia" type="number" w={130} v={ct.jornada_diaria_min} set={v => setCt({ ...ct, jornada_diaria_min: Number(v) })} />
        </Row>
        <Row>{num('salario', 'Salário (R$)')}{num('encargos_pct', 'Encargos (%)')}{num('beneficios', 'Benefícios (R$)')}<Check v={!!ct.usa_banco_horas} set={v => setCt({ ...ct, usa_banco_horas: v })}>Usa banco de horas</Check></Row>
        {ct.usa_banco_horas && <Row><Txt label="Acordo que autoriza o banco (individual, coletivo, data)" v={ct.acordo_banco || ''} set={v => setCt({ ...ct, acordo_banco: v })} /></Row>}
        {ct.regime !== '5x2' && <div style={{ fontSize: 11.5, color: '#B45309' }}>O gerador monta 5x2; para outro regime ajuste os dias manualmente no rascunho.</div>}
      </> : <div style={{ fontSize: 12, color: 'var(--muted)' }}>Contrato e salário são editados pelo RH/DP.</div>}

      {c && <>
        <b style={{ fontSize: 13, display: 'block', marginTop: 8 }}>Férias, afastamentos e indisponibilidade</b>
        {indisp.map(i => <div key={i.id} style={{ fontSize: 12.5, display: 'flex', gap: 8, padding: '3px 0' }}>{ddmmaaaa(i.inicio)} a {ddmmaaaa(i.fim)} · {i.tipo}<button className="btn bo bsm" onClick={() => acao(() => ok(sb.from('jor_indisponibilidades').delete().eq('id', i.id)), 'Removido.')}>remover</button></div>)}
        <Row>
          <Txt label="De" type="date" w={150} v={ind.inicio} set={v => setInd({ ...ind, inicio: v })} /><Txt label="Até" type="date" w={150} v={ind.fim} set={v => setInd({ ...ind, fim: v })} />
          <Field label="Tipo" w={150}><select className="sel" value={ind.tipo} onChange={e => setInd({ ...ind, tipo: e.target.value })}><option value="ferias">Férias</option><option value="afastamento">Afastamento</option><option value="indisponivel">Indisponível</option></select></Field>
          <div style={{ alignSelf: 'end' }}><button className="btn bo" disabled={!ind.inicio || ind.fim < ind.inicio} onClick={() => acao(async () => { await ok(sb.from('jor_indisponibilidades').insert({ ...ind, colaborador_id: c.id })); setInd({ inicio: '', fim: '', tipo: 'ferias' }) }, 'Período registrado.')}>Adicionar</button></div>
        </Row>
      </>}
    </Modal>
  )
}

// ───────────── setores, turnos, competências ─────────────
function Estrutura({ b, unidade, acao }: Ctx) {
  const [setor, setSetor] = useState('')
  const [comp, setComp] = useState('')
  const [t, setT] = useState({ nome: '', inicio: '', fim: '', intervalo_min: '60' })
  const setores = b.setores.filter(s => s.unidade === unidade)
  const turnos = b.turnos.filter(x => x.unidade === unidade)
  const padroes = () => acao(async () => {
    await ok(sb.from('jor_setores').upsert(['Cozinha', 'Salão', 'Caixa', 'Estoque', 'Delivery'].map(nome => ({ unidade, nome })), { onConflict: 'unidade,nome', ignoreDuplicates: true }))
    await ok(sb.from('jor_turnos').upsert([{ unidade, nome: 'Manhã', inicio: '07:00', fim: '16:48', intervalo_min: 60 }, { unidade, nome: 'Tarde', inicio: '13:00', fim: '22:48', intervalo_min: 60 }], { onConflict: 'unidade,nome', ignoreDuplicates: true }))
  }, 'Sugestões criadas. Ajuste à realidade da unidade.')
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      {!setores.length && !turnos.length && <Card><Vazio>Nada cadastrado em {unidade}. <button className="btn bp bsm" onClick={padroes}>Criar sugestões iniciais</button></Vazio></Card>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(300px,1fr))', gap: 12 }}>
        <Card title={`Setores — ${unidade}`}>
          {setores.map(s => <div key={s.id} style={{ display: 'flex', padding: '4px 0', borderBottom: '1px solid var(--border)', fontSize: 13, opacity: s.ativo ? 1 : .5 }}><span style={{ flex: 1 }}>{s.nome}</span><button className="btn bo bsm" onClick={() => acao(() => ok(sb.from('jor_setores').update({ ativo: !s.ativo }).eq('id', s.id)))}>{s.ativo ? 'desativar' : 'ativar'}</button></div>)}
          <Row><Txt label="Novo setor" v={setor} set={setSetor} /><div style={{ alignSelf: 'end' }}><button className="btn bp" disabled={!setor.trim()} onClick={() => acao(async () => { await ok(sb.from('jor_setores').insert({ unidade, nome: setor.trim() })); setSetor('') })}>Adicionar</button></div></Row>
        </Card>
        <Card title="Competências (todas as unidades)">
          {b.competencias.map(c => <div key={c.id} style={{ padding: '4px 0', borderBottom: '1px solid var(--border)', fontSize: 13 }}>{c.nome}</div>)}
          <Row><Txt label="Nova competência (ex.: chapa, sushi)" v={comp} set={setComp} /><div style={{ alignSelf: 'end' }}><button className="btn bp" disabled={!comp.trim()} onClick={() => acao(async () => { await ok(sb.from('jor_competencias').insert({ nome: comp.trim() })); setComp('') })}>Adicionar</button></div></Row>
        </Card>
      </div>
      <Card title={`Turnos — ${unidade}`}>
        {turnos.map(x => <div key={x.id} style={{ display: 'flex', gap: 8, padding: '4px 0', borderBottom: '1px solid var(--border)', fontSize: 13, opacity: x.ativo ? 1 : .5 }}><span style={{ flex: 1 }}><b>{x.nome}</b> · {x.inicio}–{x.fim} · intervalo {x.intervalo_min} min</span><button className="btn bo bsm" onClick={() => acao(() => ok(sb.from('jor_turnos').update({ ativo: !x.ativo }).eq('id', x.id)))}>{x.ativo ? 'desativar' : 'ativar'}</button></div>)}
        <Row>
          <Txt label="Nome" v={t.nome} set={v => setT({ ...t, nome: v })} /><Txt label="Início" type="time" w={120} v={t.inicio} set={v => setT({ ...t, inicio: v })} /><Txt label="Fim" type="time" w={120} v={t.fim} set={v => setT({ ...t, fim: v })} /><Txt label="Intervalo (min)" type="number" w={120} v={t.intervalo_min} set={v => setT({ ...t, intervalo_min: v })} />
          <div style={{ alignSelf: 'end' }}><button className="btn bp" disabled={!t.nome.trim() || !t.inicio || !t.fim} onClick={() => acao(async () => { await ok(sb.from('jor_turnos').insert({ unidade, nome: t.nome.trim(), inicio: t.inicio, fim: t.fim, intervalo_min: Number(t.intervalo_min) || 0 })); setT({ nome: '', inicio: '', fim: '', intervalo_min: '60' }) })}>Adicionar</button></div>
        </Row>
      </Card>
    </div>
  )
}

// ───────────── dimensionamento ─────────────
function Dimensionamento({ b, unidade, acao }: Ctx) {
  const setores = b.setores.filter(s => s.unidade === unidade && s.ativo)
  const turnos = b.turnos.filter(t => t.unidade === unidade && t.ativo !== false)
  const chave = (s: string, t: string, d: number) => `${s}|${t}|${d}`
  const [v, setV] = useState<Record<string, number>>(() => Object.fromEntries(b.dim.filter(d => d.unidade === unidade).map(d => [chave(d.setor_id, d.turno_id, d.dia_semana), d.pessoas])))
  const salvar = () => acao(async () => {
    const regs = setores.flatMap(s => turnos.flatMap(t => DIAS.map((_, d) => ({ unidade, setor_id: s.id, turno_id: t.id, dia_semana: d, pessoas: v[chave(s.id, t.id, d)] || 0 }))))
    await ok(sb.from('jor_dimensionamento').upsert(regs, { onConflict: 'unidade,setor_id,turno_id,dia_semana' }))
  }, 'Dimensionamento salvo.')
  if (!setores.length || !turnos.length) return <Card><Vazio>Cadastre setores e turnos primeiro.</Vazio></Card>
  const ordem = [1, 2, 3, 4, 5, 6, 0]
  return (
    <Card title={`Pessoas necessárias — ${unidade}`} right={<button className="btn bp bsm" onClick={salvar}>Salvar</button>}>
      <Table min={640}>
        <thead><tr><Th>Setor</Th><Th>Turno</Th>{ordem.map(d => <Th key={d} right>{DIAS[d]}</Th>)}</tr></thead>
        <tbody>{setores.flatMap(s => turnos.map(t => <tr key={s.id + t.id} style={{ borderTop: '1px solid var(--border)' }}>
          <Td bold>{s.nome}</Td><Td>{t.nome}</Td>
          {ordem.map(d => <Td key={d} right><input className="inp" type="number" min={0} style={{ width: 52, textAlign: 'right' }} value={v[chave(s.id, t.id, d)] || ''} onChange={e => setV({ ...v, [chave(s.id, t.id, d)]: Math.max(0, Math.round(Number(e.target.value))) })} /></Td>)}
        </tr>))}</tbody>
      </Table>
      <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 6 }}>Total na semana: {Object.values(v).reduce((s, n) => s + n, 0)} turnos → cerca de {Math.ceil(Object.values(v).reduce((s, n) => s + n, 0) / (7 - b.regras.folgas_semana))} pessoas em 5x2.</div>
    </Card>
  )
}

// ───────────── previsão e faturamento ─────────────
function Vendas({ b, unidade, acao }: Ctx) {
  const [sem, setSem] = useState(segundaDe(hojeRecife()))
  const dias = datasEntre(sem, addDias(sem, 6))
  const [ref, setRef] = useState<number[]>(b.config.ref_vendas?.[unidade] || Array(7).fill(0))
  const [edit, setEdit] = useState<Record<string, { previsto?: string; realizado?: string }>>({})
  const val = (d: string, k: 'previsto' | 'realizado') => edit[d]?.[k] ?? String(b.vendas.find(x => x.unidade === unidade && x.data === d)?.[k] ?? '')
  const salvar = () => acao(async () => {
    const n = (s: string) => s === '' ? null : Number(s)
    const regs = Object.keys(edit).map(d => ({ unidade, data: d, previsto: n(val(d, 'previsto')), realizado: n(val(d, 'realizado')) }))
    if (regs.length) await ok(sb.from('jor_vendas_dia').upsert(regs, { onConflict: 'unidade,data' }))
    if (['admin', 'rh'].includes(b.eu!.papel)) await ok(sb.from('jor_config').update({ dados: { ...b.config, ref_vendas: { ...b.config.ref_vendas, [unidade]: ref } } }).eq('id', 1))
    setEdit({})
  }, 'Vendas salvas.')
  return (
    <Card title={`Previsão e faturamento — ${unidade}`} right={<><button className="btn bo bsm" onClick={() => setSem(addDias(sem, -7))}>‹</button><b style={{ fontSize: 12 }}>semana de {ddmm(sem)}</b><button className="btn bo bsm" onClick={() => setSem(addDias(sem, 7))}>›</button><button className="btn bp bsm" onClick={salvar}>Salvar</button></>}>
      <Table min={420}>
        <thead><tr><Th>Dia</Th><Th right>Referência (dia normal, R$)</Th><Th right>Previsto (R$)</Th><Th right>Realizado (R$)</Th></tr></thead>
        <tbody>{dias.map(d => { const w = new Date(d + 'T12:00:00Z').getUTCDay(); return <tr key={d} style={{ borderTop: '1px solid var(--border)' }}>
          <Td bold>{DIAS[w]} {ddmm(d)}</Td>
          <Td right><input className="inp" type="number" style={{ width: 110 }} disabled={!['admin', 'rh'].includes(b.eu!.papel)} value={ref[w] || ''} onChange={e => setRef(ref.map((x, i) => i === w ? Number(e.target.value) : x))} /></Td>
          {(['previsto', 'realizado'] as const).map(k => <Td key={k} right><input className="inp" type="number" style={{ width: 110 }} value={val(d, k)} onChange={e => setEdit({ ...edit, [d]: { ...edit[d], [k]: e.target.value } })} /></Td>)}
        </tr> })}</tbody>
      </Table>
      <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 6 }}>Previsto acima da referência aumenta as vagas do dia na mesma proporção (entre metade e o dobro). O realizado serve para o custo de mão de obra por real vendido.</div>
    </Card>
  )
}

// ───────────── regras CLT/convenção e pesos ─────────────
const CAMPOS: [string, string][] = [
  ['interjornada_min', 'Descanso entre jornadas (min)'], ['intrajornada_min', 'Intervalo acima de 6h (min)'], ['max_extra_dia', 'Extra máxima por dia (min)'],
  ['max_dias_consecutivos', 'Máx. dias seguidos'], ['folgas_semana', 'Folgas por semana'], ['max_domingos_seguidos', 'Máx. domingos seguidos'],
  ['tolerancia_marcacao', 'Tolerância por marcação (min)'], ['tolerancia_dia', 'Tolerância no dia (min)'], ['max_fora_min', 'Tempo fora aceitável (min)'],
  ['banco_validade_meses', 'Validade do banco (meses)'], ['adicional_extra_pct', 'Adicional de extra (%)'], ['divisor_horas', 'Divisor mensal de horas'],
]
function Regras({ b, acao }: Ctx) {
  const [r, setR] = useState<any>(b.regras)
  const [p, setP] = useState(b.pesos)
  const [fer, setFer] = useState(b.regras.feriados.map(ddmmaaaa).join(', '))
  const salvar = () => acao(async () => {
    const feriados = fer.split(/[,\n;]+/).map(x => x.trim()).filter(Boolean).map(x => { const m = x.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); if (!m) throw new Error('Feriado inválido: ' + x); return `${m[3]}-${m[2]}-${m[1]}` })
    await ok(sb.from('jor_config').update({ dados: { ...b.config, regras: { ...r, feriados }, pesos: p } }).eq('id', 1))
  }, 'Regras salvas.')
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <Card title="Parâmetros de jornada" right={<button className="btn bp bsm" onClick={salvar}>Salvar</button>}>
        <div style={{ fontSize: 12, background: '#FEF3C7', color: '#92400E', padding: '7px 10px', borderRadius: 8, marginBottom: 10 }}>Valores iniciais de referência da CLT. Confirme com o DP/contador a convenção coletiva das unidades antes de usar para valer.</div>
        <Row>{CAMPOS.map(([k, l]) => <Txt key={k} label={l} type="number" w={200} v={r[k]} set={v => setR({ ...r, [k]: Number(v) })} />)}</Row>
        <Field label="Feriados (dd/mm/aaaa, separados por vírgula)"><textarea className="inp" rows={2} style={{ width: '100%' }} value={fer} onChange={e => setFer(e.target.value)} /></Field>
      </Card>
      <Card title="Peso de cada desvio no score (0–100)">
        <Row>{Object.entries(p).map(([k, v]) => <Txt key={k} label={k.replace(/_/g, ' ')} type="number" w={190} v={v} set={x => setP({ ...p, [k]: Number(x) })} />)}</Row>
      </Card>
    </div>
  )
}

// ───────────── acessos ─────────────
function Acessos({ unidades, acao, b }: Ctx) {
  const [acessos, setAcessos] = useState<any[]>([])
  const [perfis, setPerfis] = useState<{ id: string; name: string; email: string }[]>([])
  const [f, setF] = useState<{ user: string; papel: Papel; unidade: string }>({ user: '', papel: 'colaborador', unidade: '' })
  const ler = () => sb.from('jor_acessos').select('*').order('nome').then(({ data }: any) => setAcessos(data || []))
  useEffect(() => { ler(); sb.from('profiles').select('id,name,email').eq('status', 'active').order('name').then(({ data }: any) => setPerfis(data || [])) }, [b])
  const precisaUnidade = f.papel === 'gerente' || f.papel === 'lider'
  return (
    <Card title="Quem acessa o módulo">
      <Row>
        <Field label="Usuário do painel"><select className="sel" value={f.user} onChange={e => setF({ ...f, user: e.target.value })}><option value="">Escolha…</option>{perfis.map(p => <option key={p.id} value={p.id}>{p.name} — {p.email}</option>)}</select></Field>
        <Field label="Perfil" w={160}><select className="sel" value={f.papel} onChange={e => setF({ ...f, papel: e.target.value as Papel })}>{Object.entries(NOME_PAPEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        {precisaUnidade && <Field label="Unidade" w={160}><select className="sel" value={f.unidade} onChange={e => setF({ ...f, unidade: e.target.value })}><option value="">Escolha…</option>{unidades.map(u => <option key={u}>{u}</option>)}<option>Todas</option></select></Field>}
        <div style={{ alignSelf: 'end' }}><button className="btn bp" disabled={!f.user || (precisaUnidade && !f.unidade)} onClick={() => acao(async () => {
          if (f.user === b.eu!.user_id) throw new Error('Não altere o seu próprio acesso.')
          await ok(sb.from('jor_acessos').upsert({ user_id: f.user, papel: f.papel, unidade: precisaUnidade ? f.unidade : null, nome: perfis.find(p => p.id === f.user)?.name, ativo: true }))
          setF({ ...f, user: '' }); await ler()
        }, 'Acesso liberado.')}>Liberar</button></div>
      </Row>
      <Table min={460}>
        <thead><tr><Th>Nome</Th><Th>Perfil</Th><Th>Unidade</Th><Th /></tr></thead>
        <tbody>{acessos.map(a => <tr key={a.user_id} style={{ borderTop: '1px solid var(--border)', opacity: a.ativo ? 1 : .5 }}><Td bold>{a.nome}</Td><Td>{NOME_PAPEL[a.papel as Papel]}</Td><Td>{a.unidade || '—'}</Td>
          <Td>{a.user_id !== b.eu!.user_id && <button className="btn bo bsm" onClick={() => acao(async () => { await ok(sb.from('jor_acessos').update({ ativo: !a.ativo }).eq('user_id', a.user_id)); await ler() })}>{a.ativo ? 'Bloquear' : 'Reativar'}</button>}</Td></tr>)}</tbody>
      </Table>
      <div style={{ fontSize: 11.5, color: 'var(--muted)', marginTop: 6 }}>Atestados aparecem só para Administrador, RH/DP, gerente da unidade e o próprio colaborador. Salário não aparece para líder.</div>
    </Card>
  )
}

// ───────────── fechamento de período ─────────────
function Fechamentos({ b, unidade, acao }: Ctx) {
  const [ini, setIni] = useState('')
  const [fim, setFim] = useState('')
  const lista = b.fechamentos.filter(f => f.unidade === unidade).sort((a, c) => c.inicio.localeCompare(a.inicio))
  const fechar = () => acao(async () => {
    const pend = b.solicitacoes.filter(s => s.status === 'pendente' && s.data >= ini && s.data <= fim && b.colaboradores.find(c => c.id === s.colaborador_id)?.unidade === unidade).length
    const semDestino = b.jornadas.filter(j => j.destino === 'pendente' && (j.extra_min || j.deficit_min) && j.data >= ini && j.data <= fim && b.colaboradores.find(c => c.id === j.colaborador_id)?.unidade === unidade).length
    if (!window.confirm(`Fechar ${ddmmaaaa(ini)} a ${ddmmaaaa(fim)} em ${unidade}?${pend ? `\n⚠ ${pend} solicitação(ões) pendente(s).` : ''}${semDestino ? `\n⚠ ${semDestino} dia(s) com extra/falta sem destino.` : ''}`)) return
    await ok(sb.from('jor_fechamentos').insert({ unidade, inicio: ini, fim }))
  }, 'Fechamento registrado.')
  return (
    <Card title={`Fechamento de período — ${unidade}`}>
      <Row><Txt label="De" type="date" w={160} v={ini} set={setIni} /><Txt label="Até" type="date" w={160} v={fim} set={setFim} /><div style={{ alignSelf: 'end' }}><button className="btn bp" disabled={!ini || fim < ini} onClick={fechar}>🔒 Fechar período</button></div></Row>
      <div style={{ fontSize: 11.5, color: 'var(--muted)', marginBottom: 8 }}>Fechado, o banco de dados recusa ponto, ajuste, ocorrência, saída e banco de horas desse intervalo.</div>
      {!lista.length ? <Vazio>Nenhum período fechado.</Vazio> : lista.map(f => <div key={f.id} style={{ display: 'flex', gap: 8, padding: '5px 0', borderBottom: '1px solid var(--border)', fontSize: 13, alignItems: 'center' }}>
        <span style={{ flex: 1 }}>{ddmmaaaa(f.inicio)} a {ddmmaaaa(f.fim)} · <b>{f.status}</b>{f.motivo ? ` · ${f.motivo}` : ''}</span>
        {f.status === 'fechado' && <button className="btn bo bsm" onClick={() => { const m = window.prompt('Motivo da reabertura:'); if (m?.trim()) acao(() => ok(sb.from('jor_fechamentos').update({ status: 'reaberto', motivo: m.trim(), reaberto_em: new Date().toISOString() }).eq('id', f.id)), 'Período reaberto.') }}>Reabrir</button>}
      </div>)}
    </Card>
  )
}

// ───────────── auditoria ─────────────
function Auditoria({ b }: Ctx) {
  const [lista, setLista] = useState<any[]>([])
  const [tab, setTab] = useState('')
  const [aberto, setAberto] = useState<number | null>(null)
  useEffect(() => {
    let q = sb.from('jor_auditoria').select('*').order('id', { ascending: false }).limit(200)
    if (tab) q = q.eq('tabela', tab)
    q.then(({ data }: any) => setLista(data || []))
  }, [tab, b])
  const resumo = (a: any) => {
    const antes = a.antes || {}, depois = a.depois || {}
    const chaves = a.acao === 'UPDATE' ? Object.keys(depois).filter(k => JSON.stringify(antes[k]) !== JSON.stringify(depois[k])) : []
    const quem = b.colaboradores.find(c => c.id === (depois.colaborador_id || antes.colaborador_id || (a.tabela === 'jor_colaboradores' ? a.registro_id : '')))?.nome
    return [quem, chaves.filter(k => k !== 'updated_at').join(', ')].filter(Boolean).join(' · ')
  }
  return (
    <Card title="Auditoria (últimos 200 registros)" right={<select className="sel" style={{ width: 'auto' }} value={tab} onChange={e => setTab(e.target.value)}><option value="">Tudo</option>{['jor_ponto_marcacoes', 'jor_escalas', 'jor_solicitacoes', 'jor_banco_horas_mov', 'jor_ocorrencias', 'jor_colaboradores', 'jor_contratos', 'jor_fechamentos', 'jor_acessos', 'jor_config'].map(t => <option key={t} value={t}>{t.slice(4).replace(/_/g, ' ')}</option>)}</select>}>
      {!lista.length ? <Vazio>Sem registros.</Vazio> : (
        <Table min={720}>
          <thead><tr><Th>Quando</Th><Th>Quem</Th><Th>Onde</Th><Th>Ação</Th><Th>O que mudou</Th><Th>Motivo</Th><Th /></tr></thead>
          <tbody>{lista.map(a => [<tr key={a.id} style={{ borderTop: '1px solid var(--border)' }}>
            <Td>{new Date(a.quando).toLocaleString('pt-BR', { timeZone: 'America/Recife' })}</Td><Td bold>{a.user_nome}</Td><Td>{a.tabela.slice(4).replace(/_/g, ' ')}</Td>
            <Td>{({ INSERT: 'criou', UPDATE: 'alterou', DELETE: 'apagou' } as any)[a.acao]}</Td><Td>{resumo(a)}</Td><Td>{a.motivo || '—'}</Td>
            <Td><button className="btn bo bsm" onClick={() => setAberto(aberto === a.id ? null : a.id)}>antes/depois</button></Td>
          </tr>, aberto === a.id && <tr key={a.id + 'd'}><td colSpan={7}><pre style={{ fontSize: 11, whiteSpace: 'pre-wrap', background: 'var(--bg)', padding: 8, borderRadius: 8 }}>{JSON.stringify({ antes: a.antes, depois: a.depois }, null, 1)}</pre></td></tr>])}</tbody>
        </Table>
      )}
    </Card>
  )
}
