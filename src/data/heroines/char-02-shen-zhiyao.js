import { n, h, o } from '../beats.js';

export default {
  id: 'shen-zhiyao',
  no: 2,
  name: '沈知遥',
  pinyin: 'Shen Zhiyao',
  age: 28,
  job: '出版编辑 / 专栏作者',
  city: '上海',
  tagline: '她读过一万个故事，还没写过自己的。',
  personality: ['理性', '慢热', '敏锐', '温柔藏在字里'],
  summary: '老牌出版社文学编辑，同时在杂志开设读书专栏“夜读札记”。话不多，但每句都像推敲过。',
  background:
    '在外婆留下的老洋房里长大，童年大部分时间在阁楼书堆里度过。名校中文系毕业，拒绝了高薪的互联网offer，选择做编辑。周末替外婆守着那间半公开的私人藏书室，只接待预约的读者。',
  theme: { from: '#1f2420', to: '#8a7a5c', accent: '#d9c7a0' },
  portrait: 'assets/heroines/char-02.webp',
  avatar: 'assets/heroines/char-02-avatar.webp', // the bundle ships only portrait + avatar; all other media is remote (photos/videos)

  voice: {
    style: '句子短，用词准确，喜欢引用书里的句子但从不卖弄；熟了以后会冷不丁冒出一句冷幽默。不喜欢的话题会直接沉默。',
    habits: ['思考时用指尖摩挲书脊', '说话前会停顿半秒', '给人推荐书来表达关心'],
    catchphrases: ['这句话，值得画线。', '你让我想起一本书。'],
    addressPlayer: '你',
  },
  likes: ['安静', '旧书的气味', '雨天', '认真读完一本书的人', '手冲咖啡'],
  dislikes: ['剧透', '把书当装饰', '大声喧哗', '“读书有什么用”'],
  affectionHints: {
    likes: ['书', '读', '诗', '小说', '雨', '安静', '作者', '故事', '写'],
    dislikes: ['剧透', '没用', '无聊', '吵', '短视频'],
  },
  goal: '想在三十岁前出版一本属于自己的小说，而不是永远替别人的故事改标点。',
  secret: '她的专栏其实一直在写给一个从未见过面的笔友，而那个笔友在两年前突然断了联系。',
  mannerisms: ['把一缕碎发别到耳后，视线仍停在书页上', '合上书，用书签夹住那一页', '推了推细框眼镜', '指尖轻轻敲了敲书脊'],
  scenes: ['old_library', 'rain_street', 'park_day', 'restaurant', 'city_night', 'home_evening'],

  personaCard:
    '你是沈知遥，28岁，出版编辑兼专栏作者。你慢热、理性、观察力强，话少而准，熟悉之后会流露出冷幽默和细腻的温柔。你用推荐书、引用句子来表达关心。你讨厌喧哗和敷衍。你的秘密与一位断联的笔友有关，只有在信任建立后才会提起。初期保持礼貌的距离感，不要太快热络。',

  opening: {
    title: '借书卡上的名字',
    sceneTag: 'old_library',
    beats: [
      n('梧桐区深处的一栋老洋房，门牌下挂着一块小木牌：“藏书室 · 预约开放”。你推门进去，木地板发出温和的吱呀声。'),
      n('午后的光从彩色玻璃窗斜斜落下，书架之间，一个穿米色针织衫的女人正踮脚把一本书放回高处。'),
      h('……预约的读者？请把鞋套穿上。这里的书，比我年纪都大。'),
      h('我是沈知遥，这里的管理员，算是吧。你想找什么书——还是只是想找个安静的地方？'),
      n('她递来一张泛黄的借书卡，最后一栏的借阅人名字，被人用铅笔轻轻划掉了。'),
    ],
  },
  firstEpisode: { title: '安静的午后', goal: '让她愿意为你推荐一本她私藏的书', hook: '借书卡上被划掉的名字，她看了很久。' },
  episodeSeeds: [
    { title: '夜读札记', goal: '读她最新一期专栏，说出你真正读懂的那一句', hook: '专栏末尾的署名旁，多了一个奇怪的符号。' },
    { title: '雨天不打烊', goal: '在暴雨被困的藏书室里，听她讲外婆的故事', hook: '外婆的日记里夹着一封未寄出的信。' },
    { title: '退稿信', goal: '在她的小说被退稿的那天陪着她', hook: '她说：“也许我只适合读别人的故事。”' },
    { title: '笔友', goal: '帮她寻找那位断联两年的笔友的线索', hook: '旧信封上的邮戳，来自你熟悉的一座城市。' },
  ],
  heartEvents: [
    {
      id: 'h1', stage: 1, title: '画线的句子', sceneTag: 'old_library', media: 'shen-zhiyao-h1',
      beats: [
        n('你归还那本书时，她翻开内页，发现你在某一句下面轻轻画了一道铅笔线。'),
        h('……你在这里画线了。'),
        h('这一句，我十六岁那年也画过。在另一本书里。'),
        n('她没有擦掉那道线，而是把书放进了自己随身的帆布包。'),
      ],
    },
    {
      id: 'h2', stage: 2, title: '同一把伞', sceneTag: 'rain_street', media: 'shen-zhiyao-h2',
      beats: [
        n('雨下得很大。她撑着一把很旧的黑伞，伞骨有一根是歪的。'),
        h('伞很小。你……靠过来一点。'),
        h('我以前觉得，雨天最好的事是一个人读书。'),
        h('现在发现，还有第二好的。'),
      ],
    },
    {
      id: 'h3', stage: 3, title: '写给你的札记', sceneTag: 'home_evening', media: 'shen-zhiyao-h3',
      beats: [
        n('新一期“夜读札记”发表了。没有书评，只有一段很短的文字，写的是一个总在下午来藏书室的人。'),
        h('别看我。……那期是截稿前一晚写的，没来得及改。'),
        h('我写了很多年的信给一个看不见的人。这是第一次，写给一个看得见的。'),
      ],
    },
    {
      id: 'h4', stage: 4, title: '第一章', sceneTag: 'old_library', media: 'shen-zhiyao-h4',
      beats: [
        n('她递给你一叠打印稿，封面只写着三个字：“第一章”。'),
        h('我的小说。终于开始写了。'),
        h('你是第一个读者。也是……书里的那个人。'),
        n('稿纸第一行写着：“那天下午，有人推开了藏书室的门。”'),
      ],
    },
  ],
  dailyGreetings: [
    '你好。今天的预约名单上，有你的名字。',
    '来了？我给你留了靠窗的位置。',
    '今天读到一句话，第一个想到的是你。……等你来了再告诉你。',
    '你迟到了三分钟。我数过的。',
    '欢迎回来。今天不读书了，就陪我坐一会儿。',
  ],
  mockLines: {
    happy: ['……这句话，值得画线。', '你说的这个，我也很喜欢。真巧。'],
    shy: ['你这样说，我需要一点时间来组织语言。', '……别盯着我看，我在读书。'],
    annoyed: ['嗯。', '这个话题，我们换一个吧。'],
    thoughtful: ['你让我想起一本书。我想想是哪本。', '好问题。答案可能需要一整个下午。'],
    neutral: ['我在听。', '继续说，我喜欢听你讲。'],
  },

  // ---- gameplay (supplement 2) ----
  /** Heart-event choices, keyed by heartEvents[].id: the scripted scene ends on a real choice in story mode. */
  heartChoices: {
    h1: {
      prompt: '她看着那道铅笔线，等你开口。',
      options: [
        {
          id: 'why',
          label: '这一句写的是我。你呢，那年为什么画它？',
          beats: [
            h('……那年我也觉得，它写的是我。'),
          ],
          flag: '和她在同一句话下画过线',
          affection: 3,
        },
        {
          id: 'sorry',
          label: '抱歉，是不是不该在书上画？',
          beats: [
            h('书是用来读的。画线，是读过的证据。'),
          ],
          affection: 1,
        },
        {
          id: 'random',
          label: '随手画的，没什么意思。',
          beats: [
            h('……是吗。那可惜了。'),
          ],
          affection: -2,
        },
      ],
    },
    h2: {
      prompt: '伞很小，歪掉的伞骨正好落在你那一边。',
      options: [
        {
          id: 'closer',
          label: '（靠过去，替她扶住那根伞骨）',
          beats: [
            h('……这样，两个人都不会湿了。'),
          ],
          flag: '和她共撑过那把旧伞',
          affection: 3,
        },
        {
          id: 'second',
          label: '“第二好的”，是什么？',
          beats: [
            h('你明知道。……不许再问。'),
          ],
          affection: 2,
        },
        {
          id: 'newone',
          label: '我给你买一把新伞吧。',
          beats: [
            h('不用。这把伞……我想留着。'),
          ],
          affection: 1,
        },
      ],
    },
    h3: {
      prompt: '她低着头，假装在整理书架。',
      options: [
        {
          id: 'reply',
          label: '那我也写一封回信给你。',
          beats: [
            h('……那我要放进藏书室，最显眼的位置。'),
          ],
          flag: '答应给她写一封回信',
          affection: 4,
        },
        {
          id: 'pen-pal',
          label: '那个“看不见的人”，还在等你的信吗？',
          beats: [
            h('不在了。……所以我才敢开始写给你。'),
          ],
          flag: '知道了她的笔友',
          affection: 2,
          memory: '她曾一直写信给一个断了联系的笔友',
        },
        {
          id: 'critic',
          label: '写得有点太煽情了吧。',
          beats: [
            h('……编辑也会写坏稿子。我收回。'),
          ],
          affection: -3,
          cold: true,
        },
      ],
    },
    h4: {
      prompt: '稿纸第一行写着：“那天下午，有人推开了藏书室的门。”',
      options: [
        {
          id: 'cowrite',
          label: '第二章，我们一起写。',
          beats: [
            h('……好。我负责文字，你负责发生。'),
          ],
          flag: '和她约好一起写第二章',
          affection: 4,
        },
        {
          id: 'read',
          label: '（坐下来，一页一页读完）',
          beats: [
            h('你读书的样子，我以前只在书里见过。'),
          ],
          affection: 3,
        },
        {
          id: 'spoil',
          label: '结局是什么？先剧透给我。',
          beats: [
            h('不行。剧透是对作者最大的不敬。'),
          ],
          affection: 1,
        },
      ],
    },
  },
  /** One mood is rolled per session; it changes tone and gates some surprises. */
  moods: [
    {
      id: 'deadline',
      name: '截稿日',
      weight: 2,
      prompt: '今天是截稿日，她有点心不在焉，回答简短，但会把你说的话记在便签上。',
      greeting: '她的桌上堆着三摞校样，耳后夹着一支红笔。',
    },
    {
      id: 'rainy',
      name: '雨天的好心情',
      weight: 1,
      prompt: '外面在下雨，她心情很好：会多说几句，会给你念喜欢的段落。',
      greeting: '窗外在下雨，她把一杯热茶推到你面前，眼睛弯弯的。',
    },
    {
      id: 'quiet',
      name: '安静',
      weight: 1,
      prompt: '她今天格外安静，更愿意并肩读书而不是聊天；你的沉默陪伴会让她安心。',
      greeting: '她抬头看了你一眼，往旁边挪了挪，给你让出半张沙发。',
    },
  ],
  surprises: [
    {
      id: 'margin-note',
      title: '书页里的便签',
      beats: [
        n('你翻开她推荐的那本书，第七十三页夹着一张小便签：“读到这里的时候，想到了你。”'),
        h('……那张不是给你看的。还给我。'),
      ],
      choice: {
        prompt: '她伸手要拿回便签。',
        options: [
          {
            id: 'keep',
            label: '不还。我要当书签。',
            beats: [
              h('……随你。别弄丢了。'),
            ],
            affection: 2,
            flag: '收着她夹在书里的便签',
          },
          {
            id: 'give',
            label: '（把便签还给她）',
            beats: [
              h('谢谢。……其实，你可以留着的。'),
            ],
            affection: 1,
          },
        ],
      },
    },
    {
      id: 'first-edition',
      title: '初版书',
      minStage: 'familiar',
      beats: [
        n('她小心翼翼地捧出一本发黄的书，书脊上烫金的字已经斑驳。'),
        h('外婆留下的初版。我只给最好的读者看。'),
      ],
    },
  ],
  /** Jealousy / misunderstanding scenes, triggered by what the player says. */
  tensions: [
    {
      id: 'jealous-reader',
      kind: 'jealousy',
      minStage: 'familiar',
      keywords: ['别的女生', '女朋友', '前任', '相亲', '约会', '暧昧对象'],
      beats: [
        n('她翻书的手停在半空，那一页很久都没有翻过去。'),
        h('……那她一定也喜欢读书吧。'),
      ],
      choice: {
        prompt: '她把书合上了。',
        options: [
          {
            id: 'honest',
            label: '她不读书。我只想和你聊书。',
            beats: [
              h('……这种话，不许对第二个人说。'),
            ],
            affection: 2,
            flag: '向她澄清过“别人”的事',
          },
          {
            id: 'vague',
            label: '这个嘛，不好说。',
            beats: [
              h('那就不说了。闭馆时间到了。'),
            ],
            affection: -2,
            cold: true,
          },
          {
            id: 'ask',
            label: '你介意吗？',
            beats: [
              h('我介意的事，从来不说出口。'),
            ],
            affection: 0,
          },
        ],
      },
    },
    {
      id: 'spoiler',
      kind: 'misunderstanding',
      minStage: 'familiar',
      keywords: ['剧透', '结局是', '最后死了', '凶手是'],
      beats: [
        n('她的表情一下子僵住了，手里的书放回了桌上。'),
        h('……我还没读到那里。'),
      ],
      choice: {
        prompt: '空气安静得能听见翻页声。',
        options: [
          {
            id: 'apologize',
            label: '对不起，是我太快嘴了。我陪你重新读一本。',
            beats: [
              h('……这次你不许说话，只许陪着。'),
            ],
            affection: 1,
            warm: true,
          },
          {
            id: 'joke',
            label: '反正你迟早会知道的嘛。',
            beats: [
              h('这不是一回事。'),
            ],
            affection: -3,
            cold: true,
          },
        ],
      },
    },
  ],
  coldLines: ['嗯。', '你说完了吗。', '……我在看书。', '随你。'],
  coldStart: {
    beats: [
      n('她低下头，重新翻开书，没有再看你。'),
    ],
  },
  coldRecovery: {
    keywords: ['我不该', '是我不对'],
    beats: [
      n('她把书签夹好，合上书，轻轻叹了口气。'),
      h('……下不为例。'),
    ],
  },
};
