import { n, h } from '../beats.js';

/**
 * Flagship story of gu-wanqing.
 * Each intro's prologue = its world beats + her opening beats (appended by the engine).
 * Endings: conditions use stage ids from config.affection.stages and flags (heart:<eventId> = heart event unlocked).
 */
export default {
  id: 'harbour-lights',
  heroineId: 'gu-wanqing',
  no: 1,
  season: '第一季', // version / season label shown on the shelf
  title: '维港不夜城',
  hook: '她替所有人体面，却没人问她累不累。',
  cover: 'assets/stories/story-01.webp',
  tags: ['都市', '职场', '成熟温柔'],
  synopsis:
    '你在中环顶层的品牌周年晚宴上待了两个小时，酒只喝了一口。人人都在社交场上表演体面，而今晚这场戏的导演，是公关总监顾晚晴：她记得每位来宾的名字，替每个人收拾残局，却没人问过她累不累。散场前，你躲到天台吹风。一个穿香槟色长裙的女人走到你身边，把一张名片压在你的杯子旁，问你：是酒不合口味，还是派对不合心意？',
  worldNotes: [
    '故事发生在香港，中环与半山之间。',
    '顾晚晴所在的奢侈品集团正筹备新一季发布，媒体盯得很紧。',
    '三年前的一场品牌危机让她一战成名，真相至今无人知晓。',
    '她独居在半山一间看得见海的公寓。',
  ],
  roles: [
    { id: 'guest', name: '受邀嘉宾', desc: '品牌合作方派来的年轻代表，第一次参加这种级别的晚宴。' },
    { id: 'journalist', name: '财经记者', desc: '来晚宴“顺便”打探三年前那场品牌危机的内幕。' },
    { id: 'photographer', name: '活动摄影师', desc: '被临时请来救场的独立摄影师，取景框里总有她。' },
  ],
  defaultNickname: '新朋友',
  intros: [
    {
      id: 'rooftop',
      title: '天台初遇',
      summary: '品牌周年晚宴散场前，维港的天台上。',
      sceneTag: 'city_night',
      startDate: '11-14',
      startTime: '22:40',
      beats: [
        n('香港，十一月。维港两岸的霓虹彻夜不熄，这座城市从不真正入睡。'),
        n('今晚，一个国际奢侈品牌在中环顶层举办周年晚宴。名流、媒体、合作方，所有人都想在这里被看见。'),
        n('而你，以{{role}}的身份拿到了一张请柬。你还不知道，这一晚会改变很多事。'),
      ],
      starters: ['酒不错，只是我不太习惯热闹', '你看起来才是今晚最需要休息的人', '（把名片收好）顾小姐，幸会'],
    },
  ],
  endings: [
    {
      id: 'no-brand',
      title: '不为任何品牌',
      rarity: 'SSR',
      summary: '她终于为自己做了一件事，而你站在她身边。',
      sceneTag: 'hk_rooftop',
      conditions: { minStage: 'lover', flags: ['heart:h4'] },
      beats: [
        n('一年后的同一个天台。没有品牌，没有媒体，只有她的公益工作坊第一届学员在楼下欢呼。'),
        h('{{nickname}}，这一次，我不用替任何人体面了。'),
        h('谢谢你，一直问我累不累。'),
      ],
    },
    {
      id: 'business-card',
      title: '一张名片的距离',
      rarity: 'N',
      summary: '你们始终礼貌而客气，像那晚天台上的两位陌生人。',
      conditions: { minEpisode: 6, maxStage: 'familiar' },
      beats: [
        n('她的名片一直躺在你的抽屉里。你们偶尔在活动上点头致意，仅此而已。'),
        h('好久不见。最近……还好吗？'),
      ],
    },
  ],
  /** Written episodes: e1 -> e2 -> e3 main line; a stalled episode ends cold into the mend episode. */
  episodes: [
    {
      id: 'rooftop-ten-minutes',
      title: '维港夜色',
      goal: '让她在喧闹的派对里，愿意和你多聊十分钟',
      hook: '她的手机一直在震，屏幕上反复跳出同一个名字。',
      opening: [
        n('天台上的风把派对的音乐吹得很远。她看了一眼震个不停的手机，把它扣在了栏杆上。'),
      ],
      objective: { minGain: 4 },
      maxTurns: 8,
      next: 'two-am-crisis',
      coldNext: 'polite-distance',
      completeBeats: [
        n('她终于把手机调成了静音，冲你举了举杯。'),
        h('十分钟到了。……但我还不想下去。'),
      ],
      coldBeats: [
        n('她的手机又一次亮起。这次她接了，朝你抱歉地点点头，转身走进了人群。'),
      ],
    },
    {
      id: 'two-am-crisis',
      title: '凌晨两点的危机稿',
      goal: '陪她熬过一次突发舆情，并让她记得吃饭',
      hook: '她改稿时无意间说出一句：“三年前也是这样的夜。”',
      opening: [
        n('凌晨一点五十分，你收到她的消息：“睡了吗。”'),
        n('她说过的话，你还记得。你带上了一份宵夜。', { ifFlag: '答应过每天提醒她吃饭' }),
        n('写字楼只剩二十三层亮着灯。'),
      ],
      objective: { minGain: 5, keywords: ['吃饭', '休息', '辛苦了', '累不累', '我陪你'] },
      maxTurns: 10,
      next: 'half-mountain-wind',
      coldNext: 'polite-distance',
      bonusFlags: ['陪她改完了凌晨的危机稿'],
      choicePoint: {
        atTurn: 2,
        prompt: '她盯着屏幕上的声明稿，眼睛发红。你想——',
        options: [
          {
            id: 'stay',
            label: '我不走。你改，我念给你听。',
            beats: [
              h('……好。念慢一点。'),
            ],
            flag: '陪她改完了凌晨的危机稿',
            affection: 2,
          },
          {
            id: 'food',
            label: '先吃两口东西，五分钟就好。',
            beats: [
              h('五分钟。……你计时。'),
            ],
            affection: 2,
            memory: '你在危机之夜逼她吃了宵夜',
          },
          {
            id: 'leave',
            label: '你忙吧，我先回去了。',
            beats: [
              h('嗯。路上小心。'),
            ],
            affection: -2,
          },
        ],
      },
      completeBeats: [
        n('天快亮时，声明终于发了出去。她靠在椅背上，第一次在你面前睡着了。'),
      ],
      coldBeats: [
        n('稿子发出去的时候，她已经没有力气说话。她只是对你点了点头，送你到电梯口。'),
      ],
    },
    {
      id: 'half-mountain-wind',
      title: '半山的海风',
      goal: '在海边散步时，让她第一次聊起自己的家',
      hook: '她提到母亲寄来的一封信，至今没有拆开。',
      opening: [
        n('周末的傍晚，她发来一个定位：半山脚下的海堤。'),
        h('上次那件外套，我洗好了。……还你。', { ifFlag: '雨夜把外套让给了她' }),
        h('那天晚上，谢谢你没走。', { ifFlag: '陪她改完了凌晨的危机稿' }),
      ],
      objective: { minGain: 6, keywords: ['家', '妈妈', '母亲', '小时候', '信'] },
      maxTurns: 10,
      coldNext: 'polite-distance',
      bonusFlags: ['雨夜把外套让给了她', '陪她改完了凌晨的危机稿'],
      completeBeats: [
        n('她从包里拿出那封没拆的信，在海风里犹豫了很久，终于撕开了封口。'),
        h('……你在旁边，我就敢了。'),
      ],
      coldBeats: [
        n('她把话题绕回了工作。海风很大，那封信一直躺在她的包里。'),
      ],
    },
    {
      id: 'polite-distance',
      kind: 'mend',
      title: '礼貌的距离',
      goal: '让她重新愿意对你说真话',
      hook: '她回复你的消息，变成了“好的”和“收到”。',
      opening: [
        n('她的消息变得很客气，客气得像一封公关稿。'),
        n('你知道，问题出在你身上。'),
      ],
      objective: { minGain: 1, keywords: ['对不起', '抱歉', '是我不好', '我错了', '我在意你', '我不是那个意思'] },
      maxTurns: 6,
      completeBeats: [
        n('她沉默了很久，最后发来一句：“……那你明天，来接我下班。”'),
      ],
      coldBeats: [
        n('她还是那样得体、周到，像对待每一位合作方。你们的故事，换了一个更远的距离继续。'),
      ],
    },
  ],
};
