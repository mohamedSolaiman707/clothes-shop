// Prisma Json boundary (creative type-fix phase).
//
// Prisma `Json` fields accept only `Prisma.InputJsonValue` on write.
// A typed interface like SizeGuide ({ columns: string[]; rows:
// string[][] }) is NOT assignable to it: InputJsonObject requires a
// string index signature, which interfaces do not carry. The real
// generated client rejects the write at build time
// (app/api/categories/edit/[id]/route.ts, sizeGuide) — our stub tsc
// cannot see this class of error, Mo's build is the real check.
//
// toInputJson is the one explicit crossing point: it round-trips the
// already-cleaned value through JSON, which both proves at runtime
// that the value is plain JSON data (no Dates, functions, undefined
// leaves) and produces the InputJsonValue shape Prisma wants.
// Callers must clean/validate BEFORE this (e.g. cleanSizeGuide) —
// this helper converts, it does not validate.
//
// null/undefined semantics are preserved exactly, because Prisma
// treats them differently on update: undefined = leave the stored
// value untouched, null = clear the field. Server-only: never import
// from a client component (lib/creative-display.ts stays Prisma-free
// for that reason).
//
// The InputJsonValue type below mirrors Prisma's own definition
// structurally instead of importing it: the stub client in the build
// VM has no Prisma namespace members, and a structural mirror is
// assignable to the real Prisma.InputJsonValue at Mo's build (same
// index-signature object / array / primitive union).

export type InputJsonValue =
  | string
  | number
  | boolean
  | InputJsonObject
  | InputJsonArray
  | { toJSON(): unknown };

export interface InputJsonObject {
  [Key: string]: InputJsonValue;
}

export interface InputJsonArray extends Array<InputJsonValue> {}

export function toInputJson(value: null): null;
export function toInputJson(value: undefined): undefined;
export function toInputJson<T>(value: T): InputJsonValue;
export function toInputJson(
  value: unknown
): InputJsonValue | null | undefined {
  if (value === null || value === undefined) return value;
  return JSON.parse(JSON.stringify(value)) as InputJsonValue;
}
