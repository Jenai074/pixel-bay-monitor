import React from 'react'
import type { InspectInfo } from '../types/world'

interface Props {
  info: InspectInfo | null
  onClose: () => void
}

export const InspectCard: React.FC<Props> = ({ info, onClose }) => {
  if (!info) return null
  const lines = Array.isArray(info.lines) ? info.lines : []
  return (
    <div className="inspect-card">
      <div className="inspect-head">
        <div>
          <div className="inspect-title">{info.title}</div>
          {info.subtitle && <div className="inspect-sub">{info.subtitle}</div>}
        </div>
        <button type="button" className="close-btn" onClick={onClose}>
          ✕
        </button>
      </div>
      <div className="inspect-body">
        {lines.map((line, i) => (
          <div key={i} className="inspect-line">
            {line}
          </div>
        ))}
      </div>
    </div>
  )
}
