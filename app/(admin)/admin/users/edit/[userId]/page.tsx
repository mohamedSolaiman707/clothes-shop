import TitleHeader from "@/app/(admin)/_components/title-header";
import React from "react";
import NewUser from "../../_components/new-user";

const EditPageUser = () => {
  return (
    <div className="p-4 mt-2 w-3/4 max-md:w-full mx-auto">
      <TitleHeader title="تعديل مستخدم" description="تعديل دور المستخدم" />
      <NewUser />
    </div>
  );
};

export default EditPageUser;
