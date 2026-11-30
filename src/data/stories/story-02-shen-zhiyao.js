import { n, h } from '../beats.js';

/**
 * Flagship story of shen-zhiyao.
 * Each intro's prologue = its world beats + her opening beats (appended by the engine).
 * Endings: conditions use stage ids from config.affection.stages and flags (heart:<eventId> = heart event unlocked).
 */
export default {
  id: 'attic-library',
  heroineId: 'shen-zhiyao',
  no: 2,
  title: '梧桐深处的藏书室',
  hook: '一张被划掉名字的借书卡，藏着她不肯翻开的那一页。',
  cover: 'assets/stories/story-02.webp',
  tags: ['文艺', '治愈', '慢热'],
  synopsis:
    '你等了三个月，终于约上了梧桐区那间只接待预约读者的私人藏书室。守着它的是出版社文学编辑沈知遥，她能为任何人找到合适的书，却始终没写下自己的故事。周六午后，彩色玻璃的光斜斜落进书架之间，她递给你一张泛黄的借书卡。最后一栏的借阅人名字，被人用铅笔轻轻划掉了。',
  worldNotes: [
    '故事发生在上海梧桐区的老洋房里。',
    '藏书室是沈知遥外婆留下的，只在周末接待预约读者。',
    '她白天在老牌出版社做文学编辑，还在杂志写专栏“夜读札记”。',
    '最后一张借书卡上的借阅人名字被人用铅笔划掉了。',
  ],
  roles: [
    { id: 'reader', name: '预约的读者', desc: '为了找一本绝版旧书，等了三个月才约上。' },
    { id: 'writer', name: '卡稿的新人作家', desc: '第一本书写到一半就卡住了，编辑建议你来这里“找找感觉”。' },
    { id: 'neighbor', name: '新搬来的邻居', desc: '刚搬进同一条弄堂，夜里常被藏书室窗口的灯光吸引。' },
  ],
  defaultNickname: '读者',
  intros: [
    {
      id: 'saturday',
      title: '周六午后的藏书室',
      summary: '预约开放的那个下午，书架之间的借书卡。',
      sceneTag: 'park_day',
      startDate: '10-25',
      startTime: '14:20',
      beats: [
        n('上海，梧桐区。落叶铺满了窄窄的马路，老洋房的窗台上晒着秋天。'),
        n('城里流传着一个说法：某条弄堂深处有一间私人藏书室，只接待预约的读者，书比主人的年纪还大。'),
        n('你作为{{role}}，好不容易约到了一个周六下午。'),
      ],
      starters: ['我想找一个安静的地方', '能推荐一本你最喜欢的书吗？', '（接过借书卡）这个名字是谁？'],
    },
  ],
  endings: [
    {
      id: 'chapter-one',
      title: '她的第一章',
      rarity: 'SSR',
      summary: '她终于写下了自己的故事，第一位读者是你。',
      sceneTag: 'old_library',
      conditions: { minStage: 'lover', flags: ['heart:h4'] },
      beats: [
        n('藏书室的阁楼里多了一本没有书号的手稿，扉页上写着你的名字。'),
        h('{{nickname}}，这是我第一次写自己的故事。'),
        h('结局还没想好。想和你一起写。'),
      ],
    },
    {
      id: 'returned-card',
      title: '归还的借书卡',
      rarity: 'N',
      summary: '你还了书，她在借书卡上写下日期，故事停在了这里。',
      conditions: { minEpisode: 6, maxStage: 'familiar' },
      beats: [
        n('你把书还了回去。她在借书卡上写下日期，字迹工整，没有多余的话。'),
        h('欢迎下次预约。'),
      ],
    },
  ],
};
