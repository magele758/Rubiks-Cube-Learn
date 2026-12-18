// useSolver 管理魔方逻辑状态、打乱、求解、分步引导。
// 练习门默认 drill，演示模式 demo。单一状态源是 stateRef（CubeState.facelets）。
import { useRef, useState, type RefObject } from 'react';
import type { CubeState, Move, Order } from '../cube/types';
import { solved } from '../cube/facelets';
import { scramble as doScramble } from '../cube/scramble';
import { applyMoves, invertMoves } from '../cube/moves';
import { solve, type Solution } from '../solver';
import type { CubeHandle } from './CubeCanvas';
import { signalStepHighlight } from './highlight';
import {
  applyOrderChange,
  demoSnapTarget,
  drillMove,
  drillUndo,
  freshGate,
  normalizeOrderArg,
  type GuideMode,
  type PracticeGate,
} from './drill-gate';

export type Mode = 'idle' | 'scrambled' | 'guiding';
export type { GuideMode } from './drill-gate';

export function useSolver(order: Order, cubeRef: RefObject<CubeHandle | null>) {
  const [mode, setMode] = useState<Mode>('idle');
  const [guideMode, setGuideModeState] = useState<GuideMode>('drill');
  const [solution, setSolution] = useState<Solution | null>(null);
  const [stepIndex, setStepIndex] = useState(-1);
  const [busy, setBusy] = useState(false);
  const [miss, setMiss] = useState(0);
  const [hint, setHint] = useState('');
  const [matched, setMatched] = useState(0);

  const orderRef = useRef(order);
  orderRef.current = order;
  const stateRef = useRef<CubeState>(solved(order));
  const busyRef = useRef(false);
  const modeRef = useRef<Mode>(mode);
  modeRef.current = mode;
  const guideModeRef = useRef<GuideMode>(guideMode);
  guideModeRef.current = guideMode;
  const solutionRef = useRef<Solution | null>(solution);
  solutionRef.current = solution;
  const stepIndexRef = useRef(stepIndex);
  stepIndexRef.current = stepIndex;
  const drillRef = useRef<PracticeGate>(freshGate());
  const freeUndoRef = useRef<Move[]>([]);

  const beginBusy = () => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setBusy(true);
    return true;
  };
  const endBusy = () => {
    busyRef.current = false;
    setBusy(false);
  };

  const syncGate = (gate: PracticeGate) => {
    drillRef.current = gate;
    stepIndexRef.current = gate.stepIndex;
    setStepIndex(gate.stepIndex);
    setMatched(gate.matched);
    setMiss(gate.miss);
    setHint(gate.hint);
  };

  const resetLesson = () => {
    freeUndoRef.current = [];
    solutionRef.current = null;
    setSolution(null);
    syncGate(freshGate());
    signalStepHighlight(cubeRef.current, [], -1);
  };

  // nextOrder 只接受 2 或 3。按钮点击不会把事件对象当成阶数。
  // 换阶时立刻把 stateRef 写成 solved(nextOrder)，不等待下一次渲染。
  const reset = (nextOrder?: Order) => {
    const o = normalizeOrderArg(nextOrder, orderRef.current);
    const s = applyOrderChange(stateRef, o);
    resetLesson();
    modeRef.current = 'idle';
    setMode('idle');
    if (o === orderRef.current) {
      cubeRef.current?.setStateInstant(s);
    }
  };

  const scramble = async () => {
    if (!beginBusy()) return;
    try {
      const base = solved(orderRef.current);
      stateRef.current = base;
      cubeRef.current?.setStateInstant(base);
      signalStepHighlight(cubeRef.current, [], -1);
      const { moves } = doScramble(orderRef.current);
      await cubeRef.current?.animateMoves(moves, 110);
      stateRef.current = applyMoves(base, moves);
      resetLesson();
      modeRef.current = 'scrambled';
      setMode('scrambled');
    } finally {
      endBusy();
    }
  };

  const startGuide = () => {
    if (busyRef.current) return;
    const sol = solve(stateRef.current);
    solutionRef.current = sol;
    setSolution(sol);
    modeRef.current = 'guiding';
    setMode('guiding');
    freeUndoRef.current = [];
    syncGate(freshGate());
    signalStepHighlight(cubeRef.current, sol.steps, -1);
  };

  const playStep = async (i: number) => {
    const sol = solutionRef.current;
    if (!sol || busyRef.current) return;
    if (i < 0 || i >= sol.steps.length) return;
    if (!beginBusy()) return;
    try {
      const step = sol.steps[i];
      const snap = demoSnapTarget(stateRef.current, step);
      if (snap) {
        stateRef.current = snap;
        cubeRef.current?.setStateInstant(snap);
      }
      signalStepHighlight(cubeRef.current, sol.steps, i);
      await cubeRef.current?.animateMoves(step.moves, 320);
      stateRef.current = step.stateAfter;
      stepIndexRef.current = i;
      setStepIndex(i);
      drillRef.current = { ...drillRef.current, stepIndex: i, matched: 0, hint: '' };
      setMatched(0);
      setHint('');
    } finally {
      endBusy();
    }
  };

  const nextStep = () => {
    const sol = solutionRef.current;
    if (!sol || busyRef.current) return;
    if (guideModeRef.current === 'drill') {
      if (stepIndexRef.current >= 0 || sol.steps.length === 0) return;
      const gate: PracticeGate = { ...freshGate(), stepIndex: 0, miss: drillRef.current.miss };
      syncGate(gate);
      signalStepHighlight(cubeRef.current, sol.steps, 0);
      return;
    }
    void playStep(stepIndexRef.current + 1);
  };

  const prevStep = () => {
    const sol = solutionRef.current;
    if (!sol || busyRef.current || stepIndexRef.current < 0) return;
    if (!beginBusy()) return;
    try {
      const target = stepIndexRef.current - 1;
      const drill = guideModeRef.current === 'drill';
      const visual = target < 0
        ? sol.initial
        : drill
          ? sol.steps[target].stateBefore
          : sol.steps[target].stateAfter;
      stateRef.current = visual;
      cubeRef.current?.setStateInstant(visual);
      syncGate({ ...freshGate(), stepIndex: target, miss: drillRef.current.miss });
      signalStepHighlight(cubeRef.current, sol.steps, target);
    } finally {
      endBusy();
    }
  };

  const playAll = async () => {
    if (guideModeRef.current === 'drill') return;
    const sol = solutionRef.current;
    if (!sol || busyRef.current) return;
    if (!beginBusy()) return;
    try {
      for (let i = stepIndexRef.current + 1; i < sol.steps.length; i++) {
        const step = sol.steps[i];
        const snap = demoSnapTarget(stateRef.current, step);
        if (snap) {
          stateRef.current = snap;
          cubeRef.current?.setStateInstant(snap);
        }
        signalStepHighlight(cubeRef.current, sol.steps, i);
        await cubeRef.current?.animateMoves(step.moves, 260);
        stateRef.current = step.stateAfter;
        stepIndexRef.current = i;
        setStepIndex(i);
      }
    } finally {
      endBusy();
    }
  };

  const applyManual = async (moves: Move[]) => {
    if (!beginBusy()) return;
    try {
      for (const move of moves) {
        const sol = solutionRef.current;
        const drilling = modeRef.current === 'guiding' && guideModeRef.current === 'drill' && sol;
        if (drilling && sol) {
          const prevIndex = drillRef.current.stepIndex;
          const next = drillMove(drillRef.current, sol.steps, move);
          syncGate(next);
          await cubeRef.current?.animateMoves([move], 200);
          stateRef.current = applyMoves(stateRef.current, [move]);
          if (next.stepIndex !== prevIndex) {
            signalStepHighlight(cubeRef.current, sol.steps, next.stepIndex);
          }
        } else {
          freeUndoRef.current.push(move);
          await cubeRef.current?.animateMoves([move], 200);
          stateRef.current = applyMoves(stateRef.current, [move]);
        }
      }
    } finally {
      endBusy();
    }
  };

  const undo = async () => {
    if (!beginBusy()) return;
    try {
      const drilling = modeRef.current === 'guiding' && guideModeRef.current === 'drill';
      if (drilling && drillRef.current.undo.length > 0) {
        const undone = drillUndo(drillRef.current);
        if (!undone) return;
        syncGate(undone.gate);
        const sol = solutionRef.current;
        if (sol) signalStepHighlight(cubeRef.current, sol.steps, undone.gate.stepIndex);
        await cubeRef.current?.animateMoves(undone.inverse, 200);
        stateRef.current = applyMoves(stateRef.current, undone.inverse);
        return;
      }
      const last = freeUndoRef.current.pop();
      if (!last) return;
      const inv = invertMoves([last]);
      await cubeRef.current?.animateMoves(inv, 200);
      stateRef.current = applyMoves(stateRef.current, inv);
    } finally {
      endBusy();
    }
  };

  // 只由「按当前盘重解」调用。拧错时不走这里。
  const reSolve = () => {
    if (busyRef.current) return;
    const sol = solve(stateRef.current);
    solutionRef.current = sol;
    setSolution(sol);
    modeRef.current = 'guiding';
    setMode('guiding');
    freeUndoRef.current = [];
    syncGate(freshGate());
    signalStepHighlight(cubeRef.current, sol.steps, -1);
  };

  const setGuideMode = (m: GuideMode) => {
    guideModeRef.current = m;
    setGuideModeState(m);
  };

  return {
    mode,
    guideMode,
    setGuideMode,
    solution,
    stepIndex,
    busy,
    miss,
    hint,
    matched,
    reset,
    scramble,
    startGuide,
    nextStep,
    prevStep,
    playAll,
    applyManual,
    undo,
    reSolve,
    state: stateRef,
  };
}
