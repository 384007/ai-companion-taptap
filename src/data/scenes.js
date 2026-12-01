/**
 * Scene registry. The story engine emits `sceneTag`; the portrait stage looks it up here.
 * `image` is tried first; if it is missing the layered CSS gradient is used, so a scene never looks broken.
 * `keywords` let the mock responder (and the engine's tag validation) map free text to a scene.
 * `time` is the time-of-day window the scene belongs to (morning/day/dusk/evening/night/late) and
 * `outdoor` / `weather` feed the in-world status header (story/status.js).
 */
export const SCENES = {
  hk_rooftop: {
    name: '香港 · 天台派对',
    time: 'night',
    outdoor: true,
    gradient:
      'radial-gradient(120% 60% at 50% 110%, rgba(255,170,90,.35), transparent 60%), radial-gradient(2px 2px at 20% 70%, #ffd9a0 50%, transparent 51%), radial-gradient(2px 2px at 70% 64%, #ffe7c0 50%, transparent 51%), radial-gradient(3px 3px at 84% 74%, #ffcf8a 50%, transparent 51%), linear-gradient(180deg, #0b0f24 0%, #1c1938 45%, #3b2440 75%, #5a3340 100%)',
    keywords: ['天台', '派对', '香港', '维港', '夜景'],
  },
  old_library: {
    name: '老洋房 · 藏书室',
    time: 'day',
    outdoor: false,
    gradient:
      'radial-gradient(60% 40% at 70% 25%, rgba(255,214,150,.28), transparent 70%), repeating-linear-gradient(90deg, rgba(0,0,0,.18) 0 14px, rgba(255,255,255,.02) 14px 30px), linear-gradient(180deg, #2a1d14 0%, #3b2a1d 50%, #1a120c 100%)',
    keywords: ['书', '图书馆', '藏书', '书房', '洋房'],
  },
  golf_range: {
    name: '高尔夫球会 · 练习场',
    time: 'morning',
    outdoor: true,
    gradient:
      'radial-gradient(80% 40% at 50% 0%, rgba(255,255,230,.55), transparent 70%), linear-gradient(180deg, #8ec5e8 0%, #cfe6f0 38%, #7fb069 40%, #4f8a46 70%, #2f5e2f 100%)',
    keywords: ['高尔夫', '球场', '挥杆', '练习场', '果岭'],
  },
  golf_dusk: {
    name: '高尔夫球会 · 黄昏果岭',
    time: 'dusk',
    outdoor: true,
    gradient:
      'radial-gradient(70% 35% at 50% 38%, rgba(255,180,100,.6), transparent 70%), linear-gradient(180deg, #2b2d5a 0%, #c0687a 34%, #f0a46a 40%, #3f5a32 42%, #1e3320 100%)',
    keywords: ['黄昏', '日落', '夕阳'],
  },
  bar_night: {
    name: '城中酒吧 · 吧台',
    time: 'night',
    outdoor: false,
    gradient:
      'radial-gradient(40% 25% at 30% 30%, rgba(255,140,80,.35), transparent 70%), radial-gradient(35% 22% at 75% 35%, rgba(140,90,255,.25), transparent 70%), linear-gradient(180deg, #120c10 0%, #24161c 55%, #3a2016 100%)',
    keywords: ['酒吧', '喝酒', '威士忌', '鸡尾酒', '吧台'],
  },
  mall_arcade: {
    name: '商场 · 玻璃长廊',
    time: 'day',
    outdoor: false,
    gradient:
      'linear-gradient(90deg, rgba(255,255,255,.06) 0 2px, transparent 2px 60px), radial-gradient(70% 40% at 50% 10%, rgba(255,235,210,.5), transparent 70%), linear-gradient(180deg, #e9ddd0 0%, #c8b6a6 40%, #6d5a50 100%)',
    keywords: ['商场', '逛街', '购物', '橱窗', '买'],
  },
  gallery_night: {
    name: '美术馆 · 开幕夜',
    time: 'night',
    outdoor: false,
    gradient:
      'radial-gradient(28% 30% at 25% 38%, rgba(255,255,255,.18), transparent 70%), radial-gradient(28% 30% at 75% 38%, rgba(255,255,255,.14), transparent 70%), linear-gradient(180deg, #e8e4de 0%, #b9b3aa 48%, #2d2b29 49%, #161514 100%)',
    keywords: ['美术馆', '展览', '画', '艺术', '策展'],
  },
  lujiazui_dusk: {
    name: '陆家嘴 · 黄昏天台',
    time: 'dusk',
    outdoor: true,
    gradient:
      'radial-gradient(90% 40% at 50% 60%, rgba(255,140,90,.55), transparent 70%), linear-gradient(180deg, #1b2148 0%, #6a3d6e 35%, #e0815d 60%, #2b1f2a 100%)',
    keywords: ['陆家嘴', '外滩', '上海', '金融'],
  },
  flower_cafe: {
    name: '花艺咖啡馆',
    time: 'day',
    outdoor: false,
    gradient:
      'radial-gradient(40% 30% at 20% 30%, rgba(255,190,200,.55), transparent 70%), radial-gradient(35% 28% at 80% 22%, rgba(255,240,200,.6), transparent 70%), linear-gradient(180deg, #f4e6dc 0%, #e6cfc0 50%, #a7836f 100%)',
    keywords: ['咖啡', '花', '花店', '拿铁', '甜点'],
  },
  hotel_lobby: {
    name: '五星酒店 · 大堂',
    time: 'late',
    outdoor: false,
    gradient:
      'radial-gradient(50% 30% at 50% 8%, rgba(255,226,170,.6), transparent 70%), repeating-linear-gradient(90deg, rgba(0,0,0,.12) 0 3px, transparent 3px 90px), linear-gradient(180deg, #3a2c20 0%, #6b5238 45%, #1f1712 100%)',
    keywords: ['酒店', '大堂', '前台', '入住'],
  },
  photo_studio: {
    name: '外景拍摄现场',
    time: 'day',
    outdoor: true,
    gradient:
      'radial-gradient(35% 45% at 80% 30%, rgba(255,255,255,.75), transparent 70%), radial-gradient(60% 40% at 50% 0%, rgba(255,250,235,.5), transparent 70%), linear-gradient(180deg, #a8d4ec 0%, #dcebf0 40%, #86b873 42%, #3f6e3c 100%)',
    keywords: ['拍摄', '相机', '摄影', '镜头', '模特'],
  },
  city_night: {
    name: '城市 · 夜色街头',
    time: 'night',
    outdoor: true,
    gradient:
      'radial-gradient(3px 3px at 15% 60%, #ffcf8a 50%, transparent 51%), radial-gradient(3px 3px at 60% 55%, #9fd0ff 50%, transparent 51%), radial-gradient(80% 40% at 50% 100%, rgba(255,120,120,.25), transparent 70%), linear-gradient(180deg, #070a18 0%, #151a35 60%, #2c2036 100%)',
    keywords: ['街', '散步', '夜晚', '马路'],
  },
  rain_street: {
    name: '雨夜 · 屋檐下',
    time: 'night',
    outdoor: true,
    weather: '小雨',
    gradient:
      'repeating-linear-gradient(100deg, rgba(255,255,255,.05) 0 1px, transparent 1px 9px), radial-gradient(60% 30% at 50% 85%, rgba(255,190,120,.25), transparent 70%), linear-gradient(180deg, #0d1420 0%, #1c2634 60%, #121820 100%)',
    keywords: ['雨', '下雨', '伞'],
  },
  restaurant: {
    name: '餐厅 · 窗边位',
    time: 'evening',
    outdoor: false,
    gradient:
      'radial-gradient(30% 20% at 50% 45%, rgba(255,200,130,.5), transparent 70%), linear-gradient(180deg, #1a1210 0%, #3a2418 55%, #120b08 100%)',
    keywords: ['吃饭', '晚餐', '餐厅', '约饭', '午餐'],
  },
  seaside: {
    name: '海边 · 堤岸',
    time: 'dusk',
    outdoor: true,
    gradient:
      'radial-gradient(60% 25% at 50% 40%, rgba(255,230,190,.6), transparent 70%), linear-gradient(180deg, #7fa7c9 0%, #c7d8e2 38%, #4c7ea0 40%, #24465e 100%)',
    keywords: ['海', '海边', '沙滩', '海风'],
  },
  park_day: {
    name: '公园 · 午后',
    time: 'day',
    outdoor: true,
    gradient:
      'radial-gradient(70% 40% at 70% 10%, rgba(255,250,220,.7), transparent 70%), linear-gradient(180deg, #bfe0f0 0%, #e4f1e0 40%, #8fbf7a 60%, #4f7f45 100%)',
    keywords: ['公园', '野餐', '草地', '树'],
  },
  office_night: {
    name: '办公室 · 深夜',
    time: 'night',
    outdoor: false,
    gradient:
      'repeating-linear-gradient(0deg, rgba(255,255,255,.03) 0 2px, transparent 2px 40px), radial-gradient(40% 30% at 30% 30%, rgba(170,200,255,.2), transparent 70%), linear-gradient(180deg, #0c111c 0%, #1b2333 60%, #0b0f17 100%)',
    keywords: ['办公室', '加班', '公司', '会议'],
  },
  car_night: {
    name: '车内 · 夜路',
    time: 'night',
    outdoor: false,
    gradient:
      'radial-gradient(4px 4px at 30% 40%, rgba(255,100,90,.8) 50%, transparent 51%), radial-gradient(4px 4px at 65% 42%, rgba(255,220,150,.8) 50%, transparent 51%), linear-gradient(180deg, #05070d 0%, #141826 55%, #08090e 100%)',
    keywords: ['车', '开车', '送你', '兜风'],
  },
  home_evening: {
    name: '公寓 · 傍晚',
    time: 'evening',
    outdoor: false,
    gradient:
      'radial-gradient(50% 35% at 25% 35%, rgba(255,200,140,.45), transparent 70%), linear-gradient(180deg, #2e2230 0%, #4a3340 50%, #1d1519 100%)',
    keywords: ['家', '公寓', '做饭', '沙发'],
  },
};

export const DEFAULT_SCENE = 'city_night';

export function sceneImage(tag) {
  return `assets/scenes/${tag}.webp`;
}

export function getScene(tag) {
  return SCENES[tag] ? { tag, image: sceneImage(tag), ...SCENES[tag] } : { tag: DEFAULT_SCENE, image: sceneImage(DEFAULT_SCENE), ...SCENES[DEFAULT_SCENE] };
}

/**
 * English keywords per scene tag, for the short English `hint` of in-chat photo requests
 * (story/chatMedia.js). The words of the tag itself always count too.
 */
export const SCENE_HINT_WORDS = {
  hk_rooftop: ['rooftop', 'roof', 'party', 'hong', 'kong', 'harbour', 'harbor', 'skyline'],
  old_library: ['library', 'book', 'bookshelf', 'reading', 'study', 'mansion'],
  golf_range: ['golf', 'range', 'swing', 'course', 'club', 'green'],
  golf_dusk: ['golf', 'dusk', 'sunset', 'evening', 'green'],
  bar_night: ['bar', 'cocktail', 'drink', 'pub', 'wine'],
  mall_arcade: ['mall', 'arcade', 'shopping', 'shop', 'game'],
  gallery_night: ['gallery', 'art', 'exhibition', 'museum', 'painting'],
  lujiazui_dusk: ['lujiazui', 'shanghai', 'bund', 'dusk', 'skyline', 'tower'],
  flower_cafe: ['flower', 'cafe', 'coffee', 'florist', 'bouquet', 'tea'],
  hotel_lobby: ['hotel', 'lobby'],
  photo_studio: ['studio', 'photoshoot', 'shoot', 'camera', 'model'],
  city_night: ['city', 'night', 'street', 'neon', 'lights'],
  rain_street: ['rain', 'rainy', 'umbrella', 'street', 'wet'],
  restaurant: ['restaurant', 'dinner', 'lunch', 'food', 'meal', 'table'],
  seaside: ['sea', 'seaside', 'beach', 'ocean', 'shore', 'waves'],
  park_day: ['park', 'garden', 'picnic', 'lake', 'trees', 'walk'],
  office_night: ['office', 'desk', 'work', 'overtime', 'meeting'],
  car_night: ['car', 'drive', 'driving', 'road'],
  home_evening: ['home', 'sofa', 'couch', 'living', 'room', 'kitchen', 'bed', 'apartment'],
};

/** First scene whose keyword appears in text, limited to `allowed` tags. */
export function sceneFromText(text, allowed = Object.keys(SCENES)) {
  for (const tag of allowed) {
    if (SCENES[tag]?.keywords?.some((k) => text.includes(k))) return tag;
  }
  return null;
}
