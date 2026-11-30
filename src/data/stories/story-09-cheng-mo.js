import { n } from '../beats.js';

/** Flagship story of cheng-mo. Prologue = these world beats + her opening beats (appended by the engine). */
export default {
  id: 'lobby-at-one',
  heroineId: 'cheng-mo',
  no: 9,
  title: '凌晨一点的大堂',
  hook: '凌晨一点的一碗热粥，是她给你的第一份“特别服务”。',
  cover: 'assets/stories/story-09.webp',
  tags: ['成熟', '克制', '海岛'],
  synopsis:
    '三亚海棠湾，凌晨一点。航班延误，订好的房间又因为系统故障消失了，你站在空荡荡的酒店大堂里。总经理程默从后台走出来，一丝不乱的发髻，一句得体的道歉，还有一碗热粥。她让每位客人宾至如归，自己却只有两个行李箱。从这一晚起，你会成为她口中“特别的客人”，也会看到工牌背面那张褪色的照片。',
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
  prologue: {
    title: '序章',
    sceneTag: 'seaside',
    beats: [
      n('三亚，海棠湾。凌晨的海风很咸，远处的浪一阵一阵地拍着沙滩。'),
      n('这家五星酒店的总经理程默，是集团最年轻的女性总经理。员工们说，她记得每位常客的过敏原，却记不住自己的生日。'),
      n('你以{{role}}的身份，拖着行李箱，在凌晨一点走进了大堂。'),
    ],
  },
  starters: ['没关系，你们也辛苦了', '这么晚了，你还没下班？', '一碗粥就够了，谢谢您'],
};
