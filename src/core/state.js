import * as THREE from 'three';
import { snd } from './sound.js';
import { World } from '../render/world.js';

export const $ = s => document.querySelector(s),
  doc = document.documentElement,
  V = THREE.Vector3,
  { sin, cos, PI, abs, min, max, sign, exp } = Math;
export const EYE = 1.62,
  FREE = 0.95,
  MAG = 12,
  KEY = 'irregular.v1',
  REST = 0.28;
export { snd };
export const w = new World($('#gl')),
  fx = w.fx;
export const st = {
  ev: {},
  said: {},
  heads: 0,
  t: 0,
  scr: 'title',
  run: 0,
  loop: 1,
  s: 2,
  yaw: 0,
  pitch: 0,
  roll: 0,
  eye: EYE,
  hp: 3,
  inv: 0,
  cp: 0,
  ammo: MAG,
  reload: 0,
  fireT: 0,
  gun: false,
  canMove: false,
  canLook: false,
  canFire: false,
  move: 0,
  pace: 1, // 勝手に進む足の速さ（999回目だけ）
  auto: false,
  force: 0,
  forced: 0,
  bug: false,
  turns: 0,
  noTurn: 0,
  noAt: -9,
  shake: 0,
  kills: 0,
  lost: 0, // ボスに負けた回数
  mode: 'normal', // 難易度。easy / normal / hard
  cores: [], // 壊れているボスの弱点の番号。負けて続ける時に引き継ぐ
  touch: matchMedia('(pointer:coarse)').matches,
  side: '', // 「撃つ」を置く側（left / right）。まだ選んでいない時は空で、右に置く
  stage: 'wake',
  shots: 0,
  body: 0,
  calm: matchMedia('(prefers-reduced-motion:reduce)').matches,
  sens: 1,
  red: 0,
  dark: 0,
  title: true,
};

/** 複数のファイルから書きかえる物。game.boss のように使う */
export const game = {
  arms: null,
  bits: null,
  gore: null, // 血のしずく
  blood: null, // 床と壁の血
  pass: null, // 見たことのある場面を、先へ送る
  mobs: [],
  boss: null,
  orbs: [],
  ready: false,
  bmusic: false,
  capEnd: 0,
  near: false,
  pipEnd: 0,
  last: performance.now(),
};
