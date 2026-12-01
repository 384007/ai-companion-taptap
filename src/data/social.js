/**
 * Social circle data pack (supplement 6). Pure data: the engine never names a heroine.
 *
 * The ten heroines share one social circle. Edges are undirected; `note` is how they know each
 * other (shown to the model, never to the player as numbers), `closeness` 0..1 scales how much news
 * travels along the edge (jealousy perception, gossip one hop further).
 *
 * To add a heroine to the circle: add her `label` below and one or more edges, or ship the same
 * data on the heroine module / remote registry entry as
 *   social: { label: '…', links: [{ with: '<heroine id>', note: '…', closeness: 0.5 }] }
 * No engine changes either way.
 *
 * Text templates use {A} (the heroine whose line is open), {B} (the other woman), {about} (what A
 * vaguely heard), {note} (how they know each other) and {{nickname}} (the player, filled by the
 * engine's identity templating).
 */
export const SOCIAL_CIRCLE = {
  id: 'core',
  version: 1,

  /** Vague descriptor used when a heroine only heard about the other woman second hand. */
  labels: {
    'gu-wanqing': '做品牌公关的人',
    'shen-zhiyao': '写专栏的作家',
    'gao-zijin': '高尔夫教练',
    'fang-yiyuan': '律师',
    'lin-xiaoman': '时尚买手',
    'jiang-shuying': '策展人',
    'lu-mingzhu': '投行的人',
    'su-tang': '开花艺咖啡馆的老板',
    'cheng-mo': '酒店圈的人',
    'bai-yu': '模特',
  },

  edges: [
    { a: 'gu-wanqing', b: 'lu-mingzhu', note: '在商务酒会上认识，彼此欣赏又暗暗较劲', closeness: 0.7 },
    { a: 'gu-wanqing', b: 'lin-xiaoman', note: '品牌活动上有工作往来', closeness: 0.4 },
    { a: 'gu-wanqing', b: 'cheng-mo', note: '程默的酒店承办过她客户的品牌活动', closeness: 0.5 },
    { a: 'lu-mingzhu', b: 'gao-zijin', note: '陆明珠是高子衿的高尔夫学员兼会员', closeness: 0.6 },
    { a: 'lu-mingzhu', b: 'fang-yiyuan', note: '方亦圆是陆明珠投资项目的法律顾问', closeness: 0.5 },
    { a: 'shen-zhiyao', b: 'jiang-shuying', note: '文化圈的朋友，常结伴看展', closeness: 0.9 },
    { a: 'shen-zhiyao', b: 'cheng-mo', note: '沈知遥的新书发布会办在程默的酒店', closeness: 0.4 },
    { a: 'lin-xiaoman', b: 'su-tang', note: '林小满是苏糖咖啡馆的常客', closeness: 0.7 },
    { a: 'lin-xiaoman', b: 'bai-yu', note: '时尚圈的熟人，合作拍过片', closeness: 0.6 },
    { a: 'su-tang', b: 'bai-yu', note: '白羽常来苏糖的咖啡馆拍照', closeness: 0.6 },
  ],

  /** How close the player seems to be with someone, by that heroine's stage (0..4). Never numbers. */
  statusPhrases: ['认识了', '常常见面', '走得挺近', '走得很近', '关系很不一般'],

  /** ≥30: a sideways question at the start of the conversation（旁敲侧击）. */
  probe: [
    [{ type: 'line', who: '@heroine', text: '对了……{about}？没什么，我就随口一问。' }],
    [{ type: 'narration', text: '{A}低头搅了搅杯子，语气轻描淡写。' }, { type: 'line', who: '@heroine', text: '{about}。——我听来的，你不用解释。……当然，你要解释我也听。' }],
  ],

  /** ≥60: her dedicated jealousy scene. Romantic-comedy sourness: cool, a little sulky, never cruel. */
  jealousyScene: {
    title: '有点酸',
    beats: [
      { type: 'narration', text: '{A}今天回话比平时慢半拍，笑也笑得很客气。' },
      { type: 'line', who: '@heroine', text: '{about}。挺好的呀，你最近一定很忙吧。' },
      { type: 'narration', text: '她把“挺好的”三个字咬得格外清楚。' },
    ],
    prompt: '她别过脸，假装不在意地等你开口。',
    options: [
      {
        id: 'soothe',
        label: '（认真看着她）我和她只是认识，你才是我想见的人',
        soothe: 'soothe',
        affection: 2,
        beats: [
          { type: 'narration', text: '{A}嘴角动了一下，又努力压了回去。' },
          { type: 'line', who: '@heroine', text: '……谁问你这个了。不过，这句我记下了。' },
        ],
      },
      {
        id: 'commit',
        label: '那我以后只约你，好不好？',
        soothe: 'commitment',
        affection: 3,
        flag: '向{A}承诺过只约她',
        beats: [
          { type: 'narration', text: '{A}愣了愣，耳尖一下子红了。' },
          { type: 'line', who: '@heroine', text: '说话要算话的。……我可没吃醋，是你自己要说的。' },
        ],
      },
      {
        id: 'dodge',
        label: '（打个哈哈）你这是吃醋了？',
        bad: true,
        cold: true,
        beats: [
          { type: 'narration', text: '{A}的笑容淡了下去，像一杯忽然放凉的茶。' },
          { type: 'line', who: '@heroine', text: '没有。我为什么要吃醋。……你忙你的吧。' },
        ],
      },
    ],
  },

  /** ≥85 when no encounter is possible: she says it out loud. Still recoverable. */
  confrontation: {
    title: '摊牌',
    beats: [
      { type: 'narration', text: '{A}把手机扣在桌上，深吸了一口气。' },
      { type: 'line', who: '@heroine', text: '{{nickname}}，我不想猜了。{about}——我在意，很在意。' },
      { type: 'line', who: '@heroine', text: '你不用现在就给我答案，但别骗我。' },
    ],
    prompt: '她第一次把话说得这么直白。',
    options: [
      {
        id: 'soothe',
        label: '我不骗你。我和她没有什么，我在乎的是你',
        soothe: 'commitment',
        affection: 3,
        beats: [
          { type: 'narration', text: '{A}看了你很久，肩膀终于松了下来。' },
          { type: 'line', who: '@heroine', text: '……好。那这次我信你。下次再让我听说，就要罚你了。' },
        ],
      },
      {
        id: 'honest',
        label: '我们都是朋友，但我想多陪陪你',
        soothe: 'soothe',
        affection: 1,
        beats: [
          { type: 'line', who: '@heroine', text: '朋友啊……行吧，我先当你说的是真话。' },
          { type: 'narration', text: '她别开脸，却没有再推开你递过去的那杯热饮。' },
        ],
      },
      {
        id: 'dodge',
        label: '你想多了，别闹了',
        bad: true,
        cold: true,
        beats: [
          { type: 'narration', text: '{A}安静了几秒，轻轻笑了一下。' },
          { type: 'line', who: '@heroine', text: '嗯，是我想多了。……我今天有点累，先这样吧。' },
        ],
      },
    ],
  },

  /** Encounter: both women in one scene, three-way dialogue. */
  encounter: {
    title: '偶遇',
    beats: [
      { type: 'narration', text: '你正和{A}说着话，一道熟悉的身影走了过来——是{B}。' },
      { type: 'line', who: '{B}', text: '这么巧？{A}，好久不见。' },
      { type: 'line', who: '@heroine', text: '是挺巧的。你们……也认识？' },
      { type: 'narration', text: '两个人都在笑，空气里却多了一点微妙的酸味。（{note}）' },
      { type: 'line', who: '{B}', text: '何止认识。{{nickname}}，你没跟她提过我吗？' },
    ],
    prompt: '两道目光同时落在你身上。',
    /** id -> effects; `self` is the heroine whose line is open, `other` the woman who walked in. */
    options: [
      {
        id: 'honest',
        label: '坦诚：我和你们两位都认识，也不想瞒谁',
        effects: { self: { affection: 1, jealousy: -10 }, other: { affection: 1, jealousy: -10 } },
        beats: [
          { type: 'line', who: '{B}', text: '……行，算你老实。' },
          { type: 'line', who: '@heroine', text: '至少没装傻。这一点还不错。' },
          { type: 'narration', text: '{B}挥挥手走开了。{A}瞥了你一眼，没再追问。' },
        ],
      },
      {
        id: 'smooth',
        label: '圆场：难得碰上，我请两位喝杯东西吧',
        effects: { self: { affection: 0, jealousy: -5 }, other: { affection: 0, jealousy: -5 } },
        beats: [
          { type: 'line', who: '@heroine', text: '你倒是会打圆场。' },
          { type: 'line', who: '{B}', text: '下次吧，今天就不打扰你们了。' },
          { type: 'narration', text: '一场小风波被你轻轻带了过去，谁也没占上风。' },
        ],
      },
      {
        id: 'favor-self',
        label: '偏向{A}：今天是和{A}约好的',
        effects: { self: { affection: 3, jealousy: -20 }, other: { affection: -5, jealousy: 15, cold: true } },
        beats: [
          { type: 'line', who: '{B}', text: '哦——那我就不当电灯泡了。' },
          { type: 'narration', text: '{B}笑着走开，背影却有点僵。{A}低头喝了一口饮料，掩住上扬的嘴角。' },
        ],
      },
      {
        id: 'favor-other',
        label: '偏向{B}：你们先聊，我送{B}一段',
        effects: { self: { affection: -5, jealousy: 15, cold: true }, other: { affection: 3, jealousy: -20 } },
        beats: [
          { type: 'line', who: '@heroine', text: '……去吧。' },
          { type: 'narration', text: '{A}没有抬头。你知道，回来以后得好好哄一哄了。' },
        ],
      },
    ],
  },

  /** Shown when she opens her line after an encounter that happened in another line. */
  afterEncounter: {
    warm: [{ type: 'narration', text: '{A}提起上次和{B}的偶遇，语气里带着一点得意：“那天你还挺会说话的。”' }],
    cool: [{ type: 'narration', text: '{A}想起上次和{B}的偶遇，招呼打得比平时短了一点。' }],
  },
};
