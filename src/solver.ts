import type { Circuit, Result } from "./model";
import { pin } from "./model";
function gaussian(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let j = i + 1; j < n; j++)
      if (Math.abs(a[j][i]) > Math.abs(a[pivot][i])) pivot = j;
    if (Math.abs(a[pivot][i]) < 1e-14) return null;
    [a[i], a[pivot]] = [a[pivot], a[i]];
    [b[i], b[pivot]] = [b[pivot], b[i]];
    const d = a[i][i];
    for (let k = i; k < n; k++) a[i][k] /= d;
    b[i] /= d;
    for (let j = 0; j < n; j++)
      if (j !== i) {
        const f = a[j][i];
        for (let k = i; k < n; k++) a[j][k] -= f * a[i][k];
        b[j] -= f * b[i];
      }
  }
  return b;
}
export function solve(c: Circuit, failed: string[] = []): Result {
  const out: Result = {
    readings: {},
    nodes: {},
    warnings: [],
    faults: [],
    supplyCurrent: 0,
  };
  for (const p of c.parts)
    out.readings[p.id] = { voltage: 0, current: 0, power: 0 };
  const batteries = c.parts.filter((p) => p.kind === "battery");
  if (batteries.length !== 1) {
    out.warnings.push(
      batteries.length
        ? "Use one DC supply per circuit in this release."
        : "Add a DC supply to power your circuit.",
    );
    return out;
  }
  const parent = new Map<string, string>();
  const root = (s: string): string => {
    if (!parent.has(s)) parent.set(s, s);
    const p = parent.get(s)!;
    if (p === s) return s;
    const r = root(p);
    parent.set(s, r);
    return r;
  };
  for (const p of c.parts) {
    root(pin(p.id, 0));
    root(pin(p.id, 1));
  }
  for (const w of c.wires) parent.set(root(w.from), root(w.to));
  const battery = batteries[0],
    pos = root(pin(battery.id, 0)),
    neg = root(pin(battery.id, 1));
  if (pos === neg) {
    out.faults.push({
      id: battery.id,
      message:
        "Short circuit: the supply terminals are directly connected. Disconnect the wire before running.",
    });
    return out;
  }
  const branches = c.parts.filter(
    (p) =>
      p.kind !== "battery" &&
      !(p.kind === "switch" && !p.closed) &&
      !failed.includes(p.id),
  );
  const adj = new Map<string, string[]>();
  for (const p of branches) {
    const a = root(pin(p.id, 0)),
      b = root(pin(p.id, 1));
    adj.set(a, [...(adj.get(a) || []), b]);
    adj.set(b, [...(adj.get(b) || []), a]);
  }
  const reached = new Set<string>([neg]);
  const todo = [neg];
  while (todo.length) {
    const a = todo.pop()!;
    for (const b of adj.get(a) || [])
      if (!reached.has(b)) {
        reached.add(b);
        todo.push(b);
      }
  }
  out.nodes[pin(battery.id, 0)] = battery.value;
  out.readings[battery.id].voltage = battery.value;
  if (!reached.has(pos)) {
    out.warnings.push(
      "Open circuit — connect a complete path from positive to ground.",
    );
    return out;
  }
  const activeBranches = branches.filter(
    (p) => reached.has(root(pin(p.id, 0))) && reached.has(root(pin(p.id, 1))),
  );
  const unknown = [
    ...new Set([...reached].filter((n) => n !== pos && n !== neg)),
  ];
  const indices = new Map(unknown.map((n, i) => [n, i]));
  const diodes = activeBranches.filter((p) => p.kind === "led");
  const on = new Set(diodes.map((p) => p.id));
  let v = new Map<string, number>([
    [pos, battery.value],
    [neg, 0],
  ]);
  let converged = false;
  for (let iter = 0; iter < 40; iter++) {
    const a = unknown.map(() => unknown.map(() => 0));
    const b = unknown.map(() => 0);
    for (const p of activeBranches) {
      const n1 = root(pin(p.id, 0)),
        n2 = root(pin(p.id, 1));
      const r =
        p.kind === "resistor"
          ? p.value
          : p.kind === "switch"
            ? 0.05
            : on.has(p.id)
              ? 0.0001
              : 1e10;
      const g = 1 / r;
      const drop = p.kind === "led" && on.has(p.id) ? p.value : 0;
      for (const [n, other, sgn] of [
        [n1, n2, 1],
        [n2, n1, -1],
      ] as [string, string, number][]) {
        const i = indices.get(n);
        if (i === undefined) continue;
        a[i][i] += g;
        const j = indices.get(other);
        if (j !== undefined) a[i][j] -= g;
        else b[i] += g * (other === pos ? battery.value : 0);
        b[i] += sgn * g * drop;
      }
    }
    const result = gaussian(a, b);
    if (!result) {
      out.warnings.push("Floating nodes — connect all component terminals.");
      return out;
    }
    v = new Map([
      [pos, battery.value],
      [neg, 0],
      ...unknown.map((n, i) => [n, result[i]] as [string, number]),
    ]);
    let changed = false;
    for (const p of diodes) {
      const d = v.get(root(pin(p.id, 0)))! - v.get(root(pin(p.id, 1)))!;
      if (on.has(p.id) && d < p.value - 1e-7) {
        on.delete(p.id);
        changed = true;
      } else if (!on.has(p.id) && d > p.value + 1e-7) {
        on.add(p.id);
        changed = true;
      }
    }
    if (!changed) {
      converged = true;
      break;
    }
  }
  if (!converged) {
    out.warnings.push(
      "Solver did not converge. Simplify the circuit and try again.",
    );
    return out;
  }
  for (const p of c.parts)
    for (let s = 0; s < 2; s++)
      out.nodes[pin(p.id, s)] = v.get(root(pin(p.id, s))) ?? 0;
  for (const p of activeBranches) {
    const n1 = root(pin(p.id, 0)),
      n2 = root(pin(p.id, 1));
    const voltage = (v.get(n1) ?? 0) - (v.get(n2) ?? 0);
    const resistance =
      p.kind === "resistor"
        ? p.value
        : p.kind === "switch"
          ? 0.05
          : on.has(p.id)
            ? 0.0001
            : 1e10;
    const current =
      (voltage - (p.kind === "led" && on.has(p.id) ? p.value : 0)) / resistance;
    const power = Math.abs(voltage * current);
    out.readings[p.id] = { voltage, current, power };
    if (n1 === pos) out.supplyCurrent += current;
    if (n2 === pos) out.supplyCurrent -= current;
    if (p.kind === "led" && current > 0.0200001)
      out.faults.push({
        id: p.id,
        message: `LED over-current: ${(current * 1000).toFixed(1)} mA exceeds its 20 mA rating. Increase series resistance and reset damaged parts.`,
      });
    if (p.kind === "resistor" && power > 0.25)
      out.faults.push({
        id: p.id,
        message: `Resistor overload: ${power.toFixed(3)} W exceeds the 0.25 W rating. Increase resistance or reduce supply voltage.`,
      });
  }
  out.readings[battery.id] = {
    voltage: battery.value,
    current: out.supplyCurrent,
    power: battery.value * out.supplyCurrent,
  };
  if (
    c.parts.some(
      (p) =>
        p.kind !== "battery" &&
        (!reached.has(root(pin(p.id, 0))) || !reached.has(root(pin(p.id, 1)))),
    )
  )
    out.warnings.push(
      "Some components are disconnected from the powered circuit.",
    );
  return out;
}
