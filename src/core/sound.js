// 音の道具。描画の土台を待たずに使えるよう、ここだけで作る（題名の曲を先に鳴らすため）
import { Audio } from './audio.js';

export const snd = new Audio();
snd.raw.title = window.loading?.bgm; // index.html が、いちばん先に読み始めた曲
try {
  const q = JSON.parse(localStorage.getItem('irregular.v1.set'));
  if (q) snd.vol = q.vol / 100;
} catch {}
