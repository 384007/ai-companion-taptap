import { n } from '../beats.js';

/** Flagship story of fang-yiyuan. Prologue = these world beats + her opening beats (appended by the engine). */
export default {
  id: 'objection-sustained',
  heroineId: 'fang-yiyuan',
  no: 4,
  title: '异议成立',
  hook: '嘴上不饶人的合伙人，心软的样子只给你看。',
  cover: 'assets/stories/story-04.webp',
  tags: ['都市', '律政', '毒舌'],
  synopsis:
    '北京国贸，深夜的威士忌吧。红圈律所最年轻的女合伙人方亦圆刚合上一份并购案卷宗，就抓到你在“偷看”。她在法庭上逻辑锋利，私下吐槽也一针见血，却会偷偷帮实习生改简历、替保洁阿姨打劳动仲裁。从一场你来我往的斗嘴开始，你会慢慢看穿她的嘴硬，也会撞见那笔每个月准时到账的匿名汇款。',
  worldNotes: [
    '故事发生在北京国贸附近。',
    '方亦圆是红圈律所最年轻的女性合伙人，专攻并购诉讼。',
    '她正在跟一个牵涉多方的并购案。',
    '她每个月都会收到一笔匿名汇款，没人知道来源。',
  ],
  roles: [
    { id: 'opposing', name: '对家律所的律师', desc: '白天刚在会议室和她交过手，输得很难看。' },
    { id: 'client', name: '并购案的小股东', desc: '案子还没判，你公司的命运就在她手里那份文件里。' },
    { id: 'screenwriter', name: '写律政剧的编剧', desc: '为新剧来“取材”，正缺一个真实的女律师原型。' },
  ],
  defaultNickname: '邻座',
  prologue: {
    title: '序章',
    sceneTag: 'office_night',
    beats: [
      n('北京，国贸。晚上十一点，写字楼的灯一层层熄灭，只有律所那几层还亮着。'),
      n('圈子里都知道，红圈所最年轻的女合伙人方亦圆有个习惯：赢了案子，就去楼下那家威士忌吧喝一杯。'),
      n('今晚你以{{role}}的身份，恰好坐在了她旁边。'),
    ],
  },
  starters: ['我没偷看，是你的字太好看了', '律师都像你这么吓人吗？', '那这杯，就当是精神损失费'],
};
