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
};
