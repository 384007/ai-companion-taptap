import { n, h } from '../beats.js';

/**
 * Flagship story of lu-mingzhu.
 * Each intro's prologue = its world beats + her opening beats (appended by the engine).
 * Endings: conditions use stage ids from config.affection.stages and flags (heart:<eventId> = heart event unlocked).
 */
export default {
  id: 'five-minute-sunset',
  heroineId: 'lu-mingzhu',
  no: 7,
  title: '五分钟的日落',
  hook: '迟到两分钟，换来她日程表外的五分钟。',
  cover: 'assets/stories/story-07.webp',
  tags: ['都市', '精英', '高冷'],
  synopsis:
    '陆家嘴的黄昏，你抱着一份文件冲上大厦顶层露台，还是晚了两分钟。背对着你的女人低头看了一眼腕表：十八点四十二分。她是投行副总裁陆明珠，日程精确到五分钟，从不迟到，也从不原谅迟到。她翻了三页文件就合上，抬眼看你时，夕阳刚好落进她的眼睛里。她说这两分钟可以原谅，条件是现在陪她看完这场日落，五分钟。',
  worldNotes: [
    '故事发生在上海陆家嘴的金融区。',
    '陆明珠是外资投行并购部副总裁，从不迟到，也不允许别人迟到。',
    '她在老弄堂长大，祖母开过一间裁缝铺。',
    '她每周日晚上的日程都标着同一个地址。',
  ],
  roles: [
    { id: 'analyst', name: '新入职的分析师', desc: '入职第一周，就被派来送一份很重要的文件。' },
    { id: 'courier', name: '跑腿平台的新骑手', desc: '接了一单“必须本人签收”的加急件，导航把你带错了楼。' },
    { id: 'founder', name: '来融资的创业者', desc: '这份文件是你公司的商业计划书，她是你最后的机会。' },
  ],
  defaultNickname: '迟到的人',
  intros: [
    {
      id: 'six-forty-two',
      title: '十八点四十二分',
      summary: '迟到两分钟的文件，和一场日落。',
      sceneTag: 'city_night',
      startDate: '11-12',
      startTime: '18:30',
      beats: [
        n('上海，陆家嘴。这里的每一分钟都标着价格，电梯里的人在谈几十亿的交易。'),
        n('投行圈里流传一句话：陆明珠的日程精确到五分钟，迟到的人不会有第二次机会。'),
        n('今天，你以{{role}}的身份，要把一份文件亲手交给她。你晚了两分钟。'),
      ],
      starters: ['抱歉，电梯太难等了', '五分钟够看完一场日落吗？', '（站到她身边）好，我陪你看'],
    },
  ],
  endings: [
    {
      id: 'no-deadline',
      title: '没有截止日期',
      rarity: 'SSR',
      summary: '她的日程表上第一次出现了一格没有结束时间的安排。',
      sceneTag: 'lujiazui_dusk',
      conditions: { minStage: 'lover', flags: ['heart:h4'] },
      beats: [
        n('十八点四十二分，同一个露台。她把手机日程递给你看，最新的一格写着你的名字。'),
        h('结束时间，我没填。'),
        h('{{nickname}}，这一次，换你别迟到。'),
      ],
    },
    {
      id: 'five-minutes',
      title: '五分钟的约定',
      rarity: 'N',
      summary: '你们每周看一次日落，每次刚好五分钟。',
      conditions: { minEpisode: 6, maxStage: 'familiar' },
      beats: [
        n('每周三傍晚，你们在露台看五分钟日落，然后各自回到会议里。'),
        h('时间到了。下周见。'),
      ],
    },
  ],
};
