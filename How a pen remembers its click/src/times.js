// When things happen: scenes and words from timeline.json, and every click of the pen. Used by the picture and by the click sounds.
import TL from './timeline.json' with { type: 'json' };
export { TL };
export const S = Object.fromEntries(TL.scenes.map((s) => [s.id, s]));
const at = (word, scene, nth = 0) => { const w = TL.words.filter((x) => x.start >= S[scene].start - 0.01 && x.start < S[scene].end && x.word.toLowerCase().replace(/[^a-z']/g, '') === word)[nth]; if (!w) throw new Error(`no word ${word} in ${scene}`); return w.start; };
export const E = { pen: at('pen', 'hook'), tip: at('tip', 'hook'), stay: at('stays', 'hook'), let: at('already', 'hook'), hold: at('holding', 'hook'), build: at('build', 'build'), ink: at('ink', 'ink'), spring: at('spring', 'ink'), always: at('always', 'ink'), push: at('push', 'ink'), back: at('back', 'ink'),
  top: at('top', 'parts'), slant: at('slanted', 'parts'), spin: at('spinner', 'parts'), button: at('button', 'parts'), around: at('around', 'parts'), tube: at('tube', 'parts'), ridges: at('ridges', 'parts'), gaps: at('gaps', 'parts'),
  press: at('press', 'press'), pushes: at('pushes', 'press'), past: at('past', 'press'), teeth: at('teeth', 'press'), slips: at('slips', 'press'), little: at('little', 'press'),
  go: at('go', 'stuck'), up: at('pushes', 'stuck'), now: at('now', 'stuck'), hits: at('hits', 'stuck'), stuck: at('stuck', 'stuck'), why: at("that's", 'stuck'), stays: at('stays', 'stuck'),
  again: at('again', 'again'), turns: at('turns', 'again'), so: at('so', 'again'), finds: at('finds', 'again'), slides: at('slides', 'again'), way: at('way', 'again'), tip2: at('tip', 'again'), in2: at('in', 'again'),
  r1: at('ridge', 'rhythm'), g1: at('gap', 'rhythm'), r2: at('ridge', 'rhythm', 1), g2: at('gap', 'rhythm', 1), each: at('each', 'rhythm'), in: at('in', 'ending'), out: at('out', 'ending'), been: at('been', 'ending'), turning: at('turning', 'ending'), whole: at('whole', 'ending'), time: at('time', 'ending') };
// after the last word: the pen turns solid again and the finger clicks it a few more times
export const OUT = E.time + 1.2; E.tag = OUT + 0.2; E.clicking = OUT + 0.75;

// ---------- the clicks. Each one: press down, first part of the turn, let go, second part of the turn, and every other time all the way up ----------
const quick = (t, d = 0.30) => ({ p0: t - 0.10 * d / 0.3, p1: t + 0.02, a0: t + 0.02, a1: t + 0.06, r0: t + 0.06, r1: t + 0.11, b0: t + 0.11, b1: t + 0.165, u0: t + 0.165, u1: t + 0.27 });
export const CL = [
  { p0: E.tip - 0.42, p1: E.tip - 0.08, a0: E.tip - 0.08, a1: E.tip, r0: E.let - 0.05, r1: E.let + 0.12, b0: E.let + 0.12, b1: E.let + 0.24 },                    // hook: tip comes out ...
  { p0: 6.6, p1: 6.75, a0: 6.75, a1: 6.82, r0: 6.82, r1: 6.9, b0: 6.9, b1: 6.98, u0: 6.98, u1: 7.1, mute: 1 },                                                            // (hidden reset while the pen comes apart)
  { p0: E.pushes - 0.1, p1: E.past + 0.75, a0: E.slips - 0.05, a1: E.little + 0.05, r0: E.go + 0.35, r1: E.up + 0.75, b0: E.now + 0.1, b1: E.stuck + 0.05 },              // slow: ridge
  { p0: E.again - 0.15, p1: E.turns - 0.05, a0: E.turns, a1: E.turns + 0.75, r0: E.so - 0.1, r1: E.so + 0.5, b0: E.finds - 0.45, b1: E.finds + 0.6, u0: E.slides - 0.05, u1: E.tip2 + 0.35 },   // slow: gap
  quick(E.r1), quick(E.g1), quick(E.r2), quick(E.g2),
  quick(E.out - 0.75), quick(E.out + 0.08), quick(E.turning - 0.05), quick(E.turning + 0.42), quick(E.whole + 0.12), quick(E.whole + 0.5)];
for (let i = 0; i < 4; i++) CL.push(quick(E.clicking + 0.05 + i * 0.28, 0.24));                                                                   // last ones, no words
