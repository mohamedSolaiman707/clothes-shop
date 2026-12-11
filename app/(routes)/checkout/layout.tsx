import { noIndexMetadata } from "@/lib/seo";

// SEO phase: checkout (and its confirmation) are private,
// transactional pages — real tab title, never indexed.
export const metadata = noIndexMetadata("إتمام الطلب");

const layout = ({ children }: { children: React.ReactNode }) => children;

export default layout;
