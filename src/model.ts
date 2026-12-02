export type Kind = "battery" | "resistor" | "led" | "switch";
export type Part = {
  id: string;
  kind: Kind;
  x: number;
  z: number;
  value: number;
  closed?: boolean;
  rotation: number;
};
export type Wire = { id: string; from: string; to: string; color: string };
export type Circuit = { parts: Part[]; wires: Wire[] };
export type Reading = { voltage: number; current: number; power: number };
export type Result = {
  readings: Record<string, Reading>;
  nodes: Record<string, number>;
  warnings: string[];
  faults: { id: string; message: string }[];
  supplyCurrent: number;
};
export const catalog: {
  kind: Kind;
  name: string;
  detail: string;
  unit: string;
  value: number;
  color: string;
  pins: [string, string];
}[] = [
  {
    kind: "resistor",
    name: "Resistor",
    detail: "Limits current · ¼ W",
    unit: "Ω",
    value: 390,
    color: "#c49a67",
    pins: ["A", "B"],
  },
  {
    kind: "led",
    name: "Red LED",
    detail: "2 V forward · 20 mA",
    unit: "V",
    value: 2,
    color: "#ff6568",
    pins: ["Anode +", "Cathode −"],
  },
  {
    kind: "battery",
    name: "DC supply",
    detail: "Adjustable · 1–12 V",
    unit: "V",
    value: 9,
    color: "#ffb74f",
    pins: ["Positive +", "Ground −"],
  },
  {
    kind: "switch",
    name: "SPST switch",
    detail: "Make or break a circuit",
    unit: "",
    value: 0,
    color: "#69cbb7",
    pins: ["Input", "Output"],
  },
];
export const pin = (id: string, side: number) => `${id}:${side}`;
export function pinPosition(p: Part, side: number): [number, number, number] {
  const a = (p.rotation * Math.PI) / 180;
  const d = side === 0 ? -1 : 1;
  return [p.x + d * Math.cos(a), 0.43, p.z + d * Math.sin(a)];
}
export function demo(kind = "led"): Circuit {
  const parts: Part[] = [
    { id: "B1", kind: "battery", x: -4, z: 1.8, value: 9, rotation: 90 },
    {
      id: "S1",
      kind: "switch",
      x: -3,
      z: -2,
      value: 0,
      closed: true,
      rotation: 0,
    },
    { id: "R1", kind: "resistor", x: 0, z: -2, value: 390, rotation: 0 },
    { id: "D1", kind: "led", x: 3, z: 0, value: 2, rotation: 90 },
  ];
  const wires: Wire[] = [
    { id: "w1", from: "B1:0", to: "S1:0", color: "#f17668" },
    { id: "w2", from: "S1:1", to: "R1:0", color: "#f17668" },
    { id: "w3", from: "R1:1", to: "D1:0", color: "#f6c86c" },
    { id: "w4", from: "D1:1", to: "B1:1", color: "#68b8d0" },
  ];
  if (kind === "ohm")
    return {
      parts: parts.filter((p) => ["B1", "R1"].includes(p.id)),
      wires: [
        { id: "w1", from: "B1:0", to: "R1:0", color: "#f17668" },
        { id: "w2", from: "R1:1", to: "B1:1", color: "#68b8d0" },
      ],
    };
  if (kind === "divider")
    return {
      parts: [
        parts[0],
        { ...parts[2], x: 0, z: -2, value: 1000 },
        { id: "R2", kind: "resistor", x: 3, z: 1, value: 1000, rotation: 90 },
      ],
      wires: [
        { id: "w1", from: "B1:0", to: "R1:0", color: "#f17668" },
        { id: "w2", from: "R1:1", to: "R2:0", color: "#f6c86c" },
        { id: "w3", from: "R2:1", to: "B1:1", color: "#68b8d0" },
      ],
    };
  return { parts, wires };
}
export function validateCircuit(data: unknown): data is Circuit {
  if (!data || typeof data !== "object") return false;
  const c = data as Circuit;
  if (
    !Array.isArray(c.parts) ||
    !Array.isArray(c.wires) ||
    c.parts.length > 40 ||
    c.wires.length > 100
  )
    return false;
  const ids = new Set<string>();
  for (const p of c.parts) {
    if (
      !p ||
      typeof p.id !== "string" ||
      !/^[A-Za-z0-9_-]{1,40}$/.test(p.id) ||
      ids.has(p.id) ||
      !catalog.some((x) => x.kind === p.kind) ||
      ![p.x, p.z, p.value, p.rotation].every(Number.isFinite) ||
      Math.abs(p.x) > 6 ||
      Math.abs(p.z) > 4 ||
      p.value < 0 ||
      p.value > 1e7 ||
      (p.kind === "resistor" && p.value < 1) ||
      (p.kind === "battery" && (p.value < 1 || p.value > 12)) ||
      (p.kind === "led" && (p.value < 1 || p.value > 4)) ||
      (p.closed !== undefined && typeof p.closed !== "boolean")
    )
      return false;
    ids.add(p.id);
  }
  const validPins = new Set(
    c.parts.flatMap((p) => [pin(p.id, 0), pin(p.id, 1)]),
  );
  const wireIds = new Set<string>();
  return c.wires.every(
    (w) =>
      w &&
      typeof w.id === "string" &&
      !wireIds.has(w.id) &&
      (wireIds.add(w.id), true) &&
      validPins.has(w.from) &&
      validPins.has(w.to) &&
      w.from !== w.to &&
      /^#[0-9a-f]{6}$/i.test(w.color),
  );
}
