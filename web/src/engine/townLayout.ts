import type { ModelKey } from './modelLibrary'

export type BuildingStyle =
  | 'apartment_maple'
  | 'apartment_pine'
  | 'apartment_bay'
  | 'apartment_ginkgo'
  | 'konbini_corner'
  | 'konbini_modern'
  | 'buns'
  | 'rice_noodle'
  | 'old_noodle'
  | 'pharmacy'
  | 'vet_clinic'
  | 'furniture'
  | 'garden'
  | 'driving'
  | 'hanfu'
  | 'mountain_gate'
  | 'corridor'
  | 'valley'
  | 'peak'
  | 'temple'
  | 'transit_bus'
  | 'transit_metro'
  | 'cinema'
  | 'burger'
  | 'cafe'
  | 'milktea'
  | 'cards'
  | 'clothes'
  | 'zemu_fashion'
  | 'bikeshop'
  | 'exchange'
  | 'nightmarket'
  | 'snack_street'
  | 'veg_market'
  | 'flea_market'
  | 'bookstore'
  | 'supermarket'
  | 'hotel'
  | 'petshop'
  | 'pet_shelter'
  | 'hotpot'
  | 'bbq'
  | 'malatang'
  | 'kitchen'
  | 'canteen'
  | 'seafood'
  | 'fishmarket'
  | 'gym_res'
  | 'gym_sea'
  | 'gym_campus'
  | 'tackle'
  | 'flowers'
  | 'lottery'
  | 'bathhouse'
  | 'recycle'
  | 'beach_pier'
  | 'beach_bay'
  | 'lighthouse'
  | 'park'
  | 'coral'
  | 'yuji_garden'
  | 'ginkgo_avenue'
  | 'library'
  | 'athletic_field'
  | 'construction'

export interface LotSpec {
  x: number
  z: number
  /** 0 = faces +Z (south), Math.PI = faces -Z (north) */
  rotY: number
  streetX: number
  streetZ: number
  style: BuildingStyle
  fallbackName: string
  region: string
}

export interface FillerSpec {
  x: number
  z: number
  rotY: number
  model: ModelKey
  scale?: number
  tint?: number
  roofProp?: ModelKey
}

/**
 * Grand Harbor City Road Grid Constants
 * Asphalt width = 3.4m, full sidewalk corridor = 5.4m (half-width = 2.7m).
 */
export const H_ROADS = [
  { id: 'north-ring', z: -34, minX: -66, maxX: 58, name: '北山环道' },
  { id: 'maple-ave', z: -10, minX: -66, maxX: 58, name: '枫岭北街' },
  { id: 'central-ave', z: 12, minX: -66, maxX: 58, name: '海湾中大道' }, // Route 37 Orange Bus
  { id: 'old-south', z: 32, minX: -66, maxX: 58, name: '老街南路' },
  { id: 'campus-ave', z: 54, minX: -66, maxX: 58, name: '大学城大道' },
  { id: 'campus-south', z: 74, minX: -66, maxX: 38, name: '校园南环道' },
] as const

export const V_ROADS = [
  // North-city vertical streets stopping cleanly at Old Town South Ave (Z = +32) north of South Ridge
  { id: 'west-ring-n', x: -64, minZ: -36, maxZ: 34.5, name: '西山环路北' },
  { id: 'res-east-n', x: -38, minZ: -36, maxZ: 34.5, name: '住宅东路北' },
  { id: 'old-mid-n', x: 12, minZ: -36, maxZ: 34.5, name: '老城中路北' },
  { id: 'coastal-blvd', x: 56, minZ: -36, maxZ: 34.5, name: '滨海东路' },
  // South-campus vertical streets resuming cleanly south of South Ridge (Z = +54..+76)
  { id: 'west-ring-s', x: -64, minZ: 51.5, maxZ: 76, name: '西山环路南' },
  { id: 'res-east-s', x: -38, minZ: 51.5, maxZ: 76, name: '住宅东路南' },
  { id: 'old-mid-s', x: 12, minZ: 51.5, maxZ: 76, name: '老城中路南' },
  // ONLY TWO full north-south Mountain Tunnel Corridors piercing the continuous South Mountain Ridge!
  { id: 'metro-ave', x: -14, minZ: -36, maxZ: 76, name: '中心西路（西隧道）' },
  { id: 'sea-west', x: 36, minZ: -36, maxZ: 76, name: '海滨大道（东隧道）' },
] as const

/**
 * ALL 77 official Harbor City places mapped cleanly to zero-overlap street-facing lots.
 */
export const PLACE_LOTS: Record<string, LotSpec> = {
  // =========================================================================
  // 1. 北山区 (north, 15 places)
  // =========================================================================
  'lw-peak': {
    x: -19, z: -59, rotY: 0, streetX: -19, streetZ: -52,
    style: 'peak', fallbackName: '量汶峰', region: '北山区',
  },
  'lw-temple': {
    x: -6, z: -59, rotY: 0, streetX: -6, streetZ: -52,
    style: 'temple', fallbackName: '梁庙', region: '北山区',
  },
  'lw-valley': {
    x: -35, z: -50.5, rotY: 0, streetX: -35, streetZ: -34,
    style: 'valley', fallbackName: '量汶谷', region: '北山区',
  },
  'lw-corridor': {
    x: -14, z: -54.0, rotY: 0, streetX: -14, streetZ: -45,
    style: 'corridor', fallbackName: '念远廊', region: '北山区',
  },
  'lw-gate': {
    x: -28.5, z: -40.2, rotY: 0, streetX: -28.5, streetZ: -34,
    style: 'mountain_gate', fallbackName: '量汶峰登山口', region: '北山区',
  },
  'meiwu-hanfu': {
    x: -19, z: -40.4, rotY: 0, streetX: -19, streetZ: -34,
    style: 'hanfu', fallbackName: '梅坞汉服馆', region: '北山区',
  },
  'beipo-garden': {
    x: -4, z: -40.8, rotY: 0, streetX: -4, streetZ: -34,
    style: 'garden', fallbackName: '北坡菜园', region: '北山区',
  },
  'wentu-driving': {
    x: 13, z: -41.0, rotY: 0, streetX: 13, streetZ: -34,
    style: 'driving', fallbackName: '稳途驾校', region: '北山区',
  },
  'podong-home': {
    x: 29, z: -40.6, rotY: 0, streetX: 29, streetZ: -34,
    style: 'furniture', fallbackName: '坡东家居城', region: '北山区',
  },
  'st-north': {
    x: 44, z: -39.0, rotY: 0, streetX: 44, streetZ: -34,
    style: 'transit_bus', fallbackName: '北山站', region: '北山区',
  },
  // Block N2 (X in [-35, -17], Z in [-31, -13]) — 猫熙痞的日常生活圈！
  'area-maple': {
    x: -29.5, z: -26.5, rotY: Math.PI, streetX: -29.5, streetZ: -34,
    style: 'apartment_maple', fallbackName: '枫岭苑', region: '北山区',
  },
  'beipo-buns': {
    x: -19.5, z: -26.8, rotY: Math.PI, streetX: -19.5, streetZ: -34,
    style: 'buns', fallbackName: '北坡包子铺', region: '北山区',
  },
  'fengling-rice': {
    x: -32.2, z: -16.2, rotY: 0, streetX: -32.2, streetZ: -10,
    style: 'rice_noodle', fallbackName: '枫岭米粉', region: '北山区',
  },
  'poqian-shop': {
    x: -25.2, z: -16.2, rotY: 0, streetX: -25.2, streetZ: -10,
    style: 'konbini_corner', fallbackName: '坡前小卖部', region: '北山区',
  },
  'beishan-pharmacy': {
    x: -18.8, z: -16.2, rotY: 0, streetX: -18.8, streetZ: -10,
    style: 'pharmacy', fallbackName: '北山药房', region: '北山区',
  },

  // =========================================================================
  // 2. 住宅区 (residential, 18 places)
  // =========================================================================
  // Block N1 (X in [-61, -41], Z in [-31, -13])
  'area-pine': {
    x: -55.5, z: -26.2, rotY: Math.PI, streetX: -55.5, streetZ: -34,
    style: 'apartment_pine', fallbackName: '松园小区', region: '住宅区',
  },
  'area-bay': {
    x: -45.5, z: -26.2, rotY: Math.PI, streetX: -45.5, streetZ: -34,
    style: 'apartment_bay', fallbackName: '海湾花园', region: '住宅区',
  },
  'res-market': {
    x: -56.5, z: -16.4, rotY: 0, streetX: -56.5, streetZ: -10,
    style: 'veg_market', fallbackName: '菜市场', region: '住宅区',
  },
  'res-mart': {
    x: -48.5, z: -16.4, rotY: 0, streetX: -48.5, streetZ: -10,
    style: 'konbini_modern', fallbackName: '便利店', region: '住宅区',
  },
  'lottery': {
    x: -42.2, z: -16.2, rotY: 0, streetX: -42.2, streetZ: -10,
    style: 'lottery', fallbackName: '彩票站', region: '住宅区',
  },
  // Block M1 (X in [-61, -41], Z in [-7, +9])
  'recycle': {
    x: -56.5, z: -3.4, rotY: Math.PI, streetX: -56.5, streetZ: -10,
    style: 'recycle', fallbackName: '废品回收站', region: '住宅区',
  },
  'nanzhi-flowers': {
    x: -49.0, z: -3.5, rotY: Math.PI, streetX: -49.0, streetZ: -10,
    style: 'flowers', fallbackName: '南枝花坊', region: '住宅区',
  },
  'res-park': {
    x: -42.8, z: -3.5, rotY: Math.PI, streetX: -42.8, streetZ: -10,
    style: 'park', fallbackName: '社区公园', region: '住宅区',
  },
  'sub-res': {
    x: -56.0, z: 6.4, rotY: 0, streetX: -56.0, streetZ: 12,
    style: 'transit_metro', fallbackName: '地铁住宅区站', region: '住宅区',
  },
  'st-res': {
    x: -49.2, z: 6.4, rotY: 0, streetX: -49.2, streetZ: 12,
    style: 'transit_bus', fallbackName: '住宅区站', region: '住宅区',
  },
  'pharmacy': {
    x: -42.6, z: 5.8, rotY: 0, streetX: -42.6, streetZ: 12,
    style: 'pharmacy', fallbackName: '湾口药房', region: '住宅区',
  },
  // Block M2 (X in [-35, -17], Z in [-7, +9])
  'coral-garden': {
    x: -31.8, z: -3.4, rotY: Math.PI, streetX: -31.8, streetZ: -10,
    style: 'coral', fallbackName: '珊瑚园', region: '住宅区',
  },
  'milk-tea': {
    x: -24.8, z: -3.5, rotY: Math.PI, streetX: -24.8, streetZ: -10,
    style: 'milktea', fallbackName: '浅滩奶茶', region: '住宅区',
  },
  'res-kitchen': {
    x: -18.5, z: -3.5, rotY: Math.PI, streetX: -18.5, streetZ: -10,
    style: 'kitchen', fallbackName: '湾里人家', region: '住宅区',
  },
  'bathhouse': {
    x: -31.8, z: 5.8, rotY: 0, streetX: -31.8, streetZ: 12,
    style: 'bathhouse', fallbackName: '暖潮洗浴中心', region: '住宅区',
  },
  'shili-res': {
    x: -24.8, z: 5.8, rotY: 0, streetX: -24.8, streetZ: 12,
    style: 'gym_res', fallbackName: '拾力健身（住宅区店）', region: '住宅区',
  },
  'bbq': {
    x: -18.5, z: 5.8, rotY: 0, streetX: -18.5, streetZ: 12,
    style: 'bbq', fallbackName: '渔火烧烤', region: '住宅区',
  },
  // Block S1 (X in [-61, -41], Z in [+15, +29])
  'wankou-vet': {
    x: -44.2, z: 18.4, rotY: Math.PI, streetX: -44.2, streetZ: 12,
    style: 'vet_clinic', fallbackName: '湾口动物医院', region: '住宅区',
  },

  // =========================================================================
  // 3. 老城区 (oldtown, 13 places)
  // =========================================================================
  // Block N3 (X in [-11, +9], Z in [-31, -13])
  'cafe-corner': {
    x: -7.8, z: -16.4, rotY: 0, streetX: -7.8, streetZ: -10,
    style: 'cafe', fallbackName: '街角咖啡', region: '老城区',
  },
  'books-old': {
    x: -0.2, z: -16.4, rotY: 0, streetX: -0.2, streetZ: -10,
    style: 'bookstore', fallbackName: '旧书店', region: '老城区',
  },
  'burger': {
    x: 7.0, z: -16.4, rotY: 0, streetX: 7.0, streetZ: -10,
    style: 'burger', fallbackName: '浪花汉堡', region: '老城区',
  },
  // Block M3 (X in [-11, +9], Z in [-7, +9])
  'zemu-fushi': {
    x: -0.8, z: -3.6, rotY: Math.PI, streetX: -0.8, streetZ: -10,
    style: 'zemu_fashion', fallbackName: '泽木服饰', region: '老城区',
  },
  'sub-old': {
    x: -8.5, z: 6.4, rotY: 0, streetX: -8.5, streetZ: 12,
    style: 'transit_metro', fallbackName: '地铁老城站', region: '老城区',
  },
  'stock-exchange': {
    x: -0.5, z: 5.5, rotY: 0, streetX: -0.5, streetZ: 12,
    style: 'exchange', fallbackName: '海湾证券交易所', region: '老城区',
  },
  'st-old': {
    x: 7.5, z: 6.4, rotY: 0, streetX: 7.5, streetZ: 12,
    style: 'transit_bus', fallbackName: '老城站', region: '老城区',
  },
  // Block S2 (X in [-35, -17], Z in [+15, +29])
  'clothes': {
    x: -32.2, z: 18.2, rotY: Math.PI, streetX: -32.2, streetZ: 12,
    style: 'clothes', fallbackName: '织岸服装店', region: '老城区',
  },
  'cinema': {
    x: -24.8, z: 18.4, rotY: Math.PI, streetX: -24.8, streetZ: 12,
    style: 'cinema', fallbackName: '老城电影院', region: '老城区',
  },
  'fulai-cards': {
    x: -18.6, z: 18.2, rotY: Math.PI, streetX: -18.6, streetZ: 12,
    style: 'cards', fallbackName: '福来棋牌室', region: '老城区',
  },
  'night-market': {
    x: -29.8, z: 25.8, rotY: 0, streetX: -29.8, streetZ: 32,
    style: 'nightmarket', fallbackName: '老街夜市', region: '老城区',
  },
  'flea': {
    x: -20.2, z: 25.8, rotY: 0, streetX: -20.2, streetZ: 32,
    style: 'flea_market', fallbackName: '老街旧货市集', region: '老城区',
  },
  // Block S3 (X in [-11, +9], Z in [+15, +29])
  'bike-shop': {
    x: -6.8, z: 18.4, rotY: Math.PI, streetX: -6.8, streetZ: 12,
    style: 'bikeshop', fallbackName: '车行', region: '老城区',
  },
  'noodle': {
    x: 3.5, z: 18.4, rotY: Math.PI, streetX: 3.5, streetZ: 12,
    style: 'old_noodle', fallbackName: '老街面馆', region: '老城区',
  },

  // =========================================================================
  // 4. 海滨区 (seaside, 12 places)
  // =========================================================================
  // Block N4 & M4 (X in [+15, +33])
  'maohaizi-sea': {
    x: 19.5, z: -16.4, rotY: 0, streetX: 19.5, streetZ: -10,
    style: 'petshop', fallbackName: '毛孩子宠物（海滨店）', region: '海滨区',
  },
  'shili-sea': {
    x: 29.0, z: -16.4, rotY: 0, streetX: 29.0, streetZ: -10,
    style: 'gym_sea', fallbackName: '拾力健身（海滨店）', region: '海滨区',
  },
  'tide-mart': {
    x: 19.5, z: 5.6, rotY: 0, streetX: 19.5, streetZ: 12,
    style: 'supermarket', fallbackName: '潮汐生活超市', region: '海滨区',
  },
  'tonglu': {
    x: 29.2, z: 5.8, rotY: 0, streetX: 29.2, streetZ: 12,
    style: 'hotpot', fallbackName: '铜炉记', region: '海滨区',
  },
  // Block M5 (X in [+39, +53], Z in [-7, +9])
  'tackle': {
    x: 46.0, z: -3.5, rotY: Math.PI / 2, streetX: 56.0, streetZ: -3.5,
    style: 'tackle', fallbackName: '潮信渔具', region: '海滨区',
  },
  'wenxi-hotel': {
    x: 42.5, z: 5.4, rotY: 0, streetX: 42.5, streetZ: 12,
    style: 'hotel', fallbackName: '温汐酒店（海滨店）', region: '海滨区',
  },
  'st-beach': {
    x: 50.8, z: 6.4, rotY: 0, streetX: 50.8, streetZ: 12,
    style: 'transit_bus', fallbackName: '海边站', region: '海滨区',
  },
  // Block S4 & S5 (X in [+15, +53], Z in [+15, +29])
  'seafood': {
    x: 24.0, z: 18.6, rotY: Math.PI, streetX: 24.0, streetZ: 12,
    style: 'seafood', fallbackName: '海鲜排档', region: '海滨区',
  },
  'qiangsheng-fish': {
    x: 46.0, z: 18.6, rotY: Math.PI, streetX: 46.0, streetZ: 12,
    style: 'fishmarket', fallbackName: '强盛鱼市', region: '海滨区',
  },
  // Coastal Waterfront Landmarks (East of Coastal Blvd X=56)
  'beach-n': {
    x: 63.5, z: -14.0, rotY: 0, streetX: 56, streetZ: -14.0,
    style: 'beach_pier', fallbackName: '海边·北堤', region: '海滨区',
  },
  'lighthouse': {
    x: 70.5, z: 6.0, rotY: 0, streetX: 56, streetZ: 6.0,
    style: 'lighthouse', fallbackName: '灯塔', region: '海滨区',
  },
  'beach-s': {
    x: 64.0, z: 24.5, rotY: 0, streetX: 56, streetZ: 24.5,
    style: 'beach_bay', fallbackName: '海边·南湾', region: '海滨区',
  },

  // =========================================================================
  // 5. 大学城 (campus, 18 places — South of South Mountain Ridge, Z >= +54)
  // =========================================================================
  // Block C1 (X in [-61, -41], Z in [+57, +71])
  'snack-street': {
    x: -55.8, z: 60.4, rotY: Math.PI, streetX: -55.8, streetZ: 54,
    style: 'snack_street', fallbackName: '北门小吃街', region: '大学城',
  },
  'hongtang-mlt': {
    x: -48.6, z: 60.4, rotY: Math.PI, streetX: -48.6, streetZ: 54,
    style: 'malatang', fallbackName: '红汤记麻辣烫', region: '大学城',
  },
  'rongxia-rice': {
    x: -42.4, z: 60.4, rotY: Math.PI, streetX: -42.4, streetZ: 54,
    style: 'rice_noodle', fallbackName: '榕下米粉', region: '大学城',
  },
  'lushui-market': {
    x: -55.8, z: 68.0, rotY: 0, streetX: -55.8, streetZ: 74,
    style: 'veg_market', fallbackName: '露水集', region: '大学城',
  },
  'zaochun-buns': {
    x: -48.6, z: 68.0, rotY: 0, streetX: -48.6, streetZ: 74,
    style: 'buns', fallbackName: '早春包子铺', region: '大学城',
  },
  'tiema-bike': {
    x: -42.4, z: 68.0, rotY: 0, streetX: -42.4, streetZ: 74,
    style: 'bikeshop', fallbackName: '铁马修车铺', region: '大学城',
  },
  // Block C2 (X in [-35, -17], Z in [+57, +71])
  'campus-mart': {
    x: -32.2, z: 60.4, rotY: Math.PI, streetX: -32.2, streetZ: 54,
    style: 'supermarket', fallbackName: '青禾超市', region: '大学城',
  },
  'xingan-pharmacy': {
    x: -25.2, z: 60.4, rotY: Math.PI, streetX: -25.2, streetZ: 54,
    style: 'pharmacy', fallbackName: '杏安药房', region: '大学城',
  },
  'st-campus': {
    x: -18.5, z: 59.8, rotY: Math.PI, streetX: -18.5, streetZ: 54,
    style: 'transit_bus', fallbackName: '大学城站', region: '大学城',
  },
  'area-ginkgo': {
    x: -31.5, z: 68.0, rotY: 0, streetX: -31.5, streetZ: 74,
    style: 'apartment_ginkgo', fallbackName: '银杏里', region: '大学城',
  },
  'ginkgo-avenue': {
    x: -21.2, z: 68.0, rotY: 0, streetX: -21.2, streetZ: 74,
    style: 'ginkgo_avenue', fallbackName: '银杏大道', region: '大学城',
  },
  // Block C3 (X in [-11, +9], Z in [+57, +71])
  'sub-campus': {
    x: -9.2, z: 59.8, rotY: Math.PI, streetX: -9.2, streetZ: 54,
    style: 'transit_metro', fallbackName: '地铁大学城站', region: '大学城',
  },
  'library': {
    x: -0.6, z: 60.8, rotY: Math.PI, streetX: -0.6, streetZ: 54,
    style: 'library', fallbackName: '图书馆', region: '大学城',
  },
  'canteen': {
    x: 7.4, z: 60.4, rotY: Math.PI, streetX: 7.4, streetZ: 54,
    style: 'canteen', fallbackName: '青屿大学二食堂', region: '大学城',
  },
  'yuji-garden': {
    x: -5.5, z: 68.2, rotY: 0, streetX: -5.5, streetZ: 74,
    style: 'yuji_garden', fallbackName: '鱼姬园', region: '大学城',
  },
  'nuanzhao-shelter': {
    x: 5.0, z: 68.0, rotY: 0, streetX: 5.0, streetZ: 74,
    style: 'pet_shelter', fallbackName: '暖爪宠物收容所', region: '大学城',
  },
  // Block C4 (X in [+15, +33], Z in [+57, +71])
  'shili-campus': {
    x: 18.8, z: 60.2, rotY: Math.PI, streetX: 18.8, streetZ: 54,
    style: 'gym_campus', fallbackName: '拾力健身（大学城店）', region: '大学城',
  },
  'east-field': {
    x: 25.5, z: 67.2, rotY: 0, streetX: 25.5, streetZ: 74,
    style: 'athletic_field', fallbackName: '东操场', region: '大学城',
  },

  // =========================================================================
  // 6. 海滨新城 (newtown, 1 place — Southeast Reclamation Construction Zone)
  // =========================================================================
  'newtown-site': {
    x: 47.5, z: 64.5, rotY: Math.PI, streetX: 47.5, streetZ: 54,
    style: 'construction', fallbackName: '海滨新城工地', region: '海滨新城',
  },
}

/**
 * Rich urban background buildings (KayKit + Kenney + Voxel) placed cleanly in spare block lots
 * so every district has a lush, dense Cities: Skylines skyline with zero overlap!
 */
export const FILLER_BUILDINGS: FillerSpec[] = [
  // Block N3 north edge (Z = -26.8, facing North Ring Z = -34)
  { x: -8.0, z: -26.8, rotY: Math.PI, model: 'kay:building-e', scale: 2.45, roofProp: 'vox:roof-ac' },
  { x: -0.5, z: -26.8, rotY: Math.PI, model: 'ken:building-a', scale: 3.7, roofProp: 'vox:roof-water' },
  { x: 6.8, z: -26.8, rotY: Math.PI, model: 'ken:building-g', scale: 3.7, roofProp: 'vox:roof-antenna' },

  // Block N4 north edge (Seaside northern condos, Z = -26.8)
  { x: 18.5, z: -26.8, rotY: Math.PI, model: 'ken:building-l', scale: 3.2, tint: 0xf4f8ff },
  { x: 25.5, z: -26.8, rotY: Math.PI, model: 'ken:building-m', scale: 2.8, tint: 0xf7fbff },
  { x: 31.2, z: -26.8, rotY: Math.PI, model: 'ken:building-b', scale: 3.8, roofProp: 'vox:roof-solar' },

  // Block N5 (Seaside NE waterfront hotels & villas, X in [39, 53], Z in [-31, -13])
  { x: 42.5, z: -26.5, rotY: Math.PI, model: 'ken:sky-b', scale: 2.7, tint: 0xf2f9ff },
  { x: 50.0, z: -26.5, rotY: Math.PI / 2, model: 'kay:building-d', scale: 2.45, tint: 0xfff5e8 },
  { x: 42.5, z: -16.4, rotY: 0, model: 'ken:building-n', scale: 2.5, tint: 0xf0f8ff },
  { x: 50.0, z: -16.4, rotY: 0, model: 'kay:building-a', scale: 2.6, tint: 0xf5fbff },

  // Block M3 north edge (Old Town commercial mid-rises flanking 泽木服饰, Z = -3.6, facing north toward 枫岭北街 Z = -10!)
  { x: -8.0, z: -3.6, rotY: Math.PI, model: 'kay:building-f', scale: 2.4, roofProp: 'vox:roof-ac' },
  { x: 6.5, z: -3.6, rotY: Math.PI, model: 'kay:building-c', scale: 2.5 },

  // Block M4 north edge (Seaside mid-rises, Z = -3.6, facing north toward 枫岭北街 Z = -10!)
  { x: 18.8, z: -3.6, rotY: Math.PI, model: 'ken:building-a', scale: 3.9, tint: 0xf4faff },
  { x: 25.5, z: -3.6, rotY: Math.PI, model: 'ken:sky-e', scale: 2.6, tint: 0xf0f8ff },
  { x: 31.2, z: -3.6, rotY: Math.PI, model: 'kay:building-b', scale: 2.5 },

  // Block S1 (West Residential South, X in [-61, -41], Z in [15, 29])
  { x: -57.0, z: 18.4, rotY: Math.PI, model: 'kay:building-h', scale: 2.45, tint: 0xfff6ea },
  { x: -50.8, z: 18.4, rotY: Math.PI, model: 'ken:building-i', scale: 3.1 },
  { x: -56.5, z: 25.8, rotY: 0, model: 'ken:building-g', scale: 3.7, tint: 0xfff3e6 },
  { x: -49.5, z: 25.8, rotY: 0, model: 'kay:building-e', scale: 2.5 },
  { x: -42.8, z: 25.8, rotY: 0, model: 'ken:building-b', scale: 3.8 },

  // Block S3 south edge (Old Town South townhouses, Z = 25.8)
  { x: -8.0, z: 25.8, rotY: 0, model: 'kay:building-b', scale: 2.4 },
  { x: -0.5, z: 25.8, rotY: 0, model: 'kay:building-g', scale: 2.4, roofProp: 'vox:roof-water' },
  { x: 7.0, z: 25.8, rotY: 0, model: 'ken:building-h', scale: 3.6 },

  // Block S4 & S5 south edge (Seaside South harbor offices & apartments, Z = 25.8)
  { x: 18.8, z: 25.8, rotY: 0, model: 'ken:building-m', scale: 2.9, tint: 0xf4f9ff },
  { x: 29.0, z: 25.8, rotY: 0, model: 'kay:building-f', scale: 2.5, tint: 0xf6fbff },
  { x: 42.5, z: 25.8, rotY: 0, model: 'ken:sky-c', scale: 2.6, tint: 0xf0f8ff },
  { x: 50.0, z: 25.8, rotY: 0, model: 'kay:building-c', scale: 2.4 },

  // University Town Academic Halls (South of Z=74, framing campus edge)
  { x: -52.0, z: 80.5, rotY: Math.PI, model: 'ken:building-j', scale: 2.7, tint: 0xfff5e8 },
  { x: -30.0, z: 80.5, rotY: Math.PI, model: 'ken:building-i', scale: 3.1, tint: 0xfff8ee },
  { x: -6.0, z: 80.5, rotY: Math.PI, model: 'ken:building-j', scale: 2.9, tint: 0xf6f0e4 },
  { x: 14.0, z: 80.5, rotY: Math.PI, model: 'ken:building-k', scale: 2.8, tint: 0xfff4e6 },
  { x: 29.0, z: 60.2, rotY: Math.PI, model: 'ken:building-a', scale: 3.5, tint: 0xfff4e8 },
]

export const DISTRICT_PINS = [
  { id: 'd-north', name: '北山区 · 量汶峰', x: -12, y: 10.5, z: -42 },
  { id: 'd-res', name: '住宅区', x: -44, y: 9.5, z: -2 },
  { id: 'd-old', name: '老城区', x: -6, y: 9.5, z: 10 },
  { id: 'd-sea', name: '海滨区', x: 38, y: 10.0, z: 6 },
  { id: 'd-campus', name: '大学城', x: -16, y: 9.0, z: 65 },
  { id: 'd-newtown', name: '海滨新城（装修中）', x: 47.5, y: 9.5, z: 64 },
] as const
