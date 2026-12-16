import { UserProfile } from "@clerk/nextjs";

import FitCalibrationPanel from "./_components/fit-calibration-panel";
import AiPanelToggle from "./_components/ai-panel-toggle";

const SettingsPage = () => {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col items-center gap-8 px-4 pb-10 pt-5">
      {/* Fit-simple: brand size calibration first — it powers the
          storefront size recommendation for every product. */}
      <FitCalibrationPanel />
      <AiPanelToggle />
      <UserProfile />
    </div>
  );
};

export default SettingsPage;
