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
};
