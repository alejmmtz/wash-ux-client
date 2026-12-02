import { MachineState, type WashUIType } from "@/app/type/WashUI";
import { supabase } from "./supabase";

export function washMachineQuery() {
  return supabase.from("wash-machine");
}

export function toWashMachine(row: Record<string, unknown>): WashUIType {
  return {
    id: row.id as number,
    estimatedCycleDuration: row.estimated_cycle_duration as number,
    temperature: row.temperature as WashUIType["temperature"],
    centrifuge: row.centrifuge as WashUIType["centrifuge"],
    dirtiness: row.dirtiness as WashUIType["dirtiness"],
    kidsSafe: row.kids_safe as boolean,
    machineState: row.machine_state as MachineState,
    supportsSimulation: "cycle_ends_at" in row && "paused_seconds" in row && "active_error" in row,
    cycleEndsAt: (row.cycle_ends_at as string | undefined) ?? null,
    pausedSeconds: (row.paused_seconds as number | undefined) ?? null,
    activeError: (row.active_error as WashUIType["activeError"]) ?? null,
  };
}

export async function readWashMachine(id: number) {
  const { data } = await washMachineQuery().select("*").eq("id", id).single();
  return data ? toWashMachine(data) : null;
}

export function remainingSeconds(machine: WashUIType, now: number) {
  if (machine.machineState === MachineState.ejecucion && machine.cycleEndsAt) {
    return Math.max(0, Math.ceil((Date.parse(machine.cycleEndsAt) - now) / 1000));
  }
  if (machine.machineState === MachineState.pausada && machine.pausedSeconds !== null) {
    return machine.pausedSeconds;
  }
  if (machine.machineState === MachineState.finalizada) return 0;
  return Math.max(0, Math.round(machine.estimatedCycleDuration * 60));
}

export function formatCountdown(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = String(Math.floor(seconds / 60) % 60).padStart(2, "0");
  const remainder = String(seconds % 60).padStart(2, "0");
  return hours ? `${hours}:${minutes}:${remainder}` : `${minutes}:${remainder}`;
}

export function startSeconds(machine: WashUIType) {
  if (machine.machineState === MachineState.pausada && machine.pausedSeconds) {
    return machine.pausedSeconds;
  }
  return Math.max(0, Math.round(machine.estimatedCycleDuration * 60));
}

export function cycleTransition(machine: WashUIType, state: MachineState, now: number) {
  const base = { machine_state: state, cycle_ends_at: null, paused_seconds: null };

  if (state === MachineState.ejecucion) {
    return {
      ...base,
      cycle_ends_at: new Date(now + startSeconds(machine) * 1000).toISOString(),
    };
  }

  if (state === MachineState.pausada) {
    return { ...base, paused_seconds: remainingSeconds(machine, now) };
  }

  return base;
}
