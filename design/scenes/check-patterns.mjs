// 場面＝ジャンルの代表パターンが、ゲームの譜面としてコンパイルできるかを確かめる（node design/scenes/check-patterns.mjs）
import { compile } from '../../js/phrases.js';
const P = {
  'super-1 店内 BGM（軽いエイトビート）': { bpm: 112, bars: ['r4 | A4 | r4 | A8 g8', 'r4 | A4 | r8 g8 | A4'] },
  'super-2 シティポップのゴースト': { bpm: 112, bars: ['r4 | A8 r16 g16 | r16 g16 r8 | A8 r16 g16', 'r4 | A8 r16 g16 | r8 g16 g16 | A8 n16 n16'] },
  'club-1 ハウス（2・4拍のクラップ）': { bpm: 124, bars: ['r4 | A4 | r4 | A4', 'r4 | A4 | r4 | A8 n16 n16'] },
  'club-2 ビルドアップ（締め用・4小節）': { bpm: 124, bars: ['n4 | n4 | n4 | n4', 'n8 n8 | n8 n8 | n8 n8 | n8 n8', 'n12 n12 n12 | n12 n12 n12 | n12 n12 n12 | n12 n12 n12', 'n16 n16 n16 n16 | n16 n16 n16 n16 | n32 n32 n32 n32 A8 | A4'] },
  'gyudon-1 lo-fi（ハネた後ろノリ）': { bpm: 84, bars: ['r4 | A4 | r12 r12 g12 | A4', 'r4 | A4 | r12 r12 n12 | A12 r12 g12'] },
  'gyudon-2 lo-fi（ゴーストの溜め）': { bpm: 84, bars: ['r4 | A4 | r12 g12 g12 | A4', 'r12 r12 g12 | A4 | r12 g12 g12 | A4'] },
  'cafe-1 ボッサ・クラーベ（3-2）': { bpm: 124, bars: ['n8 r8 | r8 n8 | r4 | n8 r8', 'r4 | n8 r8 | r8 n8 | r4'] },
  'cafe-2 ボッサのクラーベ＋ゴースト': { bpm: 124, bars: ['A8 g8 | g8 A8 | g8 g8 | A8 g8', 'g8 g8 | A8 g8 | g8 A8 | g8 g8'] },
  'matsuri-1 祭囃子（締太鼓）': { bpm: 100, bars: ['n16 n16 A8 | r8 A8 | n16 n16 A8 | FA4', 'r8 A8 | n16 n16 A8 | r16 n16 n16 n16 | A4'] },
  'dnb-1 高架下のドラムンベース': { bpm: 170, bars: ['r4 | A8. g16 | r8 g8 | A4', 'r8 g8 | A8. g16 | r16 g16 r8 | A4'] },
  'game-1 ゲームセンター（ユーロビート）': { bpm: 152, bars: ['r8 n8 | A8 n8 | r8 n8 | A8 n8', 'r8 n8 | A8 n8 | n16 n16 n16 n16 | A4'] },
  'laundry-1 コインランドリー（レゲエのワンドロップ）': { bpm: 80, bars: ['r4 | r4 | A4 | r4', 'r4 | r12 r12 g12 | A4 | r12 g12 g12'] },
};
let ng = 0;
for (const [k, v] of Object.entries(P)) {
  try { const p = compile({ id: k, name: k, level: 'x', bpm: v.bpm, bars: v.bars, tags: [] }); console.log('ok', k, '|', p.nBars, 'bars', p.units.length, 'notes', 'min gap', Math.round(Math.min(...p.units.slice(1).map((u, i) => u.ms - p.units[i].ms))), 'ms'); }
  catch (e) { ng++; console.log('NG', k, e.message); }
}
process.exit(ng ? 1 : 0);
