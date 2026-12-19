import { ClerkSignIn } from "@/components/clerk-islands";

// Perf phase 3: Clerk's SignIn is a lazy island (appearance lives
// in components/clerk-islands.tsx); the ClerkGate mounts
// ClerkProvider on this route before it renders.
export default function Page() {
  return (
    <div className="flex justify-center p-4 min-h-[90vh] items-center">
      <ClerkSignIn />
    </div>
  );
}
