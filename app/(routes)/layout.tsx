import NavBar from "@/components/navbar";
import Marquee from "@/components/marquee";

const layout = ({ children }: { children: React.ReactNode }) => {
  return (
    <>
      <div className="min-h-full h-full w-full bg-paper text-ink">
        <Marquee />
        <NavBar />
        {children}
      </div>
    </>
  );
};

export default layout;
