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
  season: '第一季', // version / season label shown on the shelf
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
  /** Written episodes: e1 -> e2 -> e3 main line; a stalled episode ends cold into the mend episode. */
  episodes: [
    {
      id: 'dawn-bet-ep',
      title: '清晨的赌约',
      goal: '赢下这场十杆之约，或者输得让她刮目相看',
      hook: '她挥杆示范时，右肩有一个几乎看不见的停顿。',
      opening: [
        n('第一杆，球擦着地面滚了出去。她在旁边憋着笑，假装在看天。'),
      ],
      objective: { minGain: 4, keywords: ['再来', '挑战', '加油', '厉害'] },
      maxTurns: 8,
      next: 'dusk-green',
      coldNext: 'empty-tee',
      completeBeats: [
        n('第十杆，球终于飞过了一百码的旗子。她愣了一下，然后笑着把帽子扣在了你头上。'),
      ],
      coldBeats: [
        n('十杆打完，球还是没飞过一百码。她拍了拍你的肩：“冰美式你请。下次吧。”'),
      ],
    },
    {
      id: 'dusk-green',
      title: '果岭上的黄昏',
      goal: '陪她打完最后一洞，聊聊她为什么不再比赛',
      hook: '她的储物柜里，放着一张没填完的复出报名表。',
      opening: [
        n('黄昏的果岭只剩你们两个人。'),
        h('上次那顿晚饭的赌约，我可没忘。', { ifFlag: '和她立下了晚饭赌约' }),
      ],
      objective: { minGain: 5, keywords: ['比赛', '复出', '为什么', '坚持', '冠军'] },
      maxTurns: 10,
      next: 'night-range',
      coldNext: 'empty-tee',
      bonusFlags: ['对她说过“你还能打”'],
      choicePoint: {
        atTurn: 2,
        prompt: '她推杆前停了一下，问你：“你觉得我还能打吗？”',
        options: [
          {
            id: 'can',
            label: '你还能打。我想看你站回赛场。',
            beats: [
              h('……这话，我会当真的。'),
            ],
            flag: '对她说过“你还能打”',
            affection: 3,
          },
          {
            id: 'choice',
            label: '那要看你想不想。',
            beats: [
              h('想。……但是怕。'),
            ],
            affection: 1,
          },
          {
            id: 'enough',
            label: '当教练也挺好的，别折腾了。',
            beats: [
              h('……也是。'),
            ],
            affection: -2,
          },
        ],
      },
      completeBeats: [
        n('最后一杆进洞。她没有欢呼，只是蹲下来，摸了摸果岭上的草。'),
        h('……谢谢你今天陪我打完。'),
      ],
      coldBeats: [
        n('天黑了。她收好球杆，说下次再聊，那张报名表又被塞回了柜子深处。'),
      ],
    },
    {
      id: 'night-range',
      title: '深夜的练习场',
      goal: '在深夜的练习场，陪她挥出那一杆',
      hook: '复出赛报名截止日期，就在下周五。',
      opening: [
        n('凌晨的练习场只开了一排灯。'),
        h('你说我还能打。……我想试试。', { ifFlag: '对她说过“你还能打”' }),
      ],
      objective: { minGain: 6, keywords: ['我在', '陪你', '你可以', '挥', '相信你'] },
      maxTurns: 10,
      coldNext: 'empty-tee',
      bonusFlags: ['对她说过“你还能打”', '和她在果岭上看过日落'],
      completeBeats: [
        n('那一杆飞得很高很远，消失在夜色里。她转过身，眼眶红红的，却在笑。'),
      ],
      coldBeats: [
        n('她握着球杆站了很久，最后还是放下了。“下次吧。”她说。'),
      ],
    },
    {
      id: 'empty-tee',
      kind: 'mend',
      title: '空着的发球台',
      goal: '让她重新回到练习场，接你的课',
      hook: '你的课，被换成了另一位教练。',
      opening: [
        n('前台说，高教练这周的课都排满了。'),
        n('可你看见她一个人在最远的发球台，一杆接一杆地打。'),
      ],
      objective: { minGain: 1, keywords: ['对不起', '抱歉', '是我不好', '我错了', '我错了', '再来一局', '我想跟你学'] },
      maxTurns: 6,
      completeBeats: [
        n('她终于停下来，把一颗球抛给你。'),
        h('……下周的课，我自己来上。'),
      ],
      coldBeats: [
        n('那个发球台一直空着。你和她之间，隔着一整片练习场。'),
      ],
    },
  ],
};
