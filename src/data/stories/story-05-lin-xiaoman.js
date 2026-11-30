import { n } from '../beats.js';

/** Flagship story of lin-xiaoman. Prologue = these world beats + her opening beats (appended by the engine). */
export default {
  id: 'ten-minute-makeover',
  heroineId: 'lin-xiaoman',
  no: 5,
  title: '十分钟改造计划',
  hook: '十分钟改造，改变的可能不只是你的衬衫。',
  cover: 'assets/stories/story-05.webp',
  tags: ['甜系', '时尚', '元气'],
  synopsis:
    '成都的周末，商场玻璃长廊里阳光正好。明星买手林小满一手奶茶一手购物袋，宣布你身上那件衬衫“跟你的肤色是天敌”，然后不由分说地把你拉进了店里。她能一眼看出面料成分，也能一口气逛八小时不喊累。跟着她改造衣柜的日子里，你会发现这个火锅少女乐观背后的倔强，以及她从不在人前提起的难处。',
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
  prologue: {
    title: '序章',
    sceneTag: 'park_day',
    beats: [
      n('成都，周末。太古里的人潮里飘着火锅和奶茶的味道，连空气都慢悠悠的。'),
      n('这座城市有个隐藏传说：有个买手姑娘，能用十分钟把任何人改造成“自己都不认识”的样子。'),
      n('你以{{role}}的身份来逛街，压根没想到会被她盯上。'),
    ],
  },
  starters: ['这件衬衫真的有那么难看吗？', '那就拜托你了，林老师', '（举手投降）我跟你走'],
};
