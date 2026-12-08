import TitleHeader from "@/app/(admin)/_components/title-header";
import NewBillboard from "../_components/new-billboard";

const NewBillboardsPage = () => {
  return (
    <div className="p-4 mt-2 w-3/4 max-md:w-full mx-auto">
      <TitleHeader title="إضافة لوحة إعلانية" description="إضافة لوحة إعلانية جديدة" />
      <NewBillboard />
    </div>
  );
};

export default NewBillboardsPage;
