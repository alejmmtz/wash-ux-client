export enum Dirtiness {
  ligera = "ligera",
  normal = "normal",
  alta = "alta",
  intensa = "intensa",
}

export enum MachineState {
  apagada = "apagada",
  esperando = "esperando",
  ejecucion = "ejecucion",
  pausada = "pausada",
  finalizada = "finalizada",
  detenida = "detenida",
}

export enum Temperature {
  fria = 10,
  normal = 20,
  tibia = 40,
  caliente = 60,
  alta = 90,
}

export enum Centrifuge {
  no = 0,
  bajo = 400,
  medio = 800,
  alto = 1200,
  super = 1400,
}

export type WashError = {
  code: string;
  title: string;
  message: string;
};

export type WashUIType = {
  id: number;
  estimatedCycleDuration: number;
  temperature: Temperature;
  centrifuge: Centrifuge;
  dirtiness: Dirtiness;
  kidsSafe: boolean;
  machineState: MachineState;
  supportsSimulation: boolean;
  cycleEndsAt: string | null;
  pausedSeconds: number | null;
  activeError: WashError | null;
};
