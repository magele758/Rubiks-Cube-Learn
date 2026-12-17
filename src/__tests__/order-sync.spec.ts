import { describe, it, expect } from 'vitest';
import { solved, faceletCount } from '../cube/facelets';
import { applyOrderChange } from '../ui/drill-gate';

describe('换阶后状态立刻同步', () => {
  it('3→2 后、下次打乱前 order 为 2 且 facelets 长度为 24', () => {
    const stateRef = { current: solved(3) };
    expect(stateRef.current.order).toBe(3);
    expect(stateRef.current.facelets.length).toBe(54);
    const next = applyOrderChange(stateRef, 2);
    expect(next.order).toBe(2);
    expect(next.facelets.length).toBe(24);
    expect(stateRef.current.order).toBe(2);
    expect(stateRef.current.facelets.length).toBe(24);
    expect(stateRef.current.facelets.length).toBe(faceletCount(2));
  });

  it('2→3 后 facelets 长度为 54', () => {
    const stateRef = { current: solved(2) };
    applyOrderChange(stateRef, 3);
    expect(stateRef.current.order).toBe(3);
    expect(stateRef.current.facelets.length).toBe(54);
    expect(stateRef.current.facelets.length).toBe(faceletCount(3));
  });
});
