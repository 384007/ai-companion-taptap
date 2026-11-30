import { n } from '../beats.js';

/** Flagship story of lu-mingzhu. Prologue = these world beats + her opening beats (appended by the engine). */
export default {
  id: 'five-minute-sunset',
  heroineId: 'lu-mingzhu',
  no: 7,
  title: '五分钟的日落',
  hook: '迟到两分钟，换来她日程表外的五分钟。',
  cover: 'assets/stories/story-07.webp',
  tags: ['都市', '精英', '高冷'],
  synopsis:
    '陆家嘴的黄昏，黄浦江被染成了琥珀色。投行副总裁陆明珠的日程精确到五分钟，从不迟到，也不允许别人迟到。你送文件晚了两分钟，她却没有赶你走，而是让你陪她看完一场日落。从这五分钟开始，你会一点点走进她排得满满的日程，也会知道那个每周日晚上雷打不动的地址背后是谁。',
  worldNotes: [
    '故事发生在上海陆家嘴的金融区。',
    '陆明珠是外资投行并购部副总裁，从不迟到，也不允许别人迟到。',
    '她在老弄堂长大，祖母开过一间裁缝铺。',
    '她每周日晚上的日程都标着同一个地址。',
  ],
  roles: [
    { id: 'analyst', name: '新入职的分析师', desc: '入职第一周，就被派来送一份很重要的文件。' },
    { id: 'courier', name: '跑腿平台的新骑手', desc: '接了一单“必须本人签收”的加急件，导航把你带错了楼。' },
    { id: 'founder', name: '来融资的创业者', desc: '这份文件是你公司的商业计划书，她是你最后的机会。' },
  ],
  defaultNickname: '迟到的人',
  prologue: {
    title: '序章',
    sceneTag: 'city_night',
    beats: [
      n('上海，陆家嘴。这里的每一分钟都标着价格，电梯里的人在谈几十亿的交易。'),
      n('投行圈里流传一句话：陆明珠的日程精确到五分钟，迟到的人不会有第二次机会。'),
      n('今天，你以{{role}}的身份，要把一份文件亲手交给她。你晚了两分钟。'),
    ],
  },
  starters: ['抱歉，电梯太难等了', '五分钟够看完一场日落吗？', '（站到她身边）好，我陪你看'],
};
