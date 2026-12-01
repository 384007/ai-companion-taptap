import { n, h } from '../beats.js';

/**
 * Flagship story of lin-xiaoman.
 * Each intro's prologue = its world beats + her opening beats (appended by the engine).
 * Endings: conditions use stage ids from config.affection.stages and flags (heart:<eventId> = heart event unlocked).
 */
export default {
  id: 'ten-minute-makeover',
  heroineId: 'lin-xiaoman',
  no: 5,
  season: '第一季', // version / season label shown on the shelf
  title: '十分钟改造计划',
  hook: '十分钟改造，改变的可能不只是你的衬衫。',
  cover: 'assets/stories/story-05.webp',
  tags: ['甜系', '时尚', '元气'],
  synopsis:
    '成都的周末，你站在商场玻璃长廊里一家店门口，犹豫要不要进去。身后突然有人喊住你：一个拎着三个购物袋、捧着奶茶的女孩，宣布你身上那件衬衫“跟你的肤色是天敌”。她叫林小满，明星买手，能一眼看出面料成分，也能一口气逛八小时。她冲你眨眨眼：免费给你十分钟，你不答应，她也要把你拉进去了。',
  worldNotes: [
    '故事发生在成都，太古里一带的商场和街巷。',
    '林小满是买手店的明星买手，每季飞米兰、东京看货。',
    '她大学学会计，毕业前偷偷转学服装设计，从商场导购做起。',
    '她最近手头似乎有点紧，却从不在人前表现出来。',
  ],
  roles: [
    { id: 'office', name: '刚升职的上班族', desc: '下周要第一次带团队见客户，衣柜里只有格子衬衫。' },
    { id: 'designer', name: '不出名的独立设计师', desc: '在商场角落有个小档口，作品一直卖不动。' },
    { id: 'tourist', name: '来成都旅行的游客', desc: '只打算待三天，计划里只有火锅和熊猫。' },
  ],
  defaultNickname: '朋友',
  intros: [
    {
      id: 'shop-window',
      title: '橱窗前的十分钟',
      summary: '周末午后的商场玻璃长廊。',
      sceneTag: 'park_day',
      startDate: '11-16',
      startTime: '15:10',
      beats: [
        n('成都，周末。太古里的人潮里飘着火锅和奶茶的味道，连空气都慢悠悠的。'),
        n('这座城市有个隐藏传说：有个买手姑娘，能用十分钟把任何人改造成“自己都不认识”的样子。'),
        n('你以{{role}}的身份来逛街，压根没想到会被她盯上。'),
      ],
      starters: ['这件衬衫真的有那么难看吗？', '那就拜托你了，林老师', '（举手投降）我跟你走'],
    },
  ],
  endings: [
    {
      id: 'just-right',
      title: '刚刚好的幸福',
      rarity: 'SSR',
      summary: '她的小店开张了，第一件挂上墙的是你的衬衫。',
      sceneTag: 'mall_arcade',
      conditions: { minStage: 'lover', flags: ['heart:h4'] },
      beats: [
        n('“小满”开张那天，橱窗里挂着一件衬衫，正是你们初遇时那件。'),
        h('{{nickname}}，它是你的天敌，也是我的幸运物。'),
        h('小满的意思，是刚刚好。遇见你，刚刚好。'),
      ],
    },
    {
      id: 'stylist',
      title: '御用造型师',
      rarity: 'N',
      summary: '她一直帮你挑衣服，却没让你走进她的生活。',
      conditions: { minEpisode: 6, maxStage: 'familiar' },
      beats: [
        n('你的衣柜焕然一新，她偶尔还会发来新品链接。'),
        h('这件适合你！要得不？'),
      ],
    },
  ],
  /** Written episodes: e1 -> e2 -> e3 main line; a stalled episode ends cold into the mend episode. */
  episodes: [
    {
      id: 'makeover-ep',
      title: '十分钟改造计划',
      goal: '接受她的“改造”，并真心夸一次她的眼光',
      hook: '结账时，她的银行卡被拒了一次，她笑着换了另一张。',
      opening: [
        n('试衣间外，她抱着一摞衣服，像抱着一摞作品。'),
        h('一件一件来！不许嫌麻烦！'),
      ],
      objective: { minGain: 4, keywords: ['眼光', '好看', '厉害', '时尚'] },
      maxTurns: 8,
      next: 'hotpot-night',
      coldNext: 'out-of-style',
      completeBeats: [
        n('你站在镜子前，几乎认不出自己。她在身后得意地叉腰：“九十分起步！”'),
      ],
      coldBeats: [
        n('十分钟到了。她看着你随便套上的衣服，叹了口气：“……算了，下次再救你。”'),
      ],
    },
    {
      id: 'hotpot-night',
      title: '火锅与心事',
      goal: '在火锅店里，让她说说自己为什么转行',
      hook: '她说起爸爸时，筷子停了一下。',
      opening: [
        n('九宫格里的红油翻滚着。'),
        h('说好每周末的！你迟到了三分钟！', { ifFlag: '答应每周末陪她吃火锅' }),
      ],
      objective: { minGain: 5, keywords: ['为什么', '转行', '梦想', '会计', '陪你'] },
      maxTurns: 10,
      next: 'last-line',
      coldNext: 'out-of-style',
      bonusFlags: ['对她说过“你很靠谱”'],
      choicePoint: {
        atTurn: 2,
        prompt: '她夹起一片毛肚，问你：“你觉得我是不是很不靠谱？”',
        options: [
          {
            id: 'reliable',
            label: '你是我见过最靠谱的人。',
            beats: [
              h('……真的？你别骗我。'),
            ],
            flag: '对她说过“你很靠谱”',
            affection: 3,
          },
          {
            id: 'brave',
            label: '敢从会计转行做设计，很勇敢。',
            beats: [
              h('……你懂我！'),
            ],
            affection: 2,
          },
          {
            id: 'kinda',
            label: '是有一点啦。',
            beats: [
              h('……哦。'),
            ],
            affection: -2,
          },
        ],
      },
      completeBeats: [
        n('锅底快烧干了。她第一次没有笑，认认真真地讲完了自己的故事。'),
      ],
      coldBeats: [
        n('她一直在笑，一直在说别的。那件事，她终究没有说出口。'),
      ],
    },
    {
      id: 'last-line',
      title: '最后一行',
      goal: '陪她去还清那笔债的最后一笔',
      hook: '她的日历上，下周三画着一个红圈。',
      opening: [
        n('银行的叫号屏一闪一闪。她攥着那张单子，手心都是汗。'),
        h('上次你说我靠谱……我今天就靠谱给你看！', { ifFlag: '对她说过“你很靠谱”' }),
      ],
      objective: { minGain: 6, keywords: ['陪你', '一起', '了不起', '划掉'] },
      maxTurns: 10,
      coldNext: 'out-of-style',
      bonusFlags: ['陪她划掉了债务表最后一行', '对她说过“你很靠谱”'],
      completeBeats: [
        n('走出银行，她把那张表撕得粉碎，扬在风里。'),
        h('自由啦！今天的火锅我请！最贵的那家！'),
      ],
      coldBeats: [
        n('她一个人去了银行。回来时，只发了一个笑脸给你。'),
      ],
    },
    {
      id: 'out-of-style',
      kind: 'mend',
      title: '过季',
      goal: '让她重新给你挑一件衣服',
      hook: '她的朋友圈，屏蔽了你。',
      opening: [
        n('店员说林老师今天不在。但你看见了她的奶茶，放在收银台上。'),
      ],
      objective: { minGain: 1, keywords: ['对不起', '抱歉', '是我不好', '我错了', '我请你吃火锅', '你挑的最好看'] },
      maxTurns: 6,
      completeBeats: [
        n('她从仓库里探出头，翻了个白眼，手里却拿着一件你的尺码的衬衫。'),
      ],
      coldBeats: [
        n('那杯奶茶慢慢凉了。她始终没有从仓库里出来。'),
      ],
    },
  ],
};
