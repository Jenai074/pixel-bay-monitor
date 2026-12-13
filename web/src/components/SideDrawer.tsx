import React, { useState } from 'react'
import type { WorldSnapshot } from '../types/world'

interface Props {
  open: boolean
  snapshot: WorldSnapshot | null
  onClose: () => void
}

type TabKey = 'live' | 'plan' | 'home' | 'diary'

export const SideDrawer: React.FC<Props> = ({ open, snapshot, onClose }) => {
  const [tab, setTab] = useState<TabKey>('live')
  const [selectedDiaryIdx, setSelectedDiaryIdx] = useState(0)

  if (!open) return null

  const state = snapshot?.state
  const profile = snapshot?.profile
  const selfTitle = snapshot?.selfFish || state?.fish || profile?.name || '海湾城居民'
  const plans = snapshot?.plans || []
  const pendingPlans = plans.filter((p) => p.status !== 'done')
  const donePlans = plans.filter((p) => p.status === 'done').slice(-8).reverse()
  const diaries = snapshot?.diaries || []
  const activeDiary = diaries[selectedDiaryIdx] || diaries[0]

  return (
    <aside className="side-drawer">
      <div className="drawer-header">
        <div>
          <div className="drawer-title">{selfTitle}</div>
          <div className="drawer-sub">
            {state?.status || '连接中'} · {state?.outfit?.name || '休闲穿搭'}
          </div>
        </div>
        <button type="button" className="close-btn" onClick={onClose}>
          ✕
        </button>
      </div>

      <nav className="drawer-tabs">
        <button type="button" className={tab === 'live' ? 'active' : ''} onClick={() => setTab('live')}>
          实时动态
        </button>
        <button type="button" className={tab === 'plan' ? 'active' : ''} onClick={() => setTab('plan')}>
          计划 ({pendingPlans.length})
        </button>
        <button type="button" className={tab === 'home' ? 'active' : ''} onClick={() => setTab('home')}>
          家与物品
        </button>
        <button type="button" className={tab === 'diary' ? 'active' : ''} onClick={() => setTab('diary')}>
          日记记忆
        </button>
      </nav>

      <div className="drawer-body">
        {tab === 'live' && (
          <div className="section-stack">
            <section className="card">
              <h4>当前对话气泡（最近）</h4>
              {(snapshot?.bubbles || []).length === 0 ? (
                <p className="muted">暂无最近对话记录</p>
              ) : (
                <ul className="chat-list">
                  {[...(snapshot?.bubbles || [])].reverse().map((b) => (
                    <li key={b.id} className={b.isSelf ? 'self' : 'other'}>
                      <strong>{b.speaker.split('#')[0]}</strong>：{b.text}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card">
              <h4>实时事件流</h4>
              {(snapshot?.events || []).length === 0 ? (
                <p className="muted">暂未收到新事件，每 12 秒静默刷新</p>
              ) : (
                <ul className="simple-list">
                  {(snapshot?.events || []).slice(0, 12).map((ev) => (
                    <li key={ev.id}>
                      <span className="tag">{ev.kind}</span> {ev.time} {ev.text}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card">
              <h4>唤醒心跳（fish-wake.log）</h4>
              <div className="log-box">
                {(snapshot?.wakeLogs || []).slice(0, 8).map((line, i) => (
                  <div key={i} className="log-line">
                    {line}
                  </div>
                ))}
              </div>
            </section>
          </div>
        )}

        {tab === 'plan' && (
          <div className="section-stack">
            <section className="card">
              <h4>进行中 / 待办（{pendingPlans.length}）</h4>
              {pendingPlans.length === 0 ? (
                <p className="muted">目前没有未完成计划，正在自由安排中～</p>
              ) : (
                <ul className="plan-list">
                  {pendingPlans.map((p) => (
                    <li key={p.id}>
                      <div className="plan-title">
                        #{p.id} {p.title}
                      </div>
                      {p.due && <div className="plan-meta">时间：{p.due}</div>}
                      {p.note && <div className="plan-note">{p.note}</div>}
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card">
              <h4>最近已完成</h4>
              <ul className="plan-list done">
                {donePlans.map((p) => (
                  <li key={p.id}>
                    <div className="plan-title">
                      ✓ #{p.id} {p.title}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        )}

        {tab === 'home' && (
          <div className="section-stack">
            <section className="card">
              <h4>衣柜（文字清单）</h4>
              <div className="chip-wrap">
                {(profile?.wardrobe || []).map((w, i) => (
                  <span key={i} className={`chip ${w.wearing ? 'active' : ''}`}>
                    {w.name}
                    {w.wearing ? ' · 正穿' : ''}
                  </span>
                ))}
              </div>
            </section>

            <section className="card">
              <h4>今天自己做的菜</h4>
              {(profile?.dishes || []).length === 0 ? (
                <p className="muted">今天还没有存菜</p>
              ) : (
                <ul className="simple-list">
                  {(profile?.dishes || []).map((d, i) => (
                    <li key={i}>{d.raw}</li>
                  ))}
                </ul>
              )}
            </section>

            <section className="card">
              <h4>家里房间与家具（实时同步到 3D）</h4>
              {(profile?.rooms || []).map((r) => (
                <div key={r.name} className="room-block">
                  <strong>{r.name}</strong>：{r.items.map((it) => it.desc).join('；')}
                </div>
              ))}
            </section>

            <section className="card">
              <h4>冰箱与背包物品（{(profile?.items || []).length}）</h4>
              <div className="chip-wrap">
                {(profile?.items || []).map((it, i) => (
                  <span key={i} className="chip">
                    {it.name}
                  </span>
                ))}
              </div>
            </section>
          </div>
        )}

        {tab === 'diary' && (
          <div className="section-stack">
            <section className="card">
              <h4>睡前日记</h4>
              {diaries.length === 0 ? (
                <p className="muted">还没有日记文件</p>
              ) : (
                <>
                  <div className="chip-wrap" style={{ marginBottom: 8 }}>
                    {diaries.map((d, idx) => (
                      <button
                        key={d.name}
                        type="button"
                        className={`chip btn ${idx === selectedDiaryIdx ? 'active' : ''}`}
                        onClick={() => setSelectedDiaryIdx(idx)}
                      >
                        {d.title}
                      </button>
                    ))}
                  </div>
                  {activeDiary && <pre className="diary-content">{activeDiary.content}</pre>}
                </>
              )}
            </section>

            <section className="card">
              <h4>长期记忆（{(snapshot?.memories || []).length} 条）</h4>
              <ul className="simple-list">
                {(snapshot?.memories || []).slice(-10).reverse().map((m) => (
                  <li key={m.id}>{m.text}</li>
                ))}
              </ul>
            </section>
          </div>
        )}
      </div>
    </aside>
  )
}
