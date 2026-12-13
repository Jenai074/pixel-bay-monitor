import React from 'react'
import type { ProjectedActor } from '../types/world'

interface Props {
  actors: ProjectedActor[]
  hidden: boolean
  onSelectActor: (actorId: string, label: string) => void
}

/**
 * Renders crisp, cozy speech bubbles and name tags anchored above 3D paper actors,
 * with simple collision-avoidance vertical stagger so two chatting characters never overlap.
 */
export const SpeechOverlay: React.FC<Props> = ({ actors, hidden, onSelectActor }) => {
  if (hidden) return null

  const visible = actors.filter((a) => a.visible)
  // Compute vertical stagger offset if two actors with bubbles are close horizontally
  const offsets = new Map<string, number>()
  const withBubble = visible.filter((a) => a.bubbleText || a.statusTag).sort((a, b) => a.screenX - b.screenX)
  for (let i = 1; i < withBubble.length; i++) {
    const prev = withBubble[i - 1]
    const cur = withBubble[i]
    if (Math.abs(cur.screenX - prev.screenX) < 175 && Math.abs(cur.screenY - prev.screenY) < 70) {
      offsets.set(cur.id, (offsets.get(prev.id) || 0) + 56)
    }
  }

  return (
    <div className="speech-overlay">
      {visible.map((actor) => {
        const extraY = offsets.get(actor.id) || 0
        const hasSpeech = Boolean(actor.bubbleText)
        const shortSpeech =
          actor.bubbleText && actor.bubbleText.length > 42
            ? actor.bubbleText.slice(0, 42) + '…'
            : actor.bubbleText

        return (
          <div
            key={actor.id}
            className="actor-anchor"
            style={{
              transform: `translate3d(${Math.round(actor.screenX)}px, ${Math.round(actor.screenY)}px, 0)`,
            }}
          >
            {hasSpeech && (
              <button
                type="button"
                className={`speech-bubble ${actor.isSelf ? 'self' : 'friend'}`}
                style={{ marginBottom: `${10 + extraY}px` }}
                onClick={() => onSelectActor(actor.id, actor.label)}
                title="点击查看完整对话记录"
              >
                <span className="speech-text">{shortSpeech}</span>
              </button>
            )}

            {!hasSpeech && actor.statusTag && (
              <div
                className="status-pill"
                style={{ marginBottom: `${6 + extraY}px` }}
              >
                {actor.statusTag}
              </div>
            )}

            {actor.isIndoors ? (
              <button
                type="button"
                className={`indoor-avatar-pin ${actor.isSelf ? 'self' : 'friend'}`}
                onClick={() => onSelectActor(actor.id, actor.label)}
                title={`${actor.label}正在${actor.indoorPlaceName || '建筑'}里面`}
              >
                <span className="indoor-avatar-ring">
                  <img
                    src={actor.avatarUrl || '/sprites/maoxipi-front.png'}
                    alt={actor.label}
                    className="indoor-avatar-img"
                  />
                </span>
                <span className="indoor-avatar-tag">
                  {actor.isSelf ? '★ ' : ''}
                  {actor.label}
                  {actor.vehicleBadgeText
                    ? ` · ${actor.vehicleBadgeText}`
                    : actor.indoorPlaceName
                      ? ` · ${actor.indoorPlaceName}内`
                      : ' · 在室内'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                className={`name-badge ${actor.isSelf ? 'self' : 'friend'}`}
                onClick={() => onSelectActor(actor.id, actor.label)}
              >
                {actor.isSelf ? '★ ' : ''}
                {actor.label}
              </button>
            )}
          </div>
        )
      })}
    </div>
  )
}
