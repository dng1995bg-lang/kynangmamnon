if (typeof globalThis.localStorage === 'undefined') globalThis.localStorage = { getItem: () => null, setItem: () => {} };
if (typeof globalThis.fetch === 'undefined') globalThis.fetch = async () => ({ ok: false, json: async () => ({}) });
const logFn = typeof console !== 'undefined' && console.log ? (...a) => console.log(...a) : (...a) => print(a.join(' '));
const errFn = typeof console !== 'undefined' && console.error ? (...a) => console.error(...a) : (...a) => print(a.join(' '));
const cur = await import('../static/js/curriculum.js');
const q = await import('../static/js/games/quad_runner.js');
const { stripLangTags } = await import('../static/js/coach-lines.js');
const mods = {
  numbers: await import('../static/js/games/numbers.js'),
  split_merge: await import('../static/js/games/split_merge.js'),
  thinking: await import('../static/js/games/thinking.js'),
  measurement: await import('../static/js/games/measurement.js'),
  time_daily: await import('../static/js/games/time_daily.js'),
  patterns: await import('../static/js/games/patterns.js'),
  wp: await import('../static/js/games/world_pack.js'),
};
function build(g, age) {
  switch (g.topicId) {
    case 'numbers': if (g.engine !== 'template') return mods.numbers.buildNumberGameRounds(g.id, age); break;
    case 'split_merge': if (g.engine !== 'template') return mods.split_merge.buildSplitMergeRounds(g.id, age); break;
    case 'thinking': if (g.engine !== 'template') return mods.thinking.buildThinkingRounds(g.id, age); break;
    case 'measurement': if (g.engine !== 'template') return mods.measurement.buildMeasurementRounds(g.id, age); break;
    case 'time_daily': if (g.engine !== 'template') return mods.time_daily.buildTimeRounds(g.id, age); break;
    case 'patterns': if (g.engine !== 'template') return mods.patterns.buildPatternMatrixRounds(g.id, age); break;
  }
  return mods.wp.buildTemplateGameRounds(g, age);
}
const cam = cur.ALL_GAMES.filter((g) => g.input !== 'touch');
let short = {}, problems = 0, rounds = 0, games = 0;
for (const g of cam) {
  games++;
  for (let rep = 0; rep < 12; rep++) {
    let rs;
    try { rs = build(g, 5); } catch (e) { logFn('ERR', g.id, e.message); problems++; break; }
    for (const r of rs) {
      rounds++;
      const { options, correctIndex } = q.buildQuadOptions(r);
      if (correctIndex < 0) { logFn('NO CORRECT', g.id); problems++; }
      if (options.length < 4) short[g.id] = Math.min(short[g.id] ?? 9, options.length);
      const labels = options.map((o) => stripLangTags(o.label || '').toLowerCase()).filter(Boolean);
      if (new Set(labels).size !== labels.length) { logFn('DUP LABEL', g.id, labels.join(' | ')); problems++; }
      const vis = options.map((o) => o.visual);
      if (new Set(vis).size !== vis.length && labels.length < options.length) { logFn('DUP VISUAL', g.id); problems++; }
      const corr = options[correctIndex];
      const cl = stripLangTags(corr.label || '').toLowerCase();
      if (cl && options.some((o, i) => i !== correctIndex && stripLangTags(o.label || '').toLowerCase() === cl)) { logFn('AMBIG', g.id, cl); problems++; }
      if (/\[\[|\]\]/.test(stripLangTags(q.toTapWording(r.quadPrompt || r.prompt)))) { logFn('TAG', g.id); problems++; }
    }
  }
}
logFn('camera games:', games, 'rounds checked:', rounds, 'problems:', problems);
logFn('games with <4 options:', JSON.stringify(short));
// Trò bản chất chỉ có 2 lựa chọn (rẽ trái/phải, ngày/đêm, nốt cao/trầm)
const ALLOWED_BINARY = new Set(['think-robot-maze', 'time-day-night', 'eq-music-pitch']);
const bad = Object.keys(short).filter((id) => !ALLOWED_BINARY.has(id));
if (problems || bad.length) {
  errFn('FAIL', JSON.stringify({ problems, bad }));
  if (typeof process !== 'undefined' && process.exit) process.exit(1);
  throw new Error('Quad mode verification failed: ' + JSON.stringify({ problems, bad }));
}
