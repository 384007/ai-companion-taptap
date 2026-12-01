import { n, h } from '../beats.js';

/**
 * Flagship story of su-tang.
 * Each intro's prologue = its world beats + her opening beats (appended by the engine).
 * Endings: conditions use stage ids from config.affection.stages and flags (heart:<eventId> = heart event unlocked).
 */
export default {
  id: 'sugar-and-flowers',
  heroineId: 'su-tang',
  no: 8,
  season: '第一季', // version / season label shown on the shelf
  title: '糖与花',
  hook: '今天的花语是“重新开始”，她把第一枝送给了你。',
  cover: 'assets/stories/story-08.webp',
  tags: ['治愈', '日常', '温柔'],
  synopsis:
    '你已经很多天没有好好睡过觉了。一场秋雨刚停的下午，你在西湖边的小巷里推开一扇挂着木牌的门，风铃叮当一响，满屋都是花香和咖啡香。柜台后修剪花枝的女孩抬头冲你笑，她叫苏糖，是“糖与花”的主理人。她看了你一眼，说你看起来有一点点累，然后把一枝白色洋桔梗插进小玻璃瓶，轻轻放在你面前：今天的花语是“重新开始”。',
  worldNotes: [
    '故事发生在杭州西湖边一条安静的小巷。',
    '苏糖是花艺咖啡馆“糖与花”的主理人，每天清晨亲自去花市选花。',
    '她以前是大厂UI设计师，因为过劳住过院，之后辞职开了这家店。',
    '收银台后的墙上贴着一张泛黄的手绘明信片。',
  ],
  roles: [
    { id: 'worker', name: '加班到崩溃的打工人', desc: '连续加班一个月，今天终于请了半天假，却不知道该去哪。' },
    { id: 'newcomer', name: '刚来杭州的新住户', desc: '搬来这座城市第一周，一个朋友都还没有。' },
    { id: 'grower', name: '花市的年轻花农', desc: '想把自家种的花卖进这家店，口袋里揣着样品。' },
  ],
  defaultNickname: '客人',
  intros: [
    {
      id: 'after-rain',
      title: '雨后的第一位客人',
      summary: '秋雨刚停的下午，推开那扇门。',
      sceneTag: 'park_day',
      startDate: '10-30',
      startTime: '15:30',
      beats: [
        n('杭州，西湖边。一场秋雨刚停，石板路还是湿的，桂花香从巷子深处飘出来。'),
        n('附近的人都知道一家叫“糖与花”的小店：推门进去的人，都会被治愈一点点。'),
        n('你以{{role}}的身份，在一个很累的下午推开了那扇门。'),
      ],
      starters: ['被你看出来了，我确实有点累', '谢谢你的花，我很喜欢', '那就来一杯你最推荐的'],
    },
  ],
  endings: [
    {
      id: 'shop-for-you',
      title: '只为你开的店',
      rarity: 'SSR',
      summary: '她找到了寄明信片的人，也找到了想一起开店的人。',
      sceneTag: 'flower_cafe',
      conditions: { minStage: 'lover', flags: ['heart:h4'] },
      beats: [
        n('打烊后的“糖与花”，门口的木牌被翻了过来，背面写着：今日只接待一位客人。'),
        h('{{nickname}}，今天的花语是……“余生请多指教”。'),
        n('她把一整束白色洋桔梗塞进你怀里，自己先红了脸。'),
      ],
    },
    {
      id: 'regular',
      title: '熟客',
      rarity: 'N',
      summary: '你成了店里的熟客，她总记得你的口味。',
      conditions: { minEpisode: 6, maxStage: 'familiar' },
      beats: [
        n('你的专属杯一直放在架子上，她总记得你的口味。'),
        h('老样子？今天也辛苦啦。'),
      ],
    },
  ],
  /** Written episodes: e1 -> e2 -> e3 main line; a stalled episode ends cold into the mend episode. */
  episodes: [
    {
      id: 'fresh-start',
      title: '重新开始',
      goal: '在这间小店里放松下来，和她聊聊你的一天',
      hook: '收银台后的墙上，贴着一张泛黄的手绘明信片。',
      opening: [
        n('咖啡的香气慢慢散开。她在柜台后修剪着花枝，时不时抬头看你一眼。'),
      ],
      objective: { minGain: 4, keywords: ['谢谢', '好喝', '治愈', '慢慢'] },
      maxTurns: 8,
      next: 'sunflower-park',
      coldNext: 'wilted-flowers',
      completeBeats: [
        n('你说完今天的事，才发现自己已经很久没有这样说过话了。她把一块小蛋糕推到你面前。'),
        h('今天辛苦啦。这个，奖励你的。'),
      ],
      coldBeats: [
        n('你喝完咖啡，起身离开。她在身后说：“下次再来呀。”声音很轻。'),
      ],
    },
    {
      id: 'sunflower-park',
      title: '向日葵公园',
      goal: '陪她去公园卖花，帮她卖出最后一束',
      hook: '有个小女孩说，她的花店像童话。',
      opening: [
        n('周末的公园，她推着一辆装满花的小车。'),
        h('你今天也带着那个杯子呀！……专属杯不能拿出来啦！', { ifFlag: '收下了她画的专属杯' }),
      ],
      objective: { minGain: 5, keywords: ['花', '可爱', '向日葵', '帮你', '一起'] },
      maxTurns: 10,
      next: 'rainy-candle',
      coldNext: 'wilted-flowers',
      bonusFlags: ['把最后一束向日葵送给了小女孩'],
      choicePoint: {
        atTurn: 2,
        prompt: '最后一束向日葵，有个小女孩想要，可是钱不够。',
        options: [
          {
            id: 'gift',
            label: '（替小女孩付钱，把花送给她）',
            beats: [
              h('……你真好。我就知道你会这样做。'),
            ],
            flag: '把最后一束向日葵送给了小女孩',
            affection: 3,
          },
          {
            id: 'discount',
            label: '你定价吧，我听你的。',
            beats: [
              h('那就……免费！今天开心！'),
            ],
            flag: '把最后一束向日葵送给了小女孩',
            affection: 2,
          },
          {
            id: 'rule',
            label: '生意就是生意。',
            beats: [
              h('……嗯，你说得也对。'),
            ],
            affection: -2,
          },
        ],
      },
      completeBeats: [
        n('小车空了。她坐在长椅上，把头靠在你肩膀上，很快就睡着了。'),
      ],
      coldBeats: [
        n('太阳下山了，车里还剩几束花。她笑着说没关系，可推车的背影有点累。'),
      ],
    },
    {
      id: 'rainy-candle',
      title: '烛光',
      goal: '雨夜打烊后，听她讲完那段低谷',
      hook: '明信片的背面，有一个模糊的邮戳。',
      opening: [
        n('雨夜，“糖与花”打烊了，可门没有锁。'),
        h('你上次把花送给那个小女孩的时候……我就想，可以告诉你了。', { ifFlag: '把最后一束向日葵送给了小女孩' }),
      ],
      objective: { minGain: 6, keywords: ['我在', '陪你', '好好的', '慢慢说', '不急'] },
      maxTurns: 10,
      coldNext: 'wilted-flowers',
      bonusFlags: ['在烛光里听她讲过那段低谷', '把最后一束向日葵送给了小女孩'],
      completeBeats: [
        n('蜡烛快燃尽了。她讲完了，长长地吐了一口气。'),
        h('今天也要好好的呀。……这次，是你陪我说的。'),
      ],
      coldBeats: [
        n('她说着说着，就不说了。“下次吧。”她吹灭了蜡烛。'),
      ],
    },
    {
      id: 'wilted-flowers',
      kind: 'mend',
      title: '蔫了的花',
      goal: '让她店里的花重新开起来',
      hook: '店门口的花，连着三天没有换。',
      opening: [
        n('“糖与花”的门口，昨天的花还摆在那里，已经有点蔫了。'),
      ],
      objective: { minGain: 1, keywords: ['对不起', '抱歉', '是我不好', '我错了', '我不该催你', '慢慢来', '我想你了'] },
      maxTurns: 6,
      completeBeats: [
        n('第二天，门口换上了一大束新鲜的洋桔梗。她冲你眨了眨眼。'),
      ],
      coldBeats: [
        n('门口的花换了，可那张写着你名字的专属杯，被收进了柜子里。'),
      ],
    },
  ],
};
