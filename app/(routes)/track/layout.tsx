import { noIndexMetadata } from "@/lib/seo";

// SEO phase: order tracking (form + secret link) is private —
// never indexed, matching the /track disallow in robots.ts.
export const metadata = noIndexMetadata("تتبع طلبك");

const layout = ({ children }: { children: React.ReactNode }) => children;

export default layout;
