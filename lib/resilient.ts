// Deep cart/favorites resilience: one failing server fetch must never
// take a whole storefront page to the error boundary. Logs carry the
// scope + error name/code/digest only — never user data or messages
// that could contain it.
export function safeErrorMeta(error: unknown): {
  name: string;
  code?: string;
  digest?: string;
} {
  const e = error as { name?: unknown; code?: unknown; digest?: unknown } | null;
  return {
    name: typeof e?.name === "string" && e.name ? e.name : "Error",
    ...(typeof e?.code === "string" && e.code ? { code: e.code } : {}),
    ...(typeof e?.digest === "string" && e.digest
      ? { digest: e.digest }
      : {}),
  };
}

export function logSafeError(scope: string, error: unknown) {
  console.error(`[${scope}]`, safeErrorMeta(error));
}

export async function safeServerValue<T>(
  scope: string,
  load: () => Promise<T>,
  fallback: T
): Promise<T> {
  try {
    return await load();
  } catch (error) {
    logSafeError(scope, error);
    return fallback;
  }
}
