import { Suspense } from "react";
import { readWashMachine } from "@/lib/wash-machine";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import WashPanelClient from "./WashPanel";

function PanelSkeleton() {
  return (
    <div className="w-full h-full min-h-0 min-w-0 bg-panel border border-(--marco) rounded-2xl flex items-center justify-center"></div>
  );
}

async function PanelContent() {
  await connection();
  const washMachine = await readWashMachine(1);
  if (!washMachine) notFound();

  return <WashPanelClient initialData={washMachine} />;
}

export default function Panel() {
  return (
    <main className="relative h-dvh w-dvw bg-bggray text-white flex items-center justify-center p-1.5 sm:p-2 select-none overflow-hidden">
      <Suspense fallback={<PanelSkeleton />}>
        <PanelContent />
      </Suspense>
    </main>
  );
}
