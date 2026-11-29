// 場面＝ジャンル（design/scenes/SCENES.md、2026-11-29 承認）。
// その場で流れている音楽（BGM）に合わせてスネアを叩く。場面＝章。章は順番に開き、開いた章は自由に選べる。
// BGM は場面の bgm（js/scenebgm.js の SCENE_BGM の名前）で引く。コード作曲と音声ファイルのループを差し替えられる。
// 1場面＝1つの BGM なので、場面の中のステージは BPM とノリ（イーブン／ハネ）をそろえる。叩く音はスネア1台のまま。

export const SCENES = [
  { id: 'super', bgm: 'super', label: 'スーパー', name: 'スーパーの試打コーナー', genre: '店内 BGM 風のシティポップ', bpm: 112, cap: 0.8,
    entry: '試食コーナーのとなりに、スネアが一台。' },
  { id: 'club', bgm: 'club', label: 'クラブ', name: 'クラブ', genre: 'ハウス（四つ打ち）', bpm: 124, cap: 1,
    entry: '四つ打ちの上で、2拍目と4拍目を鳴らす。' },
  { id: 'gyudon', bgm: 'gyudon', label: '牛丼屋', name: '牛丼屋の路地裏', genre: '換気口から漏れる lo-fi', bpm: 84, cap: 0.7,
    entry: 'ハネた後ろノリで、ゆっくり。' },
  { id: 'cafe', bgm: 'cafe', label: 'カフェ', name: 'カフェの裏', genre: '裏口から漏れるボッサ・ノヴァ', bpm: 124, cap: 0.75, ghostVel: 0.48,
    entry: 'クラーベのシンコペーションに乗る。' },
];

// 各章は入口（6〜10打）→ 応用 → 締め（その場の見せ場）。BPM は場面の BPM
const S = (scene, n, name, tags, line, bars, extra = {}) => {
  const { bgm, bpm, ghostVel } = SCENES.find((x) => x.id === scene);
  return { id: `sc-${scene}-${n}`, level: scene, scene: true, bgm, name, tags, line, bars, bpm, ghostVel, ...extra };
};

export const SCENE_STAGES = [
  // ---- スーパーの試打コーナー（112、イーブン）
  S('super', 1, 'AISLE BEAT', ['BACKBEAT', 'GHOST'], '店内 BGM の2拍目と4拍目に、そっと乗る。', [
    'r4 | A4 | r4 | A8 g8',
    'r4 | A4 | r8 g8 | A4',
  ]),
  S('super', 2, 'CITY POCKET', ['GHOST', '16TH'], '1拍目は抜いて、バックビートの前後だけ小さく。', [
    'r4 | A8 r16 g16 | r16 g16 r8 | A8 r16 g16',
    'r4 | A8 r16 g16 | r8 g16 g16 | A8 n16 n16',
  ]),
  S('super', 3, 'TIME SALE', ['GHOST', 'FILL'], 'タイムセールの放送のあいだも、乱れずに。', [
    'r4 | A4 | r4 | A8 g8',
    'r4 | A8 r16 g16 | r16 g16 r8 | A8 r16 g16',
    'r4 | A4 | r8 g8 | A4',
    'r4 | A4 | n16 g16 n16 g16 | A8 A8',
  ]),
  S('super', 4, 'CHECKOUT', ['GHOST', 'FILL', 'ACCENT'], 'レジ前で、キメて終わる。', [
    'r4 | A8 r16 g16 | r16 g16 r8 | A8 r16 g16',
    'r4 | A8 r16 g16 | r8 g16 g16 | A8 n16 n16',
    'r4 | A4 | r8. g16 | A4',
    'A8 r8 | A8 r8 | n16 n16 n16 n16 | A4',
  ]),
  // ---- クラブ（124、イーブン）
  S('club', 1, 'FOUR ON THE FLOOR', ['BACKBEAT'], '四つ打ちのキックに、2拍目と4拍目のクラップ。', [
    'r4 | A4 | r4 | A4',
    'r4 | A4 | r4 | A8 n16 n16',
  ]),
  S('club', 2, 'PICKUP CLAP', ['16TH'], 'クラップの前に、16分の拾いを足す。', [
    'r8. n16 | A4 | r16 n16 r16 n16 | A4',
    'r8. n16 | A4 | r16 n16 n16 n16 | A4',
  ]),
  S('club', 3, 'OFFBEAT', ['OFFBEAT', 'ACCENT'], 'ハットと一緒に裏を刻み、2・4拍で強く。', [
    'r8 n8 | A8 n8 | r8 n8 | A8 n8',
    'r8 n8 | A8 n8 | n16 n16 n16 n16 | A4',
  ]),
  S('club', 4, 'BUILD UP', ['ROLL', 'TRIPLET', '32ND'], 'ドロップの前のビルドアップ。だんだん細かく、最後に着地。', [
    'n4 | n4 | n4 | n4',
    'n8 n8 | n8 n8 | n8 n8 | n8 n8',
    'n12 n12 n12 | n12 n12 n12 | n12 n12 n12 | n12 n12 n12',
    'n16 n16 n16 n16 | n16 n16 n16 n16 | n32 n32 n32 n32 A8 | A4',
  ]),
  // ---- 牛丼屋の路地裏（84、ハネ＝8分3連）
  S('gyudon', 1, 'LATE NIGHT', ['BACKBEAT', 'SWING'], '後ろノリ。急がない。', [
    'r4 | A4 | r12 r12 g12 | A4',
    'r4 | A4 | r12 r12 n12 | A12 r12 g12',
  ]),
  S('gyudon', 2, 'DUSTY GHOST', ['GHOST', 'SWING'], 'ハネたゴーストで、4拍目へためる。', [
    'r4 | A4 | r12 g12 g12 | A4',
    'r12 r12 g12 | A4 | r12 g12 g12 | A4',
  ]),
  S('gyudon', 3, 'VENT FAN', ['GHOST', 'FLAM', 'SWING'], '換気扇の音に、フラムをひとつ。', [
    'r4 | FA4 | r12 r12 g12 | A4',
    'r12 r12 g12 | A4 | r12 g12 g12 | A4',
    'r4 | A4 | r12 r12 n12 | A12 r12 g12',
    'r12 r12 g12 | A4 | r12 g12 g12 | A12 g12 A12',
  ]),
  S('gyudon', 4, 'LAST ORDER', ['GHOST', 'SWING', 'FILL'], 'ラストオーダー。3連で転がして締める。', [
    'r4 | A4 | r12 g12 g12 | A4',
    'r12 r12 g12 | A4 | r12 r12 n12 | A12 r12 g12',
    'r4 | FA4 | r12 g12 g12 | A4',
    'r4 | A4 | n12 g12 n12 | A12 A12 A12',
  ]),
  // ---- カフェの裏（124、イーブン）
  S('cafe', 1, 'CLAVE', ['CLAVE'], 'クラーベ（3-2）。3つと2つ。', [
    'n8 r8 | r8 n8 | r4 | n8 r8',
    'r4 | n8 r8 | r8 n8 | r4',
  ]),
  S('cafe', 2, 'BOSSA GHOST', ['CLAVE', 'GHOST'], 'クラーベを強く、ほかの8分は小さく。', [
    'A8 g8 | g8 A8 | g8 g8 | A8 g8',
    'g8 g8 | A8 g8 | g8 A8 | g8 g8',
  ]),
  S('cafe', 3, 'BACK DOOR', ['CLAVE', 'GHOST'], 'クラーベを2周。後半はゴーストを増やして、16分でつなぐ。', [
    'A8 g8 | r8 A8 | r8 g8 | A8 g8',
    'r8 g8 | A8 g8 | r8 A8 | g8 g8',
    'A8 g8 | g8 A8 | g8. g16 | A8 g8',
    'g8 g8 | A8 r8 | g8 A8 | g8 g8',
  ]),
  S('cafe', 4, 'LAST CUP', ['CLAVE', 'GHOST', 'FILL'], '閉店前の一杯。クラーベから16分で締める。', [
    'A8 g8 | g8 A8 | g8 g8 | A8 g8',
    'g8 g8 | A8 g8 | g8 A8 | g8 g8',
    'A8 g8 | g8 A8 | g8 g8 | A8 g8',
    'g8 g8 | A8 g8 | n16 g16 n16 g16 | A4',
  ]),
];
