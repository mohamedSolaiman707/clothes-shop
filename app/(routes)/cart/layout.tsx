import { noIndexMetadata } from "@/lib/seo";

// SEO phase: the cart is private — never indexed.
export const metadata = noIndexMetadata("سلة التسوق");

const layout = ({ children }: { children: React.ReactNode }) => {
  return children;
};

export default layout;
