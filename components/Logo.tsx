import { ZomaWordmark } from "@/components/zoma-brand";

// ZOMA-ready: admin logo is the ZOMA wordmark + mascot (original
// SVG recreation), same identity as the storefront header/footer.
const Logo = () => {
  return (
    <span className="flex items-center rounded-md bg-white px-2 py-1">
      <ZomaWordmark mascotClassName="h-8 w-8" lettersClassName="text-xl" />
    </span>
  );
};

export default Logo;
