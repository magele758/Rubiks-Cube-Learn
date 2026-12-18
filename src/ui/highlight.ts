// 教学高亮：从步骤 targetFacelets 算出应点亮的贴纸材质键。
// 不下标越界，不引入第二份魔方状态。
import type { Order } from '../cube/types';
import { faceletCount } from '../cube/facelets';

/**
 * 校验 targetFacelets，返回需要高亮的贴纸下标（即 CubeCanvas stickerMat 的键）。
 * 仅保留 0..faceletCount(order)-1 内的整数，去重并保持原顺序。
 * 空数组表示全部复原、不高亮。
 */
export function resolveHighlightedFacelets(
  targetFacelets: readonly number[],
  order: Order,
): number[] {
  const n = faceletCount(order);
  const seen = new Set<number>();
  const out: number[] = [];
  for (const raw of targetFacelets) {
    if (!Number.isInteger(raw) || raw < 0 || raw >= n || seen.has(raw)) continue;
    seen.add(raw);
    out.push(raw);
  }
  return out;
}

/** 进入某步教学时下发该步 targetFacelets；离开引导（stepIndex 越界或 -1）时下发 []。 */
export function signalStepHighlight(
  cube: { highlight: (facelets: number[]) => void } | null | undefined,
  steps: readonly { targetFacelets: readonly number[] }[],
  stepIndex: number,
): void {
  if (!cube) return;
  if (stepIndex < 0 || stepIndex >= steps.length) {
    cube.highlight([]);
    return;
  }
  cube.highlight(steps[stepIndex].targetFacelets as number[]);
}
