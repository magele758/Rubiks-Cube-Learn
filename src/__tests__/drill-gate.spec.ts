import { describe, it, expect } from 'vitest';
import type { CubeState, Move } from '../cube/types';
import type { SolutionStep } from '../solver/types';
import { solved } from '../cube/facelets';
import { applyMoves, invertMoves } from '../cube/moves';
import {
  DRILL_MISS_HINT,
  demoSnapTarget,
  drillMove,
  drillUndo,
  freshGate,
  normalizeOrderArg,
} from '../ui/drill-gate';

function makeStep(
  moves: Move[],
  stateBefore: CubeState,
  targetFacelets: number[],
): SolutionStep {
  return {
    index: 0,
    phase: 'cross',
    phaseTitle: '底层十字',
    caseId: 'cross-edge',
    algorithmName: 'test',
    moves,
    why: '把目标棱块转到底层',
    principle: '只做当前公式的下一次转动',
    targetFacelets,
    stateBefore,
    stateAfter: applyMoves(stateBefore, moves),
  };
}

describe('练习门', () => {
  const solved3 = solved(3);
  const afterR = applyMoves(solved3, ['R']);
  const steps = [
    makeStep(['R'], solved3, [0, 1]),
    makeStep(['U', "F'"], afterR, [4]),
  ];
  const start = { ...freshGate(), stepIndex: 0 };

  it("错转不推进且提示不含后续公式，正转 R 进入下一步", () => {
    const missed = drillMove(start, steps, "R'");
    expect(missed.stepIndex).toBe(0);
    expect(missed.miss).toBe(1);
    expect(missed.hint).toBe(DRILL_MISS_HINT);
    expect(missed.hint).not.toContain('U');
    expect(missed.hint).not.toContain("F'");
    expect(missed.hint).not.toContain("U F'");

    const hit = drillMove(start, steps, 'R');
    expect(hit.stepIndex).toBe(1);
    expect(hit.miss).toBe(0);
    expect(hit.matched).toBe(0);
    expect(hit.hint).toBe('');
  });

  it('多转动步先累计 matched，转完才进入下一步', () => {
    const step = makeStep(['R', 'U'], solved3, [2]);
    const gate = { ...freshGate(), stepIndex: 0 };
    const afterFirst = drillMove(gate, [step], 'R');
    expect(afterFirst.matched).toBe(1);
    expect(afterFirst.stepIndex).toBe(0);
    const afterSecond = drillMove(afterFirst, [step], 'U');
    expect(afterSecond.stepIndex).toBe(1);
  });

  it('demo 已对齐返回 null，面状态不同则回到步初', () => {
    const step = makeStep(['R'], solved3, [0]);
    expect(demoSnapTarget(solved(3), step)).toBeNull();
    expect(demoSnapTarget(applyMoves(solved(3), ['U']), step)).toBe(step.stateBefore);
  });

  it("撤销一次错转恢复 miss，逆操作为 R", () => {
    const missed = drillMove(start, steps, "R'");
    const undone = drillUndo(missed);
    expect(undone).not.toBeNull();
    expect(undone!.gate.stepIndex).toBe(0);
    expect(undone!.gate.miss).toBe(0);
    expect(undone!.inverse).toEqual(invertMoves(["R'"]));
    expect(undone!.inverse).toEqual(['R']);
  });

  it('只有 2 或 3 才是阶数，click 事件回落到 fallback', () => {
    expect(normalizeOrderArg(2, 3)).toBe(2);
    expect(normalizeOrderArg({ type: 'click' }, 3)).toBe(3);
  });
});
