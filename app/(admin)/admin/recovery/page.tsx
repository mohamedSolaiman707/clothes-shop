import RecoveryManager from "./_components/recovery-manager";

const RecoveryPage = () => {
  return (
    <div className="mx-auto mt-2 w-3/4 p-4 max-md:w-full">
      <h1 className="text-2xl font-black">
        الاسترجاع والتنبيهات
        <span className="mt-2 block h-1.5 w-16 bg-brand" />
      </h1>
      <RecoveryManager />
    </div>
  );
};

export default RecoveryPage;
