import type { CubeState, Move, Order } from '../cube/types';
import type { SolutionStep } from '../solver/types';
import { applyMoves, invertMoves } from '../cube/moves';
import { solved } from '../cube/facelets';

export type GuideMode = 'drill' | 'demo';

/** 错误提示固定这句话。禁止拼接、引用或包含任何公式 move 串。 */
export const DRILL_MISS_HINT = '这一下和当前公式的下一次转动不同';

export interface DrillTurnDecision {
  accepted: boolean;
  /** 本步已匹配的前缀长度（含本次，若本次正确） */
  matched: number;
  stepComplete: boolean;
  miss: number;
  hint: string;
  appliedMove: Move;
}

export interface DecideDrillTurnInput {
  step: SolutionStep;
  matched: number;
  miss: number;
  move: Move;
}

export function faceletsEqual(a: readonly string[], b: readonly string[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}

/**
 * 从步初状态 step.stateBefore 用 applyMoves 校验用户这一下是否等于当前步的下一次转动。
 * 不匹配：matched 不变、stepComplete false、miss+1、hint 只能是 DRILL_MISS_HINT。
 * 匹配：matched+1；若已覆盖 step.moves 全部，或结果面状态等于 step.stateAfter，则 stepComplete。
 */
export function decideDrillTurn(input: DecideDrillTurnInput): DrillTurnDecision {
  const { step, matched, miss, move } = input;
  const expected = step.moves[matched];
  const prefix = step.moves.slice(0, matched);
  const withMove = applyMoves(step.stateBefore, [...prefix, move]);
  const expectedState =
    expected === undefined ? step.stateAfter : applyMoves(step.stateBefore, [...prefix, expected]);
  const tokenOk = expected !== undefined && move === expected;
  const same = faceletsEqual(withMove.facelets, expectedState.facelets);
  if (!tokenOk || !same) {
    return {
      accepted: false,
      matched,
      stepComplete: false,
      miss: miss + 1,
      hint: DRILL_MISS_HINT,
      appliedMove: move,
    };
  }
  const nextMatched = matched + 1;
  const stepComplete =
    nextMatched >= step.moves.length ||
    faceletsEqual(withMove.facelets, step.stateAfter.facelets);
  return {
    accepted: true,
    matched: nextMatched,
    stepComplete,
    miss,
    hint: '',
    appliedMove: move,
  };
}

export interface UndoFrame {
  stepIndex: number;
  matched: number;
  miss: number;
  hint: string;
  move: Move;
}

export interface PracticeGate {
  stepIndex: number;
  matched: number;
  miss: number;
  hint: string;
  undo: UndoFrame[];
}

export function freshGate(): PracticeGate {
  return { stepIndex: -1, matched: 0, miss: 0, hint: '', undo: [] };
}

function snapshot(gate: PracticeGate, move: Move): UndoFrame {
  return {
    stepIndex: gate.stepIndex,
    matched: gate.matched,
    miss: gate.miss,
    hint: gate.hint,
    move,
  };
}

/**
 * 在 gate 上应用一次用户转动。
 * - 若 stepIndex 落在 steps 内：调用 decideDrillTurn。
 *   错误：stepIndex 不变，miss/hint 按决策更新，把转动前快照推进 undo。
 *   正确且 stepComplete：stepIndex+1，matched 归零，hint 清空，miss 不变，undo 记转动前快照。
 *   正确但未完成：matched 更新，stepIndex 不变，hint 清空。
 * - 若当前不在某一步上：不记 miss，只把快照推进 undo（仍允许撤销）。
 * hint 在错误时必须 === DRILL_MISS_HINT，不得包含 steps 里任何 move 文本。
 */
export function drillMove(
  gate: PracticeGate,
  steps: readonly SolutionStep[],
  move: Move,
): PracticeGate {
  const undo = gate.undo.concat(snapshot(gate, move));
  const step = gate.stepIndex >= 0 ? steps[gate.stepIndex] : undefined;
  if (!step) {
    return { ...gate, undo };
  }
  const decision = decideDrillTurn({
    step,
    matched: gate.matched,
    miss: gate.miss,
    move,
  });
  if (!decision.accepted) {
    return {
      stepIndex: gate.stepIndex,
      matched: decision.matched,
      miss: decision.miss,
      hint: decision.hint,
      undo,
    };
  }
  if (decision.stepComplete) {
    return {
      stepIndex: gate.stepIndex + 1,
      matched: 0,
      miss: decision.miss,
      hint: '',
      undo,
    };
  }
  return {
    stepIndex: gate.stepIndex,
    matched: decision.matched,
    miss: decision.miss,
    hint: '',
    undo,
  };
}

/** 弹出最近一次转动，门状态回到那一帧。inverse = invertMoves([frame.move])。空栈返回 null。 */
export function drillUndo(gate: PracticeGate): { gate: PracticeGate; inverse: Move[] } | null {
  const frame = gate.undo[gate.undo.length - 1];
  if (!frame) return null;
  return {
    gate: {
      stepIndex: frame.stepIndex,
      matched: frame.matched,
      miss: frame.miss,
      hint: frame.hint,
      undo: gate.undo.slice(0, -1),
    },
    inverse: invertMoves([frame.move]),
  };
}

/**
 * demo：若 current.facelets 与 step.stateBefore.facelets 不一致（或 order / 长度不同），
 * 返回 step.stateBefore，调用方先 setStateInstant 再播放。已对齐则返回 null。
 */
export function demoSnapTarget(current: CubeState, step: SolutionStep): CubeState | null {
  const before = step.stateBefore;
  if (current.order !== before.order) return before;
  if (current.facelets.length !== before.facelets.length) return before;
  if (!faceletsEqual(current.facelets, before.facelets)) return before;
  return null;
}

/**
 * 换阶后的逻辑状态。永远 solved(nextOrder)，不保留旧阶 54/24 长度。
 * 写入 stateRef.current 并返回该状态。
 */
export function applyOrderChange(
  stateRef: { current: CubeState },
  nextOrder: Order,
): CubeState {
  const next = solved(nextOrder);
  stateRef.current = next;
  return next;
}

/** 按钮 click 事件不能当成阶数。只有 2 或 3 才采用，否则 fallback。 */
export function normalizeOrderArg(value: unknown, fallback: Order): Order {
  return value === 2 || value === 3 ? value : fallback;
}
