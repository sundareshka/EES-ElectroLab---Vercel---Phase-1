import { create } from "zustand";
import { persist } from "zustand/middleware";
import { catalog, demo, validateCircuit } from "./model";
import type { Circuit, Kind, Result } from "./model";
export type Sample = {
  time: number;
  voltage: number;
  current: number;
  power: number;
};
type State = {
  circuit: Circuit;
  past: Circuit[];
  future: Circuit[];
  selected: string | null;
  mode: "select" | "wire";
  wireStart: string | null;
  wireColor: string;
  running: boolean;
  result: Result;
  failed: string[];
  faults: { id: string; message: string }[];
  observed: boolean;
  experiment: string;
  guided: boolean;
  step: number;
  completed: boolean;
  answer: number;
  samples: Sample[];
  logging: boolean;
  reduced: boolean;
  quality: "low" | "medium" | "high";
  change: (c: Circuit) => void;
  add: (kind: Kind, x?: number, z?: number) => void;
  update: (id: string, patch: Partial<Circuit["parts"][number]>) => void;
  remove: () => void;
  undo: () => void;
  redo: () => void;
  connect: (a: string, b: string) => void;
  clickPin: (id: string) => void;
  load: (id: string, guided?: boolean) => void;
  resetDamage: () => void;
  set: (patch: Partial<State>) => void;
};
const emptyResult: Result = {
  readings: {},
  nodes: {},
  warnings: [],
  faults: [],
  supplyCurrent: 0,
};
export const useLab = create<State>()(
  persist(
    (set, get) => ({
      circuit: demo(),
      past: [],
      future: [],
      selected: "R1",
      mode: "select",
      wireStart: null,
      wireColor: "#f17668",
      running: false,
      result: emptyResult,
      failed: [],
      faults: [],
      observed: false,
      experiment: "led",
      guided: false,
      step: 0,
      completed: false,
      answer: 0,
      samples: [],
      logging: false,
      reduced:
        typeof matchMedia !== "undefined" &&
        matchMedia("(prefers-reduced-motion: reduce)").matches,
      quality: "medium",
      set: (patch) => set(patch),
      change: (c) => {
        if (validateCircuit(c))
          set((s) => ({
            circuit: c,
            past: [...s.past.slice(-29), s.circuit],
            future: [],
          }));
      },
      add: (kind, x, z) => {
        const s = get();
        if (s.circuit.parts.length >= 40) return;
        const info = catalog.find((c) => c.kind === kind)!;
        const id = `${kind[0].toUpperCase()}${Date.now().toString(36)}`;
        const index = s.circuit.parts.length;
        const p = {
          id,
          kind,
          x: x ?? -3 + (index % 3) * 3,
          z: z ?? -2 + (Math.floor(index / 3) % 3) * 2,
          rotation: 0,
          value: info.value,
          closed: kind === "switch" ? false : undefined,
        };
        s.change({ ...s.circuit, parts: [...s.circuit.parts, p] });
        set({ selected: id });
      },
      update: (id, patch) =>
        get().change({
          ...get().circuit,
          parts: get().circuit.parts.map((p) =>
            p.id === id ? { ...p, ...patch } : p,
          ),
        }),
      remove: () => {
        const s = get();
        s.change({
          parts: s.circuit.parts.filter((p) => p.id !== s.selected),
          wires: s.circuit.wires.filter(
            (w) =>
              w.id !== s.selected &&
              !w.from.startsWith(s.selected + ":") &&
              !w.to.startsWith(s.selected + ":"),
          ),
        });
        set({ selected: null });
      },
      undo: () =>
        set((s) =>
          s.past.length
            ? {
                circuit: s.past.at(-1)!,
                past: s.past.slice(0, -1),
                future: [s.circuit, ...s.future],
              }
            : {},
        ),
      redo: () =>
        set((s) =>
          s.future.length
            ? {
                circuit: s.future[0],
                past: [...s.past, s.circuit],
                future: s.future.slice(1),
              }
            : {},
        ),
      connect: (a, b) => {
        const s = get();
        if (
          a === b ||
          s.circuit.wires.length >= 100 ||
          s.circuit.wires.some(
            (w) => (w.from === a && w.to === b) || (w.from === b && w.to === a),
          )
        )
          return;
        s.change({
          ...s.circuit,
          wires: [
            ...s.circuit.wires,
            {
              id: `w${Date.now().toString(36)}`,
              from: a,
              to: b,
              color: s.wireColor,
            },
          ],
        });
        set({ wireStart: null });
      },
      clickPin: (id) => {
        const s = get();
        if (s.mode !== "wire") return;
        if (s.wireStart) s.connect(s.wireStart, id);
        else set({ wireStart: id });
      },
      load: (id, guided = false) => {
        set({
          circuit: guided ? { parts: [], wires: [] } : demo(id),
          past: [],
          future: [],
          selected: null,
          failed: [],
          faults: [],
          running: false,
          observed: false,
          experiment: id,
          guided,
          step: 0,
          completed: false,
          answer: 0,
          samples: [],
          logging: false,
          wireStart: null,
        });
      },
      resetDamage: () => set({ failed: [], faults: [], running: false }),
    }),
    {
      name: "ees-electrolab-v1",
      version: 1,
      partialize: (s) => ({
        circuit: s.circuit,
        experiment: s.experiment,
        guided: s.guided,
        step: s.step,
        completed: s.completed,
        answer: s.answer,
        observed: s.observed,
        failed: s.failed,
        faults: s.faults,
        samples: s.samples,
        reduced: s.reduced,
        quality: s.quality,
      }),
      merge: (saved, current) => {
        const s = saved as Partial<State>;
        if (!s || !validateCircuit(s.circuit)) return current;
        return {
          ...current,
          circuit: s.circuit,
          experiment: ["led", "ohm", "divider"].includes(s.experiment ?? "")
            ? s.experiment!
            : "led",
          guided: !!s.guided,
          step: Math.max(0, Math.min(5, Number(s.step) || 0)),
          completed: !!s.completed,
          answer: Number(s.answer) || 0,
          observed: !!s.observed,
          failed: Array.isArray(s.failed)
            ? s.failed.filter((x) => typeof x === "string")
            : [],
          faults: Array.isArray(s.faults)
            ? s.faults.filter(
                (f) =>
                  f &&
                  typeof f.id === "string" &&
                  typeof f.message === "string",
              )
            : [],
          samples: Array.isArray(s.samples)
            ? s.samples
                .filter(
                  (p) =>
                    p &&
                    [p.time, p.voltage, p.current, p.power].every(
                      Number.isFinite,
                    ),
                )
                .slice(-600)
            : [],
          reduced: typeof s.reduced === "boolean" ? s.reduced : current.reduced,
          quality: ["low", "medium", "high"].includes(s.quality ?? "")
            ? s.quality!
            : current.quality,
        };
      },
    },
  ),
);
