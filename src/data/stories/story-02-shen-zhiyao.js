import { n } from '../beats.js';

/** Flagship story of shen-zhiyao. Prologue = these world beats + her opening beats (appended by the engine). */
export default {
  id: 'attic-library',
  heroineId: 'shen-zhiyao',
  no: 2,
  title: '梧桐深处的藏书室',
  hook: '一张被划掉名字的借书卡，藏着她不肯翻开的那一页。',
  cover: 'assets/stories/story-02.webp',
  tags: ['文艺', '治愈', '慢热'],
  synopsis:
    '上海梧桐区深处，一栋老洋房里藏着一间只接待预约读者的私人藏书室。守着它的是出版社文学编辑沈知遥：话不多，每一句都像推敲过。她能为任何人找到合适的书，却始终没有写下自己的故事。一个周六的午后，你推开了藏书室的门。从一张被划掉名字的借书卡开始，你们会在书页、雨天和旧时光之间，一点点读懂彼此。',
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
  prologue: {
    title: '序章',
    sceneTag: 'park_day',
    beats: [
      n('上海，梧桐区。落叶铺满了窄窄的马路，老洋房的窗台上晒着秋天。'),
      n('城里流传着一个说法：某条弄堂深处有一间私人藏书室，只接待预约的读者，书比主人的年纪还大。'),
      n('你作为{{role}}，好不容易约到了一个周六下午。'),
    ],
  },
  starters: ['我想找一个安静的地方', '能推荐一本你最喜欢的书吗？', '（接过借书卡）这个名字是谁？'],
};
