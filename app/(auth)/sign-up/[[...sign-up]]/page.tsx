import { ClerkSignUp } from "@/components/clerk-islands";

// Perf phase 3: Clerk's SignUp is a lazy island (appearance lives
// in components/clerk-islands.tsx); the ClerkGate mounts
// ClerkProvider on this route before it renders.
export default function Page() {
  return (
    <div className="flex min-h-[calc(100dvh-60px)] items-center justify-center px-4 py-6 md:min-h-[calc(100dvh-76px)]">
      <ClerkSignUp />
    </div>
  );
}
