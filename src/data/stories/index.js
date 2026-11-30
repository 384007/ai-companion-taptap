/**
 * Story manifest (data layer). One flagship story per heroine at launch; more can be added freely.
 * To add a story: create `story-XX-name.js` following any module here and add one import + one
 * array entry below. The registry (story/registry.js) merges these with stories from the backend.
 */
import guWanqingStory from './story-01-gu-wanqing.js';
import shenZhiyaoStory from './story-02-shen-zhiyao.js';
import gaoZijinStory from './story-03-gao-zijin.js';
import fangYiyuanStory from './story-04-fang-yiyuan.js';
import linXiaomanStory from './story-05-lin-xiaoman.js';
import jiangShuyingStory from './story-06-jiang-shuying.js';
import luMingzhuStory from './story-07-lu-mingzhu.js';
import suTangStory from './story-08-su-tang.js';
import chengMoStory from './story-09-cheng-mo.js';
import baiYuStory from './story-10-bai-yu.js';

export const STORIES = [guWanqingStory, shenZhiyaoStory, gaoZijinStory, fangYiyuanStory, linXiaomanStory, jiangShuyingStory, luMingzhuStory, suTangStory, chengMoStory, baiYuStory];
