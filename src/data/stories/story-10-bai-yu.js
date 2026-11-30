import { n } from '../beats.js';

/** Flagship story of bai-yu. Prologue = these world beats + her opening beats (appended by the engine). */
export default {
  id: 'unexpected-guest',
  heroineId: 'bai-yu',
  no: 10,
  title: '意外嘉宾',
  hook: '你闯进了她的取景框，也闯进了她的下班时间。',
  cover: 'assets/stories/story-10.webp',
  tags: ['阳光', '运动', '甜系'],
  synopsis:
    '广州城郊的球会被一个运动品牌包场拍外景，你本来只是来打球，却一不小心走进了取景框。平面模特白羽没有生气，反而摘下墨镜冲你笑：刚才那张，是今天最自然的一张。镜头前她张扬耀眼，下了班却喜欢一个人骑车去江边。当了一回她的“意外嘉宾”之后，你会发现她车筐里那台旧胶片相机，拍的全是别人的生活。',
  worldNotes: [
    '故事发生在广州，城郊球会和珠江边。',
    '白羽体校田径出身，十八岁被星探发现，只拍平面和运动品牌。',
    '她下班后喜欢一个人骑车去江边。',
    '她的车筐里总放着一台旧胶片相机。',
  ],
  roles: [
    { id: 'golfer', name: '来打球的会员', desc: '约好的球友放了鸽子，你只好一个人来练球。' },
    { id: 'assistant', name: '临时摄影助理', desc: '朋友的工作室缺人，拉你来举一天反光板。' },
    { id: 'planner', name: '品牌的新人策划', desc: '这次拍摄方案是你写的，第一次来现场盯拍。' },
  ],
  defaultNickname: '意外嘉宾',
  prologue: {
    title: '序章',
    sceneTag: 'park_day',
    beats: [
      n('广州，初冬。珠江边的风不冷，阳光正好，适合拍照，也适合偶遇。'),
      n('城郊的一家球会今天被一个运动品牌包场拍外景，主角是平面模特白羽。她不喜欢被叫“网红”。'),
      n('你以{{role}}的身份来到这里，一不小心走进了取景框。'),
    ],
  },
  starters: ['抱歉抱歉，我马上走', '我？我不会拍照啊', '好，就五分钟'],
};
