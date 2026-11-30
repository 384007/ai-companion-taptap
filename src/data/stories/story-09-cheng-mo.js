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
};
