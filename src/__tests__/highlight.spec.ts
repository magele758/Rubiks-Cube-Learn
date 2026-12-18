import { describe, it, expect } from 'vitest';
import { scramble } from '../cube/scramble';
import { solve } from '../solver';
import { faceletCount } from '../cube/facelets';
import { resolveHighlightedFacelets, signalStepHighlight } from '../ui/highlight';

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('resolveHighlightedFacelets', () => {
  it('丢掉越界、非整数和重复，空数组保持空', () => {
    expect(resolveHighlightedFacelets([], 3)).toEqual([]);
    expect(
      resolveHighlightedFacelets([3, 3, 1.5, -1, 54, NaN, 1, Infinity, 0, 1], 3),
    ).toEqual([3, 1, 0]);
    expect(resolveHighlightedFacelets([0, 23, 24, 24], 2)).toEqual([0, 23]);
    const stickers = Array.from({ length: 54 }, (_, i) => i);
    expect(resolveHighlightedFacelets(stickers, 3)).toEqual(stickers);
    expect(faceletCount(3)).toBe(54);
  });
});

describe('教学步骤高亮', () => {
  it('白十字贴纸在范围内，切步时下发该步 targetFacelets，离开时清空', () => {
    let sol: ReturnType<typeof solve> | undefined;
    for (let seed = 1; seed <= 12; seed++) {
      const { state, moves } = scramble(3, { rng: mulberry32(seed) });
      const candidate = solve(state, moves);
      if (candidate.steps.some((step) => step.phase === 'cross')) {
        sol = candidate;
        break;
      }
    }
    expect(sol, 'seeds 1..12 应出现白十字步骤').toBeDefined();
    const steps = sol!.steps;
    const first = steps.find((step) => step.phase === 'cross')!;
    const n = faceletCount(3);
    expect(first.targetFacelets.length).toBeGreaterThan(0);
    for (const index of first.targetFacelets) {
      expect(Number.isInteger(index)).toBe(true);
      expect(index).toBeGreaterThanOrEqual(0);
      expect(index).toBeLessThan(n);
    }
    expect(resolveHighlightedFacelets(first.targetFacelets, 3)).toEqual(first.targetFacelets);

    const calls: number[][] = [];
    const fake = {
      highlight(facelets: number[]) {
        calls.push(facelets);
      },
    };
    signalStepHighlight(fake, steps, first.index);
    expect(calls[0]).toEqual(first.targetFacelets);

    const next = steps[first.index + 1];
    if (next) {
      signalStepHighlight(fake, steps, next.index);
      expect(calls[1]).toEqual(next.targetFacelets);
    }
    signalStepHighlight(fake, steps, -1);
    expect(calls[calls.length - 1]).toEqual([]);
  }, 20000);
});
