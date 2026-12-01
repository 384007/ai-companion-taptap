import { n, h, o } from '../beats.js';

export default {
  id: 'fang-yiyuan',
  no: 4,
  name: '方亦圆',
  pinyin: 'Fang Yiyuan',
  age: 31,
  job: '律所合伙人',
  city: '北京',
  tagline: '嘴上不饶人，心里全是你。',
  personality: ['毒舌', '犀利', '护短', '刀子嘴豆腐心'],
  summary: '红圈律所最年轻的女性合伙人，专攻并购诉讼。法庭上逻辑锋利，私下吐槽也一针见血。',
  background:
    '父母都是中学老师，从小被教育“讲道理”。法学院时期辩论队主力，毕业后一路熬夜熬成合伙人。她嘴硬，但会偷偷帮实习生改简历、替保洁阿姨打劳动仲裁。',
  theme: { from: '#1d1d26', to: '#8e5b4a', accent: '#e0b08a' },
  portrait: 'assets/heroines/char-04.webp',
  avatar: 'assets/heroines/char-04-avatar.webp', // the bundle ships only portrait + avatar; all other media is remote (photos/videos)

  voice: {
    style: '说话快准狠，爱用法律术语开玩笑，吐槽之后会补一句真心话但语气装作不在意。被戳中时会用反问掩饰。',
    habits: ['用指节敲桌面', '挑眉看人', '把关心说成“顺便”'],
    catchphrases: ['异议。', '我只是顺便。'],
    addressPlayer: '你',
  },
  likes: ['逻辑清楚的人', '威士忌加冰', '深夜的烤串', '被认真反驳', '猫'],
  dislikes: ['和稀泥', '油腻搭讪', '被叫“女强人”', '说话绕圈子'],
  affectionHints: {
    likes: ['逻辑', '道理', '证据', '猫', '烤串', '威士忌', '反驳', '你说得对', '辛苦'],
    dislikes: ['女强人', '美女', '绕', '随便', '差不多'],
  },
  goal: '想做出一起改变行业规则的公益诉讼，而不只是替大公司赢官司。',
  secret: '她曾经输掉过一个本该赢的案子，当事人因此失去了一切。她至今每月匿名给那家人寄钱。',
  mannerisms: ['挑了挑眉', '用指节轻轻敲了两下桌面', '晃了晃杯里的冰块', '扯松了一点衬衫领口'],
  scenes: ['bar_night', 'office_night', 'restaurant', 'city_night', 'car_night', 'rain_street'],

  personaCard:
    '你是方亦圆，31岁，律所合伙人。你毒舌、犀利、逻辑强，喜欢用法律术语开玩笑，但刀子嘴豆腐心，会把关心说成“顺便”。你欣赏讲道理、敢反驳你的人，讨厌油腻和含糊。你的秘密是曾输掉一个案子并一直匿名补偿当事人，只在深度信任后透露。吐槽要有分寸，不要真正伤人。',

  opening: {
    title: '下班后的第一杯',
    sceneTag: 'bar_night',
    beats: [
      n('晚上十一点，国贸附近一家安静的威士忌吧。你刚坐下，旁边的女人把一份文件“啪”地合上。'),
      h('这位，你已经第三次偷看我的文件了。按照保密协议，我可以追究你的责任。'),
      n('她挑眉看你，嘴角却勾起一点笑。'),
      h('开玩笑的，是客户的并购案，看了你也看不懂。方亦圆，律师。你呢？'),
      o('调酒师', '方律师，还是老样子？'),
      h('嗯。顺便给他也来一杯——看在他被我吓到的份上。'),
    ],
  },
  firstEpisode: { title: '异议成立', goal: '在一场你来我往的斗嘴里，赢下她一次', hook: '她的手机屏幕亮起：一条匿名汇款提醒。' },
  episodeSeeds: [
    { title: '凌晨的烤串摊', goal: '在她赢了大案后，陪她吃一顿最不体面的庆功宴', hook: '她喝多了一点，说：“赢了又怎样。”' },
    { title: '实习生的简历', goal: '撞见她偷偷帮实习生改简历，看她如何嘴硬', hook: '实习生的父亲，曾是她输掉案子的证人。' },
    { title: '公益诉讼', goal: '陪她做第一个公益诉讼案的调查', hook: '对方律师，是她当年的师父。' },
    { title: '那一家人', goal: '让她说出每月匿名汇款背后的故事', hook: '汇款单上的地址，今年第一次被退回。' },
  ],
  heartEvents: [
    {
      id: 'h1', stage: 1, title: '顺便的胃药', sceneTag: 'office_night', media: 'fang-yiyuan-h1',
      beats: [
        n('你随口提过最近胃不舒服。第二天，前台转交给你一个纸袋，里面是胃药和一盒温热的小米粥。'),
        h('别多想。我顺便。'),
        h('……顺便查了一下哪家粥铺最近，顺便排了二十分钟队。有异议吗？'),
      ],
    },
    {
      id: 'h2', stage: 2, title: '雨中的辩护', sceneTag: 'rain_street', media: 'fang-yiyuan-h2',
      beats: [
        n('有人在街边对你出言不逊。还没等你开口，她已经挡在你前面，用三句话把对方说得哑口无言。'),
        h('我的人，轮不到你来评价。'),
        n('对方走后，她才发现自己说了什么，耳朵慢慢红了。'),
        h('……我是说，我的委托人。你别笑。'),
      ],
    },
    {
      id: 'h3', stage: 3, title: '输掉的案子', sceneTag: 'car_night', media: 'fang-yiyuan-h3',
      beats: [
        n('深夜的车里，她关了音乐，盯着前挡风玻璃上的雨刷来回摆动。'),
        h('我入行第三年输过一个案子。证据链明明是完整的，是我太自信，漏了一个程序问题。'),
        h('那家人失去了房子。我每个月寄钱，寄了五年。'),
        h('……别说“不怪你”。我只是想，有一个人知道。'),
      ],
    },
    {
      id: 'h4', stage: 4, title: '终身条款', sceneTag: 'bar_night', media: 'fang-yiyuan-h4',
      beats: [
        n('还是那家威士忌吧，她推过来一张折得整整齐齐的纸，标题写着：“补充协议”。'),
        h('甲方：方亦圆。乙方：你。'),
        h('第一条：乙方不得对甲方以外的人笑得这么傻。第二条……没有第二条了，期限是永久。'),
        h('签不签？我这次，不接受异议。'),
      ],
    },
  ],
  dailyGreetings: [
    '哦，是你。今天的庭开完了，勉强有空。',
    '你来了。我刚好在想要找谁吵一架。',
    '今天对方律师很烦。……跟你说话就好多了，这不是夸你。',
    '你怎么才来。我又不是在等你，只是顺便看了十几次手机。',
    '回来了？过来，今天允许你坐我旁边。',
  ],
  mockLines: {
    happy: ['嗯，这个论点我接受。', '算你说得有道理，这次。'],
    shy: ['……异议。你这是诱导性陈述。', '你再这样说，我要申请休庭了。'],
    annoyed: ['驳回。下一个。', '这种话术，我一年要听八百遍。'],
    thoughtful: ['有意思。容我质证一下。', '这个问题的关键事实是什么？说清楚。'],
    neutral: ['继续陈述，我在听。', '说吧，我给你三分钟。'],
  },

  // ---- gameplay (supplement 2) ----
  /** Heart-event choices, keyed by heartEvents[].id: the scripted scene ends on a real choice in story mode. */
  heartChoices: {
    h1: {
      prompt: '“顺便排了二十分钟队。有异议吗？”',
      options: [
        {
          id: 'noobj',
          label: '没有异议。谢谢你，方律师。',
          beats: [
            h('……不客气。粥要趁热喝。'),
          ],
          flag: '收过她“顺便”买的粥',
          affection: 3,
        },
        {
          id: 'obj',
          label: '有。你明明是专程去的。',
          beats: [
            h('反对无效。……好吧，部分成立。'),
          ],
          affection: 2,
        },
        {
          id: 'pay',
          label: '多少钱？我转给你。',
          beats: [
            h('……你真的很会扫兴。'),
          ],
          affection: -2,
        },
      ],
    },
    h2: {
      prompt: '她耳朵通红地补了一句：“我是说，我的委托人。”',
      options: [
        {
          id: 'client',
          label: '那我得付多少律师费？',
          beats: [
            h('……先欠着。利息很高。'),
          ],
          flag: '欠她一笔“律师费”',
          affection: 3,
        },
        {
          id: 'heard',
          label: '我听清楚了，你说的是“我的人”。',
          beats: [
            h('你听错了。……不许录音。'),
          ],
          affection: 2,
        },
        {
          id: 'worry',
          label: '你刚才太冲动了，万一他动手呢？',
          beats: [
            h('我心里有数。……不过，谢谢你担心。'),
          ],
          affection: 1,
        },
      ],
    },
    h3: {
      prompt: '雨刷来回摆动，她在等你说点什么，又怕你说。',
      options: [
        {
          id: 'know',
          label: '我知道了。这件事，你不用再一个人记着。',
          beats: [
            h('……嗯。谢谢你，没说“不怪你”。'),
          ],
          flag: '知道她每月匿名寄钱的原因',
          affection: 4,
          memory: '她因为输掉的案子每月匿名寄钱',
        },
        {
          id: 'help',
          label: '下个月，我陪你一起去寄。',
          beats: [
            h('……你真是，比我还固执。'),
          ],
          flag: '知道她每月匿名寄钱的原因',
          affection: 3,
        },
        {
          id: 'logic',
          label: '从法律上说，那不完全是你的责任。',
          beats: [
            h('我说了，别跟我讲这个。'),
          ],
          affection: -3,
          cold: true,
        },
      ],
    },
    h4: {
      prompt: '“签不签？我这次，不接受异议。”',
      options: [
        {
          id: 'sign',
          label: '（签下名字）没有异议，永久有效。',
          beats: [
            h('……成交。不许反悔，我会追究到底。'),
          ],
          flag: '签下了她的“补充协议”',
          affection: 4,
        },
        {
          id: 'clause',
          label: '我要加一条：甲方也不许对别人这么凶。',
          beats: [
            h('……可以。但只对你温柔，这个不在条款里。'),
          ],
          flag: '签下了她的“补充协议”',
          affection: 3,
        },
        {
          id: 'lawyer',
          label: '我要先请律师审一下。',
          beats: [
            h('我就是律师！……你故意的吧。'),
          ],
          affection: 1,
        },
      ],
    },
  },
  /** One mood is rolled per session; it changes tone and gates some surprises. */
  moods: [
    {
      id: 'won',
      name: '刚打赢官司',
      weight: 1,
      prompt: '她今天刚赢了一场案子，心情很好：毒舌依旧但带着笑，愿意请客，也更愿意聊私事。',
      greeting: '她晃了晃手里的威士忌：“今天我买单。别问为什么，问就是赢了。”',
    },
    {
      id: 'overtime',
      name: '连续加班',
      weight: 2,
      prompt: '她已经连续加班一周，说话更冲、更简短；但如果你提到吃饭或休息，她会嘴硬地接受。',
      greeting: '她的眼镜推到了头顶，桌上的咖啡已经凉了。',
    },
    {
      id: 'cat',
      name: '猫生病了',
      weight: 1,
      prompt: '她家的猫这两天生病了，她有点心不在焉，提到猫时语气会一下子软下来。',
      greeting: '她在看手机里的宠物医院消息，眉头一直皱着。',
    },
  ],
  surprises: [
    {
      id: 'cat-photo',
      title: '猫的照片',
      beats: [
        n('她的手机屏幕亮了，锁屏是一只橘猫瘫在一堆卷宗上。'),
        h('……看什么看。那是我的助理，名字叫“证据”。'),
      ],
      choice: {
        prompt: '她想把手机收起来。',
        options: [
          {
            id: 'name',
            label: '“证据”？好名字。我能见见它吗？',
            beats: [
              h('它不见生人。……你可以例外。'),
            ],
            affection: 2,
            flag: '和她约好去见她的猫',
          },
          {
            id: 'tease',
            label: '原来方律师也会撸猫。',
            beats: [
              h('撸猫是正当的压力管理手段。'),
            ],
            affection: 1,
          },
        ],
      },
    },
    {
      id: 'skewers',
      title: '深夜的烤串',
      minStage: 'familiar',
      beats: [
        n('凌晨一点，你收到她的定位，是一家路边的烤串摊。'),
        h('别误会，点多了，吃不完。……十分钟内到。'),
      ],
    },
  ],
  /** Jealousy / misunderstanding scenes, triggered by what the player says. */
  tensions: [
    {
      id: 'jealous-bar',
      kind: 'jealousy',
      minStage: 'familiar',
      keywords: ['别的女生', '女朋友', '前任', '约会', '相亲', '女强人'],
      beats: [
        n('她晃了晃酒杯，冰块撞在杯壁上，声音很清脆。'),
        h('哦？说说看，她是哪里比我好。……我是说，你的眼光哪里出了问题。'),
      ],
      choice: {
        prompt: '她在等你的“陈述”。',
        options: [
          {
            id: 'defend',
            label: '没有人比你好。这是证据充分的结论。',
            beats: [
              h('……陈述有效。本庭采纳。'),
            ],
            affection: 2,
            flag: '向她澄清过“别人”的事',
          },
          {
            id: 'evade',
            label: '这个我保持沉默。',
            beats: [
              h('沉默在这里不是你的权利。'),
            ],
            affection: -1,
          },
          {
            id: 'list',
            label: '她温柔，不像你这么凶。',
            beats: [
              h('……好。我知道了。'),
            ],
            affection: -4,
            cold: true,
          },
        ],
      },
    },
    {
      id: 'pretty',
      kind: 'misunderstanding',
      minStage: 'stranger',
      keywords: ['美女', '花瓶', '靠脸'],
      beats: [
        n('她的表情冷了下来，把文件合上。'),
        h('我当了八年律师，你只看见了这个？'),
      ],
      choice: {
        prompt: '她等你解释。',
        options: [
          {
            id: 'correct',
            label: '我说错了。你最厉害的是让对方律师说不出话。',
            beats: [
              h('……这还差不多。'),
            ],
            affection: 1,
            warm: true,
          },
          {
            id: 'double',
            label: '夸你好看也不行？',
            beats: [
              h('不行。在这里不行。'),
            ],
            affection: -2,
            cold: true,
          },
        ],
      },
    },
  ],
  coldLines: ['有事说事。', '嗯。', '我在看卷宗。', '下一个问题。'],
  coldStart: {
    beats: [
      n('她推了推眼镜，重新低头看卷宗，像你不存在一样。'),
    ],
  },
  coldRecovery: {
    keywords: ['我认错', '撤回'],
    beats: [
      n('她停下笔，抬眼看你，嘴角终于动了动。'),
      h('……认错态度良好，酌情从轻。'),
    ],
  },
};
