import { n, h } from '../beats.js';

/**
 * Flagship story of bai-yu.
 * Each intro's prologue = its world beats + her opening beats (appended by the engine).
 * Endings: conditions use stage ids from config.affection.stages and flags (heart:<eventId> = heart event unlocked).
 */
export default {
  id: 'unexpected-guest',
  heroineId: 'bai-yu',
  no: 10,
  title: '意外嘉宾',
  hook: '你闯进了她的取景框，也闯进了她的下班时间。',
  cover: 'assets/stories/story-10.webp',
  tags: ['阳光', '运动', '甜系'],
  synopsis:
    '你只是来球会打球，却一不小心走进了运动品牌外景拍摄的取景框。反光板、灯架和工作人员一起朝你看过来，有人喊“出画了”。镜头中央那个穿白色运动套装的模特没有生气，反而摘下墨镜冲你笑：别走，刚才那张是今天最自然的一张。她叫白羽，镜头前无所不能，下了班只想一个人骑车去江边。她问你，要不要当一下她的“意外嘉宾”，就五分钟。',
  worldNotes: [
    '故事发生在广州，城郊球会和珠江边。',
    '白羽体校田径出身，十八岁被星探发现，只拍平面和运动品牌。',
    '她下班后喜欢一个人骑车去江边。',
    '她的车筐里总放着一台旧胶片相机。',
  ],
  roles: [
    { id: 'golfer', name: '来打球的会员', desc: '约好的球友放了鸽子，你只好一个人来练球。' },
    { id: 'assistant', name: '临时摄影助理', desc: '朋友的工作室缺人，拉你来举一天反光板。' },
    { id: 'planner', name: '品牌的新人策划', desc: '这次拍摄方案是你写的，第一次来现场盯拍。' },
  ],
  defaultNickname: '意外嘉宾',
  intros: [
    {
      id: 'in-frame',
      title: '取景框里的意外',
      summary: '外景拍摄现场，你闯进了画面。',
      sceneTag: 'park_day',
      startDate: '11-29',
      startTime: '14:00',
      beats: [
        n('广州，初冬。珠江边的风不冷，阳光正好，适合拍照，也适合偶遇。'),
        n('城郊的一家球会今天被一个运动品牌包场拍外景，主角是平面模特白羽。她不喜欢被叫“网红”。'),
        n('你以{{role}}的身份来到这里，一不小心走进了取景框。'),
      ],
      starters: ['抱歉抱歉，我马上走', '我？我不会拍照啊', '好，就五分钟'],
    },
  ],
  endings: [
    {
      id: 'only-you',
      title: '取景框里只有你',
      rarity: 'SSR',
      summary: '她拿起那台旧胶片相机，第一次拍下了自己的生活，里面全是你。',
      sceneTag: 'seaside',
      conditions: { minStage: 'lover', flags: ['heart:h4'] },
      beats: [
        n('江边的傍晚，她把旧胶片相机递给你。冲洗出来的照片里，全是你。'),
        h('以前我只拍别人的生活。'),
        h('{{nickname}}，以后我只想拍我们的。'),
      ],
    },
    {
      id: 'guest-star',
      title: '一次就好的意外',
      rarity: 'N',
      summary: '你们拍过一次照片，从此只在江边偶尔遇见。',
      conditions: { minEpisode: 6, maxStage: 'familiar' },
      beats: [
        n('那张“最自然的照片”成了品牌海报，你偶尔会在江边看见她骑车经过。'),
        h('嘿，意外嘉宾！今天也很上镜哦。'),
      ],
    },
  ],
};
