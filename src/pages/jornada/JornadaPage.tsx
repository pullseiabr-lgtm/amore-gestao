import { useCallback, useEffect, useState } from 'react'
import { CalendarClock, RefreshCw } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import { useLoja } from '../../contexts/LojaContext'
import { useToast } from '../../hooks/useToast'
import { Card, Tabs, Vazio } from '../beneficiamento/ui'
import { NOME_PAPEL, carregarBase } from './dados'
import type { Base, Papel } from './dados'
import HojeTab from './Hoje'
import EscalaTab from './Escala'
import SolicitacoesTab from './Solicitacoes'
import PontoTab from './Ponto'
import ColaboradorTab from './Colaborador'
import IndicadoresTab from './Indicadores'
import CadastrosTab from './Cadastros'

export interface Ctx {
  b: Base; papel: Papel; unidade: string; unidades: string[]
  /** executa uma gravação, mostra o resultado e recarrega */
  acao: (fn: () => Promise<unknown>, sucesso?: string) => Promise<boolean>
  recarregar: () => Promise<void>
}

type Aba = 'hoje' | 'escala' | 'solicitacoes' | 'ponto' | 'colaborador' | 'indicadores' | 'cadastros'
const ABAS: { id: Aba; l: string; papeis: Papel[] }[] = [
  { id: 'hoje', l: '📍 Hoje', papeis: ['admin', 'rh', 'gerente', 'lider', 'diretoria'] },
  { id: 'escala', l: '🗓️ Escala', papeis: ['admin', 'rh', 'gerente', 'lider', 'diretoria'] },
  { id: 'solicitacoes', l: '🔁 Trocas e ajustes', papeis: ['admin', 'rh', 'gerente', 'lider', 'colaborador'] },
  { id: 'ponto', l: '⏱️ Ponto e banco', papeis: ['admin', 'rh', 'gerente', 'lider'] },
  { id: 'colaborador', l: '👤 Colaborador', papeis: ['admin', 'rh', 'gerente', 'lider', 'diretoria', 'colaborador'] },
  { id: 'indicadores', l: '📊 Indicadores', papeis: ['admin', 'rh', 'gerente', 'diretoria'] },
  { id: 'cadastros', l: '⚙️ Cadastros', papeis: ['admin', 'rh', 'gerente'] },
]

export default function JornadaPage() {
  const { user } = useAuth(); const { theme } = useTheme(); const { loja } = useLoja(); const { toast } = useToast()
  const [b, setB] = useState<Base | null>(null)
  const [erro, setErro] = useState('')
  const [aba, setAba] = useState<Aba | null>(null)
  const [sel, setSel] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const recarregar = useCallback(async () => {
    if (!user) return
    try { setB(await carregarBase(user.id)); setErro('') } catch (e: any) { setErro(e.message || 'Falha ao carregar') }
  }, [user?.id])
  useEffect(() => { recarregar() }, [recarregar])
  // o painel "Hoje" se atualiza sozinho
  useEffect(() => { const t = setInterval(() => { if (document.visibilityState === 'visible' && (aba === 'hoje' || aba === null)) recarregar() }, 120000); return () => clearInterval(t) }, [aba, recarregar])

  const acao = useCallback(async (fn: () => Promise<unknown>, sucesso = 'Salvo.') => {
    setOcupado(true)
    try { await fn(); await recarregar(); if (sucesso) toast(sucesso); return true }
    catch (e: any) { toast(e.message || 'Não foi possível concluir.', 'error'); await recarregar(); return false }
    finally { setOcupado(false) }
  }, [recarregar, toast])

  if (erro) return <Card title="Escala & Jornada"><Vazio>Não foi possível carregar: {erro}</Vazio></Card>
  if (!b) return <Card title="Escala & Jornada"><Vazio>Carregando…</Vazio></Card>
  if (!b.eu) return <Card title="Escala & Jornada"><Vazio>Seu login ainda não tem acesso a este módulo. Peça ao Administrador para liberar em <b>Cadastros → Acessos</b>.</Vazio></Card>

  const papel = b.eu.papel
  const todas = theme.stores?.length ? theme.stores : ['Amore CD', 'Amore Paiva', 'Flow CD']
  const unidades = ['gerente', 'lider'].includes(papel) && b.eu.unidade !== 'Todas' ? todas.filter(u => u === b.eu!.unidade)
    : papel === 'colaborador' ? (b.meuColab ? [b.meuColab.unidade] : []) : todas
  const unidade = unidades.includes(sel) ? sel : unidades.includes(loja) ? loja : unidades[0] || ''
  const abas = ABAS.filter(a => a.papeis.includes(papel))
  const atual = abas.some(a => a.id === aba) ? aba! : papel === 'colaborador' ? 'colaborador' : abas[0].id
  const ctx: Ctx = { b, papel, unidade, unidades, acao, recarregar }

  return (
    <div>
      <div style={{ background: 'linear-gradient(135deg,var(--bordo-d),var(--bordo))', borderRadius: 12, padding: '14px 18px', marginBottom: 12, color: '#fff', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <CalendarClock size={24} />
        <div style={{ flex: 1, minWidth: 200 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#fff' }}>Escala Inteligente e Gestão de Jornada</h2>
          <div style={{ fontSize: 12, opacity: .88 }}>Escala → alterações aprovadas → ponto → banco de horas → ocorrências → indicadores · {NOME_PAPEL[papel]}</div>
        </div>
        {unidades.length > 1 && <select className="sel" value={unidade} onChange={e => setSel(e.target.value)} style={{ color: '#222', width: 'auto' }}>{unidades.map(u => <option key={u}>{u}</option>)}</select>}
        {unidades.length === 1 && <b style={{ fontSize: 13 }}>{unidade}</b>}
        <button className="btn bo" onClick={recarregar} title="Atualizar" style={{ background: 'transparent', borderColor: 'rgba(255,255,255,.4)', color: '#fff', padding: '8px 11px' }}><RefreshCw size={15} className={ocupado ? 'spin' : ''} /></button>
      </div>
      <Tabs tabs={abas} value={atual} onChange={setAba} />
      {atual === 'hoje' && <HojeTab {...ctx} />}
      {atual === 'escala' && <EscalaTab key={unidade} {...ctx} />}
      {atual === 'solicitacoes' && <SolicitacoesTab {...ctx} />}
      {atual === 'ponto' && <PontoTab {...ctx} />}
      {atual === 'colaborador' && <ColaboradorTab {...ctx} />}
      {atual === 'indicadores' && <IndicadoresTab {...ctx} />}
      {atual === 'cadastros' && <CadastrosTab {...ctx} />}
    </div>
  )
}
