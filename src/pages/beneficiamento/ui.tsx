import type { CSSProperties, ReactNode } from 'react'
import { DECISAO_INFO } from '../../lib/beneficiamento'
import type { Decisao } from '../../lib/beneficiamento'

export const COR = { bordo: '#800000', ouro: '#E9A93A', verde: '#15803D', vermelho: '#B91C1C', azul: '#16277A', cinza: '#6B7280' }
export const PALETA = ['#800000', '#E9A93A', '#16277A', '#15803D', '#7C3AED', '#0E7490', '#B45309', '#BE185D']

export function Card({ title, right, children, pad = 16, style }: { title?: ReactNode; right?: ReactNode; children: ReactNode; pad?: number; style?: CSSProperties }) {
  return (
    <div className="card" style={{ padding: 0, overflow: 'hidden', ...style }}>
      {(title || right) && <div style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <b style={{ fontSize: 13.5, flex: 1 }}>{title}</b>{right}</div>}
      <div style={{ padding: pad }}>{children}</div>
    </div>
  )
}

export function Kpi({ label, value, sub, cor = COR.bordo, tag }: { label: string; value: ReactNode; sub?: ReactNode; cor?: string; tag?: 'REAL' | 'ESTIMADO' | 'SIMULADO' }) {
  const tg = tag === 'REAL' ? ['#DCFCE7', '#166534'] : tag === 'SIMULADO' ? ['#EDE9FE', '#5B21B6'] : ['#FEF3C7', '#92400E']
  return (
    <div className="card" style={{ padding: '11px 13px', borderLeft: `4px solid ${cor}` }}>
      <div style={{ fontSize: 10.5, color: 'var(--muted)', fontWeight: 700, textTransform: 'uppercase', letterSpacing: .3, display: 'flex', justifyContent: 'space-between', gap: 6 }}>
        <span>{label}</span>{tag && <span style={{ background: tg[0], color: tg[1], borderRadius: 10, padding: '0 6px', fontSize: 9 }}>{tag}</span>}
      </div>
      <div style={{ fontSize: 20, fontWeight: 800, color: cor, marginTop: 2 }}>{value}</div>
      {sub && <div style={{ fontSize: 11, color: 'var(--muted)' }}>{sub}</div>}
    </div>
  )
}

export const KpiGrid = ({ children }: { children: ReactNode }) => <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(175px,1fr))', gap: 10 }}>{children}</div>

export function DecisaoBadge({ d }: { d: Decisao }) {
  const i = DECISAO_INFO[d]
  return <span title={i.sub} style={{ background: i.bg, color: i.cor, fontWeight: 800, fontSize: 10.5, padding: '3px 9px', borderRadius: 20, whiteSpace: 'nowrap' }}>{i.l}</span>
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { id: T; l: string }[]; value: T; onChange: (t: T) => void }) {
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
      {tabs.map(t => (
        <button key={t.id} onClick={() => onChange(t.id)} style={{ padding: '7px 14px', borderRadius: 20, cursor: 'pointer', fontSize: 12.5, fontWeight: value === t.id ? 800 : 500, border: `1px solid ${value === t.id ? 'var(--bordo)' : 'var(--border)'}`, background: value === t.id ? 'var(--bordo)' : 'var(--card)', color: value === t.id ? '#fff' : 'var(--text)' }}>{t.l}</button>
      ))}
    </div>
  )
}

export function Modal({ title, onClose, children, size = 'lg', footer }: { title: string; onClose: () => void; children: ReactNode; size?: 'lg' | 'xl'; footer?: ReactNode }) {
  return (
    <div style={{ position: 'fixed', inset: 0, background: '#0008', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 12 }} onClick={onClose}>
      <div className={`modal ${size}`} onClick={e => e.stopPropagation()} style={{ maxWidth: size === 'xl' ? 1180 : 760, width: '100%' }}>
        <div style={{ padding: '13px 18px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center' }}>
          <b style={{ flex: 1, fontSize: 15 }}>{title}</b><button className="btn bo" onClick={onClose} style={{ padding: '4px 10px' }}>✕</button>
        </div>
        <div className="mbd">{children}</div>
        {footer && <div style={{ padding: '10px 18px', borderTop: '1px solid var(--border)', display: 'flex', gap: 8, justifyContent: 'flex-end', flexWrap: 'wrap' }}>{footer}</div>}
      </div>
    </div>
  )
}

export function Field({ label, children, hint, w }: { label: string; children: ReactNode; hint?: string; w?: number | string }) {
  return (
    <label style={{ display: 'block', flex: w ? `0 0 ${typeof w === 'number' ? w + 'px' : w}` : '1 1 150px', minWidth: 0 }}>
      <span style={{ display: 'block', fontSize: 11, fontWeight: 700, color: 'var(--muted)', marginBottom: 3 }}>{label}</span>
      {children}
      {hint && <span style={{ fontSize: 10.5, color: 'var(--muted)' }}>{hint}</span>}
    </label>
  )
}
export const Row = ({ children }: { children: ReactNode }) => <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 10 }}>{children}</div>

export function NumInp({ value, onChange, step = 'any', min, style, placeholder }: { value: number; onChange: (v: number) => void; step?: string; min?: number; style?: CSSProperties; placeholder?: string }) {
  return <input className="inp" type="number" inputMode="decimal" step={step} min={min} placeholder={placeholder} value={Number.isFinite(value) && value !== 0 ? value : ''} onChange={e => onChange(e.target.value === '' ? 0 : Number(e.target.value))} style={{ width: '100%', ...style }} />
}

export const Th = ({ children, right, w }: { children?: ReactNode; right?: boolean; w?: number }) => <th style={{ padding: '7px 8px', textAlign: right ? 'right' : 'left', fontSize: 11, color: 'var(--muted)', fontWeight: 700, whiteSpace: 'nowrap', width: w }}>{children}</th>
export const Td = ({ children, right, bold, cor, style }: { children?: ReactNode; right?: boolean; bold?: boolean; cor?: string; style?: CSSProperties }) => <td style={{ padding: '6px 8px', textAlign: right ? 'right' : 'left', fontWeight: bold ? 700 : 400, color: cor, ...style }}>{children}</td>
export const Table = ({ children, min = 600 }: { children: ReactNode; min?: number }) => <div style={{ overflowX: 'auto' }}><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12.5, minWidth: min }}>{children}</table></div>
export const Vazio = ({ children }: { children: ReactNode }) => <div style={{ padding: 26, textAlign: 'center', color: 'var(--muted)', fontSize: 13 }}>{children}</div>

// ───────────── gráficos SVG leves ─────────────
export interface BarItem { l: string; v: number; t?: string; c?: string }
export function HBars({ items, max, fmt, h = 26 }: { items: BarItem[]; max?: number; fmt?: (v: number) => string; h?: number }) {
  if (!items.length) return <Vazio>Sem dados para exibir.</Vazio>
  const m = max ?? Math.max(1e-9, ...items.map(i => Math.abs(i.v)))
  return (
    <div style={{ display: 'grid', gap: 5 }}>
      {items.map((i, k) => (
        <div key={k} style={{ display: 'grid', gridTemplateColumns: 'minmax(90px,170px) 1fr auto', gap: 8, alignItems: 'center', fontSize: 12 }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={i.l}>{i.l}</span>
          <div style={{ background: 'var(--bg)', borderRadius: 6, height: h * 0.6 }}><div style={{ width: `${Math.max(1.5, Math.abs(i.v) / m * 100)}%`, height: '100%', background: i.v < 0 ? COR.vermelho : (i.c || COR.bordo), borderRadius: 6 }} /></div>
          <b style={{ minWidth: 70, textAlign: 'right', color: i.v < 0 ? COR.vermelho : undefined }}>{i.t ?? (fmt ? fmt(i.v) : String(i.v))}</b>
        </div>
      ))}
    </div>
  )
}

export interface Serie { nome: string; cor: string; valores: number[] }
export function GroupCols({ cats, series, fmt, height = 210 }: { cats: string[]; series: Serie[]; fmt?: (v: number) => string; height?: number }) {
  if (!cats.length) return <Vazio>Sem dados para exibir.</Vazio>
  const W = Math.max(320, cats.length * (series.length * 22 + 26)), H = height, pb = 54, pt = 18, ph = H - pb - pt
  const max = Math.max(1e-9, ...series.flatMap(s => s.valores.map(v => Math.abs(v)))) * 1.08
  const gw = W / cats.length, bw = Math.min(30, (gw - 14) / series.length)
  return (
    <div>
      <div style={{ overflowX: 'auto' }}>
        <svg width={W} height={H} style={{ display: 'block' }}>
          <line x1={0} x2={W} y1={H - pb} y2={H - pb} stroke="#d8cfca" />
          {cats.map((c, i) => {
            const x0 = i * gw + (gw - series.length * (bw + 3)) / 2
            return (
              <g key={i}>
                {series.map((s, j) => { const v = s.valores[i] || 0, hh = Math.max(1, Math.abs(v) / max * ph), x = x0 + j * (bw + 3), y = H - pb - hh
                  return <g key={j}><rect x={x} y={y} width={bw} height={hh} rx={3} fill={v < 0 ? COR.vermelho : s.cor} /><text x={x + bw / 2} y={y - 3} fontSize={9} textAnchor="middle" fill="#444">{fmt ? fmt(v) : v.toFixed(0)}</text></g> })}
                <text x={i * gw + gw / 2} y={H - pb + 13} fontSize={10} textAnchor="middle" fill="#333">{c.length > 16 ? c.slice(0, 15) + '…' : c}</text>
              </g>
            )
          })}
        </svg>
      </div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 11, marginTop: 4 }}>{series.map(s => <span key={s.nome}><i style={{ display: 'inline-block', width: 10, height: 10, background: s.cor, borderRadius: 2, marginRight: 4 }} />{s.nome}</span>)}</div>
    </div>
  )
}

export function Linha({ pontos, cor = COR.bordo, fmt, height = 170, label }: { pontos: { x: string; y: number }[]; cor?: string; fmt?: (v: number) => string; height?: number; label?: string }) {
  if (pontos.length < 2) return <Vazio>{pontos.length === 1 ? 'Apenas 1 ponto registrado — a linha aparece a partir do 2º.' : 'Sem dados para exibir.'}</Vazio>
  const W = Math.max(320, pontos.length * 60), H = height, pad = 26
  const ys = pontos.map(p => p.y), mn = Math.min(...ys), mx = Math.max(...ys), rg = mx - mn || 1
  const X = (i: number) => pad + (W - 2 * pad) * i / (pontos.length - 1), Y = (v: number) => H - 28 - (H - 52) * (v - mn) / rg
  return (
    <div style={{ overflowX: 'auto' }}>
      <svg width={W} height={H} style={{ display: 'block' }}>
        <polyline fill="none" stroke={cor} strokeWidth={2.4} points={pontos.map((p, i) => `${X(i)},${Y(p.y)}`).join(' ')} />
        {pontos.map((p, i) => <g key={i}><circle cx={X(i)} cy={Y(p.y)} r={3.4} fill={cor} /><text x={X(i)} y={Y(p.y) - 8} fontSize={9.5} textAnchor="middle" fill="#333">{fmt ? fmt(p.y) : p.y.toFixed(2)}</text><text x={X(i)} y={H - 10} fontSize={9.5} textAnchor="middle" fill="#666">{p.x}</text></g>)}
      </svg>
      {label && <div style={{ fontSize: 11, color: 'var(--muted)' }}>{label}</div>}
    </div>
  )
}

export function Stack100({ items, partes }: { items: { l: string; v: number[] }[]; partes: { nome: string; cor: string }[] }) {
  if (!items.length) return <Vazio>Sem dados para exibir.</Vazio>
  return (
    <div>
      <div style={{ display: 'grid', gap: 6 }}>{items.map(it => { const tot = it.v.reduce((a, b) => a + b, 0) || 1
        return <div key={it.l} style={{ display: 'grid', gridTemplateColumns: 'minmax(90px,170px) 1fr', gap: 8, alignItems: 'center', fontSize: 12 }}>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{it.l}</span>
          <div style={{ display: 'flex', height: 15, borderRadius: 6, overflow: 'hidden', background: 'var(--bg)' }}>{it.v.map((v, k) => <div key={k} title={`${partes[k].nome}: ${(v / tot * 100).toFixed(1)}%`} style={{ width: `${v / tot * 100}%`, background: partes[k].cor }} />)}</div>
        </div> })}</div>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: 11, marginTop: 6 }}>{partes.map(p => <span key={p.nome}><i style={{ display: 'inline-block', width: 10, height: 10, background: p.cor, borderRadius: 2, marginRight: 4 }} />{p.nome}</span>)}</div>
    </div>
  )
}
