import { compile } from '../../js/phrases.js';
const P = {
  'cafe-1 ボッサ（クロススティックのクラーベ）': { bpm: 124, bars: ['n8 r8 | r8 n8 | r4 | n8 r8', 'r4 | n8 r8 | r8 n8 | r4'] },
  'cafe-2 ジャズのコンピング': { bpm: 132, bars: ['r4 | r12 r12 n12 | r4 | A12 r12 n12', 'r12 r12 g12 | A4 | r12 r12 n12 | r12 g12 A12'] },
  'super-1 店内 BGM（軽いエイトビート）': { bpm: 112, bars: ['r4 | A4 | r4 | A8 g8', 'r4 | A4 | r8 g8 | A4'] },
  'super-2 シティポップのゴースト': { bpm: 108, bars: ['r16 g16 r16 g16 | A8 r16 g16 | r16 g16 r16 g16 | A8 r16 g16', 'r16 g16 r16 g16 | A8 r16 g16 | r8 g16 g16 | A16 A16 n16 n16'] },
  'gyudon-1 lo-fi（後ろノリのバックビート）': { bpm: 84, bars: ['r4 | A4 | r8 r24 g24 g24 | A4', 'r4 | A4 | r4 | A8 r24 g24 n24'] },
  'gyudon-2 ブーンバップ': { bpm: 90, bars: ['r4 | A4 | r16 g16 r8 | A8. g16', 'r8 g8 | A4 | r16 g16 r16 g16 | A4'] },
  'club-1 ハウス（2・4拍のクラップ）': { bpm: 124, bars: ['r4 | A4 | r4 | A4', 'r4 | A4 | r4 | A8 n16 n16'] },
  'club-2 ビルドアップのロール（ドロップ前）': { bpm: 126, bars: ['n4 | n4 | n4 | n4', 'n8 n8 | n8 n8 | n8 n8 | n8 n8', 'n16 n16 n16 n16 | n16 n16 n16 n16 | n16 n16 n16 n16 | n16 n16 n16 n16', 'n32 n32 n32 n32 n32 n32 n32 n32 | n32 n32 n32 n32 n32 n32 n32 n32 | A16 A16 A16 A16 | A4'] },
  'matsuri-1 祭囃子（締太鼓）': { bpm: 100, bars: ['A8 n8 | n8 n8 | A8 n16 n16 | n8 n8', 'A8 n8 | n16 n16 n8 | A8 n8 | A4'] },
  'dnb-1 高架下のドラムンベース': { bpm: 172, bars: ['r4 | A4 | r16 g16 r16 g16 | A4', 'r8 g16 r16 | A4 | r16 g16 g16 r16 | A16 g16 A8'] },
};
for (const [k, v] of Object.entries(P)) {
  try { const p = compile({ id: k, name: k, level: 'x', bpm: v.bpm, bars: v.bars, tags: [] }); console.log('ok', k, 'bars', p.nBars, 'units', p.units.length); }
  catch (e) { console.log('NG', k, e.message); }
}
