export interface WorldState {
  time?: string
  fish?: string
  stage?: string
  presence?: string
  last_call?: string
  weather?: {
    sky?: string
    temp?: number
  }
  phase?: 'dawn' | 'day' | 'dusk' | 'night' | string
  status?: string
  where?: {
    kind?: string
    text?: string
    area?: { id?: string; name?: string }
    place?: { id?: string; name?: string }
    to?: { id?: string; name?: string } | null
    arrive?: string | null
    step?: string | null
    line?: string | null
    next?: string | null
    road?: string | null
    door?: string
    region?: string
    x?: number
    y?: number
  }
  doing?: {
    id?: string
    label?: string
    name?: string
    text?: string
    until?: string
  } | null
  guests?: Array<{ fish: string; stay?: boolean; bed?: string | null }>
  figure?: {
    pose?: string
    bubble?: string | null
    asleep?: boolean
    fx?: string | null
    delivering?: boolean
    mate?: string | null
  }
  body?: {
    text?: string
    full?: string
    energy?: string
    feel?: string
    outside?: boolean
    airTemp?: number
    wet?: boolean
    bath?: boolean
    ill?: string | null
    lack?: string | null
  }
  outfit?: {
    id?: string
    name?: string
    look?: string
  }
  money?: number
  unread?: {
    talk?: number
    message?: number
    note?: number
    friend_request?: number
  }
}

export interface FurnitureItem {
  desc: string
  kind: string
}

export interface HomeRoomData {
  name: string
  items: FurnitureItem[]
}

export interface ProfileData {
  name: string
  appearance: string
  outfitDesc: string
  homeAddress: string
  rooms: HomeRoomData[]
  wallet: number | null
  items: Array<{ raw: string; name: string; atHome: boolean; isDish: boolean }>
  dishes: Array<{ raw: string; name: string; atHome: boolean; isDish: boolean }>
  wardrobe: Array<{ raw: string; name: string; wearing: boolean }>
  recipes: string[]
}

export interface PlaceData {
  id: string
  name: string
  region: string
  regionName: string
  tags: string
  category: 'residential' | 'food' | 'shop' | 'nature' | 'transit' | 'service'
  openRange: { start: string; end: string } | null
  walkMin: number | null
  isOpen: boolean
  learnedCoord: { x: number; y: number } | null
  raw: string
}

export interface NearbyPerson {
  fish: string
  role: 'guest' | 'crew' | 'nearby'
  stay?: boolean
}

export interface SpeechBubbleData {
  id: string
  speaker: string
  text: string
  isSelf: boolean
  source: string
  at: number
}

export interface EventLogItem {
  id: string
  kind: string
  time: string
  text: string
  at: number
}

export interface PlanItem {
  id: number
  title: string
  due?: string
  note?: string
  priority?: string
  status: string
  updatedAt?: string
}

export interface MemoryItem {
  id: string
  text: string
  category?: string
  createdAt?: string
  tags?: string[]
}

export interface DiaryItem {
  name: string
  title: string
  content: string
  updatedAt: string
}

export type TravelMode = 'walk' | 'bike' | 'ebike' | 'taxi' | 'bus' | 'metro'

export interface TravelTripData {
  active: boolean
  fromPlaceId: string
  toPlaceId: string
  toPlaceName: string
  mode: TravelMode
  line?: string | null
  nextStop?: string | null
  road?: string | null
  startAt: number
  arriveAt: number
  durationMin: number | null
  departTime: string | null
  arriveTime: string | null
}

export interface WorldSnapshot {
  seq: number
  selfFish?: string
  lastSyncAt: string | null
  lastError: string | null
  state: WorldState | null
  isHome: boolean
  homeRoom: string
  trip?: TravelTripData | null
  profile: ProfileData | null
  places: PlaceData[]
  nearbyPeople: NearbyPerson[]
  bubbles: SpeechBubbleData[]
  events: EventLogItem[]
  plans: PlanItem[]
  memories: MemoryItem[]
  diaries: DiaryItem[]
  wakeLogs: string[]
}

export interface ProjectedActor {
  id: string
  label: string
  isSelf: boolean
  screenX: number
  screenY: number
  visible: boolean
  bubbleText?: string
  statusTag?: string
  role?: string
  isIndoors?: boolean
  indoorPlaceName?: string
  vehicleBadgeText?: string
  avatarUrl?: string
}

export interface ProjectedLandmark {
  id: string
  name: string
  kind: 'district' | 'place'
  screenX: number
  screenY: number
  isOpen?: boolean
  info?: InspectInfo
}

export interface InspectInfo {
  title: string
  subtitle?: string
  lines: string[]
  kind: 'furniture' | 'place' | 'actor'
  actorId?: string
}
