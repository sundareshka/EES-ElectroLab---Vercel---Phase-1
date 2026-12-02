import { jsPDF } from "jspdf";
import type { Circuit, Result } from "./model";
import type { Sample } from "./store";
import { catalog } from "./model";
export function download(content: string, type: string, name: string) {
  const u = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement("a");
  a.href = u;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 1000);
}
export function exportProject(circuit: Circuit) {
  download(
    JSON.stringify({ app: "EES ElectroLab", version: 1, circuit }, null, 2),
    "application/json",
    "ees-electrolab-project.json",
  );
}
export function exportCSV(samples: Sample[]) {
  download(
    "time_s,supply_voltage_V,supply_current_mA,supply_power_W\n" +
      samples
        .map((s) => `${s.time},${s.voltage},${s.current},${s.power}`)
        .join("\n"),
    "text/csv",
    "ees-electrolab-readings.csv",
  );
}
export function report(
  c: Circuit,
  r: Result,
  samples: Sample[],
  title: string,
  faults: { id: string; message: string }[],
) {
  const pdf = new jsPDF();
  let y = 23;
  const line = (text: string, size = 11) => {
    pdf.setFontSize(size);
    const lines = pdf.splitTextToSize(text, 170);
    if (y + lines.length * 6 > 280) {
      pdf.addPage();
      y = 22;
    }
    pdf.text(lines, 20, y);
    y += lines.length * 6 + 3;
  };
  pdf.setTextColor("#123b39");
  line("EES ElectroLab", 23);
  line("From Elysium Embedded School", 11);
  y += 5;
  line("LABORATORY REPORT", 15);
  line(title, 15);
  line(new Date().toLocaleString());
  line(
    "Browser prototype | Ideal DC models; not a substitute for hardware validation.",
  );
  line("Student: ____________________  Class: ____________________");
  line("Circuit configuration", 14);
  for (const p of c.parts)
    line(
      `${p.id} | ${catalog.find((x) => x.kind === p.kind)?.name} | ${p.value} ${catalog.find((x) => x.kind === p.kind)?.unit.replace("Ω", "ohm")} ${p.kind === "switch" ? (p.closed ? "closed" : "open") : ""}`,
    );
  line(`${c.wires.length} pin-to-pin connections`);
  for (const w of c.wires) line(`${w.from} -> ${w.to}`);
  line("Calculated DC readings (paused values retained)", 14);
  for (const [id, v] of Object.entries(r.readings))
    line(
      `${id}: ${v.voltage.toFixed(3)} V | ${(v.current * 1000).toFixed(3)} mA | ${v.power.toFixed(4)} W`,
    );
  if (faults.length) {
    line("Observed faults", 14);
    for (const f of faults) line(`${f.id}: ${f.message}`);
  }
  for (const w of r.warnings) line(w);
  line(`Recorded data: ${samples.length} samples (maximum 600, 1 Hz)`, 14);
  if (samples.length) {
    line("Time (s) | Supply (V) | Current (mA) | Power (W)");
    for (const s of samples)
      line(
        `${s.time} | ${s.voltage.toFixed(3)} | ${s.current.toFixed(3)} | ${s.power.toFixed(4)}`,
        9,
      );
  }
  line("Observations and conclusion", 14);
  line("________________________________________________________");
  line("________________________________________________________");
  pdf.save("EES-ElectroLab-report.pdf");
}
