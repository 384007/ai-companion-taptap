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
};
