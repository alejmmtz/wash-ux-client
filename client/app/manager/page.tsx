import { Suspense } from "react";
import { supabase } from "@/lib/supabase";
import { type WashUIType } from "../type/WashUI";
import { notFound } from "next/navigation";
import WashManagerClient from "./WashManager";

function PanelSkeleton() {
  return (
    <div className="w-full h-full min-h-0 min-w-0 bg-panel border border-(--marco) rounded-2xl flex items-center justify-center"></div>
  );
}

async function PanelContent() {
  const { data, error } = await supabase
    .from("wash-machine")
    .select(
      `
    id,
    estimatedCycleDuration:estimated_cycle_duration,
    temperature,
    centrifuge,
    dirtiness,
    kidsSafe:kids_safe,
    machineState:machine_state
  `,
    )
    .eq("id", 1)
    .single();

  if (error || !data) {
    notFound();
  }

  const washMachine: WashUIType = data;

  return <WashManagerClient initialData={washMachine} />;
}

export default function Panel() {
  return (
    <main className="h-dvh w-dvw bg-bggray text-white flex items-center justify-center p-1.5 sm:p-2 select-none overflow-hidden">
      <Suspense fallback={<PanelSkeleton />}>
        <PanelContent />
      </Suspense>
    </main>
  );
}
