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

const KNOB_PROGRAMS: {
  label: string;
  patchUi: Partial<WashUIType>;
  patchDb: Record<string, unknown>;
}[] = [
  {
    label: "NORMAL",
    patchUi: {
      estimatedCycleDuration: 60,
      temperature: Temperature.normal,
      centrifuge: Centrifuge.medio,
      dirtiness: Dirtiness.normal,
      machineState: MachineState.detenida,
    },
    patchDb: {
      estimated_cycle_duration: 60,
      temperature: Temperature.normal,
      centrifuge: Centrifuge.medio,
      dirtiness: Dirtiness.normal,
      machine_state: MachineState.detenida,
    },
  },
  {
    label: "CARGA PESADA",
    patchUi: {
      estimatedCycleDuration: 95,
      temperature: Temperature.caliente,
      centrifuge: Centrifuge.alto,
      dirtiness: Dirtiness.intensa,
    },
    patchDb: {
      estimated_cycle_duration: 95,
      temperature: Temperature.caliente,
      centrifuge: Centrifuge.alto,
      dirtiness: Dirtiness.intensa,
    },
  },
  {
    label: "DELICADOS",
    patchUi: {
      estimatedCycleDuration: 35,
      temperature: Temperature.fria,
      centrifuge: Centrifuge.bajo,
      dirtiness: Dirtiness.ligera,
    },
    patchDb: {
      estimated_cycle_duration: 35,
      temperature: Temperature.fria,
      centrifuge: Centrifuge.bajo,
      dirtiness: Dirtiness.ligera,
    },
  },
  {
    label: "LAVADO RÁPIDO",
    patchUi: {
      estimatedCycleDuration: 20,
      temperature: Temperature.fria,
      centrifuge: Centrifuge.alto,
      dirtiness: Dirtiness.ligera,
    },
    patchDb: {
      estimated_cycle_duration: 20,
      temperature: Temperature.fria,
      centrifuge: Centrifuge.alto,
      dirtiness: Dirtiness.ligera,
    },
  },
  {
    label: "ROPA DE CAMA",
    patchUi: {
      estimatedCycleDuration: 80,
      temperature: Temperature.tibia,
      centrifuge: Centrifuge.medio,
      dirtiness: Dirtiness.alta,
    },
    patchDb: {
      estimated_cycle_duration: 80,
      temperature: Temperature.tibia,
      centrifuge: Centrifuge.medio,
      dirtiness: Dirtiness.alta,
    },
  },
  {
    label: "ANTIALÉRGICO",
    patchUi: {
      estimatedCycleDuration: 110,
      temperature: Temperature.alta,
      centrifuge: Centrifuge.alto,
      dirtiness: Dirtiness.alta,
    },
    patchDb: {
      estimated_cycle_duration: 110,
      temperature: Temperature.alta,
      centrifuge: Centrifuge.alto,
      dirtiness: Dirtiness.alta,
    },
  },
  {
    label: "ESTERILIZAR",
    patchUi: {
      estimatedCycleDuration: 120,
      temperature: Temperature.alta,
      centrifuge: Centrifuge.medio,
      dirtiness: Dirtiness.intensa,
    },
    patchDb: {
      estimated_cycle_duration: 120,
      temperature: Temperature.alta,
      centrifuge: Centrifuge.medio,
      dirtiness: Dirtiness.intensa,
    },
  },
  {
    label: "PLANCHADO PERMANENTE",
    patchUi: {
      estimatedCycleDuration: 50,
      temperature: Temperature.tibia,
      centrifuge: Centrifuge.bajo,
      dirtiness: Dirtiness.normal,
    },
    patchDb: {
      estimated_cycle_duration: 50,
      temperature: Temperature.tibia,
      centrifuge: Centrifuge.bajo,
      dirtiness: Dirtiness.normal,
    },
  },
  {
    label: "ENJUAGAR + CENTRIFUGAR",
    patchUi: {
      estimatedCycleDuration: 25,
      temperature: Temperature.fria,
      centrifuge: Centrifuge.super,
      dirtiness: Dirtiness.ligera,
    },
    patchDb: {
      estimated_cycle_duration: 25,
      temperature: Temperature.fria,
      centrifuge: Centrifuge.super,
      dirtiness: Dirtiness.ligera,
    },
  },
];

export default function WashManagerClient({
  initialData,
}: {
  initialData: WashUIType;
}) {
  const [machine, setMachine] = useState<WashUIType>(initialData);
  const [lastKnobLabel, setLastKnobLabel] = useState<string>("—");
  const [statusMsg, setStatusMsg] = useState<string>("Conectado");

  useEffect(() => {
    const channel = supabase
      .channel(`wash-manager-${initialData.id}`)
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
          setMachine((prev) => ({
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
          setStatusMsg(
            `Actualizado en vivo: ${new Date().toLocaleTimeString()}`,
          );
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [initialData.id]);

  async function pushUpdate(
    patchUi: Partial<WashUIType>,
    patchDb: Record<string, unknown>,
  ) {
    setMachine((prev) => ({ ...prev, ...patchUi }));
    setStatusMsg("Enviando...");

    const { error } = await supabase
      .from("wash-machine")
      .update(patchDb)
      .eq("id", machine.id);

    if (error) {
      console.error(error);
      setStatusMsg(`Error: ${error.message}`);
    } else {
      setStatusMsg(`Enviado: ${new Date().toLocaleTimeString()}`);
    }
  }

  return (
    <div className="p-4 space-y-4 font-sans text-sm">
      <div className="border p-3 space-y-1">
        <div>
          <strong>ID:</strong> {machine.id} | <strong>Estado:</strong>{" "}
          {statusMsg}
        </div>
        <div>
          <strong>Perilla marcada:</strong> {lastKnobLabel}
        </div>
        <div>
          <strong>Duración (min):</strong> {machine.estimatedCycleDuration} |{" "}
          <strong>Temp:</strong> {machine.temperature}° |{" "}
          <strong>Centrifugado:</strong> {machine.centrifuge} rpm |{" "}
          <strong>Suciedad:</strong> {machine.dirtiness} |{" "}
          <strong>Seguro niños:</strong> {machine.kidsSafe ? "ON" : "OFF"} |{" "}
          <strong>Estado máquina:</strong> {String(machine.machineState)}
        </div>
      </div>

      {/* Botón tipo encendido físico */}
      <div className="border p-3 space-y-2">
        <div className="font-bold">Encendido / Estado</div>
        <div className="flex flex-wrap gap-2">
          {Object.values(MachineState).map((st) => (
            <button
              key={String(st)}
              type="button"
              onClick={() =>
                void pushUpdate({ machineState: st }, { machine_state: st })
              }
              className="border px-2 py-1"
            >
              {String(st)}
            </button>
          ))}
        </div>
      </div>

      {/* Perilla */}
      <div className="border p-3 space-y-2">
        <div className="font-bold">Perilla (aplicar preset al panel)</div>
        <div className="flex flex-wrap gap-2">
          {KNOB_PROGRAMS.map((prog) => (
            <button
              key={prog.label}
              type="button"
              onClick={() => {
                setLastKnobLabel(prog.label);
                void pushUpdate(prog.patchUi, prog.patchDb);
              }}
              className="border px-2 py-1"
            >
              {prog.label}
            </button>
          ))}
        </div>
      </div>

      {/* Controles manuales */}
      <div className="border p-3 space-y-2">
        <div className="font-bold">Ajuste manual</div>

        <label className="block">
          Duración (minutos):{" "}
          <input
            type="number"
            className="border px-2 py-1"
            value={machine.estimatedCycleDuration}
            onChange={(e) => {
              const val = Number(e.target.value) || 0;
              void pushUpdate(
                { estimatedCycleDuration: val },
                { estimated_cycle_duration: val },
              );
            }}
          />
        </label>

        <label className="block">
          Temperatura:{" "}
          <select
            className="border px-2 py-1"
            value={machine.temperature}
            onChange={(e) => {
              const val = Number(e.target.value) as Temperature;
              void pushUpdate({ temperature: val }, { temperature: val });
            }}
          >
            {Object.values(Temperature)
              .filter((v): v is Temperature => typeof v === "number")
              .map((t) => (
                <option key={t} value={t}>
                  {t}°
                </option>
              ))}
          </select>
        </label>

        <label className="block">
          Centrifugado:{" "}
          <select
            className="border px-2 py-1"
            value={machine.centrifuge}
            onChange={(e) => {
              const val = Number(e.target.value) as Centrifuge;
              void pushUpdate({ centrifuge: val }, { centrifuge: val });
            }}
          >
            {Object.values(Centrifuge)
              .filter((v): v is Centrifuge => typeof v === "number")
              .map((c) => (
                <option key={c} value={c}>
                  {c} rpm
                </option>
              ))}
          </select>
        </label>

        <label className="block">
          Suciedad:{" "}
          <select
            className="border px-2 py-1"
            value={machine.dirtiness}
            onChange={(e) => {
              const val = e.target.value as Dirtiness;
              void pushUpdate({ dirtiness: val }, { dirtiness: val });
            }}
          >
            {Object.values(Dirtiness).map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <input
            type="checkbox"
            checked={machine.kidsSafe}
            onChange={(e) => {
              const val = e.target.checked;
              void pushUpdate({ kidsSafe: val }, { kids_safe: val });
            }}
          />{" "}
          Seguro para niños
        </label>
      </div>
    </div>
  );
}
