import type { PermissionsMap, ModulePermission, Profile } from '../types/database'

// Tabela de permissões por papel — mantida aqui (fora de AuthContext)
// para que o Vite React Fast Refresh não invalide o módulo de context.
export const ROLE_PERMISSIONS: Record<string, PermissionsMap> = {
  super_admin: {
    dashboard:            { view: true, create: true, edit: true, delete: true, export: true },
    pendencias:           { view: true, create: true, edit: true, delete: true, export: true },
    gamificacao:          { view: true, create: true, edit: true, delete: true, export: true },
    marketing:            { view: true, create: true, edit: true, delete: true, export: true },
    vendas:               { view: true, create: true, edit: true, delete: true, export: true },
    produtos:             { view: true, create: true, edit: true, delete: true, export: true },
    'produtos-categorias':{ view: true, create: true, edit: true, delete: true, export: true },
    pdv:                  { view: true, create: true, edit: true, delete: true, export: true },
    compras:              { view: true, create: true, edit: true, delete: true, export: true },
    requisicoes:          { view: true, create: true, edit: true, delete: true, export: true },
    creditos:             { view: true, create: true, edit: true, delete: true, export: true },
    'req-automaticas':    { view: true, create: true, edit: true, delete: true, export: true },
    estoque:              { view: true, create: true, edit: true, delete: true, export: true },
    fornecedores:         { view: true, create: true, edit: true, delete: true, export: true },
    financeiro:           { view: true, create: true, edit: true, delete: true, export: true },
    cozinha:              { view: true, create: true, edit: true, delete: true, export: true },
    salao:                { view: true, create: true, edit: true, delete: true, export: true },
    usuarios:             { view: true, create: true, edit: true, delete: true, export: true },
    configuracoes:        { view: true, create: true, edit: true, delete: true, export: true },
    'relatorio-cvl':      { view: true, create: true, edit: true, delete: true, export: true },
    ruptura:              { view: true, create: true, edit: true, delete: true, export: true },
    market:               { view: true, create: true, edit: true, delete: true, export: true },
    'compras-agente':     { view: true, create: true, edit: true, delete: true, export: true },
    'agente-liz':         { view: true, create: true, edit: true, delete: true, export: true },
    tarefas:              { view: true, create: true, edit: true, delete: true, export: true },
    enxoval:              { view: true, create: true, edit: true, delete: true, export: true },
    planejamento:         { view: true, create: true, edit: true, delete: true, export: true },
    atas:                 { view: true, create: true, edit: true, delete: true, export: true },
    'lista-padrao':       { view: true, create: true, edit: true, delete: true, export: true },
    alertas:              { view: true, create: true, edit: true, delete: true, export: true },
  },
  admin: {
    dashboard:            { view: true, create: true, edit: true, delete: true, export: true },
    pendencias:           { view: true, create: true, edit: true, delete: true, export: true },
    gamificacao:          { view: true, create: true, edit: true, delete: true, export: true },
    marketing:            { view: true, create: true, edit: true, delete: true, export: true },
    vendas:               { view: true, create: true, edit: true, delete: true, export: true },
    produtos:             { view: true, create: true, edit: true, delete: true, export: true },
    'produtos-categorias':{ view: true, create: true, edit: true, delete: true, export: true },
    pdv:                  { view: true, create: true, edit: true, delete: true, export: true },
    compras:              { view: true, create: true, edit: true, delete: true, export: true },
    requisicoes:          { view: true, create: true, edit: true, delete: true, export: true },
    creditos:             { view: true, create: true, edit: true, delete: true, export: true },
    'req-automaticas':    { view: true, create: true, edit: true, delete: true, export: true },
    estoque:              { view: true, create: true, edit: true, delete: true, export: true },
    fornecedores:         { view: true, create: true, edit: true, delete: true, export: true },
    financeiro:           { view: true, create: true, edit: true, delete: true, export: true },
    cozinha:              { view: true, create: true, edit: true, delete: true, export: true },
    salao:                { view: true, create: true, edit: true, delete: true, export: true },
    usuarios:             { view: true, create: true, edit: true, delete: false, export: true },
    configuracoes:        { view: false, create: false, edit: false, delete: false, export: false },
    'relatorio-cvl':      { view: true, create: true, edit: true, delete: true, export: true },
    ruptura:              { view: true, create: true, edit: true, delete: true, export: true },
    market:               { view: true, create: true, edit: true, delete: true, export: true },
    'compras-agente':     { view: true, create: true, edit: true, delete: true, export: true },
    'agente-liz':         { view: true, create: true, edit: true, delete: true, export: true },
    tarefas:              { view: true, create: true, edit: true, delete: true, export: true },
    enxoval:              { view: true, create: true, edit: true, delete: true, export: true },
    planejamento:         { view: true, create: true, edit: true, delete: true, export: true },
    atas:                 { view: true, create: true, edit: true, delete: true, export: true },
    'lista-padrao':       { view: true, create: true, edit: true, delete: true, export: true },
    alertas:              { view: true, create: true, edit: true, delete: true, export: true },
  },
  manager: {
    dashboard:            { view: true, create: false, edit: false, delete: false, export: true },
    pendencias:           { view: true, create: true,  edit: true,  delete: false, export: false },
    gamificacao:          { view: true, create: true,  edit: true,  delete: false, export: false },
    marketing:            { view: true, create: true,  edit: true,  delete: false, export: false },
    vendas:               { view: true, create: true,  edit: true,  delete: false, export: true },
    produtos:             { view: true, create: true,  edit: true,  delete: false, export: true },
    'produtos-categorias':{ view: true, create: true,  edit: true,  delete: false, export: false },
    pdv:                  { view: true, create: true,  edit: true,  delete: false, export: true },
    compras:              { view: true, create: true,  edit: true,  delete: false, export: false },
    requisicoes:          { view: true, create: true,  edit: true,  delete: false, export: false },
    'req-automaticas':    { view: true, create: true,  edit: true,  delete: false, export: false },
    estoque:              { view: true, create: true,  edit: true,  delete: false, export: true },
    fornecedores:         { view: true, create: true,  edit: true,  delete: false, export: false },
    financeiro:           { view: true, create: false, edit: false, delete: false, export: true },
    cozinha:              { view: true, create: true,  edit: true,  delete: false, export: false },
    salao:                { view: true, create: true,  edit: true,  delete: false, export: false },
    usuarios:             { view: false, create: false, edit: false, delete: false, export: false },
    configuracoes:        { view: false, create: false, edit: false, delete: false, export: false },
    'relatorio-cvl':      { view: true, create: true,  edit: false, delete: false, export: true },
    ruptura:              { view: true, create: true,  edit: true,  delete: false, export: true },
    market:               { view: true, create: true,  edit: true,  delete: false, export: true },
    'compras-agente':     { view: true, create: true,  edit: true,  delete: false, export: true },
    'agente-liz':         { view: true, create: true,  edit: true,  delete: false, export: true },
    tarefas:              { view: true, create: true,  edit: true,  delete: false, export: true },
    enxoval:              { view: true, create: true,  edit: true,  delete: false, export: true },
    planejamento:         { view: true, create: true,  edit: true,  delete: false, export: true },
    atas:                 { view: true, create: true,  edit: true,  delete: false, export: true },
    'lista-padrao':       { view: true, create: true,  edit: true,  delete: false, export: true },
    alertas:              { view: true, create: false, edit: true,  delete: false, export: true },
  },
  user: {
    dashboard:            { view: true,  create: false, edit: false, delete: false, export: false },
    pendencias:           { view: true,  create: false, edit: false, delete: false, export: false },
    gamificacao:          { view: true,  create: false, edit: false, delete: false, export: false },
    marketing:            { view: true,  create: false, edit: false, delete: false, export: false },
    vendas:               { view: true,  create: true,  edit: false, delete: false, export: false },
    produtos:             { view: true,  create: false, edit: false, delete: false, export: false },
    'produtos-categorias':{ view: true,  create: false, edit: false, delete: false, export: false },
    pdv:                  { view: true,  create: true,  edit: false, delete: false, export: false },
    compras:              { view: true,  create: false, edit: false, delete: false, export: false },
    requisicoes:          { view: true,  create: true,  edit: false, delete: false, export: false },
    'req-automaticas':    { view: true,  create: false, edit: false, delete: false, export: false },
    estoque:              { view: true,  create: true,  edit: false, delete: false, export: false },
    fornecedores:         { view: true,  create: false, edit: false, delete: false, export: false },
    financeiro:           { view: true,  create: false, edit: false, delete: false, export: false },
    cozinha:              { view: true,  create: true,  edit: false, delete: false, export: false },
    salao:                { view: true,  create: true,  edit: false, delete: false, export: false },
    usuarios:             { view: false, create: false, edit: false, delete: false, export: false },
    configuracoes:        { view: false, create: false, edit: false, delete: false, export: false },
    'relatorio-cvl':      { view: false, create: false, edit: false, delete: false, export: false },
    ruptura:              { view: true,  create: true,  edit: false, delete: false, export: false },
    market:               { view: true,  create: false, edit: false, delete: false, export: false },
    'compras-agente':     { view: true,  create: false, edit: false, delete: false, export: false },
    'agente-liz':         { view: true,  create: false, edit: false, delete: false, export: false },
    tarefas:              { view: true,  create: true,  edit: true,  delete: false, export: false },
    enxoval:              { view: true,  create: true,  edit: false, delete: false, export: false },
    planejamento:         { view: true,  create: true,  edit: false, delete: false, export: false },
    atas:                 { view: true,  create: true,  edit: true,  delete: false, export: false },
    'lista-padrao':       { view: true,  create: true,  edit: true,  delete: false, export: false },
    alertas:              { view: true,  create: false, edit: false, delete: false, export: false },
  },
  viewer: {
    dashboard:            { view: true,  create: false, edit: false, delete: false, export: false },
    pendencias:           { view: true,  create: false, edit: false, delete: false, export: false },
    gamificacao:          { view: true,  create: false, edit: false, delete: false, export: false },
    marketing:            { view: true,  create: false, edit: false, delete: false, export: false },
    vendas:               { view: true,  create: false, edit: false, delete: false, export: false },
    produtos:             { view: true,  create: false, edit: false, delete: false, export: false },
    'produtos-categorias':{ view: true,  create: false, edit: false, delete: false, export: false },
    pdv:                  { view: true,  create: false, edit: false, delete: false, export: false },
    compras:              { view: true,  create: false, edit: false, delete: false, export: false },
    requisicoes:          { view: true,  create: false, edit: false, delete: false, export: false },
    'req-automaticas':    { view: false, create: false, edit: false, delete: false, export: false },
    estoque:              { view: true,  create: false, edit: false, delete: false, export: false },
    fornecedores:         { view: true,  create: false, edit: false, delete: false, export: false },
    financeiro:           { view: true,  create: false, edit: false, delete: false, export: false },
    cozinha:              { view: true,  create: false, edit: false, delete: false, export: false },
    salao:                { view: true,  create: false, edit: false, delete: false, export: false },
    usuarios:             { view: false, create: false, edit: false, delete: false, export: false },
    configuracoes:        { view: false, create: false, edit: false, delete: false, export: false },
    'relatorio-cvl':      { view: true,  create: false, edit: false, delete: false, export: false },
    ruptura:              { view: true,  create: false, edit: false, delete: false, export: false },
    market:               { view: true,  create: false, edit: false, delete: false, export: false },
    'compras-agente':     { view: true,  create: false, edit: false, delete: false, export: false },
    'agente-liz':         { view: true,  create: false, edit: false, delete: false, export: false },
    tarefas:              { view: true,  create: false, edit: false, delete: false, export: false },
    enxoval:              { view: true,  create: false, edit: false, delete: false, export: false },
    planejamento:         { view: true,  create: false, edit: false, delete: false, export: false },
    atas:                 { view: true,  create: false, edit: false, delete: false, export: false },
    'lista-padrao':       { view: true,  create: false, edit: false, delete: false, export: false },
    alertas:              { view: true,  create: false, edit: false, delete: false, export: false },
  },
}

// ─────────────────────────────────────────────────────────────
// GERENCIADOR DE PERMISSÕES — Modelos Prontos (templates)
// O admin aplica um modelo ao criar/editar um usuário. O modelo
// preenche o permissions_override (granular, por módulo e ação).
// ─────────────────────────────────────────────────────────────

// Novo módulo "Agente de Precificação & CMV" — espelha o acesso do agente-liz em todos os papéis
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['agente-cmv'] = ROLE_PERMISSIONS[r]['agente-liz'] || { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Central de Notificações" (Fase 6) — espelha o acesso a tarefas em todos os papéis
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['notificacoes'] = ROLE_PERMISSIONS[r]['tarefas'] || { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Caixas & Despesas" — espelha o acesso ao financeiro em todos os papéis
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['caixas'] = ROLE_PERMISSIONS[r]['financeiro'] || { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Avaliações & NPS" — espelha o acesso ao marketing em todos os papéis
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['avaliacoes'] = ROLE_PERMISSIONS[r]['marketing'] || { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Raspadinha Digital" — espelha o acesso ao marketing em todos os papéis
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['raspadinha'] = ROLE_PERMISSIONS[r]['marketing'] || { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Liz — Central Operacional" — espelha o acesso a tarefas em todos os papéis
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['liz-central'] = ROLE_PERMISSIONS[r]['tarefas'] || { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Clientes Amore (CRM)" — espelha o acesso ao marketing em todos os papéis
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['clientes'] = ROLE_PERMISSIONS[r]['marketing'] || { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Campanhas" — espelha o acesso ao marketing em todos os papéis
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['campanhas'] = ROLE_PERMISSIONS[r]['marketing'] || { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Controle do Agente" — espelha o acesso ao marketing em todos os papéis
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['agente-controle'] = ROLE_PERMISSIONS[r]['marketing'] || { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Relatório de Compras" — espelha o acesso a caixas em todos os papéis
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['relatorios-precos'] = ROLE_PERMISSIONS[r]['caixas'] || { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Recebimento Inteligente" — espelha o acesso a caixas em todos os papéis
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['recebimento'] = ROLE_PERMISSIONS[r]['caixas'] || { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Etiquetas & Leitura" — espelha o acesso a estoque em todos os papéis
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['etiquetas'] = ROLE_PERMISSIONS[r]['estoque'] || { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Operação Padrão / Checklists" — espelha o acesso a tarefas em todos os papéis
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['checklists'] = ROLE_PERMISSIONS[r]['tarefas'] || { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Sugestão de Pauta de Reunião" — espelha o acesso a atas (ou tarefas) em todos os papéis
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['pauta-reuniao'] = ROLE_PERMISSIONS[r]['atas'] || ROLE_PERMISSIONS[r]['tarefas'] || { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Agendamento de Entregas" — chave própria (antes dependia de 'requisicoes' no menu)
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['entregas'] = ROLE_PERMISSIONS[r]['requisicoes'] || { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Plantão de Gestão" — admin/super_admin; equipe de plantão liberada por e-mail (canPlantao, no AuthContext)
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['plantao'] = (r === 'admin' || r === 'super_admin') ? { view: true, create: true, edit: true, delete: true, export: true } : { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Central de Beneficiamento" — admin/super_admin (donos têm acesso total por isOwner)
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['beneficiamento'] = (r === 'admin' || r === 'super_admin') ? { view: true, create: true, edit: true, delete: true, export: true } : { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Escala & Jornada" — quem vê é decidido no banco (jor_acessos), ver AuthContext
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['jornada'] = { view: false, create: false, edit: false, delete: false, export: false }
  ROLE_PERMISSIONS[r]['performance'] = { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Controle de Alimentação" — admin/super_admin; demais por e-mail (canAlimentacao, no AuthContext)
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['alimentacao'] = (r === 'admin' || r === 'super_admin') ? { view: true, create: true, edit: true, delete: true, export: true } : { view: false, create: false, edit: false, delete: false, export: false }
}

// Módulo "Créditos & Prestação de Contas" — chave própria (antes dependia de 'financeiro' no menu)
for (const r of Object.keys(ROLE_PERMISSIONS)) {
  ROLE_PERMISSIONS[r]['creditos'] = ROLE_PERMISSIONS[r]['financeiro'] || { view: false, create: false, edit: false, delete: false, export: false }
}

const ALL_MODULE_IDS = Object.keys(ROLE_PERMISSIONS.super_admin)
const FULL: ModulePermission = { view: true, create: true, edit: true, delete: true, export: true }
const OFF: ModulePermission = { view: false, create: false, edit: false, delete: false, export: false }
const VIEW: ModulePermission = { view: true, create: false, edit: false, delete: false, export: false }

/** Monta um PermissionsMap completo a partir de um spec enxuto.
 *  spec: { moduloId: 'full' | 'view' | Partial<ModulePermission> } — o que não for citado fica OFF. */
function mk(spec: Record<string, 'full' | 'view' | Partial<ModulePermission>>): PermissionsMap {
  const map: PermissionsMap = {}
  for (const id of ALL_MODULE_IDS) map[id] = { ...OFF }
  for (const [id, s] of Object.entries(spec)) {
    if (!(id in map)) continue
    map[id] = s === 'full' ? { ...FULL } : s === 'view' ? { ...VIEW } : { ...VIEW, ...s }
  }
  return map
}

export interface PermissionTemplate {
  id: string
  label: string
  emoji: string
  descricao: string
  perms: PermissionsMap
}

export const PERMISSION_TEMPLATES: PermissionTemplate[] = [
  {
    id: 'caixa', label: 'Caixa', emoji: '💳',
    descricao: 'Operação de PDV e registro de vendas.',
    perms: mk({ dashboard: 'view', pdv: { view: true, create: true, edit: true }, vendas: { view: true, create: true } }),
  },
  {
    id: 'atendente', label: 'Atendente / Garçom', emoji: '🧑‍🍳',
    descricao: 'Atendimento de salão e abertura de comandas.',
    perms: mk({ dashboard: 'view', salao: { view: true, create: true, edit: true }, pdv: { view: true, create: true }, cozinha: 'view' }),
  },
  {
    id: 'cozinha', label: 'Cozinha', emoji: '🍳',
    descricao: 'Acompanha e atualiza os pedidos da cozinha.',
    perms: mk({ dashboard: 'view', cozinha: { view: true, create: true, edit: true }, estoque: 'view' }),
  },
  {
    id: 'estoquista', label: 'Estoquista', emoji: '📦',
    descricao: 'Entradas, saídas, contagem e requisições.',
    perms: mk({ dashboard: 'view', estoque: { view: true, create: true, edit: true }, produtos: { view: true, create: true, edit: true }, requisicoes: { view: true, create: true }, ruptura: 'view', enxoval: { view: true, create: true, edit: true }, alertas: 'view' }),
  },
  {
    id: 'financeiro', label: 'Financeiro', emoji: '💰',
    descricao: 'Contas, boletos, fluxo de caixa e relatórios.',
    perms: mk({ dashboard: { view: true, export: true }, financeiro: 'full', vendas: { view: true, export: true }, compras: 'view', 'relatorio-cvl': { view: true, export: true } }),
  },
  {
    id: 'marketing', label: 'Marketing', emoji: '✨',
    descricao: 'Campanhas, agente Liz e inteligência de mercado.',
    perms: mk({ dashboard: 'view', marketing: 'full', 'agente-liz': 'full', market: 'view' }),
  },
  {
    id: 'compras', label: 'Comprador', emoji: '🛒',
    descricao: 'Requisições, cotações, pedidos e fornecedores.',
    perms: mk({ dashboard: 'view', compras: 'full', requisicoes: 'full', 'req-automaticas': { view: true, create: true, edit: true }, fornecedores: { view: true, create: true, edit: true }, 'lista-padrao': { view: true, create: true, edit: true }, 'relatorio-cvl': { view: true, export: true }, 'compras-agente': 'view', estoque: 'view' }),
  },
  {
    id: 'gerente', label: 'Gerente da Unidade', emoji: '🧑‍💼',
    descricao: 'Gerencia a operação da loja (sem Usuários/Config).',
    perms: mk({
      dashboard: { view: true, export: true }, vendas: 'full', pdv: 'full', estoque: 'full', produtos: 'full',
      'produtos-categorias': { view: true, create: true, edit: true }, compras: 'full', requisicoes: 'full',
      fornecedores: { view: true, create: true, edit: true }, financeiro: { view: true, export: true },
      cozinha: 'full', salao: 'full', marketing: { view: true, create: true, edit: true }, gamificacao: { view: true, create: true, edit: true },
      tarefas: 'full', pendencias: 'full', planejamento: { view: true, create: true, edit: true }, atas: { view: true, create: true, edit: true },
      ruptura: 'view', 'relatorio-cvl': { view: true, export: true }, alertas: 'view', enxoval: { view: true, create: true, edit: true }, 'agente-liz': 'view',
    }),
  },
  {
    id: 'franqueado', label: 'Franqueado', emoji: '👑',
    descricao: 'Visão gerencial da unidade (leitura + relatórios).',
    perms: mk({
      dashboard: { view: true, export: true }, vendas: { view: true, export: true }, financeiro: { view: true, export: true },
      estoque: 'view', compras: 'view', gamificacao: 'view', 'relatorio-cvl': { view: true, export: true }, marketing: 'view',
    }),
  },
  {
    id: 'operacional', label: 'Operacional', emoji: '🔧',
    descricao: 'Somente execução: tarefas e consultas básicas.',
    perms: mk({ dashboard: 'view', tarefas: { view: true, create: true, edit: true }, pendencias: { view: true, create: true }, estoque: 'view', cozinha: 'view', salao: 'view' }),
  },
]

export const TEMPLATE_BY_ID = Object.fromEntries(PERMISSION_TEMPLATES.map(t => [t.id, t]))

// ─────────────────────────────────────────────────────────────
// CONTROLE DE ACESSO POR PERFIL — "Donos" x "Colaboradores"
// Regra do Esdras: só Esdras e Esdras Santana (super_admin) mantêm
// acesso total. TODOS os demais logins ficam restritos aos 9 módulos
// operacionais abaixo — veem no menu e conseguem operar apenas eles.
// ─────────────────────────────────────────────────────────────

const _email = (u: Profile | null) => (u?.email || '').trim().toLowerCase()

/** DONOS = acesso irrestrito a TODO o painel: Esdras, Esdras Santana e Rodrigo Admin. */
export const OWNER_EMAILS: string[] = [
  'comercial.gf7@gmail.com',   // Esdras Santana
  's7showmusic@gmail.com',     // Esdras
  'admin@amore.com.br',        // Rodrigo Admin (= Esdras)
]

/** super_admins do banco que, mesmo assim, ficam RESTRITOS (não são donos).
 *  Wagner é super_admin no banco mas deve ver só os módulos de colaborador. */
export const LIMITED_SUPERADMINS: string[] = [
  'lwsantana@icloud.com',      // Wagner
]

/** Dono = acesso irrestrito. Regra ROBUSTA: qualquer super_admin OU e-mail de dono,
 *  MENOS quem estiver na lista de restritos (Wagner). Assim nenhum dono perde acesso
 *  por diferença de e-mail, e o Wagner continua restrito. */
/** Acesso conforme o cadastro (role + permissions_override), sem ser dono: vê o menu completo, mas respeita o que está desligado (ex.: Configurações). */
export const FULL_ACCESS_EMAILS: string[] = [
  'aristelamota@gmail.com',        // Aristela Mota — Gestora Administrativa
]
export function hasFullAccess(user: Profile | null): boolean {
  return !!user && !isOwner(user) && FULL_ACCESS_EMAILS.includes(_email(user))
}

export function isOwner(user: Profile | null): boolean {
  if (!user) return false
  if (LIMITED_SUPERADMINS.includes(_email(user))) return false
  return user.role === 'super_admin' || OWNER_EMAILS.includes(_email(user))
}

/** Quem PODE APROVAR requisição de compra: donos + Wagner + Aline. Ninguém mais. */
export const APPROVER_EMAILS: string[] = [
  'lwsantana@icloud.com',          // Wagner
  'aline.s.claudino@icloud.com',   // Aline
]
export function canApproveReq(user: Profile | null): boolean {
  return isOwner(user) || APPROVER_EMAILS.includes(_email(user))
}

/** Plantão de Gestão: donos + equipe de plantão (Aline, Aristela, Wagner) + administradores. */
export const PLANTAO_EMAILS: string[] = [
  'lwsantana@icloud.com',          // Wagner
  'aline.s.claudino@icloud.com',   // Aline
  'aristelamota@gmail.com',        // Aristela Mota
]
export function canPlantao(user: Profile | null): boolean {
  return !!user && (isOwner(user) || user.role === 'admin' || PLANTAO_EMAILS.includes(_email(user)))
}

/** Controle de Alimentação (Ticket): donos + admins + gestão/equipe liberada por e-mail. Perfis finos ficam em app_config 'ali_config'. */
export const ALIMENTACAO_EMAILS: string[] = [
  'lwsantana@icloud.com',          // Wagner
  'aline.s.claudino@icloud.com',   // Aline
  'aristelamota@gmail.com',        // Aristela Mota
  'dudarocha4683@gmail.com',       // Maria Eduarda
]
export function canAlimentacao(user: Profile | null): boolean {
  return !!user && (isOwner(user) || user.role === 'admin' || ALIMENTACAO_EMAILS.includes(_email(user)))
}

/** Quem vê TODAS as lojas: donos + Wagner + Aline + Eduarda. Os demais só a sua. */
export const ALL_STORES_EMAILS: string[] = [
  'lwsantana@icloud.com',          // Wagner
  'aline.s.claudino@icloud.com',   // Aline
  'dudarocha4683@gmail.com',       // Maria Eduarda
  'aristelamota@gmail.com',        // Aristela Mota
]
export function canSeeAllStores(user: Profile | null): boolean {
  return isOwner(user) || ALL_STORES_EMAILS.includes(_email(user))
}

/** Módulos liberados para os logins restritos (todos, na ordem do menu):
 *  Requisição de Compra, Central de Tarefas, Status das Requisições, Créditos & Prestação.
 *  A APROVAÇÃO da requisição é liberada à parte (só aprovadores). */
export const COLAB_MODULES: string[] = [
  'requisicoes',      // Requisição de Compra + Status das Requisições
  'tarefas',          // Central de Tarefas
  'creditos',         // Solicitação de Crédito & Prestação de Contas
]

// Colaborador pode ver e operar (criar/editar/exportar); apagar fica com o dono.
const COLAB_PERM: ModulePermission = { view: true, create: true, edit: true, delete: false, export: true }

/** Mapa de permissões de um colaborador restrito: só os 9 módulos, o resto OFF. */
export function colabPermissions(): PermissionsMap {
  const map: PermissionsMap = {}
  for (const id of ALL_MODULE_IDS) map[id] = { ...OFF }
  for (const id of COLAB_MODULES) if (id in map) map[id] = { ...COLAB_PERM }
  return map
}

/** COMPRADOR (Setor de Compras): quem pode estimar/editar o gasto estimado das requisições. Hoje: donos (Esdras). */
export function canComprador(user: Profile | null): boolean {
  return isOwner(user)
}
