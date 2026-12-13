import React from 'react'
import type { ViewMode } from '../engine/DioramaEngine'
import type { TimePhase, WeatherKind } from '../engine/weatherFx3d'

interface Props {
  viewMode: ViewMode
  activeView: 'home' | 'town'
  pixelScale: number
  showAmbient: boolean
  showLandmarks: boolean
  zenMode: boolean
  isFullscreen: boolean
  previewPhase: TimePhase | 'real'
  previewWeather: WeatherKind | 'real'
  travelDemo: string
  onViewMode: (m: ViewMode) => void
  onResetCam: () => void
  onOverviewCam: () => void
  onPixelScale: (s: number) => void
  onToggleAmbient: () => void
  onToggleLandmarks: () => void
  onToggleZen: () => void
  onToggleFullscreen: () => void
  onPreviewPhase: (p: TimePhase | 'real') => void
  onPreviewWeather: (w: WeatherKind | 'real') => void
  onTravelDemo: (val: string) => void
}

export const BottomControls: React.FC<Props> = ({
  viewMode,
  activeView,
  pixelScale,
  showAmbient,
  showLandmarks,
  zenMode,
  isFullscreen,
  previewPhase,
  previewWeather,
  travelDemo,
  onViewMode,
  onResetCam,
  onOverviewCam,
  onPixelScale,
  onToggleAmbient,
  onToggleLandmarks,
  onToggleZen,
  onToggleFullscreen,
  onPreviewPhase,
  onPreviewWeather,
  onTravelDemo,
}) => {
  if (zenMode) {
    return (
      <div className="zen-exit">
        <button type="button" className="ctrl-btn" onClick={onToggleZen}>
          退出纯净挂机
        </button>
      </div>
    )
  }

  return (
    <div className="bottom-controls">
      <div className="ctrl-group">
        <button
          type="button"
          className={`ctrl-btn ${viewMode === 'auto' ? 'active' : ''}`}
          onClick={() => onViewMode('auto')}
        >
          自动跟随
        </button>
        <button
          type="button"
          className={`ctrl-btn ${viewMode === 'home' ? 'active' : ''}`}
          onClick={() => onViewMode('home')}
        >
          微缩家里
        </button>
        <button
          type="button"
          className={`ctrl-btn ${viewMode === 'town' ? 'active' : ''}`}
          onClick={() => onViewMode('town')}
        >
          海湾城小镇
        </button>
        <button type="button" className="ctrl-btn" onClick={onResetCam} title="回到当前聚焦视角">
          回正视角
        </button>
        {activeView === 'town' && (
          <button type="button" className="ctrl-btn" onClick={onOverviewCam} title="高空俯瞰整座海湾城山海全景">
            全城全景
          </button>
        )}
      </div>

      <div className="ctrl-group">
        <label className="ctrl-select" title="调节画面像素化颗粒度">
          像素感
          <select value={pixelScale} onChange={(e) => onPixelScale(Number(e.target.value))}>
            <option value={1}>细腻 1x</option>
            <option value={2}>柔和像素 2x</option>
            <option value={3}>复古像素 3x</option>
          </select>
        </label>

        {activeView === 'town' && (
          <button
            type="button"
            className={`ctrl-btn ${showLandmarks ? 'active' : ''}`}
            onClick={onToggleLandmarks}
            title="显示/隐藏大地图城区与建筑地标名牌"
          >
            地标:{showLandmarks ? '开' : '关'}
          </button>
        )}

        <button
          type="button"
          className={`ctrl-btn ${showAmbient ? 'active' : ''}`}
          onClick={onToggleAmbient}
          title="小镇营业店铺周围的无名氛围路人"
        >
          路人:{showAmbient ? '开' : '关'}
        </button>

        <label className="ctrl-select" title="本地预览角色沿真实道路出行与各种交通工具，绝不影响真实状态">
          出行演示
          <select value={travelDemo} onChange={(e) => onTravelDemo(e.target.value)}>
            <option value="off">实况同步</option>
            <option value="walk:zemu-fushi">🚶 步行→泽木服饰</option>
            <option value="bike:beach-s">🚲 自行车→海边南湾</option>
            <option value="ebike:tackle">🛵 电瓶车→潮信渔具</option>
            <option value="taxi:beach-s">🚕 打车→海边南湾</option>
            <option value="bus:st-old">🚌 公交车→老城站</option>
            <option value="metro:library">🚇 地铁1号线→图书馆</option>
          </select>
        </label>

        <label className="ctrl-select" title="仅本地画面调试预览，不影响真实数据">
          时辰
          <select value={previewPhase} onChange={(e) => onPreviewPhase(e.target.value as TimePhase | 'real')}>
            <option value="real">同步真实</option>
            <option value="dawn">清晨</option>
            <option value="day">白天</option>
            <option value="dusk">黄昏</option>
            <option value="night">夜晚</option>
          </select>
        </label>

        <label className="ctrl-select" title="仅本地画面调试预览，不影响真实数据">
          天气
          <select value={previewWeather} onChange={(e) => onPreviewWeather(e.target.value as WeatherKind | 'real')}>
            <option value="real">同步真实</option>
            <option value="snow">小雪</option>
            <option value="rain">下雨</option>
            <option value="clear">晴天</option>
            <option value="cloudy">多云</option>
          </select>
        </label>

        <button type="button" className="ctrl-btn" onClick={onToggleZen}>
          纯净挂机
        </button>

        <button
          type="button"
          className={`ctrl-btn ${isFullscreen ? 'active' : ''}`}
          onClick={onToggleFullscreen}
          title="切换浏览器全屏显示"
        >
          {isFullscreen ? '退出全屏' : '全屏'}
        </button>
      </div>
    </div>
  )
}
