// 文を、読みやすい所で区切る。改行してよい所には、見えない印（U+200B）を入れる
import { Parser } from '../../vendor/budoux/parser.js';
const FILES = { ja: 'ja', 'zh-Hans': 'zh-hans', 'zh-Hant': 'zh-hant', th: 'th' },
  Z = '\u200b';
let parser = null,
  wide = true,
  dense = false;
/** 言語ごとの区切り方を読む。戻り値を呼ぶと切り替わる（読み終わる前に別の言語が選ばれたら、呼ばずに捨てる） */
export async function loadPhrase(lang) {
  let p = null;
  if (FILES[lang])
    try {
      p = new Parser((await import(`../../vendor/budoux/${FILES[lang]}.js`)).model);
    } catch (e) {
      console.error(e);
    }
  return () => {
    parser = p;
    wide = /^(ja|zh)/.test(lang);
    dense = lang === 'ko';
  };
}
/** 文節の並びにする。区切り文字のない言語は、単語の並び */
function pieces(s) {
  if (!parser) return s.match(/\S+\s*/g) || [s];
  const out = [];
  for (const p of parser.parse(s))
    // かっこの前では切ってよく、かっこの後や句読点の前では切らない
    for (const q of p.split(/(?=[「“『（])|(?<=消え)(?=ゲーム)/)) {
      if (
        out.length &&
        ((/\d$/.test(out.at(-1)) && /^\d/.test(q)) ||
          out.at(-1) + q === 'なるほど、' ||
          (/の$/.test(out.at(-1)) && /^(ため|こと|もの|とき|ところ|よう|中|前|後)/.test(q)) ||
          (/消し$/.test(out.at(-1)) && /^去/.test(q)) ||
          (/後ろに$/.test(out.at(-1)) && /^向かって/.test(q)) ||
          (/と$/.test(out.at(-1)) && /^いう/.test(q)) ||
          (/持ってる$/.test(out.at(-1)) && /^銃/.test(q)) ||
          /^[こそあ]の$|[、。？　][こそあ]の$/.test(out.at(-1)) ||
          /^(しか|の戦闘)/.test(q) ||
          /^[、。！？…）」”』，！？：；,.!?)%]/.test(q) ||
          /[「“『（(]$/.test(out.at(-1)))
      )
        out[out.length - 1] += q;
      else out.push(q);
    }
  return out;
}
/** 改行してよい所に印を入れた文 */
export const phrase = s =>
  !parser
    ? s
    : String(s)
        .replaceAll(Z, '')
        .split('\n')
        .map(l => pieces(l).join(Z))
        .join('\n');
/** いまの画面で、字幕の1行に入る量（全角の字数）。src/ui/caption.js が、画面の幅と字の大きさから量る */
export const room = { line: () => 16 };
const oneLine = () => room.line() / (wide ? 1 : dense ? 0.8 : 0.56);
/** 字幕の改行。1行に入る文は分けない。入らない文は、真ん中に近い「、」や「。」の後で2行に分ける */
export function lines(s) {
  const t = phrase(s),
    n = [...s].length;
  if (!wide || n <= oneLine() || t.includes('\n')) return t;
  let best = -1,
    far = 0.24;
  for (const m of t.matchAll(/[、。，！？…](?=\u200b)/g)) {
    const d = Math.abs([...t.slice(0, m.index + 1).replaceAll(Z, '')].length / n - 0.5);
    if (d < far) [far, best] = [d, m.index + 1];
  }
  return best < 0 ? t : t.slice(0, best) + '\n' + t.slice(best + 1);
}
/** 読むのにかかる長さの見積もり。漢字は音が多く、句読点では間があく */
export const weight = s =>
  [...s].reduce(
    (n, c) =>
      n +
      (/[\u4e00-\u9fff]/.test(c)
        ? 1.8
        : /[、，,]/.test(c)
          ? 1.6
          : /[。！？…!?.]/.test(c)
            ? 1.8
            : /[「」“”（）\s]/.test(c)
              ? 0.2
              : /\d/.test(c)
                ? 1.6
                : 1),
    0,
  );
/** 長い台詞を、1回に出す分ずつに分ける。先の話が見えないようにするため、文や読点の終わりで切る。
 *  広い画面では1行に入る分まで長くする。文節の途中で切るのは、2行にも入らない時だけ */
export function split(s) {
  const base = wide ? 21 : dense ? 28 : 46,
    max = Math.max(base, Math.min(oneLine(), base * 1.4)),
    hard = Math.max(max, Math.min(oneLine() * 1.75, base * 1.6)),
    least = wide ? 7 : 16,
    out = [];
  let cur = '';
  const push = () => {
    if (cur.trim()) out.push(cur.trim());
    cur = '';
  };
  // フランス語の「 ?」は、前の語から離さない
  const parts = s
    .replace(/ (?=[?!:;»])/g, '\u00a0')
    // 「...?」はひとかたまり。1.000 のような数の中の点では切らない
    .match(/(?:[^、。！？…，,.;:!?]|(?<=\d)[,.](?=\d))*(?:[、。！？…，,.;:!?]+(?:\s[?!;:]+)*|$)[”"'’»）)」]*\s*/g)
    .filter(Boolean);
  for (const p of parts) {
    if (cur && (cur + p).trim().length > max && cur.length >= least) push();
    cur += p;
    if (cur.trim().length > hard) {
      // 句読点までが長い時は、真ん中に近い文節の切れ目で分ける
      let b = pieces(cur);
      while (b.join('').trim().length > max && b.length > 1) {
        const n = Math.ceil(b.join('').length / max),
          goal = b.join('').length / n;
        let k = 1,
          best = 1e9,
          len = 0;
        for (let i = 1; i < b.length; i++) {
          len += b[i - 1].length;
          const d =
            Math.abs(len - goal) -
            (/^[「“『（"«„]/.test(b[i]) ? max * 0.3 : 0) -
            (parser && /\s$/.test(b[i - 1]) ? max * 0.5 : 0);
          if (d < best) {
            best = d;
            k = i;
          }
        }
        cur = b.slice(0, k).join('');
        push();
        b = b.slice(k);
      }
      cur = b.join('');
    }
    if (/[。！？!?.][”"'’»）)」]*\s*$/.test(cur) && cur.length >= least) push();
  }
  if (out.length && /^[“”"'’»」）)]+$/.test(cur.trim())) out[out.length - 1] += cur.trim();
  else if (cur.trim() && out.length && cur.trim().length < least * 0.6 && !/[。！？!?.…]$/.test(out.at(-1)))
    out[out.length - 1] += (wide ? '' : ' ') + cur.trim();
  else push();
  return out;
}
