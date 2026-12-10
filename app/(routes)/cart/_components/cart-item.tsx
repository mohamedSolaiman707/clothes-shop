import Image from "next/image";

import useCart, { CartItem } from "@/hooks/use-cart";
import { Product } from "@/types";
import { formatPrice } from "@/lib/format";
import CloseIcon from "@mui/icons-material/Close";
import AddIcon from "@mui/icons-material/Add";
import RemoveIcon from "@mui/icons-material/Remove";

interface CartItemProps {
  data: CartItem;
}

const CartItem: React.FC<CartItemProps> = ({ data }) => {
  const cart = useCart();
  const baseUrl = "https://mo-clothes-shop-images.s3.eu-north-1.amazonaws.com";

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
    <li className="flex py-6 border-b-2 border-ink/15">
      <div className="relative h-24 w-24 overflow-hidden sm:h-48 sm:w-48 border-2 border-ink bg-white shrink-0">
        <Image
          fill
          src={`${baseUrl}${data.imageURLs[0]}`}
          alt=""
          className="object-cover object-center"
        />
      </div>
      <div className="relative ms-4 flex flex-1 flex-col justify-between sm:ms-6">
        <div className="absolute z-10 right-0 top-0">
          <button
            onClick={onRemoveAll}
            className="rounded-full flex items-center justify-center bg-white border shadow-md p-2 hover:scale-110 transition"
          >
            <CloseIcon />
          </button>
        </div>
        <div className="relative pr-9 sm:grid sm:grid-cols-2 sm:gap-x-6 sm:pr-0">
          <div className="flex justify-between">
            <p className=" text-lg font-extrabold">{data.title}</p>
          </div>

          <div className="mt-1 flex text-sm">
            <p className="text-gray-500">
              {data.category[0].toUpperCase() + data.category.slice(1)} /{" "}
              {data.size}
              {data.color && data.color !== "Default"
                ? ` / ${data.color}`
                : ""}
            </p>
          </div>
          <div className="flex flex-col mt-2 gap-y-3 max-md:flex-row max-md:justify-between max-md:items-center">
            <p className="text-lg font-black">
              {formatPrice(
                data.totalPrice ?? data.finalPrice ?? Number(data?.price)
              )}
            </p>
            <div className="flex max-md:justify-end w-full">
              <div className="border-2 border-ink bg-white w-28 p-2 gap-2 flex justify-between items-center font-black">
                <button onClick={onRemove}>
                  <RemoveIcon />
                </button>
                <p>{data.quantity}</p>
                <button onClick={onAdd}>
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
