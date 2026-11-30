/**
 * Heroine manifest (data layer).
 * To add a heroine: create `char-XX-name.js` following any existing module, drop her images in
 * public/assets/heroines/, and add one import + one array entry below. No engine code changes.
 */
import guWanqing from './char-01-gu-wanqing.js';
import shenZhiyao from './char-02-shen-zhiyao.js';
import gaoZijin from './char-03-gao-zijin.js';
import fangYiyuan from './char-04-fang-yiyuan.js';
import linXiaoman from './char-05-lin-xiaoman.js';
import jiangShuying from './char-06-jiang-shuying.js';
import luMingzhu from './char-07-lu-mingzhu.js';
import suTang from './char-08-su-tang.js';
import chengMo from './char-09-cheng-mo.js';
import baiYu from './char-10-bai-yu.js';

export const HEROINES = [guWanqing, shenZhiyao, gaoZijin, fangYiyuan, linXiaoman, jiangShuying, luMingzhu, suTang, chengMo, baiYu].sort(
  (a, b) => a.no - b.no,
);

const byId = new Map(HEROINES.map((x) => [x.id, x]));
export const getHeroine = (id) => byId.get(id) || null;
