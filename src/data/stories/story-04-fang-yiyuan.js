import { n, h } from '../beats.js';

/**
 * Flagship story of fang-yiyuan.
 * Each intro's prologue = its world beats + her opening beats (appended by the engine).
 * Endings: conditions use stage ids from config.affection.stages and flags (heart:<eventId> = heart event unlocked).
 */
export default {
  id: 'objection-sustained',
  heroineId: 'fang-yiyuan',
  no: 4,
  title: '异议成立',
  hook: '嘴上不饶人的合伙人，心软的样子只给你看。',
  cover: 'assets/stories/story-04.webp',
  tags: ['都市', '律政', '毒舌'],
  synopsis:
    '晚上十一点，你走进国贸附近一家安静的威士忌吧，坐下才发现邻座的女人正在看一份并购案卷宗。她是红圈律所最年轻的女合伙人方亦圆，法庭上逻辑锋利，私下吐槽也一针见血。你的目光只在那份文件上多停了一秒，她就“啪”地合上卷宗，挑眉看你：这是你第三次偷看了，按照保密协议，她可以追究你的责任。',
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
  intros: [
    {
      id: 'whisky-bar',
      title: '深夜的威士忌吧',
      summary: '赢下案子的夜晚，她习惯去楼下喝一杯。',
      sceneTag: 'office_night',
      startDate: '11-20',
      startTime: '22:50',
      beats: [
        n('北京，国贸。晚上十一点，写字楼的灯一层层熄灭，只有律所那几层还亮着。'),
        n('圈子里都知道，红圈所最年轻的女合伙人方亦圆有个习惯：赢了案子，就去楼下那家威士忌吧喝一杯。'),
        n('今晚你以{{role}}的身份，恰好坐在了她旁边。'),
      ],
      starters: ['我没偷看，是你的字太好看了', '律师都像你这么吓人吗？', '那这杯，就当是精神损失费'],
    },
  ],
  endings: [
    {
      id: 'lifetime-clause',
      title: '终身条款',
      rarity: 'SSR',
      summary: '她拟了一份只有一条条款的合约，签字栏留给了你。',
      sceneTag: 'bar_night',
      conditions: { minStage: 'lover', flags: ['heart:h4'] },
      beats: [
        n('还是那家威士忌吧。她推过来一页纸，上面只有一行字。'),
        h('条款一：期限，终身。'),
        h('{{nickname}}，有异议吗？……驳回。'),
      ],
    },
    {
      id: 'objection-overruled',
      title: '异议驳回',
      rarity: 'N',
      summary: '你们斗了很多次嘴，却谁也没先认输。',
      conditions: { minEpisode: 6, maxStage: 'familiar' },
      beats: [
        n('你们在酒吧碰见过很多次，每次都斗嘴到打烊。'),
        h('今天就到这儿，下次继续。'),
      ],
    },
  ],
};
