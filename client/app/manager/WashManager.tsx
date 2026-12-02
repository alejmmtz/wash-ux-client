"use client";

import { useState } from "react";
import { useWashMachine } from "@/lib/use-wash-machine";
import { cycleTransition, formatCountdown, remainingSeconds, startSeconds } from "@/lib/wash-machine";
import { Centrifuge, Dirtiness, MachineState, Temperature, type WashError, type WashUIType } from "../type/WashUI";

const PROGRAMS = [
  { label: "Normal", estimated_cycle_duration: 60, temperature: Temperature.normal, centrifuge: Centrifuge.medio, dirtiness: Dirtiness.normal },
  { label: "Carga pesada", estimated_cycle_duration: 95, temperature: Temperature.caliente, centrifuge: Centrifuge.alto, dirtiness: Dirtiness.intensa },
  { label: "Delicados", estimated_cycle_duration: 35, temperature: Temperature.fria, centrifuge: Centrifuge.bajo, dirtiness: Dirtiness.ligera },
  { label: "Lavado rápido", estimated_cycle_duration: 20, temperature: Temperature.fria, centrifuge: Centrifuge.alto, dirtiness: Dirtiness.ligera },
  { label: "Ropa de cama", estimated_cycle_duration: 80, temperature: Temperature.tibia, centrifuge: Centrifuge.medio, dirtiness: Dirtiness.alta },
  { label: "Antialérgico", estimated_cycle_duration: 110, temperature: Temperature.alta, centrifuge: Centrifuge.alto, dirtiness: Dirtiness.alta },
  { label: "Esterilizar", estimated_cycle_duration: 120, temperature: Temperature.alta, centrifuge: Centrifuge.medio, dirtiness: Dirtiness.intensa },
  { label: "Planchado permanente", estimated_cycle_duration: 50, temperature: Temperature.tibia, centrifuge: Centrifuge.bajo, dirtiness: Dirtiness.normal },
  { label: "Enjuagar + centrifugar", estimated_cycle_duration: 25, temperature: Temperature.fria, centrifuge: Centrifuge.super, dirtiness: Dirtiness.ligera },
];

const STATES = {
  [MachineState.apagada]: "Apagada",
  [MachineState.esperando]: "En espera",
  [MachineState.ejecucion]: "En ejecución",
  [MachineState.pausada]: "En pausa",
  [MachineState.finalizada]: "Finalizada",
  [MachineState.detenida]: "Detenida",
};

const OTHER_STATES = [
  MachineState.apagada,
  MachineState.esperando,
  MachineState.finalizada,
  MachineState.detenida,
];

const ERRORS: WashError[] = [
  { code: "dC", title: "Puerta abierta", message: "Cierra la puerta hasta escuchar el seguro." },
  { code: "SdC", title: "Dispensador abierto", message: "Empuja el cajón del detergente hasta que quede bien cerrado." },
  { code: "OP", title: "Operación imposible", message: "La acción no está disponible en esta etapa. Revisa el estado del ciclo e inténtalo de nuevo." },
  { code: "4C", title: "Sin entrada de agua", message: "Comprueba que la llave de agua esté abierta." },
  { code: "5C", title: "Problema de drenaje", message: "Revisa el filtro y que la manguera de desagüe esté libre." },
  { code: "Ub", title: "Carga desequilibrada", message: "Distribuye la ropa de manera uniforme dentro del tambor." },
  { code: "Sud", title: "Exceso de espuma", message: "Espera a que baje la espuma. Usa menos detergente en el próximo lavado." },
  { code: "OC", title: "Nivel de agua demasiado alto", message: "Detén el ciclo. Si el aviso vuelve a aparecer, solicita asistencia técnica." },
  { code: "LC", title: "Posible fuga de agua", message: "Detén el ciclo y cierra la llave de agua. Revisa si hay agua alrededor de la lavadora." },
  { code: "3C", title: "Fallo del motor", message: "Apaga la lavadora y vuelve a encenderla. Si el aviso persiste, solicita asistencia técnica." },
];

const EMPTY_ERROR: WashError = { code: "", title: "", message: "" };
const card = "min-w-0 rounded-2xl border border-(--marco) bg-panel p-4 sm:p-6";
const button = "rounded-lg border border-[#385053] px-3 py-2 text-sm transition enabled:hover:bg-[#243a3d] disabled:cursor-not-allowed disabled:opacity-45";
const primary = "rounded-lg bg-[#90ece7] px-4 py-2.5 text-sm font-bold text-[#102728] transition enabled:hover:bg-[#bbf8f4] disabled:cursor-not-allowed disabled:opacity-45";
const input = "mt-1 w-full rounded-lg border border-[#385053] bg-bggray px-3 py-2 text-white";

export default function WashManagerClient({ initialData }: { initialData: WashUIType }) {
  const { machine, seconds, expired, pending, updateError, updateMachine } = useWashMachine(initialData, "manager");
  const [lastProgram, setLastProgram] = useState("");
  const [draftDuration, setDraftDuration] = useState<string | null>(null);
  const [draftError, setDraftError] = useState<WashError>(ERRORS[0]);

  const durationInput = draftDuration ?? String(machine.estimatedCycleDuration);
  const duration = Number(durationInput);
  const validDuration = durationInput !== "" && Number.isInteger(duration)
    && duration >= 0 && duration * 60 <= 2147483647;
  const running = machine.machineState === MachineState.ejecucion && machine.cycleEndsAt !== null;
  const resuming = machine.machineState === MachineState.pausada && !!machine.pausedSeconds;
  const cycleConfig = { ...machine, estimatedCycleDuration: duration };
  const canStart = machine.supportsSimulation && !machine.activeError && !running
    && validDuration && startSeconds(cycleConfig) > 0;
  const state = expired ? MachineState.finalizada : machine.machineState;
  const errorDraftComplete = Object.values(draftError).every((value) => value.trim());

  async function startCycle() {
    if (!canStart) return;
    const saved = await updateMachine({
      ...cycleTransition(cycleConfig, MachineState.ejecucion, Date.now()),
      estimated_cycle_duration: duration,
    }, { cycle: true, noError: true, duration: true });
    if (saved) setDraftDuration(null);
  }

  function setMachineState(next: MachineState) {
    const now = Date.now();
    const state = next === MachineState.pausada && remainingSeconds(machine, now) === 0
      ? MachineState.finalizada : next;
    const patch = machine.supportsSimulation
      ? cycleTransition(machine, state, now)
      : { machine_state: state };
    return updateMachine(patch, { cycle: true });
  }

  async function applyProgram(program: (typeof PROGRAMS)[number]) {
    const { label, ...settings } = program;
    const patch = label === "Normal"
      ? { ...settings, ...(machine.supportsSimulation
        ? { machine_state: MachineState.detenida, cycle_ends_at: null, paused_seconds: null }
        : { machine_state: MachineState.detenida }) }
      : settings;
    if (await updateMachine(patch, { cycle: label === "Normal" })) {
      setLastProgram(label);
      setDraftDuration(null);
    }
  }

  function publishError() {
    if (!errorDraftComplete) return;
    const now = Date.now();
    const transition = machine.machineState === MachineState.ejecucion
      ? cycleTransition(machine, remainingSeconds(machine, now) > 0
        ? MachineState.pausada : MachineState.finalizada, now)
      : {};
    return updateMachine({
      ...transition,
      active_error: {
        code: draftError.code.trim(),
        title: draftError.title.trim(),
        message: draftError.message.trim(),
      },
    }, { cycle: true });
  }

  return (
    <div className="mx-auto max-w-5xl space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3 border-b border-(--marco) pb-4">
        <div>
          <p className="text-sm text-text">Lavadora {machine.id}</p>
          <h1 className="text-2xl font-bold sm:text-3xl">Manager de lavadora</h1>
        </div>
        <a href="/panel" target="_blank" rel="noreferrer" className={button}>Abrir panel</a>
      </header>

      {!machine.supportsSimulation && (
        <p className="rounded-lg border border-[#725b39] bg-[#352b1c] p-3 text-sm text-[#ffe1aa]">
          Aplica la migración de Supabase para habilitar la cuenta regresiva y la simulación de errores.
        </p>
      )}
      {updateError && <p role="alert" className="rounded-lg bg-[#482720] p-3 text-sm text-[#ffd6ca]">{updateError}</p>}
      <p role="status" className="sr-only">{pending ? "Guardando cambios" : ""}</p>

      <div className="grid gap-5 md:grid-cols-2">
        <section className={card} aria-labelledby="cycle-heading">
          <h2 id="cycle-heading" className="text-lg font-bold">Ciclo de lavado</h2>
          <div className="my-4 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-sm text-text">{running || resuming ? "Tiempo restante" : "Duración del ciclo"}</p>
              <p className="mt-1 text-4xl font-bold tabular-nums text-[#bff9ff]">
                {seconds === null ? "—" : formatCountdown(seconds)}
              </p>
            </div>
            <span className="rounded-md border border-[#385053] px-2.5 py-1 text-sm text-[#bff9ff]">{STATES[state]}</span>
          </div>

          <div className="flex flex-wrap gap-2">
            <button type="button" className={primary} disabled={pending || !canStart} onClick={startCycle}>
              {resuming ? "Reanudar ciclo" : "Iniciar ciclo"}
            </button>
            <button type="button" className={button} disabled={pending || !running || expired} onClick={() => void setMachineState(MachineState.pausada)}>
              Pausar ciclo
            </button>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 border-t border-(--marco) pt-4">
            {OTHER_STATES.map((state) => (
              <button key={state} type="button" className={button} disabled={pending || machine.machineState === state} onClick={() => void setMachineState(state)}>
                {STATES[state]}
              </button>
            ))}
          </div>
          <label className="mt-4 flex items-center gap-2 border-t border-(--marco) pt-4 text-sm">
            <input type="checkbox" className="size-4 accent-[#90ece7]" checked={machine.kidsSafe} disabled={pending} onChange={(event) => void updateMachine({ kids_safe: event.target.checked })} />
            Seguro para niños
          </label>
        </section>

        <section className={card} aria-labelledby="error-heading">
          <h2 id="error-heading" className="text-lg font-bold">Simular error</h2>
          {machine.activeError && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#804d40] bg-[#35231f] p-3">
              <p className="text-sm text-[#ffb29b]">{machine.activeError.code} · {machine.activeError.title}</p>
              <button type="button" className={button} disabled={pending} onClick={() => void updateMachine({ active_error: null })}>Quitar error</button>
            </div>
          )}
          <fieldset disabled={pending || !machine.supportsSimulation} className="mt-4 space-y-3 text-sm disabled:opacity-60">
            <label className="block">
              Error predefinido
              <select
                className={input}
                value={ERRORS.includes(draftError) ? draftError.code : ""}
                onChange={(event) => setDraftError(ERRORS.find((error) => error.code === event.target.value) ?? EMPTY_ERROR)}
              >
                {ERRORS.map(({ code, title }) => <option key={code} value={code}>{title} · {code}</option>)}
                <option value="">Personalizado</option>
              </select>
            </label>
            <div className="grid grid-cols-[minmax(4.5rem,1fr)_3fr] gap-2">
              <label>Código<input className={input} maxLength={12} value={draftError.code} onChange={(event) => setDraftError({ ...draftError, code: event.target.value })} /></label>
              <label>Título<input className={input} maxLength={80} value={draftError.title} onChange={(event) => setDraftError({ ...draftError, title: event.target.value })} /></label>
            </div>
            <label className="block">Instrucción para el usuario<textarea className={input} rows={2} maxLength={240} value={draftError.message} onChange={(event) => setDraftError({ ...draftError, message: event.target.value })} /></label>
            <button type="button" className={primary} disabled={!errorDraftComplete} onClick={publishError}>
              {machine.activeError ? "Reemplazar error" : "Mostrar error en el panel"}
            </button>
          </fieldset>
        </section>

        <section className={card} aria-labelledby="program-heading">
          <h2 id="program-heading" className="text-lg font-bold">Programas de la perilla</h2>
          {lastProgram && <p className="mt-1 text-sm text-text">Último programa aplicado · {lastProgram}</p>}
          <div className="mt-4 flex flex-wrap gap-2">
            {PROGRAMS.map((program) => (
              <button key={program.label} type="button" className={button} disabled={pending} onClick={() => void applyProgram(program)}>{program.label}</button>
            ))}
          </div>
        </section>

        <section className={card} aria-labelledby="settings-heading">
          <h2 id="settings-heading" className="text-lg font-bold">Ajustes del ciclo</h2>
          <fieldset disabled={pending} className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            <form className="flex items-end gap-2 sm:col-span-2" onSubmit={async (event) => {
              event.preventDefault();
              if (validDuration && await updateMachine({ estimated_cycle_duration: duration }, { duration: true })) {
                setDraftDuration(null);
              }
            }}>
              <label className="flex-1">Duración (minutos)
                <input type="number" min={0} step={1} required className={input} value={durationInput} onChange={(event) => setDraftDuration(event.target.value)} />
              </label>
              <button className={button} disabled={!validDuration || draftDuration === null}>Guardar</button>
            </form>
            <label>Temperatura
              <select className={input} value={machine.temperature} onChange={(event) => void updateMachine({ temperature: Number(event.target.value) })}>
                {Object.values(Temperature).filter((value) => typeof value === "number").map((value) => <option key={value} value={value}>{value}°</option>)}
              </select>
            </label>
            <label>Centrifugado
              <select className={input} value={machine.centrifuge} onChange={(event) => void updateMachine({ centrifuge: Number(event.target.value) })}>
                {Object.values(Centrifuge).filter((value) => typeof value === "number").map((value) => <option key={value} value={value}>{value} rpm</option>)}
              </select>
            </label>
            <label>Suciedad
              <select className={input} value={machine.dirtiness} onChange={(event) => void updateMachine({ dirtiness: event.target.value })}>
                {Object.values(Dirtiness).map((value) => <option key={value} value={value}>{value}</option>)}
              </select>
            </label>
          </fieldset>
        </section>
      </div>
    </div>
  );
}
