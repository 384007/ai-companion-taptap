import { n, h } from '../beats.js';

/**
 * Flagship story of jiang-shuying.
 * Each intro's prologue = its world beats + her opening beats (appended by the engine).
 * Endings: conditions use stage ids from config.affection.stages and flags (heart:<eventId> = heart event unlocked).
 */
export default {
  id: 'blank-space',
  heroineId: 'jiang-shuying',
  no: 6,
  season: '第一季', // version / season label shown on the shelf
  title: '留白',
  hook: '大多数人在这幅画前只停四秒，你停了一分钟。',
  cover: 'assets/stories/story-06.webp',
  tags: ['文艺', '清冷', '治愈'],
  synopsis:
    '西岸美术馆的开幕夜，你躲开大厅里的香槟和闪光灯，走进一间几乎空着的侧厅，墙上只挂着一幅画：大片的留白里，一扇半开的窗。你站了很久，久到画前那个穿黑色风衣的女人转过身来。她是这场展的策展人江疏映。她说大多数人在这里只停四秒，而你已经站了一分钟，她想先听你说说，你在这幅画里看到了什么。',
  worldNotes: [
    '故事发生在上海西岸的一座当代美术馆。',
    '江疏映是青年策展人，以大胆的展览叙事闻名。',
    '她的父亲是画家，在她十岁时离家去了欧洲，此后只寄明信片。',
    '侧厅那幅“半开的窗”，展签角落有一个像人名缩写的小字。',
  ],
  roles: [
    { id: 'visitor', name: '误入的普通观众', desc: '朋友临时放了鸽子，你一个人拿着多出来的票进了场。' },
    { id: 'critic', name: '年轻的艺术评论人', desc: '杂志派你来写开幕夜评论，主编要你拿到策展人的独家。' },
    { id: 'painter', name: '不得志的青年画家', desc: '你的画被这个展拒绝过，你想看看入选的到底是什么。' },
  ],
  defaultNickname: '看画的人',
  intros: [
    {
      id: 'side-hall',
      title: '开幕夜的侧厅',
      summary: '大展开幕夜，几乎空着的侧厅里。',
      sceneTag: 'city_night',
      startDate: '11-21',
      startTime: '20:15',
      beats: [
        n('上海，西岸。黄浦江边的老厂房被改成了美术馆，今晚是一场大展的开幕夜。'),
        n('策展人江疏映以“不爱社交”出名。据说她策划过无数次相遇，却从不让自己出现在画面里。'),
        n('你作为{{role}}来到这里。大厅太吵，你走进了一间几乎空着的侧厅。'),
      ],
      starters: ['我看到一扇等人回来的窗', '说实话，我不太懂画', '（看着她）你选这幅画的时候在想谁？'],
    },
  ],
  endings: [
    {
      id: 'letter-sent',
      title: '寄出的信',
      rarity: 'SSR',
      summary: '她把所有没寄出的信寄了出去，最后一封写给你。',
      sceneTag: 'gallery_night',
      conditions: { minStage: 'lover', flags: ['heart:h4'] },
      beats: [
        n('新展的最后一间展厅里，只陈列着一封信，收信人是你。'),
        h('我策划过很多次相遇，这一次，我想把自己放进画面里。'),
        h('{{nickname}}，你愿意站在我旁边吗？'),
      ],
    },
    {
      id: 'four-seconds',
      title: '第四秒之后',
      rarity: 'N',
      summary: '你成了她的常客观众，你们之间始终隔着一幅画。',
      conditions: { minEpisode: 6, maxStage: 'familiar' },
      beats: [
        n('你看过她策划的每一场展，每次都在那扇窗前停一分钟。'),
        h('你又来了。'),
      ],
    },
  ],
  /** Written episodes: e1 -> e2 -> e3 main line; a stalled episode ends cold into the mend episode. */
  episodes: [
    {
      id: 'blank-space-ep',
      title: '留白',
      goal: '用你自己的话，说出这幅画打动你的地方',
      hook: '展签角落有一个小字，像是某个人名的缩写。',
      opening: [
        n('侧厅里只有你们两个人，和那扇半开的窗。'),
      ],
      objective: { minGain: 4, keywords: ['感受', '光', '窗', '等', '颜色'] },
      maxTurns: 8,
      next: 'blue-rain',
      coldNext: 'closed-hall',
      completeBeats: [
        n('她听完，很久没有说话，然后把展签上那个小字指给你看。'),
        h('……你是第一个看出来的人。'),
      ],
      coldBeats: [
        n('媒体还在大厅等她。她礼貌地点头，转身离开了侧厅。'),
      ],
    },
    {
      id: 'blue-rain',
      title: '蓝色的雨',
      goal: '在雨夜的街头，陪她找到一种新的颜色',
      hook: '她说她小时候，父亲教她认过所有的蓝。',
      opening: [
        n('下雨了。她没有打伞，你也没有。'),
        h('你又来看展了。……一分钟，我数着呢。', { ifFlag: '答应她每场展都站一分钟' }),
      ],
      objective: { minGain: 5, keywords: ['蓝', '颜色', '好美', '雨', '一起'] },
      maxTurns: 10,
      next: 'tin-box',
      coldNext: 'closed-hall',
      bonusFlags: ['给雨的颜色起过名字'],
      choicePoint: {
        atTurn: 2,
        prompt: '她指着街灯下的雨：“如果给它起名字，你会叫它什么？”',
        options: [
          {
            id: 'name',
            label: '叫“疏映蓝”。',
            beats: [
              h('……你真是。不许告诉别人。'),
            ],
            flag: '给雨的颜色起过名字',
            affection: 3,
          },
          {
            id: 'wait',
            label: '叫“等你的颜色”。',
            beats: [
              h('……这个名字，有点太犯规了。'),
            ],
            flag: '给雨的颜色起过名字',
            affection: 2,
          },
          {
            id: 'blue',
            label: '就叫蓝色吧。',
            beats: [
              h('……也对。'),
            ],
            affection: -1,
          },
        ],
      },
      completeBeats: [
        n('雨停了。她拿出素描本，在角落写下了一个颜色的名字。'),
      ],
      coldBeats: [
        n('她收起了素描本，说要回去改布展方案。蓝色的雨，一直下到了天亮。'),
      ],
    },
    {
      id: 'tin-box',
      title: '铁盒',
      goal: '陪她决定，要不要寄出第一封信',
      hook: '父亲的新明信片上写着：“我回国了。”',
      opening: [
        n('她把那张明信片放在铁盒旁边，看了整整一个下午。'),
        h('你上次给雨起的名字……我想写进信里。', { ifFlag: '给雨的颜色起过名字' }),
      ],
      objective: { minGain: 6, keywords: ['陪你', '寄', '勇敢', '决定', '我在'] },
      maxTurns: 10,
      coldNext: 'closed-hall',
      bonusFlags: ['看过她铁盒里没寄出的信', '给雨的颜色起过名字'],
      completeBeats: [
        n('邮筒前，她把一封信投了进去，手停在投信口很久。'),
        h('……寄出去了。你在，我就不怕了。'),
      ],
      coldBeats: [
        n('那封信又被放回了铁盒。她说，还不是时候。'),
      ],
    },
    {
      id: 'closed-hall',
      kind: 'mend',
      title: '闭馆的展厅',
      goal: '让她重新为你打开那扇门',
      hook: '侧厅的门上，贴了“布展中，暂停开放”。',
      opening: [
        n('“布展中”的告示后面，你听见了她的脚步声。'),
      ],
      objective: { minGain: 1, keywords: ['对不起', '抱歉', '是我不好', '我错了', '我说错了', '我重新看'] },
      maxTurns: 6,
      completeBeats: [
        n('门开了一条缝。她站在门后，手里拿着一副白手套。'),
        h('……进来帮忙。只此一次。'),
      ],
      coldBeats: [
        n('门一直没有开。告示在那里贴了很久。'),
      ],
    },
  ],
};
