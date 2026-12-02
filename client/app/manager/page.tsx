import { Suspense } from "react";
import { readWashMachine } from "@/lib/wash-machine";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import WashManagerClient from "./WashManager";

function ManagerSkeleton() {
  return (
    <div className="w-full h-full min-h-0 min-w-0 bg-panel border border-(--marco) rounded-2xl flex items-center justify-center"></div>
  );
}

async function ManagerContent() {
  await connection();
  const washMachine = await readWashMachine(1);
  if (!washMachine) notFound();

  return <WashManagerClient initialData={washMachine} />;
}

export default function Manager() {
  return (
    <main className="min-h-dvh bg-bggray text-white px-4 py-6 sm:px-8 sm:py-10">
      <Suspense fallback={<ManagerSkeleton />}>
        <ManagerContent />
      </Suspense>
    </main>
  );
}
