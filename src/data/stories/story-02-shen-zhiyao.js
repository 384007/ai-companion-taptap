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
  season: '第一季', // version / season label shown on the shelf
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
  /** Written episodes: e1 -> e2 -> e3 main line; a stalled episode ends cold into the mend episode. */
  episodes: [
    {
      id: 'quiet-afternoon',
      title: '安静的午后',
      goal: '让她愿意为你推荐一本她私藏的书',
      hook: '借书卡上被划掉的名字，她看了很久。',
      opening: [
        n('藏书室里只有翻书声和老座钟的滴答声。她坐在窗边，假装没有在看你。'),
      ],
      objective: { minGain: 4, keywords: ['书', '读', '推荐', '喜欢'] },
      maxTurns: 8,
      next: 'rainy-reading',
      coldNext: 'closed-sign',
      completeBeats: [
        n('她从最高一层抽出一本没有书名的旧书，放在你面前。'),
        h('这本，不外借。……但你可以在这里读。'),
      ],
      coldBeats: [
        n('闭馆时间到了。她礼貌地提醒你，把借书卡放回了抽屉。'),
      ],
    },
    {
      id: 'rainy-reading',
      title: '雨天读书会',
      goal: '在雨天的读书会上，读一段打动她的句子',
      hook: '读书会结束后，她留下了一张没署名的书签。',
      opening: [
        n('外面在下雨。藏书室破例开了一场只有两个人的读书会。'),
        n('你注意到，书桌上那本书里，夹着你画过线的那一页。', { ifFlag: '和她在同一句话下画过线' }),
      ],
      objective: { minGain: 5, keywords: ['诗', '句子', '雨', '故事', '读给你'] },
      maxTurns: 10,
      next: 'night-notes',
      coldNext: 'closed-sign',
      bonusFlags: ['在雨天给她读过一首诗'],
      choicePoint: {
        atTurn: 2,
        prompt: '轮到你读了。你翻开——',
        options: [
          {
            id: 'poem',
            label: '（读一首关于雨的诗）',
            beats: [
              h('……你挑的这首，我很喜欢。'),
            ],
            flag: '在雨天给她读过一首诗',
            affection: 2,
          },
          {
            id: 'own',
            label: '（读一段自己写的文字）',
            beats: [
              h('是你写的？……再读一遍。'),
            ],
            flag: '在雨天给她读过一首诗',
            affection: 3,
          },
          {
            id: 'skip',
            label: '我不太会读，你来吧。',
            beats: [
              h('……好吧。'),
            ],
            affection: -1,
          },
        ],
      },
      completeBeats: [
        n('雨停的时候，她把那张没署名的书签夹进了你的书里。'),
      ],
      coldBeats: [
        n('读书会散了。她在门口撑开那把旧伞，一个人走进了雨里。'),
      ],
    },
    {
      id: 'night-notes',
      title: '夜读札记',
      goal: '读完她的新专栏，告诉她你的真实感受',
      hook: '专栏最后一句写着：“致那个下午推门的人。”',
      opening: [
        n('新一期杂志上市了。“夜读札记”这一期，没有书评。'),
        h('……读过了？那天你读的诗，我抄进去了。', { ifFlag: '在雨天给她读过一首诗' }),
      ],
      objective: { minGain: 6, keywords: ['专栏', '札记', '写', '感受', '写给我'] },
      maxTurns: 10,
      coldNext: 'closed-sign',
      bonusFlags: ['和她共撑过那把旧伞', '在雨天给她读过一首诗'],
      completeBeats: [
        n('她把杂志合上，按在胸口。'),
        h('原来写给看得见的人，是这种感觉。'),
      ],
      coldBeats: [
        n('她没有再提那期专栏。下一期，又回到了书评。'),
      ],
    },
    {
      id: 'closed-sign',
      kind: 'mend',
      title: '闭馆的牌子',
      goal: '让她把“闭馆”的牌子翻回“开放”',
      hook: '你预约的那个周六，藏书室门口挂着“闭馆”。',
      opening: [
        n('门口的木牌翻到了“闭馆”那一面。可二楼的窗户里，灯还亮着。'),
      ],
      objective: { minGain: 1, keywords: ['对不起', '抱歉', '是我不好', '我错了', '我不该', '我想见你'] },
      maxTurns: 6,
      completeBeats: [
        n('门开了。她站在门后，手里拿着那张借书卡。'),
        h('……进来吧。下不为例。'),
      ],
      coldBeats: [
        n('木牌一直没有翻回来。你在门口放下一本书，就离开了。'),
      ],
    },
  ],
};
