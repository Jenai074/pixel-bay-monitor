import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { TOON_GRADIENT_MAP } from './toonKit'

export interface ModelDef {
  url: string
  /** Built-in yaw correction (radians) so front always faces +Z */
  frontYaw?: number
  /** Default uniform scale into Harbor City world units */
  defaultScale?: number
}

/**
 * Curated catalog of staged 3D models across 3 packs:
 * - KayKit City Builder Bits (cozy low-poly miniature shops & apartments)
 * - Kenney City Kit Commercial & Roads (sleek commercial/civic buildings, towers, construction)
 * - Voxel Modern City & Vehicles (crisp voxel corner stores, street props & 20+ vehicles)
 */
export const MODEL_CATALOG: Record<string, ModelDef> = {
  // === KayKit City Builder Buildings (front faces +Z, single-file GLB) ===
  'kay:building-a': { url: '/models/kaykit/building_A_withoutBase.glb', frontYaw: 0, defaultScale: 2.8 },
  'kay:building-b': { url: '/models/kaykit/building_B_withoutBase.glb', frontYaw: 0, defaultScale: 2.6 },
  'kay:building-c': { url: '/models/kaykit/building_C_withoutBase.glb', frontYaw: 0, defaultScale: 2.7 },
  'kay:building-d': { url: '/models/kaykit/building_D_withoutBase.glb', frontYaw: 0, defaultScale: 2.7 },
  'kay:building-e': { url: '/models/kaykit/building_E_withoutBase.glb', frontYaw: 0, defaultScale: 2.6 },
  'kay:building-f': { url: '/models/kaykit/building_F_withoutBase.glb', frontYaw: 0, defaultScale: 2.6 },
  'kay:building-g': { url: '/models/kaykit/building_G_withoutBase.glb', frontYaw: 0, defaultScale: 2.6 },
  'kay:building-h': { url: '/models/kaykit/building_H_withoutBase.glb', frontYaw: 0, defaultScale: 2.7 },
  'kay:watertower': { url: '/models/kaykit/watertower.glb', frontYaw: 0, defaultScale: 2.2 },
  'kay:bush': { url: '/models/kaykit/bush.glb', frontYaw: 0, defaultScale: 2.4 },
  'kay:box-a': { url: '/models/kaykit/box_A.glb', frontYaw: 0, defaultScale: 2.2 },

  // === Kenney Commercial Buildings (front faces -Z -> rotate Math.PI to align +Z) ===
  'ken:building-a': { url: '/models/kenney-commercial/building-a.glb', frontYaw: Math.PI, defaultScale: 4.2 },
  'ken:building-b': { url: '/models/kenney-commercial/building-b.glb', frontYaw: Math.PI, defaultScale: 4.1 },
  'ken:building-c': { url: '/models/kenney-commercial/building-c.glb', frontYaw: Math.PI, defaultScale: 4.4 },
  'ken:building-d': { url: '/models/kenney-commercial/building-d.glb', frontYaw: Math.PI, defaultScale: 4.2 },
  'ken:building-e': { url: '/models/kenney-commercial/building-e.glb', frontYaw: Math.PI, defaultScale: 3.4 },
  'ken:building-f': { url: '/models/kenney-commercial/building-f.glb', frontYaw: Math.PI, defaultScale: 4.0 },
  'ken:building-g': { url: '/models/kenney-commercial/building-g.glb', frontYaw: Math.PI, defaultScale: 4.0 },
  'ken:building-h': { url: '/models/kenney-commercial/building-h.glb', frontYaw: Math.PI, defaultScale: 4.1 },
  'ken:building-i': { url: '/models/kenney-commercial/building-i.glb', frontYaw: Math.PI, defaultScale: 3.6 },
  'ken:building-j': { url: '/models/kenney-commercial/building-j.glb', frontYaw: Math.PI, defaultScale: 3.0 },
  'ken:building-k': { url: '/models/kenney-commercial/building-k.glb', frontYaw: Math.PI, defaultScale: 3.1 },
  'ken:building-l': { url: '/models/kenney-commercial/building-l.glb', frontYaw: Math.PI, defaultScale: 3.6 },
  'ken:building-m': { url: '/models/kenney-commercial/building-m.glb', frontYaw: Math.PI, defaultScale: 3.5 },
  'ken:building-n': { url: '/models/kenney-commercial/building-n.glb', frontYaw: Math.PI, defaultScale: 2.8 },
  'ken:sky-a': { url: '/models/kenney-commercial/building-skyscraper-a.glb', frontYaw: Math.PI, defaultScale: 3.4 },
  'ken:sky-b': { url: '/models/kenney-commercial/building-skyscraper-b.glb', frontYaw: Math.PI, defaultScale: 3.2 },
  'ken:sky-c': { url: '/models/kenney-commercial/building-skyscraper-c.glb', frontYaw: Math.PI, defaultScale: 3.3 },
  'ken:sky-d': { url: '/models/kenney-commercial/building-skyscraper-d.glb', frontYaw: Math.PI, defaultScale: 3.1 },
  'ken:sky-e': { url: '/models/kenney-commercial/building-skyscraper-e.glb', frontYaw: Math.PI, defaultScale: 3.3 },
  'ken:parasol-a': { url: '/models/kenney-commercial/detail-parasol-a.glb', frontYaw: 0, defaultScale: 3.6 },
  'ken:parasol-b': { url: '/models/kenney-commercial/detail-parasol-b.glb', frontYaw: 0, defaultScale: 3.6 },

  // === Kenney Roads & Construction Props ===
  'kr:fence': { url: '/models/kenney-roads/construction-fence.glb', frontYaw: 0, defaultScale: 5.5 },
  'kr:barrier': { url: '/models/kenney-roads/construction-barrier.glb', frontYaw: 0, defaultScale: 5.5 },
  'kr:cone': { url: '/models/kenney-roads/construction-cone.glb', frontYaw: 0, defaultScale: 5.5 },
  'kr:work-light': { url: '/models/kenney-roads/construction-light.glb', frontYaw: 0, defaultScale: 5.5 },
  'kr:pillar': { url: '/models/kenney-roads/bridge-pillar.glb', frontYaw: 0, defaultScale: 3.2 },
  'kr:power-pole': { url: '/models/kenney-roads/electricity-pole.glb', frontYaw: 0, defaultScale: 4.0 },

  // === Voxel Modern City Buildings & Roofs (front faces +Z, 1 voxel = 0.1m) ===
  'vox:corner-store': { url: '/models/voxel/shop_corner_store.glb', frontYaw: 0, defaultScale: 0.78 },
  'vox:roof-water': { url: '/models/voxel/roof_water_tank.glb', frontYaw: 0, defaultScale: 0.56 },
  'vox:roof-ac': { url: '/models/voxel/roof_ac_unit.glb', frontYaw: 0, defaultScale: 0.65 },
  'vox:roof-antenna': { url: '/models/voxel/roof_antenna.glb', frontYaw: 0, defaultScale: 0.58 },
  'vox:roof-billboard': { url: '/models/voxel/roof_billboard.glb', frontYaw: 0, defaultScale: 0.68 },
  'vox:roof-dish': { url: '/models/voxel/roof_satellite_dish.glb', frontYaw: 0, defaultScale: 0.62 },
  'vox:roof-solar': { url: '/models/voxel/roof_solar_panel.glb', frontYaw: 0, defaultScale: 0.68 },
  'vox:roof-skylight': { url: '/models/voxel/roof_skylight.glb', frontYaw: 0, defaultScale: 0.72 },
  'vox:roof-vent': { url: '/models/voxel/roof_vent_stack.glb', frontYaw: 0, defaultScale: 0.64 },

  // === Voxel Street Props ===
  'vox:bus-shelter': { url: '/models/voxel/bus_shelter.glb', frontYaw: 0, defaultScale: 0.74 },
  'vox:sign-bus': { url: '/models/voxel/sign_bus_stop.glb', frontYaw: 0, defaultScale: 0.68 },
  'vox:cafe-table': { url: '/models/voxel/cafe_table_umbrella.glb', frontYaw: 0, defaultScale: 0.78 },
  'vox:hotdog-cart': { url: '/models/voxel/hot_dog_cart.glb', frontYaw: 0, defaultScale: 0.72 },
  'vox:newsstand': { url: '/models/voxel/newsstand.glb', frontYaw: 0, defaultScale: 0.76 },
  'vox:fountain': { url: '/models/voxel/fountain.glb', frontYaw: 0, defaultScale: 0.95 },
  'vox:street-clock': { url: '/models/voxel/street_clock.glb', frontYaw: 0, defaultScale: 0.68 },
  'vox:lamp': { url: '/models/voxel/street_lamp.glb', frontYaw: 0, defaultScale: 0.62 },
  'vox:lamp-double': { url: '/models/voxel/street_lamp_double.glb', frontYaw: 0, defaultScale: 0.64 },
  'vox:traffic-arm': { url: '/models/voxel/traffic_light_arm.glb', frontYaw: 0, defaultScale: 0.64 },
  'vox:traffic-light': { url: '/models/voxel/traffic_light.glb', frontYaw: 0, defaultScale: 0.62 },
  'vox:bench': { url: '/models/voxel/bench.glb', frontYaw: 0, defaultScale: 0.7 },
  'vox:bench-modern': { url: '/models/voxel/bench_modern.glb', frontYaw: 0, defaultScale: 0.7 },
  'vox:vending': { url: '/models/voxel/vending_machine.glb', frontYaw: 0, defaultScale: 0.74 },
  'vox:phone-booth': { url: '/models/voxel/phone_booth.glb', frontYaw: 0, defaultScale: 0.7 },
  'vox:mailbox': { url: '/models/voxel/mailbox.glb', frontYaw: 0, defaultScale: 0.7 },
  'vox:newspaper': { url: '/models/voxel/newspaper_boxes.glb', frontYaw: 0, defaultScale: 0.72 },
  'vox:flower-planter': { url: '/models/voxel/flower_planter.glb', frontYaw: 0, defaultScale: 0.76 },
  'vox:tree-planter': { url: '/models/voxel/tree_planter_square.glb', frontYaw: 0, defaultScale: 0.74 },
  'vox:sandwich-board': { url: '/models/voxel/sandwich_board.glb', frontYaw: 0, defaultScale: 0.76 },
  'vox:bike-rack': { url: '/models/voxel/bike_rack.glb', frontYaw: 0, defaultScale: 0.74 },
  'vox:trash-bin': { url: '/models/voxel/trash_bin.glb', frontYaw: 0, defaultScale: 0.68 },
  'vox:recycling': { url: '/models/voxel/recycling_bins.glb', frontYaw: 0, defaultScale: 0.72 },
  'vox:dumpster': { url: '/models/voxel/dumpster.glb', frontYaw: 0, defaultScale: 0.76 },
  'vox:cone': { url: '/models/voxel/traffic_cone.glb', frontYaw: 0, defaultScale: 0.7 },
  'vox:barrier': { url: '/models/voxel/road_barrier.glb', frontYaw: 0, defaultScale: 0.72 },
  'vox:utility-pole': { url: '/models/voxel/utility_pole.glb', frontYaw: 0, defaultScale: 0.68 },
  'vox:hydrant': { url: '/models/voxel/fire_hydrant.glb', frontYaw: 0, defaultScale: 0.68 },

  // === Voxel Vehicles (front faces +Z) ===
  'veh:bus': { url: '/models/voxel/city_bus.glb', frontYaw: 0, defaultScale: 0.56 },
  'veh:taxi': { url: '/models/voxel/taxi.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:sedan-blue': { url: '/models/voxel/sedan_blue.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:sedan-red': { url: '/models/voxel/sedan_red.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:sedan-silver': { url: '/models/voxel/sedan_silver.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:hatch-green': { url: '/models/voxel/hatchback_green.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:hatch-yellow': { url: '/models/voxel/hatchback_yellow.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:coupe-orange': { url: '/models/voxel/coupe_orange.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:sports': { url: '/models/voxel/sports_car.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:suv-white': { url: '/models/voxel/suv_white.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:suv-navy': { url: '/models/voxel/suv_navy.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:van': { url: '/models/voxel/delivery_van.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:food-truck': { url: '/models/voxel/food_truck.glb', frontYaw: 0, defaultScale: 0.62 },
  'veh:box-truck': { url: '/models/voxel/box_truck.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:pickup': { url: '/models/voxel/pickup_truck.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:pickup-red': { url: '/models/voxel/pickup_truck_red.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:police': { url: '/models/voxel/police_car.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:ambulance': { url: '/models/voxel/ambulance.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:tow': { url: '/models/voxel/tow_truck.glb', frontYaw: 0, defaultScale: 0.58 },
  'veh:bicycle': { url: '/models/voxel/bicycle.glb', frontYaw: 0, defaultScale: 0.68 },
  'veh:delivery-bike': { url: '/models/voxel/delivery_bike.glb', frontYaw: 0, defaultScale: 0.68 },
  'veh:scooter': { url: '/models/voxel/scooter.glb', frontYaw: 0, defaultScale: 0.68 },
  'veh:moto': { url: '/models/voxel/motorcycle.glb', frontYaw: 0, defaultScale: 0.68 },

  // === Sculta Pure-Rust Sculpted Harbor City Signature Landmarks (1:1 world meters, front faces +Z) ===
  'scu:lighthouse': { url: '/models/sculta/lighthouse.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:cafe': { url: '/models/sculta/cafe.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:zemu-fashion': { url: '/models/sculta/zemu_fashion.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:cinema': { url: '/models/sculta/cinema.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:bookstore': { url: '/models/sculta/bookstore.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:bathhouse': { url: '/models/sculta/bathhouse.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:tackle': { url: '/models/sculta/tackle.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:hanfu': { url: '/models/sculta/hanfu.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:temple': { url: '/models/sculta/temple.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:flowers': { url: '/models/sculta/flowers.glb', frontYaw: 0, defaultScale: 1.0 },
  // === Sculta Batch 2: Food Shops & Non-Building Scenic Landmarks ===
  'scu:milktea': { url: '/models/sculta/milktea.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:burger': { url: '/models/sculta/burger.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:buns': { url: '/models/sculta/buns.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:noodle': { url: '/models/sculta/noodle.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:hotpot': { url: '/models/sculta/hotpot.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:pavilion-peak': { url: '/models/sculta/pavilion_peak.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:mountain-gate': { url: '/models/sculta/mountain_gate.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:corridor': { url: '/models/sculta/corridor.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:ferry-boat': { url: '/models/sculta/ferry_boat.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:windmill-tower': { url: '/models/sculta/windmill_tower.glb', frontYaw: 0, defaultScale: 1.0 },
  // === Sculta Home Appliances & Cozy Tabletop Props ===
  'scu:home-fridge': { url: '/models/sculta/home_fridge.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:home-stove': { url: '/models/sculta/home_stove.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:home-sink': { url: '/models/sculta/home_sink.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:home-washer': { url: '/models/sculta/home_washer.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:home-wardrobe': { url: '/models/sculta/home_wardrobe.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:home-heater': { url: '/models/sculta/home_heater.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:home-piggy': { url: '/models/sculta/home_piggy.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:home-radio': { url: '/models/sculta/home_radio.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:home-plushie': { url: '/models/sculta/home_plushie.glb', frontYaw: 0, defaultScale: 1.0 },
  'scu:home-bathtub': { url: '/models/sculta/home_bathtub.glb', frontYaw: 0, defaultScale: 1.0 },
  // === KayKit Furniture Bits 1.0 (CC0, single-file GLBs, front faces +Z) ===
  'kf:bed-double': { url: '/models/kaykit-furniture/bed_double_A.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:couch-pillows': { url: '/models/kaykit-furniture/couch_pillows.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:couch': { url: '/models/kaykit-furniture/couch.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:table-low': { url: '/models/kaykit-furniture/table_low.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:table-long': { url: '/models/kaykit-furniture/table_medium_long.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:chair-wood': { url: '/models/kaykit-furniture/chair_A_wood.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:cabinet-medium': { url: '/models/kaykit-furniture/cabinet_medium.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:cabinet-deco': { url: '/models/kaykit-furniture/cabinet_medium_decorated.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:shelf-large': { url: '/models/kaykit-furniture/shelf_B_large_decorated.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:lamp-table': { url: '/models/kaykit-furniture/lamp_table.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:lamp-standing': { url: '/models/kaykit-furniture/lamp_standing.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:book-set': { url: '/models/kaykit-furniture/book_set.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:cactus-small': { url: '/models/kaykit-furniture/cactus_small_A.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:cactus-med': { url: '/models/kaykit-furniture/cactus_medium_A.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:frame-large': { url: '/models/kaykit-furniture/pictureframe_large_A.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:frame-med': { url: '/models/kaykit-furniture/pictureframe_medium.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:rug-stripes': { url: '/models/kaykit-furniture/rug_rectangle_stripes_A.glb', frontYaw: 0, defaultScale: 1.0 },
  'kf:rug-oval': { url: '/models/kaykit-furniture/rug_oval_A.glb', frontYaw: 0, defaultScale: 1.0 },
}

export type ModelKey = keyof typeof MODEL_CATALOG

interface SnowCapBox {
  x: number
  y: number
  z: number
  w: number
  d: number
  h: number
}

/**
 * 经由射线剖面精确测得的 28 个外部建筑模型平屋顶积雪矩形（模型局部空间，已自动匹配 frontYaw 与居中归一）。
 * 严丝合缝铺于女儿墙内侧楼板上，彻底避免雪顶悬空、漏边或穿模。
 */
const MODEL_SNOW_ROOFS: Partial<Record<ModelKey, SnowCapBox[]>> = {
  'vox:corner-store': [{ x: -0.44, y: 6.26, z: -0.24, w: 3.35, d: 3.15, h: 0.14 }],
  'kay:building-a': [{ x: 0, y: 1.535, z: 0, w: 1.04, d: 1.24, h: 0.045 }],
  'kay:building-b': [{ x: 0, y: 1.535, z: 0, w: 1.42, d: 1.12, h: 0.045 }],
  'kay:building-c': [{ x: 0, y: 2.235, z: 0, w: 1.04, d: 1.12, h: 0.045 }],
  'kay:building-d': [{ x: 0, y: 2.235, z: 0, w: 1.42, d: 1.12, h: 0.045 }],
  'kay:building-e': [{ x: 0, y: 2.235, z: 0, w: 1.80, d: 1.24, h: 0.045 }],
  'kay:building-f': [{ x: 0, y: 2.235, z: 0, w: 1.80, d: 1.12, h: 0.045 }],
  'kay:building-g': [{ x: 0, y: 2.235, z: 0, w: 1.80, d: 1.24, h: 0.045 }],
  'kay:building-h': [
    { x: -0.35, y: 2.935, z: 0, w: 1.02, d: 1.10, h: 0.045 },
    { x: 0.60, y: 2.235, z: -0.04, w: 0.52, d: 0.90, h: 0.045 },
  ],
  'ken:building-a': [{ x: 0, y: 1.22, z: 0, w: 0.74, d: 0.78, h: 0.032 }],
  'ken:building-b': [{ x: 0, y: 1.22, z: 0, w: 0.80, d: 0.78, h: 0.032 }],
  'ken:building-c': [{ x: 0, y: 0.82, z: 0, w: 0.72, d: 0.82, h: 0.032 }],
  'ken:building-d': [
    { x: 0, y: 0.82, z: 0, w: 0.70, d: 0.74, h: 0.032 },
    { x: -0.18, y: 1.22, z: -0.20, w: 0.35, d: 0.36, h: 0.032 },
  ],
  'ken:building-e': [
    { x: -0.36, y: 0.82, z: 0, w: 0.70, d: 0.82, h: 0.032 },
    { x: 0.36, y: 0.42, z: 0, w: 0.66, d: 0.82, h: 0.032 },
  ],
  'ken:building-f': [{ x: 0, y: 1.62, z: 0, w: 0.70, d: 0.80, h: 0.032 }],
  'ken:building-g': [{ x: 0, y: 1.62, z: 0, w: 0.80, d: 0.76, h: 0.032 }],
  'ken:building-h': [{ x: 0, y: 1.22, z: 0, w: 0.72, d: 0.80, h: 0.032 }],
  'ken:building-i': [{ x: 0, y: 1.62, z: 0, w: 1.04, d: 1.08, h: 0.032 }],
  'ken:building-j': [{ x: 0, y: 1.62, z: 0, w: 1.84, d: 1.12, h: 0.032 }],
  'ken:building-k': [{ x: 0, y: 1.22, z: 0, w: 1.84, d: 0.78, h: 0.032 }],
  'ken:building-l': [{ x: 0, y: 2.02, z: 0, w: 1.16, d: 1.18, h: 0.032 }],
  'ken:building-m': [
    { x: 0, y: 2.42, z: 0, w: 1.02, d: 1.02, h: 0.032 },
    { x: 0, y: 2.71, z: 0, w: 0.60, d: 0.60, h: 0.032 },
  ],
  'ken:building-n': [{ x: -0.30, y: 2.02, z: -0.08, w: 1.36, d: 1.36, h: 0.032 }],
  'ken:sky-a': [{ x: 0, y: 2.82, z: 0, w: 1.16, d: 1.16, h: 0.035 }],
  'ken:sky-b': [{ x: 0, y: 4.42, z: 0, w: 1.16, d: 1.16, h: 0.035 }],
  'ken:sky-c': [{ x: 0, y: 3.62, z: 0, w: 1.08, d: 1.16, h: 0.035 }],
  'ken:sky-d': [{ x: 0, y: 5.22, z: 0, w: 1.08, d: 1.16, h: 0.035 }],
  'ken:sky-e': [{ x: 0, y: 4.02, z: 0, w: 1.08, d: 1.04, h: 0.035 }],
}

const SHARED_SNOW_MAT = new THREE.MeshToonMaterial({
  color: 0xf4f9ff,
  gradientMap: TOON_GRADIENT_MAP,
})

export interface MountOptions {
  x?: number
  y?: number
  z?: number
  rotY?: number
  scale?: number | [number, number, number]
  /** Optional subtle color tint multiplied into cloned materials */
  tint?: number
  castShadow?: boolean
  receiveShadow?: boolean
  inspect?: unknown
  /** 设为 false 可关闭该建筑模型的自动平顶积雪（例如图书馆带穹顶由外部定制积雪） */
  snowCap?: boolean
  /** Called once the model clone is attached (sync if cached, async otherwise) */
  onReady?: (clone: THREE.Object3D, holder: THREE.Group) => void
}

function convertToToonMaterial(src: THREE.Material, tint?: number): THREE.Material {
  const std = src as THREE.MeshStandardMaterial
  const color = std.color ? std.color.clone() : new THREE.Color(0xffffff)
  if (tint != null) {
    color.multiply(new THREE.Color(tint))
  }
  const map = std.map || null
  if (map) {
    map.colorSpace = THREE.SRGBColorSpace
    map.needsUpdate = true
  }
  const mat = new THREE.MeshToonMaterial({
    color,
    map,
    gradientMap: TOON_GRADIENT_MAP,
    emissive: std.emissive ? std.emissive.clone() : new THREE.Color(0x000000),
    emissiveIntensity: std.emissive ? Math.min(1.25, std.emissiveIntensity ?? 1) : 0,
    transparent: Boolean(std.transparent),
    opacity: std.opacity ?? 1,
    depthWrite: !std.transparent,
    alphaTest: std.alphaTest ?? 0,
    side: std.side ?? THREE.FrontSide,
    vertexColors: Boolean((std as unknown as { vertexColors?: boolean }).vertexColors),
  })
  return mat
}

function base64ToArrayBuffer(b64: string): ArrayBuffer {
  const bin = atob(b64)
  const len = bin.length
  const bytes = new Uint8Array(len)
  for (let i = 0; i < len; i++) {
    bytes[i] = bin.charCodeAt(i)
  }
  return bytes.buffer
}

/**
 * 通过普通 JSON POST 接口拉取模型字节，避免 IDM 等本地浏览器下载插件
 * 拦截 `.bin` / `.glb` / `application/octet-stream` 导致建筑模型丢失。
 */
async function fetchModelBufferSafe(url: string): Promise<ArrayBuffer> {
  const res = await fetch('/api/model-data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: url }),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const data = (await res.json()) as { ok?: boolean; b64?: string }
  if (!data?.ok || typeof data.b64 !== 'string') {
    throw new Error('invalid model payload')
  }
  return base64ToArrayBuffer(data.b64)
}

class ModelLibrary {
  private loader = new GLTFLoader()
  private cache = new Map<string, THREE.Group>()
  private pending = new Map<string, Promise<THREE.Group | null>>()
  private snowCapGroups = new Set<THREE.Group>()
  private snowVisible = false

  setSnowVisible(show: boolean): void {
    this.snowVisible = show
    for (const grp of this.snowCapGroups) {
      grp.visible = show
    }
  }

  /** 在重建动态建筑组前清理被移除子树中的旧雪顶引用，避免内存残留 */
  unregisterSnowCapsUnder(root: THREE.Object3D): void {
    root.traverse((obj) => {
      if (this.snowCapGroups.has(obj as THREE.Group)) {
        this.snowCapGroups.delete(obj as THREE.Group)
      }
    })
  }

  load(key: string): Promise<THREE.Group | null> {
    const hit = this.cache.get(key)
    if (hit) return Promise.resolve(hit)
    const inflight = this.pending.get(key)
    if (inflight) return inflight

    const def = MODEL_CATALOG[key]
    if (!def) {
      console.warn('[ModelLibrary] unknown model key:', key)
      return Promise.resolve(null)
    }

    const promise = (async (): Promise<THREE.Group | null> => {
      try {
        const buffer = await fetchModelBufferSafe(def.url)
        const resourceBase = def.url.slice(0, def.url.lastIndexOf('/') + 1)
        const gltf = await new Promise<{ scene?: THREE.Group }>((resolve, reject) => {
          this.loader.parse(buffer, resourceBase, (parsed) => resolve(parsed), reject)
        })

        const root = gltf.scene || new THREE.Group()
        // Normalize: bake frontYaw inside wrapper, center X/Z and snap min.y === 0
        const inner = new THREE.Group()
        if (def.frontYaw) root.rotation.y = def.frontYaw
        inner.add(root)
        inner.updateMatrixWorld(true)

        const box = new THREE.Box3().setFromObject(inner)
        if (!box.isEmpty()) {
          const center = new THREE.Vector3()
          box.getCenter(center)
          root.position.x -= center.x
          root.position.z -= center.z
          root.position.y -= box.min.y
        }

        inner.traverse((obj) => {
          const mesh = obj as THREE.Mesh
          if (!mesh.isMesh) return
          mesh.castShadow = true
          mesh.receiveShadow = true
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) => convertToToonMaterial(m))
          } else if (mesh.material) {
            mesh.material = convertToToonMaterial(mesh.material)
          }
        })

        this.cache.set(key, inner)
        return inner
      } catch (err) {
        console.warn(`[ModelLibrary] failed to load ${key} (${def.url}):`, err)
        return null
      }
    })()

    this.pending.set(key, promise)
    return promise
  }

  /**
   * Immediately returns a wrapper THREE.Group positioned at (x, y, z) and populates it
   * once the GLTF asset finishes loading (or synchronously if already cached).
   */
  mount(parent: THREE.Object3D, key: string, opts: MountOptions = {}): THREE.Group {
    const def = MODEL_CATALOG[key]
    const holder = new THREE.Group()
    holder.position.set(opts.x ?? 0, opts.y ?? 0, opts.z ?? 0)
    holder.rotation.y = opts.rotY ?? 0

    const s = opts.scale ?? def?.defaultScale ?? 1
    if (Array.isArray(s)) {
      holder.scale.set(s[0], s[1], s[2])
    } else {
      holder.scale.setScalar(s)
    }

    if (opts.inspect) {
      holder.userData.inspect = opts.inspect
    }
    parent.add(holder)

    // 自动为具备屋顶剖面数据的建筑模型挂载严丝合缝的贴合积雪层
    const snowBoxes = opts.snowCap === false ? undefined : MODEL_SNOW_ROOFS[key as ModelKey]
    if (snowBoxes && snowBoxes.length > 0) {
      const snowGrp = new THREE.Group()
      for (const sb of snowBoxes) {
        const m = new THREE.Mesh(new THREE.BoxGeometry(sb.w, sb.h, sb.d), SHARED_SNOW_MAT)
        m.position.set(sb.x, sb.y, sb.z)
        m.receiveShadow = true
        snowGrp.add(m)
      }
      snowGrp.visible = this.snowVisible
      holder.add(snowGrp)
      this.snowCapGroups.add(snowGrp)
    }

    const attach = (proto: THREE.Group | null) => {
      if (!proto) return
      const clone = proto.clone(true)
      const inspectData = opts.inspect || holder.userData.inspect || this.findAncestorInspect(holder)
      clone.traverse((obj) => {
        const mesh = obj as THREE.Mesh
        if (!mesh.isMesh) return
        if (opts.castShadow !== undefined) mesh.castShadow = opts.castShadow
        if (opts.receiveShadow !== undefined) mesh.receiveShadow = opts.receiveShadow
        if (inspectData) mesh.userData.inspect = inspectData
        if (opts.tint != null) {
          const tintColor = new THREE.Color(opts.tint)
          if (Array.isArray(mesh.material)) {
            mesh.material = mesh.material.map((m) => {
              const cm = m.clone() as THREE.MeshToonMaterial
              cm.color.multiply(tintColor)
              return cm
            })
          } else if (mesh.material) {
            const cm = mesh.material.clone() as THREE.MeshToonMaterial
            cm.color.multiply(tintColor)
            mesh.material = cm
          }
        }
      })
      holder.add(clone)
      if (opts.onReady) opts.onReady(clone, holder)
    }

    const cached = this.cache.get(key)
    if (cached) {
      attach(cached)
    } else {
      void this.load(key).then(attach)
    }
    return holder
  }

  private findAncestorInspect(node: THREE.Object3D): unknown {
    let cur: THREE.Object3D | null = node.parent
    while (cur) {
      if (cur.userData?.inspect) return cur.userData.inspect
      cur = cur.parent
    }
    return undefined
  }

  preload(keys: string[]): void {
    for (const k of keys) {
      void this.load(k)
    }
  }
}

export const modelLib = new ModelLibrary()
