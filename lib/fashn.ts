// AI model-photo phase: server-only FASHN API client.
//
// Built against the official docs (read 2026-12-12):
// - Product to Model: https://docs.fashn.ai/api-reference/product-to-model
//   POST https://api.fashn.ai/v1/run  { model_name: "product-to-model",
//   inputs: { product_image, prompt, aspect_ratio, resolution,
//   generation_mode, seed, num_images, output_format, return_base64 } }
//   Returns a prediction id. Credit table: fast+2k = 2 credits/image.
// - API Fundamentals: https://docs.fashn.ai/api-overview/api-fundamentals
//   Auth: Authorization: Bearer <key>; poll GET /v1/status/{id} →
//   { id, status: starting|in_queue|processing|completed|failed,
//     output: [cdn urls], error }. Failed predictions consume no
//   credits. Output CDN URLs expire after three days — which is why
//   approved images are copied to our S3 immediately on approval.
//
// The API key comes from FASHN_API_KEY (server env only). It must
// never be imported into client code or sent to the browser.

import type {
  AiAngle,
  AiBackground,
  AiModelPreset,
} from "@/lib/ai-model-shared";

const FASHN_API_BASE = "https://api.fashn.ai/v1";

export function isFashnConfigured(): boolean {
  return Boolean(process.env.FASHN_API_KEY?.trim());
}

const PRESET_PROMPTS: Record<AiModelPreset, string> = {
  "young-man":
    "Young Egyptian man in his mid-20s, relaxed streetwear pose, full upper body",
  "young-woman":
    "Young Egyptian woman in her mid-20s, relaxed streetwear pose, full upper body",
  man: "Egyptian man in his late 30s, confident relaxed pose, full upper body",
  woman:
    "Egyptian woman in her late 30s, confident relaxed pose, full upper body",
};

const BACKGROUND_PROMPTS: Record<AiBackground, string> = {
  studio: "clean light studio background, soft daylight",
  street: "Cairo street background, soft daylight, shallow depth of field",
};

const ANGLE_PROMPTS: Record<AiAngle, string> = {
  front: "facing the camera, front view of the garment",
  "three-quarter":
    "body turned three-quarters to the camera, front three-quarter view of the garment",
  side: "side profile view, body turned 90 degrees to the camera, side view of the garment",
  back: "back view, model facing away from the camera showing the back of the garment",
};

export function buildFashnPrompt(
  preset: AiModelPreset,
  background: AiBackground,
  angle: AiAngle
): string {
  return [
    PRESET_PROMPTS[preset],
    ANGLE_PROMPTS[angle],
    BACKGROUND_PROMPTS[background],
    "photorealistic catalog photo, keep the garment's exact colour, print and logo unchanged",
  ].join(", ");
}

export interface FashnPrediction {
  id: string;
  status: "starting" | "in_queue" | "processing" | "completed" | "failed";
  output?: string[];
  error?: unknown;
}

async function fashnFetch(
  path: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const key = process.env.FASHN_API_KEY?.trim();
  if (!key) throw new Error("FASHN_NOT_CONFIGURED");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(`${FASHN_API_BASE}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
        ...(init.headers ?? {}),
      },
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Start one product-to-model generation for a single angle. The same
 * seed is passed for every angle of a batch so the model identity
 * stays as consistent as the API allows.
 */
export async function startFashnGeneration(params: {
  productImage: string; // public URL or data URI
  preset: AiModelPreset;
  background: AiBackground;
  angle: AiAngle;
  seed: number;
}): Promise<string> {
  const res = await fashnFetch(
    "/run",
    {
      method: "POST",
      body: JSON.stringify({
        model_name: "product-to-model",
        inputs: {
          product_image: params.productImage,
          prompt: buildFashnPrompt(params.preset, params.background, params.angle),
          aspect_ratio: "3:4",
          resolution: "2k",
          generation_mode: "fast",
          seed: params.seed,
          num_images: 1,
          output_format: "jpeg",
          return_base64: false,
        },
      }),
    },
    30_000
  );
  const data = (await res.json().catch(() => null)) as {
    id?: string;
  } | null;
  if (!res.ok || !data?.id) {
    throw new Error(`FASHN_RUN_FAILED_${res.status}`);
  }
  return data.id;
}

export async function getFashnPrediction(
  id: string
): Promise<FashnPrediction> {
  const res = await fashnFetch(
    `/status/${encodeURIComponent(id)}`,
    { method: "GET" },
    20_000
  );
  const data = (await res.json().catch(() => null)) as FashnPrediction | null;
  if (!res.ok || !data?.status) {
    throw new Error(`FASHN_STATUS_FAILED_${res.status}`);
  }
  return data;
}

/** Only FASHN's own delivery domains may be fetched for approval (SSRF guard). */
export function isFashnOutputUrl(raw: string): boolean {
  try {
    const url = new URL(raw);
    return (
      url.protocol === "https:" &&
      (url.hostname === "cdn.fashn.ai" || url.hostname === "media.fashn.ai")
    );
  } catch {
    return false;
  }
}
