import React from 'react'
import type { InspectInfo, ProjectedLandmark } from '../types/world'

interface Props {
  landmarks: ProjectedLandmark[]
  visible: boolean
  onSelect: (info: InspectInfo) => void
}

/**
 * Cities: Skylines / setting-map style floating district & building pins.
 * Districts appear cleanly at overview zoom; building pills appear as you zoom in.
 */
export const LandmarkOverlay: React.FC<Props> = ({ landmarks, visible, onSelect }) => {
  if (!visible || landmarks.length === 0) return null
  return (
    <div className="landmark-overlay">
      {landmarks.map((lm) => (
        <button
          key={lm.id}
          type="button"
          className={`landmark-pin ${lm.kind} ${lm.isOpen === false ? 'closed' : ''}`}
          style={{
            transform: `translate3d(${Math.round(lm.screenX)}px, ${Math.round(lm.screenY)}px, 0)`,
          }}
          onClick={() => lm.info && onSelect(lm.info)}
        >
          {lm.name}
        </button>
      ))}
    </div>
  )
}
