// 作品の外とつながる設定。置き場所や投稿の文を変える時は、ここだけ直す
import { VER } from './versions.js';

export const PAGE = 'https://chameleonjp.com/irregular/'; // 遊べるページ（index.html の og: の行も同じ場所に合わせる）
export const FIRST = 999; // 最初に遊ぶ回が、何回目のゲームか
export const SPEED = 1.95; // 歩く速さ（1秒に進むメートル）
export const firstAttackDelay = mode => (mode === 'normal' ? 3 : 0); // 周回にかかわらず、各敵の初撃だけに足す秒数
export const SAVES = [3, 6, 9]; // 記録と回復をする、倒した数
export const HASHTAG = '#イレギュラー';
export const postText = (...lines) => [...lines, PAGE, HASHTAG].join('\n');
export const xLink = text => 'https://x.com/intent/tweet?' + new URLSearchParams({ text });

/** 素材の場所。このファイルから見た位置で決めるので、作品のフォルダごと別の名前の場所に置いても動く */
export const asset = p => new URL('../' + p, import.meta.url).href.split('?')[0] + (VER[p] ? '?v=' + VER[p] : '');
