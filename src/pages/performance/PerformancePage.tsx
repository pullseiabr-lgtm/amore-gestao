import { useCallback, useEffect, useState } from 'react'
import { RefreshCw, Trophy } from 'lucide-react'
import { useAuth } from '../../contexts/AuthContext'
import { useTheme } from '../../contexts/ThemeContext'
import { useLoja } from '../../contexts/LojaContext'
import { useToast } from '../../hooks/useToast'
import { hojeRecife } from '../../lib/jornada'
import { Card, Tabs, Vazio } from '../beneficiamento/ui'
import { carregarBase, NOME_PAPEL } from '../jornada/dados'
import type { Base, Papel } from '../jornada/dados'
import { carregarPerf } from './dados'
import type { PCtx, PerfData } from './dados'
import MontarTab from './Montar'
import ComunicacaoTab from './Comunicacao'
import DashboardTab from './Dashboard'
import MetasTab from './Metas'
import VendasTab from './Vendas'
import SetoresTab from './Setores'
import GamificacaoTab from './Gamificacao'
import PremiacoesTab from './Premiacoes'
import DisciplinaTab from './Disciplina'
import IaTab from './Ia'
import MeuTab from './Meu'

type Aba = 'comunicacao' | 'montar' | 'dashboard' | 'metas' | 'vendas' | 'setores' | 'gamificacao' | 'premiacoes' | 'disciplina' | 'ia' | 'meu'
const GESTAO: Papel[] = ['admin', 'rh', 'gerente']
const ABAS: { id: Aba; l: string; papeis: Papel[] }[] = [
  { id: 'montar', l: '🧭 Montar meta', papeis: [...GESTAO] },
  { id: 'dashboard', l: '📊 Dashboard', papeis: [...GESTAO, 'lider', 'diretoria'] },
  { id: 'metas', l: '🎯 Metas e produtos', papeis: [...GESTAO, 'lider', 'diretoria'] },
  { id: 'vendas', l: '🧾 Vendas', papeis: [...GESTAO, 'lider', 'diretoria'] },
  { id: 'setores', l: '👥 Setores', papeis: [...GESTAO, 'lider', 'diretoria'] },
  { id: 'gamificacao', l: '🏆 Ranking e pontos', papeis: [...GESTAO, 'lider', 'diretoria'] },
  { id: 'premiacoes', l: '🎁 Premiações', papeis: [...GESTAO, 'diretoria'] },
  { id: 'disciplina', l: '🕒 Disciplina e comprometimento', papeis: [...GESTAO, 'lider', 'diretoria'] },
  { id: 'comunicacao', l: '📣 Comunicação e portal', papeis: [...GESTAO, 'lider', 'diretoria'] },
  { id: 'ia', l: '🤖 Performance IA', papeis: [...GESTAO, 'diretoria'] },
  { id: 'meu', l: '⭐ Minha performance', papeis: ['colaborador'] },
]

export default function PerformancePage() {
  const { user } = useAuth(); const { theme } = useTheme(); const { loja } = useLoja(); const { toast } = useToast()
  const [j, setJ] = useState<Base | null>(null)
  const [p, setP] = useState<PerfData | null>(null)
  const [erro, setErro] = useState('')
  const [aba, setAba] = useState<Aba | null>(null)
  const [sel, setSel] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const recarregar = useCallback(async () => {
    if (!user) return
    try {
      const base = await carregarBase(user.id)
      setJ(base)
      setP(base.eu ? await carregarPerf(base.eu.papel) : null)
      setErro('')
    } catch (e: any) { setErro(e.message || 'Falha ao carregar') }
  }, [user?.id])
  useEffect(() => { recarregar() }, [recarregar])

  const acao = useCallback(async (fn: () => Promise<unknown>, sucesso = 'Salvo.') => {
    setOcupado(true)
    try { await fn(); await recarregar(); if (sucesso) toast(sucesso); return true }
    catch (e: any) { toast(e.message || 'Não foi possível concluir.', 'error'); await recarregar(); return false }
    finally { setOcupado(false) }
  }, [recarregar, toast])

  if (erro) return <Card title="Amore Performance"><Vazio>Não foi possível carregar: {erro}</Vazio></Card>
  if (!j) return <Card title="Amore Performance"><Vazio>Carregando…</Vazio></Card>
  if (!j.eu || !p) return <Card title="Amore Performance"><Vazio>Seu login ainda não tem acesso a este módulo. Peça ao Administrador para liberar em <b>Escala &amp; Jornada → Cadastros → Acessos</b>.</Vazio></Card>

  const papel = j.eu.papel
  const todas = theme.stores?.length ? theme.stores : ['Amore CD', 'Amore Paiva', 'Flow CD']
  const unidades = ['gerente', 'lider'].includes(papel) && j.eu.unidade !== 'Todas' ? todas.filter(u => u === j.eu!.unidade)
    : papel === 'colaborador' ? (j.meuColab ? [j.meuColab.unidade] : []) : todas
  const unidade = unidades.includes(sel) ? sel : unidades.includes(loja) ? loja : unidades[0] || ''
  const abas = ABAS.filter(a => a.papeis.includes(papel))
  const atual = abas.some(a => a.id === aba) ? aba! : abas[0].id
  const editor = GESTAO.includes(papel)
  const ctx: PCtx = { j, p, papel, unidade, unidades, hoje: hojeRecife(), editor, lanca: editor || papel === 'lider', acao, recarregar }

  return (
    <div>
      <div style={{ background: 'linear-gradient(135deg,var(--bordo-d),var(--bordo))', borderRadius: 12, padding: '14px 18px', marginBottom: 12, color: '#fff', display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <Trophy size={24} />
        <div style={{ flex: 1, minWidth: 200 }}>
          <h2 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: '#fff' }}>Amore Performance</h2>
          <div style={{ fontSize: 12, opacity: .88 }}>Metas → execução → performance → reconhecimento → premiação · {NOME_PAPEL[papel]}</div>
        </div>
        {unidades.length > 1 && <select className="sel" value={unidade} onChange={e => setSel(e.target.value)} style={{ color: '#222', width: 'auto' }}>{unidades.map(u => <option key={u}>{u}</option>)}</select>}
        {unidades.length === 1 && <b style={{ fontSize: 13 }}>{unidade}</b>}
        <button className="btn bo" onClick={recarregar} title="Atualizar" style={{ background: 'transparent', borderColor: 'rgba(255,255,255,.4)', color: '#fff', padding: '8px 11px' }}><RefreshCw size={15} className={ocupado ? 'spin' : ''} /></button>
      </div>
      {abas.length > 1 && <Tabs tabs={abas} value={atual} onChange={setAba} />}
      {atual === 'comunicacao' && <ComunicacaoTab key={unidade} {...ctx} />}
      {atual === 'montar' && <MontarTab key={unidade} {...ctx} />}
      {atual === 'dashboard' && <DashboardTab {...ctx} />}
      {atual === 'metas' && <MetasTab key={unidade} {...ctx} />}
      {atual === 'vendas' && <VendasTab key={unidade} {...ctx} />}
      {atual === 'setores' && <SetoresTab key={unidade} {...ctx} />}
      {atual === 'gamificacao' && <GamificacaoTab key={unidade} {...ctx} />}
      {atual === 'premiacoes' && <PremiacoesTab key={unidade} {...ctx} />}
      {atual === 'disciplina' && <DisciplinaTab key={unidade} {...ctx} />}
      {atual === 'ia' && <IaTab key={unidade} {...ctx} />}
      {atual === 'meu' && <MeuTab {...ctx} />}
    </div>
  )
}
