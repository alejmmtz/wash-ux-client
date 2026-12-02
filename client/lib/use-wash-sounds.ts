"use client";

import { useCallback, useEffect, useRef } from "react";
import { MachineState, type WashUIType } from "@/app/type/WashUI";

const SOUND_FILES = {
  on: "/on.mp3",
  off: "/off.mp3",
  select: "/select.mp3",
  start: "/start.mp3",
} as const;

type WashSound = keyof typeof SOUND_FILES;

export function soundsForChange(previous: WashUIType, next: WashUIType): WashSound[] {
  if (previous.id !== next.id) return [];

  const stateChanged = previous.machineState !== next.machineState;
  const started = next.machineState === MachineState.ejecucion &&
    (stateChanged || (!previous.cycleEndsAt && !!next.cycleEndsAt));
  if (stateChanged && next.machineState === MachineState.apagada) return ["off"];
  if (stateChanged && previous.machineState === MachineState.apagada) {
    return started ? ["on", "start"] : ["on"];
  }
  if (started) return ["start"];

  if (
    previous.estimatedCycleDuration !== next.estimatedCycleDuration ||
    previous.temperature !== next.temperature ||
    previous.centrifuge !== next.centrifuge ||
    previous.dirtiness !== next.dirtiness ||
    previous.kidsSafe !== next.kidsSafe ||
    previous.activeError?.code !== next.activeError?.code ||
    previous.activeError?.title !== next.activeError?.title ||
    previous.activeError?.message !== next.activeError?.message ||
    (stateChanged && next.machineState !== MachineState.finalizada)
  ) {
    return ["select"];
  }

  return [];
}

export function useWashSounds(machine: WashUIType) {
  const previous = useRef(machine);
  const audio = useRef<{
    context: AudioContext;
    buffers: Map<WashSound, Promise<AudioBuffer | null>>;
  } | null>(null);

  useEffect(() => {
    function enableAudio() {
      if (!window.AudioContext) return;
      if (!audio.current) {
        const context = new AudioContext();
        const buffers = new Map<WashSound, Promise<AudioBuffer | null>>();
        for (const sound of Object.keys(SOUND_FILES) as WashSound[]) {
          const buffer = fetch(SOUND_FILES[sound])
            .then((response) => {
              if (!response.ok) throw new Error(`No se pudo cargar ${SOUND_FILES[sound]}`);
              return response.arrayBuffer();
            })
            .then((bytes) => context.decodeAudioData(bytes))
            .catch(() => null);
          buffers.set(sound, buffer);
        }
        audio.current = { context, buffers };
      }
      const { context } = audio.current;
      if (context.state !== "running") void context.resume().catch(() => {});
    }

    const gestures = ["pointerdown", "pointerup", "keydown", "click"] as const;
    for (const event of gestures) document.addEventListener(event, enableAudio, true);
    return () => {
      for (const event of gestures) document.removeEventListener(event, enableAudio, true);
      const context = audio.current?.context;
      audio.current = null;
      if (context) void context.close().catch(() => {});
    };
  }, []);

  const play = useCallback(async (sounds: WashSound[]) => {
    const player = audio.current;
    if (!player || !sounds.length) return;

    const { context, buffers } = player;
    const clips = await Promise.all(sounds.map((sound) => buffers.get(sound)));
    if (context.state !== "running") return;

    let time = context.currentTime;
    for (const clip of clips) {
      if (!clip) continue;
      const source = context.createBufferSource();
      source.buffer = clip;
      source.connect(context.destination);
      source.start(time);
      time += clip.duration;
    }
  }, []);

  useEffect(() => {
    const sounds = soundsForChange(previous.current, machine);
    previous.current = machine;
    void play(sounds);
  }, [machine, play]);

  return useCallback(() => void play(["select"]), [play]);
}
