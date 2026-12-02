"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MachineState, type WashUIType } from "@/app/type/WashUI";
import { supabase } from "./supabase";
import { remainingSeconds, readWashMachine, toWashMachine, washMachineQuery } from "./wash-machine";

type UpdateOptions = {
  panel?: "controls" | "kids-safe";
  cycle?: boolean;
  noError?: boolean;
  duration?: boolean;
};

export function useWashMachine(initialData: WashUIType, source: "panel" | "manager") {
  const [machine, setMachine] = useState(initialData);
  const [now, setNow] = useState<number | null>(null);
  const [pending, setPending] = useState(false);
  const [updateError, setUpdateError] = useState("");
  const revision = useRef(0);
  const writing = useRef(false);
  const { id } = machine;

  useEffect(() => {
    let active = true;
    const channel = supabase
      .channel(`wash-${source}-${id}`)
      .on("postgres_changes", {
        event: "UPDATE",
        schema: "public",
        table: "wash-machine",
        filter: `id=eq.${id}`,
      }, ({ new: row }) => {
        if (!active) return;
        revision.current++;
        setNow(Date.now());
        setMachine(toWashMachine(row));
      })
      .subscribe(async (status) => {
        if (status !== "SUBSCRIBED") return;
        const subscribedAt = revision.current;
        const latest = await readWashMachine(id);
        if (active && latest && revision.current === subscribedAt) {
          revision.current++;
          setMachine(latest);
        }
      });

    return () => {
      active = false;
      void supabase.removeChannel(channel);
    };
  }, [id, source]);

  const running = machine.machineState === MachineState.ejecucion && machine.cycleEndsAt !== null;

  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const initialTick = window.setTimeout(tick, 0);
    const interval = window.setInterval(tick, 250);
    return () => {
      window.clearTimeout(initialTick);
      window.clearInterval(interval);
    };
  }, [running]);

  const updateMachine = useCallback(async (
    patch: Record<string, unknown>,
    options: UpdateOptions = {},
  ) => {
    if (writing.current) return false;
    if (options.panel && machine.activeError) return false;
    if (options.panel === "controls" && machine.kidsSafe) return false;
    writing.current = true;
    setPending(true);
    setUpdateError("");

    const startedAt = revision.current;
    let query = washMachineQuery().update(patch).eq("id", id);
    if (options.panel === "controls") query = query.eq("kids_safe", false);
    if (options.panel === "kids-safe") query = query.eq("kids_safe", machine.kidsSafe);
    if (machine.supportsSimulation && (options.panel || options.noError)) {
      query = query.is("active_error", null);
    }
    if (options.duration) {
      query = query.eq("estimated_cycle_duration", machine.estimatedCycleDuration);
    }
    if (options.cycle) {
      query = query.eq("machine_state", machine.machineState);
    }
    if (options.cycle && machine.supportsSimulation) {
      query = machine.cycleEndsAt
        ? query.eq("cycle_ends_at", machine.cycleEndsAt)
        : query.is("cycle_ends_at", null);
      query = machine.pausedSeconds !== null
        ? query.eq("paused_seconds", machine.pausedSeconds)
        : query.is("paused_seconds", null);
    }

    try {
      const { data, error } = await query.select("*").maybeSingle();
      if (error) throw error;
      if (!data || revision.current !== startedAt) {
        const refreshAt = revision.current;
        const latest = await readWashMachine(id);
        if (latest && revision.current === refreshAt) {
          revision.current++;
          setMachine(latest);
        }
      } else {
        revision.current++;
        setNow(Date.now());
        setMachine(toWashMachine(data));
      }
      if (!data && (options.panel || source === "manager")) {
        setUpdateError("La lavadora cambió de estado. Revisa los valores e inténtalo de nuevo.");
      }
      return data !== null;
    } catch (error) {
      const detail = error && typeof error === "object" && "message" in error
        ? String(error.message)
        : "Inténtalo de nuevo.";
      setUpdateError(`No se pudo actualizar la lavadora. ${detail}`);
      return false;
    } finally {
      writing.current = false;
      setPending(false);
    }
  }, [id, machine, source]);

  const seconds = running && now === null ? null : remainingSeconds(machine, now ?? 0);
  const expired = running && seconds === 0;

  useEffect(() => {
    if (!expired) return;
    const finish = () => {
      if (machine.cycleEndsAt && Date.parse(machine.cycleEndsAt) <= Date.now()) {
        void updateMachine({
          machine_state: MachineState.finalizada,
          cycle_ends_at: null,
          paused_seconds: null,
        }, { cycle: true });
      }
    };
    const initialFinish = window.setTimeout(finish, 0);
    const retry = window.setInterval(finish, 5000);
    return () => {
      window.clearTimeout(initialFinish);
      window.clearInterval(retry);
    };
  }, [expired, machine.cycleEndsAt, updateMachine]);

  return { machine, seconds, expired, pending, updateError, updateMachine };
}
