import { Suspense } from "react";
import TableOrders from "./_components/table-orders";
import Spinner from "@/components/Spinner";

const OrdersPage = () => {
  return (
    <div className="p-4 mt-2 w-3/4 max-md:w-full mx-auto">
      {/* TableOrders reads ?status=&from=&to= via useSearchParams —
          Next 15 requires a Suspense boundary around it. */}
      <Suspense fallback={<Spinner />}>
        <TableOrders />
      </Suspense>
    </div>
  );
};

export default OrdersPage;
