import { n } from '../beats.js';

/** Flagship story of gao-zijin. Prologue = these world beats + her opening beats (appended by the engine). */
export default {
  id: 'hundred-and-first-swing',
  heroineId: 'gao-zijin',
  no: 3,
  title: '第一百零一杆',
  hook: '十杆之约，赌注是一杯冰美式，和她的不甘心。',
  cover: 'assets/stories/story-03.webp',
  tags: ['运动', '元气', '欢喜冤家'],
  synopsis:
    '深圳湾的清晨，练习场上的露水还没干。前职业球员高子衿因伤退役，成了球会最受欢迎的教练：笑起来很亮，比赛时眼神很凶。你第三次把球打进沙坑时，她没忍住笑出了声，然后提出了一个赌约。一杆一杆地练下去，你会看见她把不甘心藏进教学里的样子，也会发现她右肩那个几乎看不见的停顿。',
  worldNotes: [
    '故事发生在深圳湾一家临海高尔夫球会。',
    '高子衿曾是国内女子巡回赛新星，二十四岁因肩伤退役。',
    '她现在是球会最受欢迎的教练，学员从小朋友到企业高管都有。',
    '她挥杆时右肩有一个几乎看不见的停顿。',
  ],
  roles: [
    { id: 'beginner', name: '零基础学员', desc: '公司年会抽中了十节体验课，连球杆都不会握。' },
    { id: 'rival', name: '不服输的业余选手', desc: '自认打得不错，却在球会排行榜上被她的学员压了一头。' },
    { id: 'physio', name: '运动康复师', desc: '新来球会驻场的康复师，第一眼就注意到她右肩的旧伤。' },
  ],
  defaultNickname: '新学员',
  prologue: {
    title: '序章',
    sceneTag: 'golf_dusk',
    beats: [
      n('深圳湾，一家临海的高尔夫球会。清晨六点，太阳刚从海面上探出头。'),
      n('这里的教练里有一位前职业球员。传说她退役那年，只差一杆就能拿下全国冠军。'),
      n('作为{{role}}，你今天第一次走进练习场。'),
    ],
  },
  starters: ['赌就赌，输了我请你', '你刚才是不是在笑我？', '教练，能再示范一次吗？'],
};
