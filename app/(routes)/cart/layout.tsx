import { siteConfig } from "@/config/site";

export const metadata = {
  title: `سلة التسوق | ${siteConfig.name}`,
  description: `سلة التسوق الخاصة بك`,
};

const layout = ({ children }: { children: React.ReactNode }) => {
  return children;
};

export default layout;
