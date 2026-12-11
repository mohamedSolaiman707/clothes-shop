import { noIndexMetadata } from "@/lib/seo";

// SEO phase: the wishlist is personal — never indexed.
export const metadata = noIndexMetadata("المفضلة");

const layout = ({ children }: { children: React.ReactNode }) => children;

export default layout;
