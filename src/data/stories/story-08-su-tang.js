import { n, h } from '../beats.js';

/**
 * Flagship story of su-tang.
 * Each intro's prologue = its world beats + her opening beats (appended by the engine).
 * Endings: conditions use stage ids from config.affection.stages and flags (heart:<eventId> = heart event unlocked).
 */
export default {
  id: 'sugar-and-flowers',
  heroineId: 'su-tang',
  no: 8,
  title: '糖与花',
  hook: '今天的花语是“重新开始”，她把第一枝送给了你。',
  cover: 'assets/stories/story-08.webp',
  tags: ['治愈', '日常', '温柔'],
  synopsis:
    '你已经很多天没有好好睡过觉了。一场秋雨刚停的下午，你在西湖边的小巷里推开一扇挂着木牌的门，风铃叮当一响，满屋都是花香和咖啡香。柜台后修剪花枝的女孩抬头冲你笑，她叫苏糖，是“糖与花”的主理人。她看了你一眼，说你看起来有一点点累，然后把一枝白色洋桔梗插进小玻璃瓶，轻轻放在你面前：今天的花语是“重新开始”。',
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
  intros: [
    {
      id: 'after-rain',
      title: '雨后的第一位客人',
      summary: '秋雨刚停的下午，推开那扇门。',
      sceneTag: 'park_day',
      startDate: '10-30',
      startTime: '15:30',
      beats: [
        n('杭州，西湖边。一场秋雨刚停，石板路还是湿的，桂花香从巷子深处飘出来。'),
        n('附近的人都知道一家叫“糖与花”的小店：推门进去的人，都会被治愈一点点。'),
        n('你以{{role}}的身份，在一个很累的下午推开了那扇门。'),
      ],
      starters: ['被你看出来了，我确实有点累', '谢谢你的花，我很喜欢', '那就来一杯你最推荐的'],
    },
  ],
  endings: [
    {
      id: 'shop-for-you',
      title: '只为你开的店',
      rarity: 'SSR',
      summary: '她找到了寄明信片的人，也找到了想一起开店的人。',
      sceneTag: 'flower_cafe',
      conditions: { minStage: 'lover', flags: ['heart:h4'] },
      beats: [
        n('打烊后的“糖与花”，门口的木牌被翻了过来，背面写着：今日只接待一位客人。'),
        h('{{nickname}}，今天的花语是……“余生请多指教”。'),
        n('她把一整束白色洋桔梗塞进你怀里，自己先红了脸。'),
      ],
    },
    {
      id: 'regular',
      title: '熟客',
      rarity: 'N',
      summary: '你成了店里的熟客，她总记得你的口味。',
      conditions: { minEpisode: 6, maxStage: 'familiar' },
      beats: [
        n('你的专属杯一直放在架子上，她总记得你的口味。'),
        h('老样子？今天也辛苦啦。'),
      ],
    },
  ],
};
