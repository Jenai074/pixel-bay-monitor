import React, { useCallback, useEffect, useRef, useState } from 'react'
import { BottomControls } from './components/BottomControls'
import { InspectCard } from './components/InspectCard'
import { LandmarkOverlay } from './components/LandmarkOverlay'
import { SideDrawer } from './components/SideDrawer'
import { SpeechOverlay } from './components/SpeechOverlay'
import { TopBar } from './components/TopBar'
import { DioramaEngine, ViewMode } from './engine/DioramaEngine'
import type { TimePhase, WeatherKind } from './engine/weatherFx3d'
import type { InspectInfo, ProjectedActor, ProjectedLandmark, TravelMode, WorldSnapshot } from './types/world'

const PREFS_KEY = 'pixel-bay-monitor-prefs-v1'

interface SavedPrefs {
  viewMode?: ViewMode
  pixelScale?: number
  showAmbient?: boolean
  showLandmarks?: boolean
}

function loadPrefs(): SavedPrefs {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as SavedPrefs
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

export const App: React.FC = () => {
  const initialPrefs = useRef<SavedPrefs | null>(null)
  if (initialPrefs.current === null) {
    initialPrefs.current = loadPrefs()
  }

  const stageRef = useRef<HTMLDivElement | null>(null)
  const engineRef = useRef<DioramaEngine | null>(null)
  const snapshotRef = useRef<WorldSnapshot | null>(null)

  const [snapshot, setSnapshot] = useState<WorldSnapshot | null>(null)
  const [connected, setConnected] = useState(false)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [zenMode, setZenMode] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [viewMode, setViewMode] = useState<ViewMode>(initialPrefs.current.viewMode || 'auto')
  const [activeView, setActiveView] = useState<'home' | 'town'>('home')
  const [pixelScale, setPixelScale] = useState<number>(initialPrefs.current.pixelScale || 2)
  const [showAmbient, setShowAmbient] = useState<boolean>(initialPrefs.current.showAmbient ?? true)
  const [showLandmarks, setShowLandmarks] = useState<boolean>(initialPrefs.current.showLandmarks ?? true)
  const [previewPhase, setPreviewPhase] = useState<TimePhase | 'real'>('real')
  const [previewWeather, setPreviewWeather] = useState<WeatherKind | 'real'>('real')
  const [travelDemo, setTravelDemo] = useState<string>('off')
  const [bgGradient, setBgGradient] = useState('linear-gradient(180deg, #1b2746 0%, #2d3e65 55%, #4a5373 100%)')
  const [projectedActors, setProjectedActors] = useState<ProjectedActor[]>([])
  const [projectedLandmarks, setProjectedLandmarks] = useState<ProjectedLandmark[]>([])
  const [inspectInfo, setInspectInfo] = useState<InspectInfo | null>(null)

  const handleSelectActor = useCallback((actorId: string, label: string, subtitleHint?: string) => {
    const snap = snapshotRef.current
    const selfId = snap?.selfFish || snap?.state?.fish || snap?.profile?.name || ''
    const isSelf = Boolean(selfId && actorId === selfId)
    const related = (snap?.bubbles || [])
      .filter((b) => b.speaker === actorId || (isSelf && b.isSelf))
      .slice(-5)
      .reverse()

    const lines: string[] = []
    if (isSelf && snap?.state) {
      const whereText = snap.isHome
        ? `在家 · ${snap.homeRoom || '客厅'}`
        : snap.state.where?.place?.name || snap.state.where?.area?.name || snap.state.where?.text || '海湾城'
      const doingText = snap.state.figure?.asleep
        ? '正在睡觉'
        : snap.state.doing?.label || snap.state.doing?.name || snap.state.status || ''
      lines.push(doingText ? `当前：${whereText}（${doingText}）` : `当前：${whereText}`)
      if (snap.state.outfit?.name) {
        lines.push(`穿搭：${snap.state.outfit.name}`)
      }
    }

    if (related.length > 0) {
      lines.push(...related.map((b) => `「${b.text}」`))
    } else if (lines.length === 0) {
      lines.push('最近暂时没有新的发言记录～')
    } else {
      lines.push('最近发言：暂时没有新的发言记录～')
    }

    setInspectInfo({
      kind: 'actor',
      actorId,
      title: label,
      subtitle: subtitleHint || `${actorId || label} · 最近动态`,
      lines,
    })
  }, [])

  useEffect(() => {
    if (!stageRef.current) return
    const engine = new DioramaEngine(stageRef.current, {
      onProjectActors: (list) => setProjectedActors(list),
      onProjectLandmarks: (list) => setProjectedLandmarks(list),
      onActiveViewChange: (v) => setActiveView(v),
      onInspect: (info) => {
        if (info?.kind === 'actor') {
          handleSelectActor(info.actorId || info.title, info.title, info.subtitle)
          return
        }
        setInspectInfo(info)
      },
      onThemeGradient: (g) => setBgGradient(g),
    })
    engineRef.current = engine
    const prefs = initialPrefs.current || {}
    if (prefs.pixelScale) engine.setPixelScale(prefs.pixelScale)
    if (prefs.showAmbient !== undefined) engine.setShowAmbient(prefs.showAmbient)
    if (prefs.showLandmarks !== undefined) engine.setShowLandmarks(prefs.showLandmarks)
    if (prefs.viewMode && prefs.viewMode !== 'auto') engine.setViewMode(prefs.viewMode)
    return () => {
      engine.dispose()
      engineRef.current = null
    }
  }, [])

  // 持久化本地浏览器显示偏好
  useEffect(() => {
    try {
      window.localStorage.setItem(
        PREFS_KEY,
        JSON.stringify({ viewMode, pixelScale, showAmbient, showLandmarks })
      )
    } catch {
      /* ignore */
    }
  }, [viewMode, pixelScale, showAmbient, showLandmarks])

  // 同步浏览器全屏状态
  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement))
    document.addEventListener('fullscreenchange', onFsChange)
    return () => document.removeEventListener('fullscreenchange', onFsChange)
  }, [])

  // 动态同步本地浏览器标签页标题，挂在标签栏一眼看清实况
  useEffect(() => {
    const selfId = snapshot?.selfFish || snapshot?.state?.fish || snapshot?.profile?.name || '海湾城监控'
    if (!connected) {
      document.title = `[连接中] ${selfId} · 海湾城监控`
      return
    }
    const trip = snapshot?.trip
    if (trip?.active && trip.toPlaceName) {
      const modeIcon: Record<TravelMode, string> = {
        walk: '🚶',
        bike: '🚲',
        ebike: '🛵',
        taxi: '🚕',
        bus: '🚌',
        metro: '🚇',
      }
      document.title = `${modeIcon[trip.mode] || '🚶'}前往${trip.toPlaceName} · 海湾城监控`
      return
    }
    if (snapshot?.isHome) {
      const room = snapshot.homeRoom || '客厅'
      const sleeping = snapshot.state?.figure?.asleep ? ' 💤' : ''
      document.title = `在家·${room}${sleeping} · 海湾城监控`
      return
    }
    const area = snapshot?.state?.where?.area?.name || snapshot?.state?.where?.text || '海湾城'
    document.title = `${area} · 海湾城监控`
  }, [connected, snapshot])

  useEffect(() => {
    let es: EventSource | null = null
    let retryTimer: number | null = null

    const connect = () => {
      es = new EventSource('/api/stream')
      es.addEventListener('open', () => setConnected(true))
      es.addEventListener('snapshot', (ev) => {
        try {
          const data = JSON.parse((ev as MessageEvent).data) as WorldSnapshot
          snapshotRef.current = data
          setSnapshot(data)
          engineRef.current?.updateSnapshot(data)
        } catch {
          /* ignore */
        }
      })
      es.onerror = () => {
        setConnected(false)
        es?.close()
        retryTimer = window.setTimeout(connect, 3500)
      }
    }

    connect()
    return () => {
      es?.close()
      if (retryTimer) clearTimeout(retryTimer)
    }
  }, [])

  const handleRefresh = useCallback(async () => {
    try {
      await fetch('/api/refresh', { method: 'POST' })
    } catch {
      /* ignore */
    }
  }, [])

  const handleViewMode = useCallback((m: ViewMode) => {
    setViewMode(m)
    engineRef.current?.setViewMode(m)
  }, [])

  const handlePixelScale = useCallback((s: number) => {
    setPixelScale(s)
    engineRef.current?.setPixelScale(s)
  }, [])

  const handleToggleAmbient = useCallback(() => {
    setShowAmbient((prev) => {
      const next = !prev
      engineRef.current?.setShowAmbient(next)
      return next
    })
  }, [])

  const handleToggleLandmarks = useCallback(() => {
    setShowLandmarks((prev) => {
      const next = !prev
      engineRef.current?.setShowLandmarks(next)
      return next
    })
  }, [])

  const handlePreviewPhase = useCallback(
    (p: TimePhase | 'real') => {
      setPreviewPhase(p)
      engineRef.current?.setPreviewAtmosphere(p, previewWeather)
    },
    [previewWeather]
  )

  const handlePreviewWeather = useCallback(
    (w: WeatherKind | 'real') => {
      setPreviewWeather(w)
      engineRef.current?.setPreviewAtmosphere(previewPhase, w)
    },
    [previewPhase]
  )

  const handleToggleFullscreen = useCallback(() => {
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => undefined)
    } else {
      void document.documentElement.requestFullscreen?.().catch(() => undefined)
    }
  }, [])

  const handleTravelDemo = useCallback((val: string) => {
    setTravelDemo(val)
    if (val === 'off') {
      engineRef.current?.stopTravelDemo()
      return
    }
    const [mode, destId] = val.split(':') as [TravelMode, string]
    setViewMode('town')
    engineRef.current?.startTravelDemo(mode, destId, () => {
      setTravelDemo('off')
    })
  }, [])

  return (
    <div className="app-shell" style={{ background: bgGradient }}>
      {!zenMode && (
        <TopBar
          snapshot={snapshot}
          connected={connected}
          drawerOpen={drawerOpen}
          onToggleDrawer={() => setDrawerOpen((v) => !v)}
          onRefresh={handleRefresh}
        />
      )}

      <main className="stage-wrap">
        <div ref={stageRef} className="canvas-host" />
        <LandmarkOverlay
          landmarks={projectedLandmarks}
          visible={activeView === 'town' && showLandmarks && !zenMode}
          onSelect={(info) => setInspectInfo(info)}
        />
        <SpeechOverlay actors={projectedActors} hidden={false} onSelectActor={handleSelectActor} />
        {!zenMode && (
          <div className="orbit-hint">
            {activeView === 'town'
              ? '左键平移地图 · 右键旋转视角 · WASD 漫游 · 滚轮缩放全景/街景'
              : '左键旋转 · 右键平移 · 滚轮缩放 · 点击家具或人物查看详情'}
          </div>
        )}
      </main>

      <InspectCard info={inspectInfo} onClose={() => setInspectInfo(null)} />

      <SideDrawer open={!zenMode && drawerOpen} snapshot={snapshot} onClose={() => setDrawerOpen(false)} />

      <BottomControls
        viewMode={viewMode}
        activeView={activeView}
        pixelScale={pixelScale}
        showAmbient={showAmbient}
        showLandmarks={showLandmarks}
        zenMode={zenMode}
        isFullscreen={isFullscreen}
        previewPhase={previewPhase}
        previewWeather={previewWeather}
        travelDemo={travelDemo}
        onViewMode={handleViewMode}
        onResetCam={() => engineRef.current?.resetCamera()}
        onOverviewCam={() => engineRef.current?.focusOverview()}
        onPixelScale={handlePixelScale}
        onToggleAmbient={handleToggleAmbient}
        onToggleLandmarks={handleToggleLandmarks}
        onToggleZen={() => setZenMode((v) => !v)}
        onToggleFullscreen={handleToggleFullscreen}
        onPreviewPhase={handlePreviewPhase}
        onPreviewWeather={handlePreviewWeather}
        onTravelDemo={handleTravelDemo}
      />
    </div>
  )
}
