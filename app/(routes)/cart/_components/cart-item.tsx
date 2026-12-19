import Image from "next/image";

import useCart, { type CartItem } from "@/hooks/use-cart";
import { type Product } from "@/types";
import { formatPrice } from "@/lib/format";
import { imageUrlForColor, resolveImageUrl } from "@/lib/images";
import CloseIcon from "@mui/icons-material/Close";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";

interface CartItemProps {
  data: CartItem;
}

const CartItem: React.FC<CartItemProps> = ({ data }) => {
  const cart = useCart();
  // Cart color-image fix: thumbnail follows the line's chosen color
  // (admin color-tagged photo wins, generic/first fallback) instead of
  // always showing imageURLs[0] — black jeans must not show brown.
  const image = resolveImageUrl(imageUrlForColor(data, data.color));

  const onRemoveAll = () => {
    cart.removeAll(data);
  };

  const onRemove = () => {
    cart.removeItem(data, { showToast: false });
  };

  const onAdd = () => {
    cart.addItem(data, 1, { showToast: false });
  };

  return (
    <li className="flex py-6 border-b border-[#DDEEE5]">
      <div className="relative h-24 w-24 overflow-hidden rounded-3xl sm:h-48 sm:w-48 border border-[#BFE3D2] bg-white shrink-0">
        {image ? (
          <Image
            fill
            src={image}
            alt={data.title || "منتج ZOMA"}
            sizes="(max-width: 640px) 96px, 192px"
            className="object-cover object-center"
          />
        ) : (
          <div
            aria-hidden
            className="absolute inset-0 flex items-center justify-center bg-[#E3F2E9] px-2 text-center text-xs font-extrabold text-neutral-400"
          >
            صورة المنتج قريبًا
          </div>
        )}
      </div>
      <div className="ms-4 flex min-w-0 flex-1 flex-col justify-between sm:ms-6">
        {/* Quick-fixes phase: the remove button used to be absolutely
            positioned over the title's start (truncating it). It now
            sits in normal flow beside the title block, so nothing can
            overlap at any width. */}
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-lg font-extrabold break-words">
              {data.title || "منتج ZOMA"}
            </p>
            <p className="mt-1 text-sm text-gray-500">
              {typeof data.category === "string" && data.category
                ? data.category[0].toUpperCase() + data.category.slice(1)
                : "ZOMA"}{" "}
              / {data.size || "—"}
              {data.color && data.color !== "Default"
                ? ` / ${data.color}`
                : ""}
            </p>
          </div>
          <button
            onClick={onRemoveAll}
            aria-label="حذف من السلة"
            className="flex shrink-0 items-center justify-center rounded-full bg-white border shadow-md p-2 hover:scale-110 transition"
          >
            <CloseIcon />
          </button>
        </div>
        <div>
          <div className="flex flex-col mt-2 gap-y-3 max-md:flex-row max-md:justify-between max-md:items-center">
            <p className="text-lg font-extrabold">
              {formatPrice(
                Number.isFinite(Number(data.totalPrice))
                  ? Number(data.totalPrice)
                  : Number(data.finalPrice ?? data.price ?? 0)
              )}
            </p>
            <div className="flex max-md:justify-end w-full">
              <div className="rounded-full border border-[#BFE3D2] bg-[#F3FBF7] w-28 p-2 gap-2 flex justify-between items-center font-extrabold">
                <button type="button" onClick={onRemove} aria-label="تقليل الكمية">
                  <RemoveIcon />
                </button>
                <p>{Math.max(1, Math.floor(Number(data.quantity)) || 1)}</p>
                <button type="button" onClick={onAdd} aria-label="زيادة الكمية">
                  <AddIcon />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </li>
  );
};

export default CartItem;
