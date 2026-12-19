import { ClerkSignUp } from "@/components/clerk-islands";

// Perf phase 3: Clerk's SignUp is a lazy island (appearance lives
// in components/clerk-islands.tsx); the ClerkGate mounts
// ClerkProvider on this route before it renders.
export default function Page() {
  return (
    <div className="flex justify-center items-center p-4 min-h-[90vh]">
      <ClerkSignUp />
    </div>
  );
}
