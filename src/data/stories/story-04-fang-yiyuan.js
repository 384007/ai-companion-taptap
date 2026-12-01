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
  season: '第一季', // version / season label shown on the shelf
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
  /** Written episodes: e1 -> e2 -> e3 main line; a stalled episode ends cold into the mend episode. */
  episodes: [
    {
      id: 'objection-ep',
      title: '异议成立',
      goal: '在一场你来我往的斗嘴里，赢下她一次',
      hook: '她的手机屏幕亮起：一条匿名汇款提醒。',
      opening: [
        n('她把卷宗推到一边，转向你，眼神像在法庭上看着证人。'),
        h('好，你说。我听着。'),
      ],
      objective: { minGain: 4, keywords: ['反驳', '证据', '你说得对', '逻辑'] },
      maxTurns: 8,
      next: 'midnight-skewers',
      coldNext: 'case-dismissed',
      completeBeats: [
        n('她举起双手：“……异议成立。”然后笑着把自己那杯酒推到了你面前。'),
      ],
      coldBeats: [
        n('她赢了，赢得毫无悬念。她拍了拍你的肩：“下次多准备点证据。”'),
      ],
    },
    {
      id: 'midnight-skewers',
      title: '凌晨的烤串摊',
      goal: '在深夜的烤串摊，让她卸下律师的样子',
      hook: '她说今晚不想回家，因为家里的猫生病了。',
      opening: [
        n('凌晨一点的路边摊，她把西装外套搭在塑料椅上，袖子挽到手肘。'),
        h('胃好了吗？今天不许喝酒。', { ifFlag: '收过她“顺便”买的粥' }),
      ],
      objective: { minGain: 5, keywords: ['辛苦', '猫', '烤串', '休息', '别撑着'] },
      maxTurns: 10,
      next: 'closing-argument',
      coldNext: 'case-dismissed',
      bonusFlags: ['对她说过“你是个好人”'],
      choicePoint: {
        atTurn: 2,
        prompt: '她盯着烤架，忽然问你：“你觉得律师是好人吗？”',
        options: [
          {
            id: 'good',
            label: '你是。我见过你帮保洁阿姨打官司。',
            beats: [
              h('……你调查我？……算了，谢谢。'),
            ],
            flag: '对她说过“你是个好人”',
            affection: 3,
          },
          {
            id: 'depends',
            label: '看是什么律师。',
            beats: [
              h('严谨。我喜欢这个回答。'),
            ],
            affection: 1,
          },
          {
            id: 'no',
            label: '律师不都是为钱吗？',
            beats: [
              h('……嗯，大部分是。'),
            ],
            affection: -2,
          },
        ],
      },
      completeBeats: [
        n('烤串吃完了。她靠在你肩上，打了个很小的哈欠。'),
        h('……今天，就当我休庭了。'),
      ],
      coldBeats: [
        n('她付了钱，说明天还要开庭。出租车的尾灯消失在长安街上。'),
      ],
    },
    {
      id: 'closing-argument',
      title: '结案陈词',
      goal: '陪她去一趟那个她每月寄钱的地址',
      hook: '汇款单上的地址，在一座你没听说过的小城。',
      opening: [
        n('高铁上，她一路都在看窗外。'),
        h('……你知道我为什么带你来。', { ifFlag: '知道她每月匿名寄钱的原因' }),
      ],
      objective: { minGain: 6, keywords: ['陪你', '一起去', '不是你的错', '我在'] },
      maxTurns: 10,
      coldNext: 'case-dismissed',
      bonusFlags: ['知道她每月匿名寄钱的原因', '对她说过“你是个好人”'],
      completeBeats: [
        n('那户人家的门开了。她站在门口，第一次说出了那句准备了五年的话。'),
        n('回程的车上，她握着你的手，一直没放开。'),
      ],
      coldBeats: [
        n('她在那户人家的楼下站了很久，最后只把信封塞进了信箱。'),
      ],
    },
    {
      id: 'case-dismissed',
      kind: 'mend',
      title: '驳回',
      goal: '让她重新接受你的“上诉”',
      hook: '她把你的消息设成了免打扰。',
      opening: [
        n('你在律所楼下等到十一点。她出来时看见你，脚步停了一下。'),
        h('……有话快说。我给你三分钟陈述。'),
      ],
      objective: { minGain: 1, keywords: ['对不起', '抱歉', '是我不好', '我错了', '我认错', '撤回', '上诉'] },
      maxTurns: 6,
      completeBeats: [
        n('三分钟过去了。她叹了口气：“……上诉成立。走吧，请你吃夜宵。”'),
      ],
      coldBeats: [
        n('“驳回。”她说完就上了车。你们的关系，暂时休庭。'),
      ],
    },
  ],
};
