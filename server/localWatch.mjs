/**
 * Local read-only watchers for:
 * - dsh-fish-plan JSON
 * - dsh-fish-memory JSON
 * - 角色日记目录/*.md
 * - fish-wake.log (tail)
 * - Side-channel tail read of DSH session (.jsonl.zstd) via Python 3.14 stdlib zstd
 *   to extract recent speech bubbles, home room, nearby fish, and extra region IDs.
 */
import { execFile } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, statSync, watch } from 'node:fs'
import { join } from 'node:path'

function readJsonFile(path, fallback) {
  try {
    if (!path || !existsSync(path)) return fallback
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch {
    return fallback
  }
}

function readDiaries(diaryDir) {
  try {
    if (!diaryDir || !existsSync(diaryDir)) return []
    const files = readdirSync(diaryDir)
      .filter((f) => f.endsWith('.md'))
      .sort()
      .reverse()
    return files.slice(0, 14).map((name) => {
      const full = join(diaryDir, name)
      const content = readFileSync(full, 'utf8')
      const st = statSync(full)
      return {
        name,
        title: name.replace(/\.md$/i, ''),
        content,
        updatedAt: st.mtime.toISOString(),
      }
    })
  } catch {
    return []
  }
}

function readWakeLogTail(logPath) {
  try {
    if (!logPath || !existsSync(logPath)) return []
    const text = readFileSync(logPath, 'utf8')
    return text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean)
      .slice(-25)
      .reverse()
  } catch {
    return []
  }
}

const PY_SESSION_TAIL = String.raw`
import json, re, sys
from compression import zstd

path = sys.argv[1]
self_fish = sys.argv[2] if len(sys.argv) > 2 and sys.argv[2].strip() else "self"
out = {
    "homeRoom": None,
    "nearbyFish": [],
    "regions": [],
    "speeches": [],
    "lastTrip": None
}

with open(path, "rb") as f:
    raw = zstd.decompress(f.read()).decode("utf-8", errors="ignore")

lines = raw.splitlines()
tail = lines[-260:] if len(lines) > 260 else lines

def extract_text(content):
    if isinstance(content, str):
        return content
    if isinstance(content, list):
        parts = []
        for c in content:
            if isinstance(c, dict) and c.get("type") == "text" and isinstance(c.get("text"), str):
                parts.append(c["text"])
        return "\n".join(parts)
    return ""

speeches = []
latest_world_now = ""
latest_ts = 0
last_trip = None
pending_go = None
HOME_ROOMS = {"卧室", "书房", "客厅", "厨房", "卫生间", "阳台", "downstairs"}

def normalize_mode(by_val, text=""):
    raw = (str(by_val or "") + " " + str(text or "")).lower()
    if any(k in raw for k in ("ebike", "e-bike", "scooter", "电动", "电瓶")):
        return "ebike"
    if any(k in raw for k in ("bike", "bicycle", "自行车", "骑车", "单车")):
        return "bike"
    if any(k in raw for k in ("taxi", "cab", "打车", "出租", "网约车")):
        return "taxi"
    if any(k in raw for k in ("metro", "subway", "地铁", "1号线")):
        return "metro"
    if any(k in raw for k in ("bus", "公交", "37路")):
        return "bus"
    return "walk"

for line in tail:
    try:
        obj = json.loads(line)
    except Exception:
        continue
    etype = obj.get("type", "")
    ts = obj.get("time") or 0
    data = obj.get("data") if isinstance(obj.get("data"), dict) else {}

    # 1. Exact DSH v4 tool/call -> mcp__fish-world__world_say & world_go
    if etype == "tool/call":
        name = str(data.get("name") or "")
        args = data.get("arguments") or {}
        if isinstance(args, str):
            try:
                args = json.loads(args)
            except Exception:
                args = {}
        if "world_say" in name:
            txt = args.get("text")
            target = args.get("fish") or ""
            if isinstance(txt, str) and txt.strip():
                speeches.append({
                    "speaker": self_fish,
                    "target": target,
                    "text": txt.strip(),
                    "time": ts,
                    "isSelf": True
                })
        elif "world_go" in name and isinstance(args, dict):
            place = str(args.get("place") or "").strip()
            if place and place not in HOME_ROOMS:
                to_id = "area-maple" if place == "home" else place
                mode = normalize_mode(args.get("by"))
                pending_go = {
                    "toPlaceId": to_id,
                    "toPlaceName": "枫岭苑" if place == "home" else "",
                    "mode": mode,
                    "durationMin": None,
                    "departTime": None,
                    "arriveTime": None,
                    "calledAtMs": ts if isinstance(ts, (int, float)) and ts > 1e12 else 0,
                }
                last_trip = dict(pending_go)
        continue

    # 2. Exact DSH v4 tool/result -> world_now & world_go travel confirmation
    if etype == "tool/result":
        msg = data.get("message") if isinstance(data.get("message"), dict) else {}
        txt = extract_text(msg.get("content"))
        if txt and not txt.startswith("Error:"):
            if ("出发：" in txt or "在去" in txt) and ("分钟" in txt or "到" in txt):
                m_go = re.search(
                    r"(?:(\d{2}:\d{2})\s*出发[：:]\s*)?(步行|骑电瓶车|骑电动车|电瓶车|电动车|骑车|骑自行车|打车|出租车|坐公交|公交|坐地铁|地铁)?(?:去|到|前往)?([^\（(，。\n]{1,18})(?:[（(](\d+)\s*分钟[^）)]*[）)])?[^，。\n]*?(?:(\d{2}:\d{2})\s*到)?",
                    txt
                )
                if m_go:
                    base = dict(pending_go) if pending_go else {
                        "toPlaceId": "",
                        "toPlaceName": "",
                        "mode": "walk",
                        "durationMin": None,
                        "departTime": None,
                        "arriveTime": None,
                        "calledAtMs": ts if isinstance(ts, (int, float)) and ts > 1e12 else 0,
                    }
                    if m_go.group(1):
                        base["departTime"] = m_go.group(1)
                    if m_go.group(2):
                        base["mode"] = normalize_mode(base.get("mode"), m_go.group(2))
                    if m_go.group(3) and not base.get("toPlaceName"):
                        dest_txt = m_go.group(3).strip()
                        base["toPlaceName"] = dest_txt
                        if dest_txt in ("家", "枫岭苑") and not base.get("toPlaceId"):
                            base["toPlaceId"] = "area-maple"
                    if m_go.group(4):
                        try:
                            base["durationMin"] = int(m_go.group(4))
                        except Exception:
                            pass
                    if m_go.group(5):
                        base["arriveTime"] = m_go.group(5)
                    if ts and isinstance(ts, (int, float)) and ts > 1e12:
                        base["calledAtMs"] = ts
                    last_trip = base
                    pending_go = None
            if "你在：" in txt or "周围" in txt or "这一带" in txt:
                latest_world_now = txt
                latest_ts = ts

if latest_world_now:
    # Detect home room (e.g. 你在：家 · 客厅 / 你在：客厅)
    m_where = re.search(r"你在[：:]\s*([^\n]+)", latest_world_now)
    if m_where:
        for rm in ("卧室", "书房", "客厅", "厨房", "卫生间", "阳台"):
            if rm in m_where.group(1):
                out["homeRoom"] = rm
                break

    # Extract other regions IDs from 「别的区」
    sec_reg = re.search(r"别的区[：:\n]([\s\S]{0,600})", latest_world_now)
    if sec_reg:
        ids = re.findall(r"\b([a-z][a-z0-9_-]{2,20})\b", sec_reg.group(1))
        out["regions"] = list(dict.fromkeys(ids))[:12]

    # Extract nearby fish names (from 周围 section if present, else whole text)
    sec_near = re.search(r"周围[^\n]*\n([\s\S]{0,800}?)(?:\n\n|\n(?:这一带|能做|能买|别的区))", latest_world_now)
    near_src = sec_near.group(1) if sec_near else ""
    fish_found = []
    for m in re.finditer(r"([\u4e00-\u9fa5A-Za-z0-9_]{1,12}#\d{3,5})", near_src):
        fn = m.group(1)
        if fn != self_fish and fn not in fish_found:
            fish_found.append(fn)
    out["nearbyFish"] = fish_found[:12]

    # Extract direct quotes spoken by other fish in world_now
    for line in latest_world_now.splitlines():
        m = re.search(r"([\u4e00-\u9fa5A-Za-z0-9_]{1,12}#\d{3,5})[^「“\":：]{0,20}(?:说|道|回|问|发来|留言)[：:\s]*[「“\"]([^」”\"\n]{1,140})[」”\"]", line)
        if not m:
            m = re.search(r"([\u4e00-\u9fa5A-Za-z0-9_]{1,12}#\d{3,5})[：:]\s*[「“\"]?([^」”\"\n]{2,120})[」”\"]?$", line.strip())
        if m:
            sp = m.group(1)
            tx = m.group(2).strip()
            if sp != self_fish and tx and not tx.startswith("http"):
                speeches.append({
                    "speaker": sp,
                    "target": self_fish,
                    "text": tx,
                    "time": latest_ts or 0,
                    "isSelf": False
                })

dedup = []
seen = set()
for s in speeches[-24:]:
    k = (s["speaker"], s["text"])
    if k in seen:
        continue
    seen.add(k)
    dedup.append(s)

out["speeches"] = dedup[-12:]
out["lastTrip"] = last_trip
print(json.dumps(out, ensure_ascii=False))
`

export class LocalDataWatcher {
  constructor(config, onUpdate) {
    this.config = config
    this.onUpdate = onUpdate
    this.selfFish = String(config?.fishName || '').trim()
    this.watchers = []
    this.lastSessionMtime = 0
    this.sessionRunning = false
    this.data = {
      plans: [],
      memories: [],
      diaries: [],
      wakeLogs: [],
      sessionHint: { homeRoom: null, nearbyFish: [], regions: [], speeches: [] },
    }
  }

  start() {
    this.reloadSmallFiles()
    this.refreshSessionHint(true)

    const watchSafe = (target, cb) => {
      try {
        if (!target || !existsSync(target)) return
        let timer = null
        const w = watch(target, () => {
          clearTimeout(timer)
          timer = setTimeout(cb, 350)
        })
        this.watchers.push(w)
      } catch {
        /* ignore */
      }
    }

    watchSafe(this.config.planPath, () => this.reloadSmallFiles())
    watchSafe(this.config.memoryPath, () => this.reloadSmallFiles())
    watchSafe(this.config.diaryDir, () => this.reloadSmallFiles())
    watchSafe(this.config.wakeLogPath, () => this.reloadSmallFiles())

    // Poll session file mtime every 18s (only decompress when changed)
    this.sessionTimer = setInterval(() => this.refreshSessionHint(false), 18000)
  }

  stop() {
    for (const w of this.watchers) {
      try {
        w.close()
      } catch {
        /* ignore */
      }
    }
    if (this.sessionTimer) clearInterval(this.sessionTimer)
  }

  reloadSmallFiles() {
    const planDoc = readJsonFile(this.config.planPath, { items: [] })
    const memDoc = readJsonFile(this.config.memoryPath, { memories: [] })
    this.data.plans = Array.isArray(planDoc?.items) ? planDoc.items : []
    this.data.memories = Array.isArray(memDoc?.memories) ? memDoc.memories : []
    this.data.diaries = readDiaries(this.config.diaryDir)
    this.data.wakeLogs = readWakeLogTail(this.config.wakeLogPath)
    this.onUpdate?.(this.data)
  }

  setSelfFish(name) {
    const next = String(name || '').trim()
    if (next && next !== this.selfFish) {
      this.selfFish = next
      this.refreshSessionHint(true)
    }
  }

  refreshSessionHint(force = false) {
    const sf = this.config.sessionFile
    if (!sf || !existsSync(sf) || this.sessionRunning) return
    let mtime = 0
    try {
      mtime = statSync(sf).mtimeMs
    } catch {
      return
    }
    if (!force && mtime === this.lastSessionMtime) return
    this.sessionRunning = true
    this.lastSessionMtime = mtime

    execFile(
      'python',
      ['-c', PY_SESSION_TAIL, sf, this.selfFish || ''],
      { timeout: 60000, maxBuffer: 4 * 1024 * 1024, windowsHide: true },
      (err, stdout) => {
      this.sessionRunning = false
      if (err || !stdout) return
      try {
        const parsed = JSON.parse(stdout.trim())
        if (parsed && typeof parsed === 'object') {
          this.data.sessionHint = parsed
          this.onUpdate?.(this.data)
        }
      } catch {
        /* ignore parse error */
      }
    })
  }
}
