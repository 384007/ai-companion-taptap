import { n, h } from '../beats.js';

/**
 * Flagship story of gao-zijin.
 * Each intro's prologue = its world beats + her opening beats (appended by the engine).
 * Endings: conditions use stage ids from config.affection.stages and flags (heart:<eventId> = heart event unlocked).
 */
export default {
  id: 'hundred-and-first-swing',
  heroineId: 'gao-zijin',
  no: 3,
  title: '第一百零一杆',
  hook: '十杆之约，赌注是一杯冰美式，和她的不甘心。',
  cover: 'assets/stories/story-03.webp',
  tags: ['运动', '元气', '欢喜冤家'],
  synopsis:
    '你在深圳湾的练习场上，第三次把球打进了沙坑，身后传来一声没忍住的笑。那是球会最受欢迎的教练高子衿：前职业球员，因伤退役，笑起来很亮，比赛时眼神很凶。她走过来，把你的手指一根根掰到正确的位置，然后提出一个赌约：十杆之内打上一百码，她请你喝冰美式；打不上，你请她。',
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
  intros: [
    {
      id: 'dawn-bet',
      title: '清晨的赌约',
      summary: '练习场上第三颗进沙坑的球。',
      sceneTag: 'seaside',
      startDate: '11-08',
      startTime: '06:20',
      beats: [
        n('深圳湾，一家临海的高尔夫球会。清晨六点，太阳刚从海面上探出头。'),
        n('这里的教练里有一位前职业球员。传说她退役那年，只差一杆就能拿下全国冠军。'),
        n('作为{{role}}，你今天第一次走进练习场。'),
      ],
      starters: ['赌就赌，输了我请你', '你刚才是不是在笑我？', '教练，能再示范一次吗？'],
    },
  ],
  endings: [
    {
      id: 'my-caddie',
      title: '第一百零一杆',
      rarity: 'SSR',
      summary: '她重新站上了赛场，而你是她唯一的球童。',
      sceneTag: 'golf_dusk',
      conditions: { minStage: 'lover', flags: ['heart:h4'] },
      beats: [
        n('复出赛的最后一洞，黄昏把果岭染成了金色。她回头看了你一眼。'),
        h('{{nickname}}，帮我看看风。'),
        n('球划出一道弧线，落在旗杆旁边。她扔下球杆，朝你跑了过来。'),
      ],
    },
    {
      id: 'coffee-debt',
      title: '一杯冰美式的交情',
      rarity: 'N',
      summary: '你们一直是教练和学员，赌约越欠越多。',
      conditions: { minEpisode: 6, maxStage: 'familiar' },
      beats: [
        n('你的球技进步了一点，欠她的冰美式也越来越多。'),
        h('下周老时间？别又迟到了。'),
      ],
    },
  ],
};
