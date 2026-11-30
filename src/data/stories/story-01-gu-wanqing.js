import { n } from '../beats.js';

/** Flagship story of gu-wanqing. Prologue = these world beats + her opening beats (appended by the engine). */
export default {
  id: 'harbour-lights',
  heroineId: 'gu-wanqing',
  no: 1,
  title: '维港不夜城',
  hook: '她替所有人体面，却没人问她累不累。',
  cover: 'assets/stories/story-01.webp',
  tags: ['都市', '职场', '成熟温柔'],
  synopsis:
    '维港的灯火下，人人都在社交场上演一场体面的戏。品牌公关总监顾晚晴是这场戏的导演：她记得每位来宾的名字，替每个人收拾残局，却很少有人问她一句累不累。周年晚宴散场前的天台上，你与她不期而遇。一张名片、一杯没喝完的酒，从这一晚开始，你会慢慢走进她精心维护的体面背后，那里藏着她的疲惫、她的心愿，和一个三年来无人知晓的秘密。',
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
  prologue: {
    title: '序章',
    sceneTag: 'city_night',
    beats: [
      n('香港，十一月。维港两岸的霓虹彻夜不熄，这座城市从不真正入睡。'),
      n('今晚，一个国际奢侈品牌在中环顶层举办周年晚宴。名流、媒体、合作方，所有人都想在这里被看见。'),
      n('而你，以{{role}}的身份拿到了一张请柬。你还不知道，这一晚会改变很多事。'),
    ],
  },
  starters: ['酒不错，只是我不太习惯热闹', '你看起来才是今晚最需要休息的人', '（把名片收好）顾小姐，幸会'],
};
