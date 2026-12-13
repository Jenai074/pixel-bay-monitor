import React, { useEffect, useState } from 'react'
import type { WorldSnapshot } from '../types/world'

interface Props {
  snapshot: WorldSnapshot | null
  connected: boolean
  drawerOpen: boolean
  onToggleDrawer: () => void
  onRefresh: () => void
}

function formatClock(iso?: string): string {
  if (!iso) return '--:--'
  const m = iso.match(/(\d{2}-\d{2})T(\d{2}:\d{2})/)
  return m ? `${m[1]} ${m[2]}` : iso.slice(5, 16).replace('T', ' ')
}

function calcRemain(until?: string): string {
  if (!until) return ''
  const diff = Math.max(0, Math.floor((Date.parse(until) - Date.now()) / 1000))
  if (diff <= 0) return '即将完成'
  const min = Math.floor(diff / 60)
  const sec = diff % 60
  return min > 0 ? `${min}分${String(sec).padStart(2, '0')}秒` : `${sec}秒`
}

export const TopBar: React.FC<Props> = ({ snapshot, connected, drawerOpen, onToggleDrawer, onRefresh }) => {
  const [, setTick] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [])

  const s = snapshot?.state
  const whereLabel = snapshot?.isHome
    ? `在家 · ${snapshot.homeRoom || '客厅'}`
    : s?.where?.area?.name || s?.where?.text || '海湾城'
  const sky = s?.weather?.sky || '晴'
  const temp = s?.weather?.temp != null ? `${s.weather.temp}°C` : ''
  const indoorTemp = s?.body?.airTemp != null && snapshot?.isHome ? ` / 屋里 ${s.body.airTemp}°C` : ''
  const money = s?.money != null ? `${s.money} 贝` : '-- 贝'
  const doing = s?.doing
  const pendingPlans = (snapshot?.plans || []).filter((p) => p.status !== 'done').length

  const selfShort = (snapshot?.selfFish || snapshot?.state?.fish || snapshot?.profile?.name || '角色').split('#')[0]

  return (
    <header className="top-bar">
      <div className="top-bar-left">
        <span className={`live-dot ${connected ? 'ok' : 'off'}`} title={connected ? '实时连接中' : '重连中'} />
        <span className="pill strong">海湾城 {formatClock(s?.time)}</span>
        <span className="pill warm">
          {sky} {temp}
          {indoorTemp}
        </span>
        <span className="pill">{whereLabel}</span>
        <span className="pill gold">{money}</span>
        {s?.body?.full && (
          <span className="pill subtle">
            {s.body.full} · {s.body.energy} · {s.body.feel}
          </span>
        )}
        {(doing?.label || doing?.name) && (
          <span className="pill accent">
            {doing?.label || doing?.name}
            {doing?.until ? ` (${calcRemain(doing.until)})` : ''}
          </span>
        )}
      </div>

      <div className="top-bar-right">
        <button type="button" className="icon-btn" onClick={onRefresh} title="立即同步最新状态">
          ↻ 同步
        </button>
        <button
          type="button"
          className={`icon-btn primary ${drawerOpen ? 'active' : ''}`}
          onClick={onToggleDrawer}
        >
          {drawerOpen ? '收起面板' : `${selfShort}面板${pendingPlans > 0 ? ` (${pendingPlans})` : ''}`}
        </button>
      </div>
    </header>
  )
}
