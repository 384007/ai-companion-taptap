import { n } from '../beats.js';

/** Flagship story of su-tang. Prologue = these world beats + her opening beats (appended by the engine). */
export default {
  id: 'sugar-and-flowers',
  heroineId: 'su-tang',
  no: 8,
  title: '糖与花',
  hook: '今天的花语是“重新开始”，她把第一枝送给了你。',
  cover: 'assets/stories/story-08.webp',
  tags: ['治愈', '日常', '温柔'],
  synopsis:
    '杭州西湖边的小巷里，有一家叫“糖与花”的花艺咖啡馆。主理人苏糖会记住熟客的名字和口味，会给心情不好的人多送一枝花。你在一个很累的下午推开了店门，她看了你一眼，就把一枝白色洋桔梗放在了你面前。在一杯杯咖啡和一束束花之间，你会慢慢听到她那段从不提起的低谷。',
  worldNotes: [
    '故事发生在杭州西湖边一条安静的小巷。',
    '苏糖是花艺咖啡馆“糖与花”的主理人，每天清晨亲自去花市选花。',
    '她以前是大厂UI设计师，因为过劳住过院，之后辞职开了这家店。',
    '收银台后的墙上贴着一张泛黄的手绘明信片。',
  ],
  roles: [
    { id: 'worker', name: '加班到崩溃的打工人', desc: '连续加班一个月，今天终于请了半天假，却不知道该去哪。' },
    { id: 'newcomer', name: '刚来杭州的新住户', desc: '搬来这座城市第一周，一个朋友都还没有。' },
    { id: 'grower', name: '花市的年轻花农', desc: '想把自家种的花卖进这家店，口袋里揣着样品。' },
  ],
  defaultNickname: '客人',
  prologue: {
    title: '序章',
    sceneTag: 'park_day',
    beats: [
      n('杭州，西湖边。一场秋雨刚停，石板路还是湿的，桂花香从巷子深处飘出来。'),
      n('附近的人都知道一家叫“糖与花”的小店：推门进去的人，都会被治愈一点点。'),
      n('你以{{role}}的身份，在一个很累的下午推开了那扇门。'),
    ],
  },
  starters: ['被你看出来了，我确实有点累', '谢谢你的花，我很喜欢', '那就来一杯你最推荐的'],
};
