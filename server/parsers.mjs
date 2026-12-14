/**
 * Pure parsers for fish-world read-only text outputs (world_profile, world_find)
 * and home room / open-hours inference.
 */

export function parseProfileText(raw) {
  const result = {
    raw: raw || '',
    name: '',
    appearance: '',
    outfitDesc: '',
    homeAddress: '',
    rooms: [],
    wallet: null,
    items: [],
    dishes: [],
    wardrobe: [],
    recipes: [],
  }
  if (!raw || typeof raw !== 'string') return result

  const lines = raw.split(/\r?\n/)
  let inHome = false

  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed) continue

    if (/^.+?#\d+$/.test(trimmed) && !trimmed.includes('：')) {
      result.name = trimmed
      continue
    }
    if (trimmed.startsWith('外貌：')) {
      result.appearance = trimmed.slice(3).trim()
      inHome = false
      continue
    }
    if (trimmed.startsWith('穿着：')) {
      result.outfitDesc = trimmed.slice(3).trim()
      inHome = false
      continue
    }
    if (trimmed.startsWith('家：')) {
      result.homeAddress = trimmed.slice(2).trim()
      inHome = true
      continue
    }
    if (inHome && /^ {2,}/.test(line) && trimmed.includes('：')) {
      const idx = trimmed.indexOf('：')
      const roomName = trimmed.slice(0, idx).trim()
      const rest = trimmed.slice(idx + 1).trim()
      const furniture = rest
        .split(/[；;]/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map((desc) => ({
          desc,
          kind: classifyFurniture(desc),
        }))
      result.rooms.push({ name: roomName, items: furniture })
      continue
    }

    inHome = false
    if (trimmed.startsWith('钱包：')) {
      const m = trimmed.match(/(\d+)/)
      if (m) result.wallet = Number(m[1])
      continue
    }
    if (trimmed.startsWith('东西：')) {
      const body = trimmed.slice(3).trim()
      const parts = splitTopLevel(body, '、')
      for (const p of parts) {
        const atHome = p.includes('家里放着')
        const isDish = p.includes('自己做的')
        const cleanName = p.split(/[（(]/)[0].trim()
        const entry = {
          raw: p,
          name: cleanName,
          atHome,
          isDish,
        }
        result.items.push(entry)
        if (isDish) result.dishes.push(entry)
      }
      continue
    }
    if (trimmed.startsWith('衣柜')) {
      const idx = trimmed.indexOf('：')
      if (idx >= 0) {
        const parts = splitTopLevel(trimmed.slice(idx + 1).trim(), '、')
        result.wardrobe = parts.map((p) => ({
          raw: p,
          wearing: p.includes('正穿着'),
          name: p.replace(/（正穿着）/g, '').replace(/\s+[a-z0-9-]+$/i, '').trim(),
        }))
      }
      continue
    }
    if (trimmed.startsWith('会做的菜：')) {
      const body = trimmed.slice(5).split('；')[0]
      result.recipes = splitTopLevel(body, '、')
    }
  }

  return result
}

function splitTopLevel(text, sep) {
  const out = []
  let cur = ''
  let depth = 0
  for (const ch of text) {
    if (ch === '（' || ch === '(') depth += 1
    else if (ch === '）' || ch === ')') depth = Math.max(0, depth - 1)
    if (ch === sep && depth === 0) {
      if (cur.trim()) out.push(cur.trim())
      cur = ''
    } else {
      cur += ch
    }
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

export function classifyFurniture(desc) {
  const s = String(desc || '')
  if (/鱼缸|金鱼/.test(s)) return 'fishtank'
  if (/棋盘|棋子/.test(s)) return 'chessboard'
  if (/沙发床/.test(s)) return 'sofabed'
  if (/沙发/.test(s)) return 'sofa'
  if (/茶几/.test(s)) return 'coffee_table'
  if (/茶盘|茶具/.test(s)) return 'tea_set'
  if (/收音机/.test(s)) return 'radio'
  if (/兔子|玩偶|娃娃/.test(s)) return 'plushie'
  if (/小猪|存钱罐/.test(s)) return 'piggy_bank'
  if (/床头灯|台灯/.test(s)) return 'lamp'
  if (/衣柜/.test(s)) return 'wardrobe'
  if (/床/.test(s)) return 'bed'
  if (/书桌|桌/.test(s)) return 'desk'
  if (/储物柜|柜/.test(s)) return 'cabinet'
  if (/盒子|礼盒/.test(s)) return 'box'
  if (/灶台|锅/.test(s)) return 'stove'
  if (/冰箱/.test(s)) return 'fridge'
  if (/洗碗池|洗手池/.test(s)) return 'sink'
  if (/热水器/.test(s)) return 'heater'
  if (/洗衣机/.test(s)) return 'washer'
  if (/浴缸|泡澡/.test(s)) return 'bathtub'
  if (/晾衣架/.test(s)) return 'drying_rack'
  if (/盆栽|花|植物|绿植/.test(s)) return 'plant'
  return 'decor'
}

export function classifyPlace(name, tags) {
  const s = `${name} ${tags}`
  if (/苑|小区|公寓|宿舍|住宅/.test(s)) return 'residential'
  if (/包|粉|面|饭|排档|烧烤|茶|咖啡|汉堡|餐|食|酒楼|火锅|蛋糕|奶茶/.test(s)) return 'food'
  if (/山|峰|谷|廊|庙|园|菜园|堤|海边|公园|广场|沙滩|林|湖/.test(s)) return 'nature'
  if (/站|公交|地铁|码头/.test(s)) return 'transit'
  if (/超市|小卖部|家居|服装|汉服|药房|宠物|书店|花店|市场|商场|店/.test(s)) return 'shop'
  return 'service'
}

export function parsePlacesText(raw, fallbackRegion = 'north') {
  const places = []
  if (!raw || typeof raw !== 'string') return places
  const lines = raw.split(/\r?\n/)
  for (const line of lines) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('·')) continue
    // Example: · 枫岭米粉 fengling-rice（北山区 · 卤粉、汤粉...）步行 2 分钟...，营业到 21:30
    const m = trimmed.match(/^·\s+(.+?)\s+([a-z0-9_-]+)（([^）]+)）(.*)$/i)
    if (!m) continue
    const name = m[1].trim()
    const id = m[2].trim()
    const meta = m[3].trim()
    const tail = m[4].trim()

    const metaParts = meta.split('·').map((s) => s.trim())
    const regionName = metaParts[0] || ''
    const tags = metaParts.slice(1).join(' · ')

    let openRange = null
    const rangeMatch = tail.match(/(\d{2}:\d{2})\s*[–-]\s*(\d{2}:\d{2})/)
    const untilMatch = tail.match(/营业到\s*(\d{2}:\d{2})/)
    if (rangeMatch) {
      openRange = { start: rangeMatch[1], end: rangeMatch[2] }
    } else if (untilMatch) {
      openRange = { start: '07:00', end: untilMatch[1] }
    }

    const walkMatch = tail.match(/步行\s*(\d+)\s*分钟/)
    const walkMin = walkMatch ? Number(walkMatch[1]) : null

    places.push({
      id,
      name,
      region: fallbackRegion,
      regionName,
      tags,
      category: classifyPlace(name, tags),
      openRange,
      walkMin,
      raw: trimmed,
    })
  }
  return places
}

export function isPlaceOpenAt(place, isoTimeStr) {
  if (!place?.openRange) return true
  if (!isoTimeStr) return true
  const m = String(isoTimeStr).match(/T(\d{2}):(\d{2})/)
  if (!m) return true
  const cur = Number(m[1]) * 60 + Number(m[2])
  const [sh, sm] = place.openRange.start.split(':').map(Number)
  const [eh, em] = place.openRange.end.split(':').map(Number)
  const start = sh * 60 + sm
  const end = eh * 60 + em
  if (end >= start) return cur >= start && cur <= end
  return cur >= start || cur <= end
}

export function inferHomeRoom({ state, sessionHint }) {
  const rawRoom = state?.where?.room
  if (typeof rawRoom === 'string') {
    for (const rm of ['卧室', '书房', '客厅', '厨房', '卫生间', '阳台']) {
      if (rawRoom.includes(rm)) return rm
    }
  }
  const asleep = state?.figure?.asleep === true
  if (asleep) return '卧室'
  const doingText = `${state?.doing?.label || ''} ${state?.doing?.id || ''} ${state?.doing?.text || ''}`.toLowerCase()
  if (/睡|sleep|床|衣柜|换衣/.test(doingText)) return '卧室'
  if (/做饭|炒|煮|切|洗碗|冰箱|cook|eat|吃/.test(doingText)) return '厨房'
  if (/洗澡|洗脸|刷牙|洗衣|wash|bath|shower/.test(doingText)) return '卫生间'
  if (/晾衣|阳台|balcony/.test(doingText)) return '阳台'
  if (/写日记|看书|学习|书桌|read|write|study/.test(doingText)) return '书房'
  if (/鱼缸|棋|收音机|沙发|茶|客/.test(doingText)) return '客厅'

  if (sessionHint?.homeRoom && ['卧室', '书房', '客厅', '厨房', '卫生间', '阳台'].includes(sessionHint.homeRoom)) {
    return sessionHint.homeRoom
  }
  if (Array.isArray(state?.guests) && state.guests.length > 0) return '客厅'
  return '客厅'
}
