// ストーリーモード「スネア、ひとつ。」（design/story/STORY.md）
// 文面・会場・保存・客席の熱量。画面の組み立ては game.js、見た目は fx.js / scene.js。

export const INTRO = ['「閉店後の試奏は、直した楽器だけ」', '今日、リツが直したのはスネア一台。'];

// 難易度＝場の格。cap は客席の熱量の上限（場が育つほど沸ける）
export const VENUES = {
  beginner: { name: '修理工房', entry: '閉店。試奏の時間。', mid: '窓の外、ひとり聴いてる。', close: '「今夜、うちの地下で叩かない？」', cap: 0.4 },
  intermediate: { name: '地下の小箱', entry: '五人。全員と目が合う。', mid: 'あ、店長まで揺れてる。', close: '「次の対バン、頭の枠が空いてるよ」', cap: 0.65 },
  advanced: { name: '対バン', entry: '知ってるシャツが、一枚もない。', mid: '腕組みがひとつほどけた。', close: '「本番のフロアでも、それ、やってよ」', cap: 0.85 },
  extreme: { name: '大ホール', entry: 'いちばん奥は、顔も見えない。', mid: '二階の手まで、拍が合った。', close: '「明日の試奏、何時から？」', cap: 1 },
};
export const VENUE_ORDER = ['beginner', 'intermediate', 'advanced', 'extreme'];

// 曲（アンコール）は大ホールで
export function venueOf(ph) { return ph.song ? 'extreme' : ph.level; }

// 譜面に添える一言（ステージ名で引く）
export const LINES = {
  'FIRST HIT': 'ドン。……ちゃんと鳴る。',
  'ROCK FILL': 'タカタカ、ドン。ねじ箱が跳ねた。',
  'MARCH STEP': 'タン、タカ。窓の向こうで首が振れる。',
  'COUNT OFF': 'いち、に。今度は二小節ぶん。',
  'BACKBEAT CALL': '隙間を空けたら、窓をトン、トン。',
  'SIXTEEN RUN': 'タカタカ、ドン。店の戸が鳴った。',
  OFFBEAT: '足が床を離れたとこで、一発。',
  'GHOST FUNK': '小さく刻むと、五人が耳を寄せる。',
  'DISPLACED THREES': '三つずつずれて、頭でまた会う。',
  'SECOND LINE': 'カウンターの端から肩が跳ねる。',
  'STOP AND GO': 'ピタッ。氷の音まで聞こえた。',
  'PUSH BEAT': '拍を先取り。五人が前のめり。',
  'TRIPLET ROLL': '三つ転がす。知らない肩が拍を取る。',
  'FLAM FILL': '二本で、ぶ厚い一発。',
  'LESSON 25': 'さらったドラッグ、客前で鳴った。',
  'SWISS ARMY': '頭を重ねて三つ。向こうの列も揺れる。',
  'STREET CADENCE': '四小節、物販の列まで行進中。',
  'LINEAR BREAK': '裏へ切り込み、二列の息を止める。',
  'MACHINE GUN': '細かい連打が、二階へ駆け上がる。',
  'GHOST RIOT': 'この広さで、小さい音を待ってる。',
  'DRUM CORPS': '隊列ひとつぶん、両手で鳴らせ。',
  'TRIPLET STORM': '三連の頭が、隣の拍へ飛ぶ。',
  'BLAST CHAMBER': '四小節、丸眼鏡がずり落ちる。',
  'THE GAUNTLET': '八小節。奥の手まで、連れていく。',
};
export const FINAL_FAIL = 'もう一回、聴かせて。';
export const ENCORE = '今度は、歌の後ろで。';
export const SONG_VENUE = { name: '大ホール', entry: 'アンコール' };

// 結果に添える物語。n は難易度の中の番号（1〜6）、firstClear は今回が初クリアか。
// 戻り値 { line, slip, next }：line は台詞、slip は試奏済の札を出すか、next は NEXT のそばの一言
export function resultStory({ ph, n, passed, firstClear, nextPh }) {
  const out = { line: '', slip: false, next: '' };
  if (ph.song) return out;
  const v = VENUES[ph.level];
  if (ph.final) {
    // 試奏済の札と締めは初クリアのときだけ。アンコールへの案内は合格のたびに
    if (passed) { out.next = ENCORE; if (firstClear) { out.line = v.close; out.slip = true; } } else out.line = FINAL_FAIL;
    return out;
  }
  if (!passed) return out;
  if (firstClear) out.line = n === 3 ? v.mid : n === 6 ? v.close : LINES[ph.name] || '';
  if (nextPh && !nextPh.song && nextPh.level !== ph.level) {
    const nv = VENUES[nextPh.level];
    out.next = `${nv.name}　${nv.entry}`;
  }
  return out;
}

// ---- 保存（既読の導入・再開するステージ）。保存できない環境ではその回だけメモリで持つ
const KEY = 'snare-mimic-story-v1';
let mem = { introSeen: false, resume: null };
try { mem = { ...mem, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch (e) { /* 使えない環境 */ }
function persist() { try { localStorage.setItem(KEY, JSON.stringify(mem)); } catch (e) { /* 使えない環境 */ } }
export const storyState = {
  get introSeen() { return !!mem.introSeen; },
  markIntro() { mem.introSeen = true; persist(); },
  get resume() { return mem.resume; },
  setResume(id) { mem.resume = id; persist(); },
};

// ---- 客席の熱量（0〜cap）。合うと育ち、ずれ・余分・叩き逃しで少し冷める。
// 増減は会場の上限に比例。1音あたりの伸び step は音の数 units で割り、全部合わせたころに上限の手前まで育つ。
// 冷め方も step に比例させる（長いフレーズで1回のミスが何回分もの EXACT を打ち消さない）。
// ただし短いフレーズで冷めすぎないよう、冷める側の step は 0.05 で頭打ち
export const HEAT = { start: 0.1, fill: 0.9, off: -0.5, extra: -1, miss: -1.5, coolStep: 0.05 };
export function nextHeat(heat, event, cap = 1, units = 18) {
  if (event === 'reset') return HEAT.start * cap;
  if (event === 'clear' || event === 'final-clear') return cap;
  if (event === 'fail' || event === 'final-fail') return heat * 0.5;
  const step = HEAT.fill / Math.max(1, units);
  let d;
  if (event === 'exact') d = step;
  else if (HEAT[event] != null && event !== 'start' && event !== 'fill') d = HEAT[event] * Math.min(step, HEAT.coolStep);
  else return heat;
  return Math.max(0, Math.min(cap, heat + d * cap));
}
