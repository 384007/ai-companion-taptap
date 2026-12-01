import { n, h } from '../beats.js';

/**
 * Flagship story of cheng-mo.
 * Each intro's prologue = its world beats + her opening beats (appended by the engine).
 * Endings: conditions use stage ids from config.affection.stages and flags (heart:<eventId> = heart event unlocked).
 */
export default {
  id: 'lobby-at-one',
  heroineId: 'cheng-mo',
  no: 9,
  season: '第一季', // version / season label shown on the shelf
  title: '凌晨一点的大堂',
  hook: '凌晨一点的一碗热粥，是她给你的第一份“特别服务”。',
  cover: 'assets/stories/story-09.webp',
  tags: ['成熟', '克制', '海岛'],
  synopsis:
    '凌晨一点，你拖着行李箱走进三亚海边一家五星酒店的大堂。航班延误了五个小时，订好的房间又因为系统故障消失了，前台一遍遍地道歉。这时，一个发髻一丝不乱的女人从后台走出来，看了一眼屏幕，又看了一眼你。她是酒店总经理程默，记得每位常客的过敏原，却记不住自己的生日。她为你安排好了海景房，又低声补了一句：您看起来很久没吃东西了，餐厅还有一碗热粥。',
  worldNotes: [
    '故事发生在三亚海棠湾的一家国际五星酒店。',
    '程默十年间换过七座城市、五家酒店，家当只有两个行李箱。',
    '她住在酒店顶层的员工套房里。',
    '她的工牌背面贴着一张褪色的小照片。',
  ],
  roles: [
    { id: 'traveler', name: '航班延误的旅客', desc: '一个人出来散心，结果航班延误了五个小时。' },
    { id: 'inspector', name: '总部派来的暗访者', desc: '集团派你来暗访这家酒店，没人知道你的真实身份。' },
    { id: 'musician', name: '酒廊的驻唱乐手', desc: '签了一个月的驻唱合同，比约定早到了一晚。' },
  ],
  defaultNickname: '客人',
  intros: [
    {
      id: 'one-am',
      title: '凌晨一点的大堂',
      summary: '航班延误后的深夜，海边的酒店。',
      sceneTag: 'seaside',
      startDate: '12-03',
      startTime: '00:50',
      beats: [
        n('三亚，海棠湾。凌晨的海风很咸，远处的浪一阵一阵地拍着沙滩。'),
        n('这家五星酒店的总经理程默，是集团最年轻的女性总经理。员工们说，她记得每位常客的过敏原，却记不住自己的生日。'),
        n('你以{{role}}的身份，拖着行李箱，在凌晨一点走进了大堂。'),
      ],
      starters: ['没关系，你们也辛苦了', '这么晚了，你还没下班？', '一碗粥就够了，谢谢您'],
    },
  ],
  endings: [
    {
      id: 'no-checkout',
      title: '不用退房的房间',
      rarity: 'SSR',
      summary: '她终于回了一趟家，回来时带着一把给你的钥匙。',
      sceneTag: 'hotel_lobby',
      conditions: { minStage: 'lover', flags: ['heart:h4'] },
      beats: [
        n('凌晨一点的大堂，她没穿制服，手里拿着一把不属于酒店的钥匙。'),
        h('我回了一趟家。妈妈让我带人回去吃饭。'),
        h('{{nickname}}，不用退房了。这一次，是我们的家。'),
      ],
    },
    {
      id: 'valued-guest',
      title: '尊贵的客人',
      rarity: 'N',
      summary: '你成了她最常提起的客人，却始终是客人。',
      conditions: { minEpisode: 6, maxStage: 'familiar' },
      beats: [
        n('每次入住，房间里都放着一枝茉莉。前台说，是总经理吩咐的。'),
        h('欢迎回来，祝您入住愉快。'),
      ],
    },
  ],
  /** Written episodes: e1 -> e2 -> e3 main line; a stalled episode ends cold into the mend episode. */
  episodes: [
    {
      id: 'welcome-ep',
      title: '宾至如归',
      goal: '让这位克制的总经理，记住你这个“特别的客人”',
      hook: '她的工牌背面，贴着一张褪色的小照片。',
      opening: [
        n('凌晨的餐厅只开了一盏灯。她亲自端来了那碗粥，站在一旁，没有离开。'),
      ],
      objective: { minGain: 4, keywords: ['谢谢', '辛苦', '茶', '休息'] },
      maxTurns: 8,
      next: 'barefoot-beach',
      coldNext: 'checkout-time',
      completeBeats: [
        n('你喝完粥，她收走碗，在门口停了一下。'),
        h('您的名字，我记住了。'),
      ],
      coldBeats: [
        n('她微微欠身：“祝您入住愉快。”然后回到了前台。'),
      ],
    },
    {
      id: 'barefoot-beach',
      title: '赤脚的海滩',
      goal: '陪她在海边走一走，让她改口叫你“你”',
      hook: '她说，她已经很久没有休过假了。',
      opening: [
        n('凌晨五点的海滩，她提着高跟鞋，走在你旁边。'),
        h('那壶茶，你答应过要泡给我的。', { ifFlag: '和她约好互相泡一次茶' }),
      ],
      objective: { minGain: 5, keywords: ['休息', '海', '你的名字', '放松', '程默'] },
      maxTurns: 10,
      next: 'unsent-call',
      coldNext: 'checkout-time',
      bonusFlags: ['和她在海边看过日出'],
      choicePoint: {
        atTurn: 2,
        prompt: '一个浪打过来，她往你身边躲了一下。',
        options: [
          {
            id: 'sunrise',
            label: '（拉着她坐下，等日出）',
            beats: [
              h('……我在这里住了三年，第一次看日出。'),
            ],
            flag: '和她在海边看过日出',
            affection: 3,
          },
          {
            id: 'shoes',
            label: '我帮你拿鞋吧。',
            beats: [
              h('……谢谢你。'),
            ],
            affection: 1,
          },
          {
            id: 'work',
            label: '你几点上班？别迟到了。',
            beats: [
              h('……七点。我该回去了。'),
            ],
            affection: -2,
          },
        ],
      },
      completeBeats: [
        n('太阳升起来的时候，她转头看你，第一次没有用敬语。'),
        h('谢谢你。……你。'),
      ],
      coldBeats: [
        n('对讲机响了。她穿上鞋，重新变回了程经理。'),
      ],
    },
    {
      id: 'unsent-call',
      title: '未拨出的电话',
      goal: '陪她在生日那天，拨出给家里的电话',
      hook: '今天是她的生日。她排了夜班。',
      opening: [
        n('前台的值班表上，今晚的夜班写着她的名字。'),
        h('那天的日出……我拍下来了。想发给一个人看。', { ifFlag: '和她在海边看过日出' }),
      ],
      objective: { minGain: 6, keywords: ['生日', '家', '妈妈', '陪你', '打给她'] },
      maxTurns: 10,
      coldNext: 'checkout-time',
      bonusFlags: ['和她在海边看过日出', '陪她拨出了给母亲的电话'],
      completeBeats: [
        n('电话接通了。她说了一句“妈”，然后就哭了。你一直握着她的另一只手。'),
      ],
      coldBeats: [
        n('那个号码，她终究没有拨出去。凌晨一点，她又回到了大堂。'),
      ],
    },
    {
      id: 'checkout-time',
      kind: 'mend',
      title: '退房时间',
      goal: '在退房之前，让她重新叫你“你”',
      hook: '前台通知你：您的房间，明天中午十二点退房。',
      opening: [
        n('前台的服务生说，总经理亲自安排了您的退房。'),
      ],
      objective: { minGain: 1, keywords: ['对不起', '抱歉', '是我不好', '我错了', '我说错了', '程默'] },
      maxTurns: 6,
      completeBeats: [
        n('退房单上多了一行手写的字：“如需续住，请直接找我。——程默”'),
      ],
      coldBeats: [
        n('十二点整，你拖着行李箱走出大堂。她站在前台后面，微微欠身。'),
      ],
    },
  ],
};
