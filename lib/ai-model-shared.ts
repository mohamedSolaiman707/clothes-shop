// AI model-photo + spin phase: pure logic shared by the admin panel,
// the server routes and the storefront spin viewer. No secrets and no
// prompt templates here (prompts live server-side in lib/fashn.ts), so
// this file is safe to import from client components.

export const AI_ANGLES = [
  { id: "front", label: "أمامي", spinOrder: 0 },
  { id: "three-quarter", label: "ثلاثة أرباع", spinOrder: 1 },
  { id: "side", label: "جانبي", spinOrder: 2 },
  { id: "back", label: "خلفي", spinOrder: 3 },
] as const;

export type AiAngle = (typeof AI_ANGLES)[number]["id"];

export const AI_ANGLE_IDS = AI_ANGLES.map((a) => a.id) as AiAngle[];

export function isAiAngle(value: unknown): value is AiAngle {
  return typeof value === "string" && (AI_ANGLE_IDS as string[]).includes(value);
}

export function aiAngleLabel(angle: string | null | undefined): string {
  return AI_ANGLES.find((a) => a.id === angle)?.label ?? "";
}

export function aiAngleSpinOrder(angle: string | null | undefined): number {
  return AI_ANGLES.find((a) => a.id === angle)?.spinOrder ?? 99;
}

export const AI_MODEL_PRESETS = [
  { id: "young-man", label: "شاب مصري" },
  { id: "young-woman", label: "فتاة مصرية" },
  { id: "man", label: "رجل" },
  { id: "woman", label: "امرأة" },
] as const;

export type AiModelPreset = (typeof AI_MODEL_PRESETS)[number]["id"];

export function isAiModelPreset(value: unknown): value is AiModelPreset {
  return (
    typeof value === "string" &&
    AI_MODEL_PRESETS.some((p) => p.id === value)
  );
}

export const AI_BACKGROUNDS = [
  { id: "studio", label: "استوديو فاتح" },
  { id: "street", label: "شارع" },
] as const;

export type AiBackground = (typeof AI_BACKGROUNDS)[number]["id"];

export function isAiBackground(value: unknown): value is AiBackground {
  return (
    typeof value === "string" && AI_BACKGROUNDS.some((b) => b.id === value)
  );
}

// FASHN credit cost for the configuration we send (docs.fashn.ai
// product-to-model credit table): generation_mode "fast" at resolution
// "2k" = 2 credits per output image. One request per angle, one image
// per request, no face_reference surcharge.
export const AI_CREDITS_PER_IMAGE = 2;
// FASHN API list price per credit (USD) — estimate only, for the panel.
export const AI_CREDIT_PRICE_USD = 0.075;

export function estimateAiCredits(angleCount: number): number {
  return Math.max(0, angleCount) * AI_CREDITS_PER_IMAGE;
}

export function estimateAiCostUsd(angleCount: number): number {
  return estimateAiCredits(angleCount) * AI_CREDIT_PRICE_USD;
}

export interface SpinFrame {
  url: string;
  angle: string;
  label: string;
  spinOrder: number;
}

/**
 * Order approved AI frames for the spin viewer and expand them into a
 * continuous rotation sequence. With frames front → three-quarter →
 * side → back, dragging past "back" continues back through side and
 * three-quarter (the mirror side of the rotation), so the sequence
 * wraps smoothly instead of jumping from back straight to front:
 * [front, tq, side, back, side, tq] then wraps to front. With fewer
 * frames the same ping-pong expansion applies to whatever angles
 * exist; duplicate angles keep the first frame.
 */
export function buildSpinSequence(frames: SpinFrame[]): SpinFrame[] {
  const byAngle = new Map<string, SpinFrame>();
  for (const frame of frames) {
    if (!byAngle.has(frame.angle)) byAngle.set(frame.angle, frame);
  }
  const ordered = Array.from(byAngle.values()).sort(
    (a, b) => a.spinOrder - b.spinOrder
  );
  if (ordered.length <= 2) return ordered;
  const mirror = ordered.slice(1, -1).reverse();
  return [...ordered, ...mirror];
}

/**
 * Frame index after dragging `deltaX` pixels from `startIndex`.
 * Dragging left (negative delta, the natural RTL "turn" gesture and
 * the same direction as the gallery swipe) advances the rotation;
 * dragging right goes back. One frame per `pxPerFrame` pixels, wraps
 * around the sequence. Pure so it can be unit-checked.
 */
export function spinIndexFromDrag(
  startIndex: number,
  deltaX: number,
  frameCount: number,
  pxPerFrame = 28
): number {
  if (frameCount <= 0) return 0;
  const steps = Math.round(-deltaX / pxPerFrame);
  return (((startIndex + steps) % frameCount) + frameCount) % frameCount;
}
