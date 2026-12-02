import type { Circuit, Result } from "./model";
export const experiments = [
  {
    id: "led",
    title: "Light an LED",
    description:
      "Build your first circuit and discover why a tiny resistor makes a big difference.",
    topic: "Fundamentals",
    time: "15 min",
    level: "Beginner",
    ready: true,
  },
  {
    id: "ohm",
    title: "Ohm’s law on the bench",
    description:
      "Change resistance and see the relationship between voltage and current.",
    topic: "DC circuits",
    time: "20 min",
    level: "Beginner",
    ready: true,
  },
  {
    id: "divider",
    title: "The voltage divider",
    description:
      "Split a supply voltage with two resistors. Explore the loaded node.",
    topic: "DC circuits",
    time: "20 min",
    level: "Intermediate",
    ready: true,
  },
  {
    id: "series",
    title: "Series & parallel resistors",
    description:
      "Compare equivalent resistance in different network arrangements.",
    topic: "DC circuits",
    time: "25 min",
    level: "Planned",
    ready: false,
  },
  {
    id: "rc",
    title: "Capacitor charge & discharge",
    description: "Explore time constants and first-order transient response.",
    topic: "Transients",
    time: "25 min",
    level: "Planned",
    ready: false,
  },
  {
    id: "diode",
    title: "The diode as a one-way valve",
    description: "Compare forward conduction and reverse blocking.",
    topic: "Semiconductors",
    time: "20 min",
    level: "Planned",
    ready: false,
  },
  {
    id: "zener",
    title: "Zener voltage regulation",
    description: "Keep a steady output as the input voltage changes.",
    topic: "Semiconductors",
    time: "30 min",
    level: "Planned",
    ready: false,
  },
  {
    id: "transistor",
    title: "Transistor as a switch",
    description: "Control a collector current with a small base current.",
    topic: "Semiconductors",
    time: "30 min",
    level: "Planned",
    ready: false,
  },
  {
    id: "ldr",
    title: "Light-activated LED",
    description: "Build a circuit that reacts to changing light levels.",
    topic: "Sensors",
    time: "30 min",
    level: "Planned",
    ready: false,
  },
  {
    id: "fault",
    title: "Find the fault",
    description:
      "Use measurements to diagnose three deliberately faulty circuits.",
    topic: "Troubleshooting",
    time: "30 min",
    level: "Planned",
    ready: false,
  },
];
export type Step = {
  title: string;
  instruction: string;
  hint: string;
  check: (
    c: Circuit,
    r: Result,
    running: boolean,
    observed: boolean,
    answer: number,
  ) => boolean;
};
function path(
  c: Circuit,
  a: string,
  b: string,
  throughSwitch = false,
): boolean {
  const edges = c.wires.map((w) => [w.from, w.to]);
  if (throughSwitch)
    for (const p of c.parts.filter((x) => x.kind === "switch"))
      edges.push([`${p.id}:0`, `${p.id}:1`]);
  const seen = new Set([a]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const [x, y] of edges) {
      if (seen.has(x) && !seen.has(y)) {
        seen.add(y);
        changed = true;
      }
      if (seen.has(y) && !seen.has(x)) {
        seen.add(x);
        changed = true;
      }
    }
  }
  return seen.has(b);
}
export const steps: Step[] = [
  {
    title: "Give your circuit a little light",
    instruction:
      "Add a red LED from the component tray. Drag it onto the board, or click Add to bench.",
    hint: "The LED is the red component in the tray. Its + pin is the anode.",
    check: (c) => c.parts.some((p) => p.kind === "led"),
  },
  {
    title: "Protect the LED",
    instruction:
      "Add a 390 Ω resistor. Use Wire mode to connect a resistor terminal to the LED anode (+).",
    hint: "Click Wire, then a resistor pin, then the LED’s + pin. You can also use the accessible connection controls below.",
    check: (c) =>
      c.parts.some(
        (r) =>
          r.kind === "resistor" &&
          c.parts.some(
            (d) =>
              d.kind === "led" &&
              [0, 1].some((s) => path(c, `${r.id}:${s}`, `${d.id}:0`)),
          ),
      ),
  },
  {
    title: "Connect the positive supply",
    instruction:
      "Add a 9 V supply and a switch. Connect supply + to switch input, then switch output to the resistor’s free lead.",
    hint: "Use three parts: DC supply, switch, and resistor. Select the switch to toggle it later.",
    check: (c) =>
      c.parts.some(
        (b) =>
          b.kind === "battery" &&
          c.parts.some(
            (s) =>
              s.kind === "switch" &&
              [0, 1].some(
                (t) =>
                  path(c, `${b.id}:0`, `${s.id}:${t}`) &&
                  c.parts.some(
                    (r) =>
                      r.kind === "resistor" &&
                      [0, 1].some((j) =>
                        path(c, `${s.id}:${1 - t}`, `${r.id}:${j}`),
                      ),
                  ),
              ),
          ),
      ),
  },
  {
    title: "Complete the loop",
    instruction:
      "Connect the LED cathode (−) to the supply ground (−). Your circuit now has a return path.",
    hint: "Choose the LED − pin, then the supply − pin. An open loop cannot carry current.",
    check: (c) =>
      c.parts.some(
        (d) =>
          d.kind === "led" &&
          c.parts.some(
            (b) => b.kind === "battery" && path(c, `${d.id}:1`, `${b.id}:1`),
          ),
      ),
  },
  {
    title: "Bring it to life",
    instruction:
      "Close the switch in the inspector and press Run simulation. The LED current must be between 5 and 20 mA.",
    hint: "At 9 V with a 2 V LED and 390 Ω resistor, current is about 17.9 mA.",
    check: (c, r, running) =>
      running &&
      c.parts.some(
        (p) =>
          p.kind === "led" &&
          (r.readings[p.id]?.current ?? 0) >= 0.005 &&
          (r.readings[p.id]?.current ?? 0) <= 0.02,
      ),
  },
  {
    title: "Learn from a safe virtual failure",
    instruction:
      "Lower the resistor to 100 Ω while running. Observe the fault, then calculate and enter the minimum safe resistance below.",
    hint: "R = (9 − 2) / 0.020 = 350 Ω. Choose 390 Ω as the next standard value. Reset damaged parts afterward.",
    check: (c, _r, _running, observed, answer) =>
      observed &&
      answer >=
        Math.max(
          350,
          ((c.parts.find((p) => p.kind === "battery")?.value ?? 9) - 2) / 0.02,
        ) &&
      answer <= 1e7,
  },
];
