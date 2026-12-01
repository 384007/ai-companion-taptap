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
  season: '第一季', // version / season label shown on the shelf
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
  /** Written episodes: e1 -> e2 -> e3 main line; a stalled episode ends cold into the mend episode. */
  episodes: [
    {
      id: 'guest-ep',
      title: '意外嘉宾',
      goal: '在镜头前放松下来，让她拍到一张“真正的你”',
      hook: '收工后，她独自骑车离开，车筐里放着一台旧胶片相机。',
      opening: [
        n('反光板对着你，所有人都在看你。她放下相机，冲你做了个鬼脸。'),
      ],
      objective: { minGain: 4, keywords: ['自然', '真实', '拍', '相机'] },
      maxTurns: 8,
      next: 'riverside-ride',
      coldNext: 'out-of-frame',
      completeBeats: [
        n('快门响了。她看着屏幕，满意地吹了声口哨。'),
        h('就是这张！今天的封面有了！'),
      ],
      coldBeats: [
        n('你一直很僵。她拍了几张，笑着说“辛苦啦”，就去忙下一组了。'),
      ],
    },
    {
      id: 'riverside-ride',
      title: '江边骑行',
      goal: '陪她骑车去江边，看她拍别人的生活',
      hook: '她的胶片里，没有一张是她自己。',
      opening: [
        n('黄昏的珠江边，她骑在前面，时不时回头看你有没有跟上。'),
        h('专属摄影师，今天带你去我的秘密地点！', { ifFlag: '成了她的专属摄影师' }),
      ],
      objective: { minGain: 5, keywords: ['骑车', '胶片', '有力量', '真实', '一起'] },
      maxTurns: 10,
      next: 'last-lap',
      coldNext: 'out-of-frame',
      bonusFlags: ['用她的胶片相机拍过她'],
      choicePoint: {
        atTurn: 2,
        prompt: '她把胶片相机递给你：“你拍我一张。”',
        options: [
          {
            id: 'candid',
            label: '（等她不注意的时候按下快门）',
            beats: [
              h('你偷拍！……给我看看。……拍得好好看。'),
            ],
            flag: '用她的胶片相机拍过她',
            affection: 3,
          },
          {
            id: 'pose',
            label: '你摆个姿势吧。',
            beats: [
              h('我讨厌摆姿势。……算了，为你破例。'),
            ],
            flag: '用她的胶片相机拍过她',
            affection: 1,
          },
          {
            id: 'phone',
            label: '用手机拍更清楚吧。',
            beats: [
              h('……手机拍的，没有温度。'),
            ],
            affection: -2,
          },
        ],
      },
      completeBeats: [
        n('天黑了。她坐在江边的栏杆上，把那卷胶片紧紧攥在手里。'),
      ],
      coldBeats: [
        n('她拍了很多陌生人，一直没有回头看你。天黑时，你们在路口分开了。'),
      ],
    },
    {
      id: 'last-lap',
      title: '最后一圈',
      goal: '陪她回到体校的跑道，跑完那一圈',
      hook: '体校的跑道，下个月就要拆了。',
      opening: [
        n('废弃的跑道上长满了草，她穿着那双钉鞋，站在起跑线前。'),
        h('你上次拍的那张……我放在钱包里了。今天，你也帮我拍。', { ifFlag: '用她的胶片相机拍过她' }),
      ],
      objective: { minGain: 6, keywords: ['跑', '终点', '我在', '你可以', '有力量'] },
      maxTurns: 10,
      coldNext: 'out-of-frame',
      bonusFlags: ['在终点等她跑完了那一圈', '用她的胶片相机拍过她'],
      completeBeats: [
        n('她冲过终点线，扑进你怀里，喘得说不出话，却一直在笑。'),
      ],
      coldBeats: [
        n('她在起跑线前站了很久，最后脱下了钉鞋。“……下次吧。”'),
      ],
    },
    {
      id: 'out-of-frame',
      kind: 'mend',
      title: '出画',
      goal: '让她重新把你放进取景框',
      hook: '她的新作品里，所有人都在，只有你不在。',
      opening: [
        n('她的新一组照片发布了。你一张一张翻过去，没有你。'),
      ],
      objective: { minGain: 1, keywords: ['对不起', '抱歉', '是我不好', '我错了', '我说错了', '你很有力量', '我想当你的模特'] },
      maxTurns: 6,
      completeBeats: [
        n('她发来一条消息：“明天下午三点，江边。……带上汽水。”'),
      ],
      coldBeats: [
        n('取景框里再也没有你。偶尔在江边遇见，她只是远远地挥挥手。'),
      ],
    },
  ],
};
