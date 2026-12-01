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
  season: '第一季', // version / season label shown on the shelf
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
  /** Written episodes: e1 -> e2 -> e3 main line; a stalled episode ends cold into the mend episode. */
  episodes: [
    {
      id: 'sunset-ep',
      title: '五分钟的日落',
      goal: '在她规定的五分钟里，让她愿意多给你五分钟',
      hook: '她的日程表上，每周日晚上都标着同一个地址。',
      opening: [
        n('她按下手表的计时器：“五分钟。开始。”'),
      ],
      objective: { minGain: 4, keywords: ['江', '日落', '放心', '准时'] },
      maxTurns: 8,
      next: 'thursday-seven',
      coldNext: 'missed-meeting',
      completeBeats: [
        n('计时器响了。她看了一眼，按掉了它。'),
        h('……再给你五分钟。别浪费。'),
      ],
      coldBeats: [
        n('五分钟到了，一秒不差。她点点头：“文件收到。下次准时。”'),
      ],
    },
    {
      id: 'thursday-seven',
      title: '周四七点',
      goal: '赴约周四七点，让她把手机放下一次',
      hook: '她的手机在饭桌上亮了十二次。',
      opening: [
        n('周四，六点五十五分。'),
        h('六点五十五。你没迟到。……很好。', { ifFlag: '答应她周四七点从不迟到' }),
      ],
      objective: { minGain: 5, keywords: ['放下', '手机', '休息', '我来安排', '你决定'] },
      maxTurns: 10,
      next: 'sunday-address',
      coldNext: 'missed-meeting',
      bonusFlags: ['让她在饭桌上关过一次手机'],
      choicePoint: {
        atTurn: 2,
        prompt: '她的手机第十二次亮起，她看了你一眼。',
        options: [
          {
            id: 'off',
            label: '今晚交给我保管，好吗？',
            beats: [
              h('……只有今晚。只给你。'),
            ],
            flag: '让她在饭桌上关过一次手机',
            affection: 3,
          },
          {
            id: 'answer',
            label: '接吧，我等你。',
            beats: [
              h('……谢谢。我五分钟就回来。'),
            ],
            affection: 1,
          },
          {
            id: 'mind',
            label: '你总是这样吗？',
            beats: [
              h('是。你如果介意，现在可以走。'),
            ],
            affection: -2,
          },
        ],
      },
      completeBeats: [
        n('那天晚上，她的手机一直安静地躺在你的口袋里。'),
      ],
      coldBeats: [
        n('饭吃到一半，她接了一个电话，留下一张卡，匆匆离开了。'),
      ],
    },
    {
      id: 'sunday-address',
      title: '周日的地址',
      goal: '和她一起去那个周日的地址',
      hook: '弄堂口的裁缝铺，招牌上的字已经褪了色。',
      opening: [
        n('周日的傍晚，她没有穿西装。'),
        h('今天，我想带你去见一个人。', { ifFlag: '让她在饭桌上关过一次手机' }),
      ],
      objective: { minGain: 6, keywords: ['奶奶', '祖母', '陪你', '一起', '值得'] },
      maxTurns: 10,
      coldNext: 'missed-meeting',
      bonusFlags: ['知道她偷偷维持着祖母的裁缝铺', '让她在饭桌上关过一次手机'],
      completeBeats: [
        n('祖母拉着你的手，把一枚顶针放进你手心。她站在旁边，眼睛红了，却笑得很好看。'),
      ],
      coldBeats: [
        n('到了弄堂口，她犹豫了。“……下次吧。”她说。'),
      ],
    },
    {
      id: 'missed-meeting',
      kind: 'mend',
      title: '错过的会议',
      goal: '让她重新把你写回日程表',
      hook: '周四七点那一格，被删掉了。',
      opening: [
        n('你打开共享日程，周四晚上七点那一格空了。'),
      ],
      objective: { minGain: 1, keywords: ['对不起', '抱歉', '是我不好', '我错了', '我保证', '下次不会了', '我准时'] },
      maxTurns: 6,
      completeBeats: [
        n('第二天，那一格又出现了。备注写着：“最后一次机会。”'),
      ],
      coldBeats: [
        n('那一格再也没有回来。她依旧精准、高效，只是不再为你留白。'),
      ],
    },
  ],
};
