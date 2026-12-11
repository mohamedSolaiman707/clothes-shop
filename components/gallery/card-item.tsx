"use client";
import { Card, CardContent } from "../ui/card";
import axios from "axios";
import Image from "next/image";
import { useEffect, useState } from "react";
import { Billboard } from "@/types";
import LoadingSkeleton from "../loading-skeleton";
import { Button } from "../ui/button";

type CardProps = {
  billboard: string;
  category: string;
};

const CardItem = ({ billboard, category }: CardProps) => {
  const [billboards, setBillboards] = useState<Billboard>();

  const [isMounted, setIsMounted] = useState(false);

  useEffect(() => {
    const fetchData = async () => {
      const data = await axios.get(`/api/billboards/edit/${billboard}`);
      setBillboards(data.data);
    };
    fetchData();
  }, [billboard]);

  useEffect(() => {
    setIsMounted(true);
  }, []);

  if (!isMounted) {
    return null;
  }

  const baseUrl = "https://mo-clothes-shop-images.s3.eu-north-1.amazonaws.com";

  return (
    <Card className="border-2 border-ink rounded-none overflow-hidden shadow-none hover:shadow-hard transition-shadow bg-white">
      <CardContent className="flex aspect-square justify-center relative p-0">
        {billboards?.imageURL ? (
          <>
            <Image
              src={`${baseUrl}/${billboards?.imageURL}`}
              style={{
                width: "100%",
                height: "100%",
              }}
              fill
              alt={category}
              sizes="(max-width: 768px) 100vw, 33vw"
              className="object-cover"
            />
            <div className="absolute start-5 bottom-5 flex gap-3 flex-col items-start">
              <p className="bg-paper text-ink font-black text-2xl px-3 py-1 border-2 border-ink -rotate-1">
                {category[0].toUpperCase() + category.slice(1)}
              </p>
              <Button className="bg-ink text-paper font-black border-2 border-ink rounded-none hover:bg-brand hover:text-white">
                تسوّق الآن
              </Button>
            </div>
          </>
        ) : (
          <LoadingSkeleton />
        )}
      </CardContent>
    </Card>
  );
};

export default CardItem;
