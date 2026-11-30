import { n } from '../beats.js';

/** Flagship story of jiang-shuying. Prologue = these world beats + her opening beats (appended by the engine). */
export default {
  id: 'blank-space',
  heroineId: 'jiang-shuying',
  no: 6,
  title: '留白',
  hook: '大多数人在这幅画前只停四秒，你停了一分钟。',
  cover: 'assets/stories/story-06.webp',
  tags: ['文艺', '清冷', '治愈'],
  synopsis:
    '上海西岸的美术馆开幕夜，香槟和闪光灯都聚在大厅，你却走进了一间几乎空着的侧厅。墙上只有一幅画：大片的留白里，一扇半开的窗。策展人江疏映站在画前，说话像在描述一幅画。她策划过无数次相遇，唯独没为自己策划过。在一次次看展、散步和深夜的对谈里，你会慢慢读懂那扇窗为谁而开。',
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
  prologue: {
    title: '序章',
    sceneTag: 'city_night',
    beats: [
      n('上海，西岸。黄浦江边的老厂房被改成了美术馆，今晚是一场大展的开幕夜。'),
      n('策展人江疏映以“不爱社交”出名。据说她策划过无数次相遇，却从不让自己出现在画面里。'),
      n('你作为{{role}}来到这里。大厅太吵，你走进了一间几乎空着的侧厅。'),
    ],
  },
  starters: ['我看到一扇等人回来的窗', '说实话，我不太懂画', '（看着她）你选这幅画的时候在想谁？'],
};
