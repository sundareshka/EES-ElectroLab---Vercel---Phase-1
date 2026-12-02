import { describe, it, expect } from "vitest";
import { solve } from "./solver";
import { demo, validateCircuit } from "./model";
import type { Circuit } from "./model";
import { steps } from "./content";
describe("DC reference circuits", () => {
  it("calculates LED series current within 1% of hand calculation", () => {
    const r = solve(demo());
    expect(r.readings.D1.current).toBeCloseTo(7 / 390, 4);
    expect(r.readings.R1.power).toBeCloseTo((7 / 390) ** 2 * 390, 3);
    expect(r.faults).toEqual([]);
  });
  it("solves Ohm law exactly", () => {
    const c = demo("ohm");
    c.parts[1].value = 1000;
    const r = solve(c);
    expect(r.supplyCurrent).toBeCloseTo(0.009, 8);
    expect(r.readings.R1.voltage).toBeCloseTo(9, 8);
  });
  it("solves the unloaded divider", () => {
    const r = solve(demo("divider"));
    expect(r.readings.R2.voltage).toBeCloseTo(4.5, 8);
    expect(r.supplyCurrent).toBeCloseTo(0.0045, 8);
  });
  it("returns zero current for an open switch", () => {
    const c = demo();
    c.parts.find((p) => p.kind === "switch")!.closed = false;
    const r = solve(c);
    expect(r.supplyCurrent).toBe(0);
    expect(r.readings.B1.voltage).toBe(9);
    expect(r.warnings.join()).toContain("Open circuit");
  });
  it("blocks a reverse-biased LED", () => {
    const c = demo();
    c.wires = c.wires.map((w) => ({
      ...w,
      from: w.from === "D1:1" ? "D1:0" : w.from,
      to: w.to === "D1:0" ? "D1:1" : w.to,
    }));
    expect(Math.abs(solve(c).readings.D1.current)).toBeLessThan(1e-6);
  });
  it("detects LED overcurrent and resistor overpower", () => {
    const c = demo();
    c.parts.find((p) => p.kind === "resistor")!.value = 100;
    const r = solve(c);
    expect(r.faults.map((f) => f.id)).toEqual(
      expect.arrayContaining(["D1", "R1"]),
    );
  });
  it("damaged LED stays open until reset", () => {
    expect(solve(demo(), ["D1"]).supplyCurrent).toBe(0);
    expect(solve(demo()).supplyCurrent).toBeGreaterThan(0.005);
  });
  it("detects supply short without returning Infinity", () => {
    const c = demo();
    c.wires.push({ id: "short", from: "B1:0", to: "B1:1", color: "#ffffff" });
    const r = solve(c);
    expect(r.faults[0].message).toContain("Short circuit");
    expect(r.supplyCurrent).toBe(0);
  });
  it("handles empty circuits and multiple sources", () => {
    expect(solve({ parts: [], wires: [] }).warnings.length).toBe(1);
    const c = demo();
    c.parts.push({ ...c.parts[0], id: "B2" });
    expect(solve(c).warnings[0]).toContain("one DC supply");
  });
  it("sums parallel branch currents", () => {
    const c = demo("ohm");
    c.parts[1].value = 1000;
    c.parts.push({ ...c.parts[1], id: "R2" });
    c.wires.push(
      { id: "w3", from: "B1:0", to: "R2:0", color: "#ffffff" },
      { id: "w4", from: "B1:1", to: "R2:1", color: "#ffffff" },
    );
    expect(solve(c).supplyCurrent).toBeCloseTo(0.018, 8);
  });
});
describe("guided LED checks", () => {
  const check = (
    i: number,
    c: Circuit,
    running = false,
    observed = false,
    answer = 0,
  ) => steps[i].check(c, solve(c), running, observed, answer);
  it("blocks every step on an empty bench", () => {
    for (let i = 0; i < 6; i++)
      expect(check(i, { parts: [], wires: [] })).toBe(false);
  });
  it("validates placement and connections in sample circuit", () => {
    for (let i = 0; i < 4; i++) expect(check(i, demo())).toBe(true);
  });
  it("does not accept unconnected resistor at step 2", () => {
    const c = demo();
    c.wires = [];
    expect(check(1, c)).toBe(false);
  });
  it("requires live safe LED current", () => {
    expect(check(4, demo(), false)).toBe(false);
    expect(check(4, demo(), true)).toBe(true);
    const c = demo();
    c.parts.find((p) => p.kind === "resistor")!.value = 100;
    expect(check(4, c, true)).toBe(false);
  });
  it("requires observed failure and minimum safe resistance", () => {
    expect(check(5, demo(), true, false, 390)).toBe(false);
    expect(check(5, demo(), true, true, 349)).toBe(false);
    expect(check(5, demo(), true, true, 350)).toBe(true);
  });
});
describe("project import validation", () => {
  it("accepts exported circuits", () =>
    expect(validateCircuit(JSON.parse(JSON.stringify(demo())))).toBe(true));
  it("rejects malformed or unsafe projects", () => {
    for (const d of [null, {}, { parts: [], wires: [{}] }])
      expect(validateCircuit(d)).toBe(false);
    const c = demo();
    c.parts[0].x = Infinity;
    expect(validateCircuit(c)).toBe(false);
  });
  it("rejects zero resistance and dangling pins", () => {
    const c = demo();
    c.parts.find((p) => p.kind === "resistor")!.value = 0;
    expect(validateCircuit(c)).toBe(false);
    const d = demo();
    d.wires[0].to = "missing:0";
    expect(validateCircuit(d)).toBe(false);
  });
  it("rejects duplicate IDs", () => {
    const c = demo();
    c.parts.push({ ...c.parts[0] });
    expect(validateCircuit(c)).toBe(false);
  });
});
