"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import {
  Centrifuge,
  Dirtiness,
  MachineState,
  Temperature,
  type WashUIType,
} from "../type/WashUI";

const TEMPERATURES: Temperature[] = [
  Temperature.fria,
  Temperature.normal,
  Temperature.tibia,
  Temperature.caliente,
  Temperature.alta,
];

const CENTRIFUGES: Centrifuge[] = [
  Centrifuge.no,
  Centrifuge.bajo,
  Centrifuge.medio,
  Centrifuge.alto,
  Centrifuge.super,
];

const DIRTINESS_LIST: Dirtiness[] = [
  Dirtiness.ligera,
  Dirtiness.normal,
  Dirtiness.alta,
  Dirtiness.intensa,
];

function formatDuration(totalMinutes: number): string {
  const safeMinutes = Math.max(0, Math.floor(totalMinutes));
  const hours = Math.floor(safeMinutes / 60);
  const minutes = safeMinutes % 60;
  return `${hours}:${String(minutes).padStart(2, "0")}`;
}

function getMachineStateLabel(state: MachineState): string {
  switch (state) {
    case MachineState.detenida:
      return "Ciclo Detenido";
    default:
      return String(state);
  }
}

function getDirtinessLevel(dirtiness: Dirtiness): number {
  switch (dirtiness) {
    case Dirtiness.intensa:
      return 4;
    case Dirtiness.alta:
      return 3;
    case Dirtiness.normal:
      return 2;
    case Dirtiness.ligera:
      return 1;
    default:
      return 1;
  }
}

function getCentrifugeLevel(centrifuge: Centrifuge): number {
  switch (centrifuge) {
    case Centrifuge.no:
      return 1;
    case Centrifuge.bajo:
      return 2;
    case Centrifuge.medio:
      return 3;
    case Centrifuge.alto:
      return 4;
    case Centrifuge.super:
      return 5;
    default:
      return 1;
  }
}

function getTempLevel(temp: Temperature): number {
  switch (temp) {
    case Temperature.fria:
      return 1;
    case Temperature.normal:
      return 2;
    case Temperature.tibia:
      return 3;
    case Temperature.caliente:
      return 4;
    case Temperature.alta:
      return 5;
    default:
      return 1;
  }
}

function getTempNames(temp: Temperature): string {
  switch (temp) {
    case Temperature.fria:
      return "Fria";
    case Temperature.normal:
      return "Al Clima";
    case Temperature.tibia:
      return "Tibia";
    case Temperature.caliente:
      return "Caliente";
    case Temperature.alta:
      return "Muy Alta";
    default:
      return "";
  }
}

function getNextInCycle<T>(list: readonly T[], current: T): T {
  const idx = list.indexOf(current);
  if (idx === -1) return list[0];
  return list[(idx + 1) % list.length];
}

function SegmentedBar({
  activeCount,
  totalBars,
  activeClassName,
}: {
  activeCount: number;
  totalBars: number;
  activeClassName: string;
}) {
  return (
    <div className="flex flex-row gap-1.5 sm:gap-2 w-full min-w-0">
      {Array.from({ length: totalBars }).map((_, index) => {
        const isActive = index < activeCount;
        return (
          <div
            key={index}
            className={`h-2 sm:h-3 flex-1 min-w-0 rounded transition-all ${
              isActive ? activeClassName : "bg-lightgray"
            }`}
          />
        );
      })}
    </div>
  );
}

export default function WashPanelClient({
  initialData,
}: {
  initialData: WashUIType;
}) {
  const [washMachine, setWashMachine] = useState<WashUIType>(initialData);
  const [savedCycle, setSavedCycle] = useState(false);
  const [ecoDrum, setEcoDrum] = useState(false);

  useEffect(() => {
    const channel = supabase
      .channel(`wash-machine-${initialData.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "wash-machine",
          filter: `id=eq.${initialData.id}`,
        },
        (payload) => {
          const row = payload.new as Record<string, unknown>;
          setWashMachine((prev) => ({
            ...prev,
            estimatedCycleDuration:
              typeof row.estimated_cycle_duration === "number"
                ? row.estimated_cycle_duration
                : prev.estimatedCycleDuration,
            temperature:
              typeof row.temperature === "number"
                ? (row.temperature as Temperature)
                : prev.temperature,
            centrifuge:
              typeof row.centrifuge === "number"
                ? (row.centrifuge as Centrifuge)
                : prev.centrifuge,
            dirtiness:
              typeof row.dirtiness === "string"
                ? (row.dirtiness as Dirtiness)
                : prev.dirtiness,
            kidsSafe:
              typeof row.kids_safe === "boolean"
                ? row.kids_safe
                : prev.kidsSafe,
            machineState:
              typeof row.machine_state === "string"
                ? (row.machine_state as MachineState)
                : prev.machineState,
          }));
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [initialData.id]);

  async function updateMachine(
    partialUi: Partial<WashUIType>,
    partialDb: Record<string, unknown>,
  ) {
    setWashMachine((prev) => ({ ...prev, ...partialUi }));

    const { error } = await supabase
      .from("wash-machine")
      .update(partialDb)
      .eq("id", washMachine.id);

    if (error) {
      console.error("Error actualizando wash-machine:", error);
    }
  }

  function handleToggleKidsSafe() {
    const next = !washMachine.kidsSafe;
    void updateMachine({ kidsSafe: next }, { kids_safe: next });
  }

  function handleCycleTemperature() {
    const nextTemp = getNextInCycle(TEMPERATURES, washMachine.temperature);
    void updateMachine({ temperature: nextTemp }, { temperature: nextTemp });
  }

  function handleCycleCentrifuge() {
    const nextCentrifuge = getNextInCycle(CENTRIFUGES, washMachine.centrifuge);
    void updateMachine(
      { centrifuge: nextCentrifuge },
      { centrifuge: nextCentrifuge },
    );
  }

  function handleCycleDirtiness() {
    const nextDirtiness = getNextInCycle(DIRTINESS_LIST, washMachine.dirtiness);
    void updateMachine(
      { dirtiness: nextDirtiness },
      { dirtiness: nextDirtiness },
    );
  }

  function handleAddExtraMinutes() {
    const nextDuration = washMachine.estimatedCycleDuration + 10;
    void updateMachine(
      { estimatedCycleDuration: nextDuration },
      { estimated_cycle_duration: nextDuration },
    );
  }

  const cycleDurationFormat = formatDuration(
    washMachine.estimatedCycleDuration,
  );
  const stateLabel = getMachineStateLabel(washMachine.machineState);

  const formattedDirtiness =
    washMachine.dirtiness.charAt(0).toUpperCase() +
    washMachine.dirtiness.slice(1);

  const tempBars = getTempLevel(washMachine.temperature);
  const centrifugeBars = getCentrifugeLevel(washMachine.centrifuge);
  const dirtinessBars = getDirtinessLevel(washMachine.dirtiness);
  const tempNames = getTempNames(washMachine.temperature);

  return (
    <div className="w-full h-full min-h-0 min-w-0 bg-panel border border-(--marco) rounded-2xl flex flex-col justify-between overflow-hidden">
      {/* Top Section */}
      <div className="flex-1 min-h-0 min-w-0 grid grid-cols-12 divide-x divide-(--marco) overflow-hidden">
        {/* Left Section: Seguro para niños */}
        <button
          type="button"
          onClick={handleToggleKidsSafe}
          className="relative col-span-2 min-w-0 min-h-0 flex flex-col items-center justify-center p-2 sm:p-4 text-center overflow-hidden cursor-pointer"
        >
          <div
            className="w-5 h-5 sm:w-6 sm:h-6 shrink-0 bg-text"
            style={{
              WebkitMaskImage: "url(/FaLock.svg)",
              maskImage: "url(/FaLock.svg)",
              WebkitMaskRepeat: "no-repeat",
              maskRepeat: "no-repeat",
              WebkitMaskSize: "contain",
              maskSize: "contain",
            }}
          />

          <p className="text-[11px] sm:text-xs mt-1.5 sm:mt-2 leading-tight text-text font-normal truncate max-w-full">
            Seguro para
            <br />
            niños
          </p>

          <span
            className={`w-2 h-2 shrink-0 rounded-xs mt-1.5 sm:mt-2 absolute top-2 left-4 ${
              washMachine.kidsSafe
                ? "bg-[#3be3df] shadow-[0_0_8px_rgba(59,227,223,0.8)]"
                : "bg-[#4f8a8b]"
            }`}
          />
        </button>

        {/* Middle Section: Timer + Temp + Centrifuge + Dirtiness */}
        <div className="col-span-7 min-w-0 min-h-0 grid grid-rows-[auto_1fr_1fr_1fr] divide-y divide-(--marco) overflow-hidden">
          {/* Timer Section */}
          <button
            type="button"
            onClick={handleAddExtraMinutes}
            className="flex flex-col justify-between px-3 py-1.5 sm:px-4 sm:py-3 min-w-0 overflow-hidden text-left cursor-pointer"
          >
            <div className="flex items-center justify-between gap-2 w-full text-[10px] sm:text-xs tracking-wide text-text">
              <span className="truncate">Duración Estimada</span>
              <span className="truncate shrink-0 capitalize">{stateLabel}</span>
            </div>
            <div className="flex items-center pt-1 sm:pt-2">
              <span className="text-3xl sm:text-5xl leading-none font-light tracking-wider text-[#bff9ff] drop-shadow-[0_0_12px_rgba(94,234,212,0.45)] tabular-nums">
                {cycleDurationFormat}
              </span>
            </div>
          </button>

          {/* Temp Section */}
          <button
            type="button"
            onClick={handleCycleTemperature}
            className="flex items-center gap-3 sm:gap-4 px-3 py-1.5 sm:px-6 sm:py-2.5 min-h-0 min-w-0 overflow-hidden text-left cursor-pointer"
          >
            <div
              className="h-5 w-5 sm:h-6 sm:w-6 shrink-0 bg-text"
              style={{
                WebkitMaskImage: "url(/FaTemperatureEmpty.svg)",
                maskImage: "url(/FaTemperatureEmpty.svg)",
                WebkitMaskRepeat: "no-repeat",
                maskRepeat: "no-repeat",
                WebkitMaskSize: "contain",
                maskSize: "contain",
              }}
            />
            <div className="flex flex-col justify-center gap-1 sm:gap-1.5 w-full min-w-0">
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="text-[10px] sm:text-xs tracking-widest text-text truncate">
                  Temperatura
                </span>
                <span className="text-[11px] sm:text-xs font-semibold text-white truncate">
                  {tempNames} {washMachine.temperature}°
                </span>
              </div>
              <SegmentedBar
                activeCount={tempBars}
                totalBars={5}
                activeClassName="bg-[#25d8e8] shadow-[0_0_8px_rgba(37,216,232,0.55)]"
              />
            </div>
          </button>

          {/* Centrifuge Section */}
          <button
            type="button"
            onClick={handleCycleCentrifuge}
            className="flex items-center gap-3 sm:gap-4 px-3 py-1.5 sm:px-6 sm:py-2.5 min-h-0 min-w-0 overflow-hidden text-left cursor-pointer"
          >
            <div
              className="h-5 w-5 sm:h-6 sm:w-6 shrink-0 bg-text"
              style={{
                WebkitMaskImage: "url(/ImSpinner10.svg)",
                maskImage: "url(/ImSpinner10.svg)",
                WebkitMaskRepeat: "no-repeat",
                maskRepeat: "no-repeat",
                WebkitMaskSize: "contain",
                maskSize: "contain",
              }}
            />
            <div className="flex flex-col justify-center gap-1 sm:gap-1.5 w-full min-w-0">
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="text-[10px] sm:text-xs tracking-widest text-text truncate">
                  Centrifugado
                </span>
                <span className="text-[11px] sm:text-xs font-semibold text-white truncate">
                  {washMachine.centrifuge} rpm
                </span>
              </div>
              <SegmentedBar
                activeCount={centrifugeBars}
                totalBars={5}
                activeClassName="bg-[#8578ff] shadow-[0_0_8px_rgba(133,120,255,0.55)]"
              />
            </div>
          </button>

          {/* Dirtiness Section */}
          <button
            type="button"
            onClick={handleCycleDirtiness}
            className="flex items-center gap-3 sm:gap-4 px-3 py-1.5 sm:px-6 sm:py-2.5 min-h-0 min-w-0 overflow-hidden text-left cursor-pointer"
          >
            <div
              className="h-5 w-5 sm:h-6 sm:w-6 shrink-0 bg-text"
              style={{
                WebkitMaskImage: "url(/FaWater.svg)",
                maskImage: "url(/FaWater.svg)",
                WebkitMaskRepeat: "no-repeat",
                maskRepeat: "no-repeat",
                WebkitMaskSize: "contain",
                maskSize: "contain",
              }}
            />
            <div className="flex flex-col justify-center gap-1 sm:gap-1.5 w-full min-w-0">
              <div className="flex items-baseline gap-2 min-w-0">
                <span className="text-[10px] sm:text-xs tracking-widest text-text truncate">
                  Suciedad
                </span>
                <span className="text-[11px] sm:text-xs font-semibold text-white truncate">
                  {formattedDirtiness}
                </span>
              </div>
              <SegmentedBar
                activeCount={dirtinessBars}
                totalBars={4}
                activeClassName="bg-[#45d99c] shadow-[0_0_8px_rgba(69,217,156,0.55)]"
              />
            </div>
          </button>
        </div>

        {/* Right Section: Guardar mi ciclo + Lavado Eco + tambor */}
        <div className="col-span-3 min-w-0 min-h-0 grid grid-rows-2 divide-y divide-(--marco) overflow-hidden">
          <button
            type="button"
            onClick={() => setSavedCycle((prev) => !prev)}
            className="relative min-h-0 min-w-0 flex flex-col items-center justify-center gap-1.5 p-2 sm:p-4 text-center overflow-hidden cursor-pointer"
          >
            <span
              className={`absolute top-4 left-4 w-2 h-2 shrink-0 rounded-xs ${
                savedCycle
                  ? "bg-[#3be3df] shadow-[0_0_8px_rgba(59,227,223,0.8)]"
                  : "bg-[#36888a]"
              }`}
            />
            <span className="text-[11px] sm:text-xs leading-tight text-text font-normal truncate max-w-full">
              Guardar mi ciclo
            </span>
          </button>

          <button
            type="button"
            onClick={() => setEcoDrum((prev) => !prev)}
            className="relative min-h-0 min-w-0 flex flex-col items-center justify-center gap-1.5 p-2 sm:p-4 text-center overflow-hidden cursor-pointer"
          >
            <span
              className={`absolute top-4 left-4 w-2 h-2 shrink-0 rounded-xs ${
                ecoDrum
                  ? "bg-[#3be3df] shadow-[0_0_8px_rgba(59,227,223,0.8)]"
                  : "bg-[#36888a]"
              }`}
            />
            <span className="text-[11px] sm:text-xs leading-tight text-text font-normal truncate max-w-full">
              Lavado Eco +<br />
              tambor
            </span>
          </button>
        </div>
      </div>

      {/* Bottom Section */}
      <div className="shrink-0 grid grid-cols-3 border-t border-(--marco) divide-x divide-(--marco) bg-panel overflow-hidden">
        <button
          type="button"
          onClick={() =>
            void updateMachine(
              {
                temperature: Temperature.caliente,
                dirtiness: Dirtiness.intensa,
              },
              {
                temperature: Temperature.caliente,
                dirtiness: Dirtiness.intensa,
              },
            )
          }
          className="min-w-0 flex flex-col items-center justify-center py-1.5 px-2 sm:py-2.5 sm:px-4 text-center overflow-hidden cursor-pointer"
        >
          <span className="text-[10px] sm:text-xs leading-tight text-text font-normal truncate max-w-full">
            Limpieza de tambor
          </span>
          <span className="text-[11px] sm:text-xs font-semibold text-white mt-0.5 sm:mt-1 truncate max-w-full">
            60° · Intensa
          </span>
        </button>

        <button
          type="button"
          onClick={() =>
            void updateMachine(
              { temperature: Temperature.caliente },
              { temperature: Temperature.caliente },
            )
          }
          className="min-w-0 flex flex-col items-center justify-center py-1.5 px-2 sm:py-2.5 sm:px-4 text-center overflow-hidden cursor-pointer"
        >
          <span className="text-[10px] sm:text-xs leading-tight text-text font-normal truncate max-w-full">
            Vapor
          </span>
          <span className="text-[11px] sm:text-xs font-semibold text-white mt-0.5 sm:mt-1 truncate max-w-full">
            60° · Higienizar
          </span>
        </button>

        <button
          type="button"
          onClick={handleCycleCentrifuge}
          className="min-w-0 flex flex-col items-center justify-center py-1.5 px-2 sm:py-2.5 sm:px-4 text-center overflow-hidden cursor-pointer"
        >
          <span className="text-[10px] sm:text-xs leading-tight text-text font-normal truncate max-w-full">
            Centrifugado extra
          </span>
          <span className="text-[11px] sm:text-xs font-semibold text-white mt-0.5 sm:mt-1 truncate max-w-full">
            {washMachine.centrifuge}
          </span>
        </button>
      </div>
    </div>
  );
}
