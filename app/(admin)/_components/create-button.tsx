import { Button } from "@/components/ui/button";
import Link from "next/link";
import React from "react";

const CreateButton = () => {
  return (
    <Link href="/admin/products/new">
      <Button size="sm" className="min-h-11 bg-[#35B26F] hover:bg-[#178A50]">
        إضافة منتج
      </Button>
    </Link>
  );
};

export default CreateButton;
