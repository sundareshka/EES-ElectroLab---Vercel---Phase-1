import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import type { ReactNode } from "react";
import {
  Activity,
  ArrowDownToLine,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Box,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Cpu,
  Download,
  FileText,
  FlaskConical,
  FolderOpen,
  Home,
  Lightbulb,
  Maximize,
  MousePointer2,
  Move,
  Pause,
  Play,
  Plus,
  Radio,
  Redo2,
  RotateCcw,
  RotateCw,
  Search,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
  Users,
  X,
  Zap,
} from "lucide-react";
import katex from "katex";
import "katex/dist/katex.min.css";
import { useLab } from "./store";
import { catalog, validateCircuit } from "./model";
import type { Result } from "./model";
import { experiments, steps } from "./content";
import { exportCSV, exportProject, report } from "./export";
const Workbench = lazy(() => import("./Workbench"));
function Formula({ value }: { value: string }) {
  return (
    <div
      className="formula"
      dangerouslySetInnerHTML={{
        __html: katex.renderToString(value, {
          throwOnError: false,
          displayMode: true,
        }),
      }}
    />
  );
}
function Modal({
  title,
  children,
  onClose,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  onClose: () => void;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.activeElement as HTMLElement;
    ref.current?.focus();
    const listener = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "Tab") {
        const els = ref.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled),input,select,[tabindex="0"]',
        );
        if (!els?.length) return;
        const first = els[0],
          last = els[els.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", listener);
    return () => {
      document.removeEventListener("keydown", listener);
      previous?.focus();
    };
  }, [onClose]);
  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        className={`modal ${wide ? "wide" : ""}`}
      >
        <header>
          <div>
            <span className="eyebrow">EES ELECTROLAB</span>
            <h2>{title}</h2>
          </div>
          <button
            className="icon-button"
            aria-label="Close dialog"
            onClick={onClose}
          >
            <X size={21} />
          </button>
        </header>
        {children}
      </div>
    </div>
  );
}
function Engine() {
  const circuit = useLab((s) => s.circuit),
    failed = useLab((s) => s.failed),
    running = useLab((s) => s.running);
  const worker = useRef<Worker | null>(null),
    version = useRef(0);
  useEffect(() => {
    const w = new Worker(new URL("./solver.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.current = w;
    w.onmessage = (e: MessageEvent<{ result: Result; version: number }>) => {
      if (e.data.version !== version.current) return;
      const s = useLab.getState(),
        r = e.data.result;
      s.set({ result: r });
      if (s.running && r.faults.length) {
        const ids = r.faults
          .map((f) => f.id)
          .filter(
            (id) =>
              s.circuit.parts.find((p) => p.id === id)?.kind !== "battery",
          );
        if (
          ids.some((id) => !s.failed.includes(id)) ||
          r.faults.some(
            (f) =>
              !s.faults.some((x) => x.id === f.id && x.message === f.message),
          )
        )
          s.set({
            failed: [...new Set([...s.failed, ...ids])],
            faults: [
              ...s.faults.filter((f) => !r.faults.some((x) => x.id === f.id)),
              ...r.faults,
            ],
            observed:
              s.observed ||
              r.faults.some(
                (f) =>
                  s.circuit.parts.find((p) => p.id === f.id)?.kind === "led",
              ),
          });
      }
    };
    return () => {
      w.terminate();
      worker.current = null;
    };
  }, []);
  useEffect(() => {
    version.current++;
    worker.current?.postMessage({ circuit, failed, version: version.current });
  }, [circuit, failed, running]);
  useEffect(() => {
    const interval = setInterval(() => {
      const s = useLab.getState();
      if (!s.logging || !s.running) return;
      const battery = s.circuit.parts.find((p) => p.kind === "battery");
      const r = battery ? s.result.readings[battery.id] : undefined;
      s.set({
        samples: [
          ...s.samples.slice(-599),
          {
            time: s.samples.length ? s.samples.at(-1)!.time + 1 : 0,
            voltage: r?.voltage ?? 0,
            current: (r?.current ?? 0) * 1000,
            power: r?.power ?? 0,
          },
        ],
      });
    }, 1000);
    return () => clearInterval(interval);
  }, []);
  return null;
}
function CircuitEditor() {
  const s = useLab();
  const [from, setFrom] = useState(""),
    [to, setTo] = useState("");
  const pins = s.circuit.parts.flatMap((p) =>
    catalog
      .find((c) => c.kind === p.kind)!
      .pins.map((label, i) => ({
        id: `${p.id}:${i}`,
        label: `${p.id} · ${label}`,
      })),
  );
  return (
    <div className="circuit-editor">
      <div className="section-heading">
        CONNECTIONS <span>{s.circuit.wires.length} wires</span>
      </div>
      <p className="muted small">
        Connections are explicit pin-to-pin nets. Breadboard holes are visual
        guides in this prototype.
      </p>
      <label className="wire-color-control">
        Wire colour
        <input
          type="color"
          aria-label="Wire colour"
          value={s.wireColor}
          onChange={(e) => s.set({ wireColor: e.target.value })}
        />
      </label>
      <label>
        From
        <select value={from} onChange={(e) => setFrom(e.target.value)}>
          <option value="">Choose a pin</option>
          {pins.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <label>
        To
        <select value={to} onChange={(e) => setTo(e.target.value)}>
          <option value="">Choose a pin</option>
          {pins.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>
      <button
        className="button secondary full"
        disabled={!from || !to || from === to}
        onClick={() => s.connect(from, to)}
      >
        <Plus size={15} /> Connect pins
      </button>
      <div className="wire-list">
        {s.circuit.wires.map((w) => (
          <div key={w.id}>
            <i style={{ background: w.color }} />
            <span>
              {w.from} → {w.to}
            </span>
            <button
              className="icon-button"
              aria-label={`Delete wire ${w.id}`}
              onClick={() =>
                s.change({
                  ...s.circuit,
                  wires: s.circuit.wires.filter((x) => x.id !== w.id),
                })
              }
            >
              <X size={14} />
            </button>
          </div>
        ))}
      </div>
      <div className="section-heading">
        COMPONENTS <span>{s.circuit.parts.length} / 40</span>
      </div>
      {s.circuit.parts.map((p) => (
        <button
          key={p.id}
          className="part-row"
          onClick={() => s.set({ selected: p.id })}
        >
          <span>
            {p.id} · {catalog.find((c) => c.kind === p.kind)?.name}
          </span>
          <ChevronRight size={14} />
        </button>
      ))}
    </div>
  );
}
function Inspector({ onMove }: { onMove: () => void }) {
  const s = useLab();
  const p = s.circuit.parts.find((p) => p.id === s.selected);
  if (!p) return null;
  const info = catalog.find((c) => c.kind === p.kind)!;
  const r = s.result.readings[p.id];
  return (
    <section className="inspector">
      <div className="section-heading">
        <span>
          <Settings2 size={13} /> COMPONENT INSPECTOR
        </span>
        <button
          className="icon-button"
          aria-label="Deselect component"
          onClick={() => s.set({ selected: null })}
        >
          <X size={14} />
        </button>
      </div>
      <div className="inspector-name">
        <span>{info.name}</span>
        <code>{p.id}</code>
      </div>
      {["resistor", "battery"].includes(p.kind) && (
        <>
          <label className="value-label">
            {p.kind === "resistor" ? "Resistance" : "Supply voltage"}
            <div>
              <input
                aria-label={
                  p.kind === "resistor"
                    ? "Resistance in ohms"
                    : "Supply voltage in volts"
                }
                type="number"
                min={p.kind === "resistor" ? 1 : 1}
                max={p.kind === "resistor" ? 1000000 : 12}
                step={p.kind === "resistor" ? 1 : 0.1}
                value={p.value}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (
                    v >= (p.kind === "resistor" ? 1 : 1) &&
                    v <= (p.kind === "resistor" ? 1e6 : 12)
                  )
                    s.update(p.id, { value: v });
                }}
              />
              {info.unit}
            </div>
          </label>
          <input
            aria-label={`Adjust ${info.name}`}
            type="range"
            min={p.kind === "resistor" ? 10 : 1}
            max={p.kind === "resistor" ? 2000 : 12}
            step={p.kind === "resistor" ? 10 : 0.1}
            value={p.value}
            onChange={(e) => s.update(p.id, { value: Number(e.target.value) })}
          />
        </>
      )}
      {p.kind === "led" && (
        <p className="small muted">
          Anode (+) to cathode (−). Forward voltage 2 V; maximum current 20 mA.
          Damage latches until reset.
        </p>
      )}
      {p.kind === "switch" && (
        <button
          className={`button full ${p.closed ? "primary" : "secondary"}`}
          onClick={() => s.update(p.id, { closed: !p.closed })}
        >
          {p.closed
            ? "Switch closed · click to open"
            : "Switch open · click to close"}
        </button>
      )}
      <div className="inspector-readings">
        <span>
          {(r?.voltage ?? 0).toFixed(2)} <small>V</small>
        </span>
        <span>
          {((r?.current ?? 0) * 1000).toFixed(2)} <small>mA</small>
        </span>
        <span>
          {((r?.power ?? 0) * 1000).toFixed(1)} <small>mW</small>
        </span>
      </div>
      <div className="inspector-actions">
        <button onClick={onMove}>
          <Move size={13} />
          Move
        </button>
        <button
          onClick={() => s.update(p.id, { rotation: (p.rotation + 90) % 360 })}
        >
          <RotateCw size={13} />
          Rotate
        </button>
        <button onClick={s.remove}>
          <Trash2 size={13} />
          Delete
        </button>
      </div>
    </section>
  );
}
function DataView() {
  const s = useLab(),
    max = Math.max(1, ...s.samples.map((x) => x.current));
  return (
    <>
      <div className="notice">
        <Activity size={19} />
        <div>
          <strong>Measurements, not guesswork.</strong>
          <p>
            Supply readings sampled at 1 Hz while the simulation and recording
            are running. The latest 600 samples stay in this browser.
          </p>
        </div>
      </div>
      <div className="data-actions">
        <button
          className={`button ${s.logging ? "danger" : "primary"}`}
          onClick={() => s.set({ logging: !s.logging })}
        >
          {s.logging ? <Pause size={16} /> : <Radio size={16} />}{" "}
          {s.logging ? "Stop recording" : "Start recording"}
        </button>
        <button
          className="button secondary"
          disabled={!s.samples.length}
          onClick={() => exportCSV(s.samples)}
        >
          <Download size={16} />
          CSV
        </button>
        <button
          className="button secondary"
          disabled={!s.samples.length}
          onClick={() => s.set({ samples: [] })}
        >
          Clear data
        </button>
        <span className="muted small">
          {s.samples.length} samples ·{" "}
          {s.running ? "simulation running" : "simulation paused"}
        </span>
      </div>
      <div className="plot">
        <div className="section-heading">
          SUPPLY CURRENT <span>mA</span>
        </div>
        {s.samples.length > 1 ? (
          <svg
            viewBox="0 0 600 150"
            role="img"
            aria-label="Recorded supply current over time"
          >
            <path
              d="M0 145H600 M0 75H600 M0 5H600"
              stroke="#dbe6e0"
              fill="none"
            />
            <polyline
              points={s.samples
                .map(
                  (v, i) =>
                    `${(i / (s.samples.length - 1)) * 600},${145 - (v.current / max) * 135}`,
                )
                .join(" ")}
              fill="none"
              stroke="#188c75"
              strokeWidth="2.5"
            />
          </svg>
        ) : (
          <div className="empty-chart">
            <Activity size={30} />
            <p>Start the simulation and record to see your measurements.</p>
          </div>
        )}
        <div className="plot-axis">
          <span>0 mA</span>
          <span>Peak {max.toFixed(2)} mA · time →</span>
        </div>
      </div>
      <div className="table-scroll">
        <table>
          <thead>
            <tr>
              <th>Time (s)</th>
              <th>Voltage (V)</th>
              <th>Current (mA)</th>
              <th>Power (W)</th>
            </tr>
          </thead>
          <tbody>
            {s.samples
              .slice(-30)
              .reverse()
              .map((p, i) => (
                <tr key={i}>
                  <td>{p.time}</td>
                  <td>{p.voltage.toFixed(3)}</td>
                  <td>{p.current.toFixed(3)}</td>
                  <td>{p.power.toFixed(4)}</td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">
        Table shows the latest 30 samples. CSV and PDF include every retained
        sample. Pausing stops collection; resumed recording continues the sample
        index.
      </p>
    </>
  );
}
export default function App() {
  const s = useLab();
  const [modal, setModal] = useState<string | null>(null),
    [tab, setTab] = useState("Overview"),
    [query, setQuery] = useState(""),
    [voltage, setVoltage] = useState(false),
    [moving, setMoving] = useState(false),
    [cameraKey, setCameraKey] = useState(0),
    [attempts, setAttempts] = useState(0),
    [notice, setNotice] = useState("");
  const importRef = useRef<HTMLInputElement>(null);
  const current =
      experiments.find((e) => e.id === s.experiment) ?? experiments[0],
    step = steps[s.step];
  const battery = s.circuit.parts.find((p) => p.kind === "battery");
  const total = battery ? s.result.readings[battery.id] : undefined;
  const led = s.circuit.parts.find((p) => p.kind === "led");
  const ledCurrent = led ? (s.result.readings[led.id]?.current ?? 0) : 0;
  const passed = step.check(
    s.circuit,
    s.result,
    s.running,
    s.observed,
    s.answer,
  );
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (
        ["INPUT", "SELECT", "TEXTAREA"].includes(
          (e.target as HTMLElement).tagName,
        ) ||
        modal
      )
        return;
      if (e.key === "Escape") {
        s.set({ wireStart: null, mode: "select" });
        setMoving(false);
      }
      if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        s.remove();
      }
      if ((e.ctrlKey || e.metaKey) && e.key === "z") {
        e.preventDefault();
        if (e.shiftKey) s.redo();
        else s.undo();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [modal, s]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 4500);
    return () => clearTimeout(timer);
  }, [notice]);
  const load = (id: string, guided = false) => {
    if (
      s.circuit.parts.length &&
      !window.confirm(
        "Load this experiment? This replaces the current circuit and recorded data. Export your project first to keep a copy.",
      )
    )
      return;
    s.load(id, guided);
    setModal(null);
    setTab("Overview");
    setAttempts(0);
  };
  const pdf = () =>
    report(s.circuit, s.result, s.samples, current.title, s.faults);
  const close = useCallback(() => setModal(null), []);
  return (
    <div className="app">
      <Engine />
      <aside className="rail">
        <button
          className="brand-mark"
          aria-label="EES ElectroLab home"
          onClick={() => {
            setModal(null);
            setCameraKey((k) => k + 1);
          }}
        >
          <Zap size={25} fill="currentColor" />
        </button>
        <div className="rail-nav">
          {[
            { id: null, icon: Home, label: "Workbench" },
            { id: "experiments", icon: FlaskConical, label: "Experiments" },
            { id: "components", icon: Box, label: "Components" },
            { id: "data", icon: Activity, label: "Data log" },
            { id: "workspace", icon: Users, label: "Workspace" },
          ].map((n) => (
            <button
              key={n.label}
              title={n.label}
              aria-label={n.label}
              className={modal === n.id ? "active" : ""}
              onClick={() => setModal(n.id)}
            >
              <n.icon size={21} />
              <span>{n.label}</span>
            </button>
          ))}
        </div>
        <button
          className="rail-bottom"
          title="Settings"
          aria-label="Settings"
          onClick={() => setModal("settings")}
        >
          <Settings2 size={22} />
        </button>
        <div className="avatar">SK</div>
      </aside>
      <div className="app-main">
        <header className="topbar">
          <div className="brand">
            <strong>
              EES <span>ElectroLab</span>
              <i>3D</i>
            </strong>
            <small>From Elysium Embedded School</small>
          </div>
          <div className="top-divider" />
          <div className="phase">
            <span className="status-dot" />
            Phase 01 <span>Basic electronics</span>
          </div>
          <div className="topbar-right">
            <span className="saved">
              <CheckCircle2 size={14} /> Saved locally
            </span>
            <button className="button secondary export-button" onClick={pdf}>
              <ArrowDownToLine size={16} />
              Export report
            </button>
            <button className="guest" onClick={() => setModal("workspace")}>
              <span>G</span>Guest lab
            </button>
          </div>
        </header>
        <main>
          <div className="page-heading">
            <div>
              <div className="breadcrumb">
                MY WORKSPACE <ChevronRight size={12} />{" "}
                {s.guided ? "GUIDED LAB" : "VIRTUAL LAB"}
              </div>
              <h1>
                {s.guided
                  ? "Light an LED with a resistor"
                  : current.title + " lab"}
                <span className="beta">PROTOTYPE</span>
              </h1>
              <p>
                A little curiosity. A few connections. Endless possibilities.
              </p>
            </div>
            <button
              className="button secondary"
              onClick={() => setModal("experiments")}
            >
              <BookOpen size={16} />
              Explore experiments <ArrowRight size={15} />
            </button>
          </div>
          <div className="lab-layout">
            <section className="bench-column">
              <div className="bench-card">
                <div className="bench-toolbar">
                  <div className="tool-group">
                    <button
                      title="Select (Escape)"
                      aria-label="Select mode"
                      className={s.mode === "select" && !moving ? "chosen" : ""}
                      onClick={() => {
                        s.set({ mode: "select", wireStart: null });
                        setMoving(false);
                      }}
                    >
                      <MousePointer2 size={17} />
                    </button>
                    <button
                      title="Connect pins"
                      aria-label="Wire mode"
                      className={s.mode === "wire" ? "chosen" : ""}
                      onClick={() => {
                        s.set({ mode: "wire" });
                        setTab("Circuit");
                      }}
                    >
                      <Activity size={17} />
                      <span>Wire</span>
                    </button>
                    <span className="toolbar-divider" />
                    <button
                      title="Undo"
                      aria-label="Undo"
                      disabled={!s.past.length}
                      onClick={s.undo}
                    >
                      <Undo2 size={17} />
                    </button>
                    <button
                      title="Redo"
                      aria-label="Redo"
                      disabled={!s.future.length}
                      onClick={s.redo}
                    >
                      <Redo2 size={17} />
                    </button>
                  </div>
                  <div className="simulation-controls">
                    <span
                      className={`simulation-status ${s.running ? "running" : ""}`}
                    >
                      <i />
                      {s.running ? "Live simulation" : "Simulation paused"}
                    </span>
                    <button
                      title="Reset damaged components"
                      aria-label="Reset damaged components"
                      onClick={s.resetDamage}
                    >
                      <RotateCcw size={16} />
                    </button>
                    <button
                      className="run-button"
                      onClick={() => s.set({ running: !s.running })}
                    >
                      {s.running ? (
                        <Pause size={14} fill="currentColor" />
                      ) : (
                        <Play size={14} fill="currentColor" />
                      )}
                      {s.running ? "Pause" : "Run simulation"}
                    </button>
                  </div>
                </div>
                <div className={`canvas-wrap ${moving ? "moving" : ""}`}>
                  <Suspense
                    fallback={
                      <div className="canvas-error">
                        Preparing your 3D workbench…
                      </div>
                    }
                  >
                    <Workbench
                      voltage={voltage}
                      moving={moving}
                      onMoved={() => setMoving(false)}
                      cameraKey={cameraKey}
                    />
                  </Suspense>
                  <div className="bench-badge">
                    <span className="status-dot" />
                    WEBGL 2 <span>•</span> DC SANDBOX
                  </div>
                  <div className="view-tools">
                    <button
                      title="Reset camera"
                      aria-label="Reset camera"
                      onClick={() => setCameraKey((k) => k + 1)}
                    >
                      <Maximize size={16} />
                    </button>
                    <button
                      title="Toggle voltage map"
                      aria-label="Toggle voltage map"
                      className={voltage ? "chosen" : ""}
                      onClick={() => setVoltage(!voltage)}
                    >
                      <Zap size={16} />
                    </button>
                  </div>
                  {(moving || s.mode === "wire") && (
                    <div className="canvas-instruction">
                      {moving
                        ? "Click a location on the board to move the selected component."
                        : s.wireStart
                          ? `From ${s.wireStart} — choose the destination pin`
                          : "Click two copper pins to connect them. Escape to exit."}
                    </div>
                  )}
                  <div className="bench-footer">
                    <span>
                      <Move size={13} /> Drag to orbit <i /> Right-drag to pan{" "}
                      <i /> Scroll to zoom
                    </span>
                    <span>IDEAL DC MODEL</span>
                  </div>
                </div>
                <div className="readings-bar">
                  <div>
                    <span>
                      <Zap size={14} /> SUPPLY VOLTAGE
                    </span>
                    <strong>
                      {(total?.voltage ?? battery?.value ?? 0).toFixed(2)}
                      <small>V</small>
                    </strong>
                    <em>
                      {s.running
                        ? "Live calculated reading"
                        : "Calculated preview"}
                    </em>
                  </div>
                  <div>
                    <span>
                      <Activity size={14} /> CIRCUIT CURRENT
                    </span>
                    <strong>
                      {((total?.current ?? 0) * 1000).toFixed(2)}
                      <small>mA</small>
                    </strong>
                    <em>
                      {s.failed.length
                        ? "Damaged component · open loop"
                        : s.result.warnings.length
                          ? "Check circuit connections"
                          : "Conventional current flow"}
                    </em>
                  </div>
                  <div>
                    <span>
                      <Radio size={14} /> POWER DRAW
                    </span>
                    <strong>
                      {((total?.power ?? 0) * 1000).toFixed(1)}
                      <small>mW</small>
                    </strong>
                    <em>At the DC supply</em>
                  </div>
                  <button
                    className={`record-button ${s.logging ? "recording" : ""}`}
                    onClick={() => s.set({ logging: !s.logging })}
                  >
                    <span />
                    {s.logging ? "Recording" : "Log data"}
                    <small>{s.samples.length} samples</small>
                  </button>
                </div>
              </div>
              <section className="tray">
                <div className="tray-heading">
                  <div>
                    <Box size={16} />
                    <h2>Component tray</h2>
                    <span>{catalog.length} available</span>
                  </div>
                  <button onClick={() => setModal("components")}>
                    View library <ArrowRight size={14} />
                  </button>
                </div>
                <div className="tray-items">
                  {catalog.map((c) => (
                    <div
                      className={`tray-item ${c.kind}`}
                      key={c.kind}
                      draggable
                      onDragStart={(e) =>
                        e.dataTransfer.setData("application/electrolab", c.kind)
                      }
                    >
                      <div className="component-illustration">
                        <span className={`part-art ${c.kind}`}>
                          {c.kind === "battery"
                            ? "9V"
                            : c.kind === "switch"
                              ? ""
                              : " "}
                        </span>
                      </div>
                      <div>
                        <strong>{c.name}</strong>
                        <small>{c.detail}</small>
                      </div>
                      <button
                        aria-label={`Add ${c.name}`}
                        title={`Add ${c.name} to bench`}
                        disabled={s.circuit.parts.length >= 40}
                        onClick={() => s.add(c.kind)}
                      >
                        <Plus size={16} />
                      </button>
                    </div>
                  ))}
                </div>
                <p>
                  <MousePointer2 size={12} /> Drag a component onto the board,
                  or tap + to place it.
                </p>
              </section>
              <div className="learning-note">
                <div className="note-icon">
                  <Lightbulb size={20} />
                </div>
                <div>
                  <strong>Small component. Big responsibility.</strong>
                  <p>
                    A resistor limits current to protect your LED. Try changing
                    its value and watch the circuit respond.
                  </p>
                </div>
                <button
                  aria-label="Open live maths"
                  onClick={() => setTab("Maths")}
                >
                  <ArrowRight size={18} />
                </button>
              </div>
            </section>
            <aside className="lesson-panel">
              <div className="lesson-top">
                <div className="lesson-icon">
                  <FlaskConical size={21} />
                </div>
                <div>
                  <span className="eyebrow">LEARN BY DOING</span>
                  <h2>
                    {s.guided ? "Your guided experiment" : "The learning lab"}
                  </h2>
                </div>
                <span className="lesson-number">01</span>
              </div>
              <div className="tabs" role="tablist" aria-label="Learning panel">
                {["Overview", "Circuit", "Maths"].map((t) => (
                  <button
                    key={t}
                    role="tab"
                    aria-selected={tab === t}
                    onClick={() => setTab(t)}
                  >
                    {t}
                  </button>
                ))}
              </div>
              <div className="lesson-body" role="tabpanel" aria-label={tab}>
                {tab === "Overview" && (
                  <>
                    <div className="lesson-cover">
                      <div className="cover-circuit">
                        <span className="cover-dot" />
                        <Activity size={66} strokeWidth={1} />
                        <Lightbulb size={44} strokeWidth={1.3} />
                      </div>
                      <span>
                        EXPERIMENT{" "}
                        {current.id === "led"
                          ? "01"
                          : current.id === "ohm"
                            ? "02"
                            : "04"}{" "}
                        / BASIC ELECTRONICS
                      </span>
                    </div>
                    <div className="lesson-meta">
                      <span>
                        <span className="status-dot" />
                        {current.level}
                      </span>
                      <span>◷ {current.time}</span>
                    </div>
                    <h3>
                      {current.id === "led"
                        ? "Light an LED with a resistor"
                        : current.title}
                    </h3>
                    <p className="lesson-description">{current.description}</p>
                    {!s.guided && (
                      <>
                        <div className="objectives">
                          <strong>WHAT YOU’LL DISCOVER</strong>
                          <p>
                            <Check size={14} />
                            How voltage drives current through a circuit
                          </p>
                          <p>
                            <Check size={14} />
                            How resistance changes electrical behaviour
                          </p>
                          <p>
                            <Check size={14} />
                            How to measure, record and explain results
                          </p>
                        </div>
                        {current.id === "led" ? (
                          <button
                            className="button primary full"
                            onClick={() => load("led", true)}
                          >
                            Start guided experiment <ArrowRight size={15} />
                          </button>
                        ) : (
                          <div className="notice compact">
                            <Lightbulb size={18} />
                            <p>
                              Open exploration: adjust resistor values in the
                              inspector, then compare the live Maths tab.
                            </p>
                          </div>
                        )}
                        <button
                          className="text-button full"
                          onClick={() => setTab("Circuit")}
                        >
                          Explore this circuit <ChevronRight size={14} />
                        </button>
                      </>
                    )}
                    {s.guided && (
                      <div className="guided">
                        <div className="step-label">
                          <span>
                            {s.completed
                              ? "EXPERIMENT COMPLETE"
                              : `STEP ${s.step + 1} OF ${steps.length}`}
                          </span>
                          <span>
                            {Math.round(((s.completed ? 6 : s.step) / 6) * 100)}
                            %
                          </span>
                        </div>
                        <div className="progress">
                          <i
                            style={{
                              width: `${((s.completed ? 6 : s.step) / 6) * 100}%`,
                            }}
                          />
                        </div>
                        {s.completed ? (
                          <div className="completion">
                            <CheckCircle2 size={32} />
                            <h4>You’ve completed your first circuit.</h4>
                            <p>
                              Your progress is saved in this browser. Reset the
                              damaged parts and export a report to document your
                              learning.
                            </p>
                            <button
                              className="button primary full"
                              onClick={pdf}
                            >
                              Download lab report
                            </button>
                          </div>
                        ) : (
                          <>
                            <h4>{step.title}</h4>
                            <p>{step.instruction}</p>
                            {s.step === 5 && (
                              <label>
                                Minimum safe resistance (Ω)
                                <input
                                  type="number"
                                  min="0"
                                  value={s.answer || ""}
                                  placeholder="Enter your calculation"
                                  onChange={(e) =>
                                    s.set({ answer: Number(e.target.value) })
                                  }
                                />
                              </label>
                            )}
                            {attempts >= 2 && (
                              <div className="hint">
                                <Lightbulb size={15} />
                                {step.hint}
                              </div>
                            )}
                            <div
                              className={`check-state ${passed ? "passed" : ""}`}
                            >
                              {passed ? (
                                <CheckCircle2 size={14} />
                              ) : (
                                <CircleHelp size={14} />
                              )}{" "}
                              {passed
                                ? "Check passed. Ready to continue."
                                : "Complete the circuit check to continue."}
                            </div>
                            <div className="step-actions">
                              <button
                                className="icon-button"
                                aria-label="Previous lesson step"
                                disabled={s.step === 0}
                                onClick={() => {
                                  s.set({ step: s.step - 1 });
                                  setAttempts(0);
                                }}
                              >
                                <ArrowLeft size={17} />
                              </button>
                              <button
                                className="button primary"
                                onClick={() => {
                                  if (!passed) {
                                    setAttempts((a) => a + 1);
                                    return;
                                  }
                                  if (s.step === 5) s.set({ completed: true });
                                  else s.set({ step: s.step + 1 });
                                  setAttempts(0);
                                }}
                              >
                                {passed
                                  ? s.step === 5
                                    ? "Finish experiment"
                                    : "Next step"
                                  : "Check my work"}
                                <ArrowRight size={15} />
                              </button>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                  </>
                )}
                {tab === "Circuit" && <CircuitEditor />}
                {tab === "Maths" && (
                  <div className="math-content">
                    <span className="eyebrow">THE SCIENCE BEHIND THE GLOW</span>
                    <h3>Let’s do the maths.</h3>
                    {current.id === "divider" ? (
                      <>
                        <Formula value="V_{out}=V_s\frac{R_2}{R_1+R_2}" />
                        <p>
                          Output voltage is measured across R2. Change either
                          resistor to adjust the split.
                        </p>
                      </>
                    ) : (
                      <>
                        <Formula
                          value={
                            current.id === "ohm"
                              ? "I=\\frac{V}{R}"
                              : "I=\\frac{V_s-V_f}{R}"
                          }
                        />
                        <p>
                          {current.id === "ohm"
                            ? "Current equals voltage divided by resistance."
                            : "The resistor takes the voltage left over after the LED’s forward drop."}
                        </p>
                      </>
                    )}
                    <div className="math-values">
                      <span>
                        Supply voltage <b>{battery?.value ?? 0} V</b>
                      </span>
                      {current.id === "led" && (
                        <span>
                          LED forward voltage <b>2.00 V</b>
                        </span>
                      )}
                      <span>
                        Resistance R1{" "}
                        <b>
                          {s.circuit.parts.find((p) => p.kind === "resistor")
                            ?.value ?? 0}{" "}
                          Ω
                        </b>
                      </span>
                      <span>
                        Calculated supply current{" "}
                        <b>{((total?.current ?? 0) * 1000).toFixed(3)} mA</b>
                      </span>
                      {current.id === "divider" && (
                        <span>
                          Vout across R2{" "}
                          <b>
                            {Math.abs(
                              s.result.readings.R2?.voltage ?? 0,
                            ).toFixed(3)}{" "}
                            V
                          </b>
                        </span>
                      )}
                    </div>
                    <Formula value="P=I^2R" />
                    <p>
                      Resistors in this prototype are rated at 0.25 W. Above
                      that, a fault is reported.
                    </p>
                    <div className="notice compact">
                      <ShieldCheck size={19} />
                      <p>
                        <strong>Protect the LED</strong>
                        <br />
                        At 9 V: Rmin = (9 − 2) / 0.020 = 350 Ω. The next
                        standard value is 390 Ω.
                      </p>
                    </div>
                    <div className="small muted">
                      Solver: nodal DC analysis; constant-drop LED and ideal
                      source. No transient, thermal or transistor models in this
                      release.
                    </div>
                  </div>
                )}
              </div>
              <Inspector
                onMove={() => {
                  setMoving(true);
                  s.set({ mode: "select" });
                }}
              />
              <div className="panel-footer">
                <ShieldCheck size={14} />
                <span>A safe space to experiment. No real smoke.</span>
              </div>
            </aside>
          </div>
          {(s.faults.length > 0 || s.result.warnings.length > 0) && (
            <section
              className={`feedback ${s.faults.length ? "fault" : ""}`}
              role="status"
            >
              <Lightbulb size={18} />
              <div>
                {s.faults.length
                  ? s.faults.map((f) => (
                      <p key={f.id}>
                        <strong>{f.id}:</strong> {f.message}
                      </p>
                    ))
                  : s.result.warnings.map((w) => <p key={w}>{w}</p>)}
              </div>
              {s.faults.length > 0 && (
                <button className="button secondary" onClick={s.resetDamage}>
                  Reset damaged parts
                </button>
              )}
            </section>
          )}
          <footer className="page-footer">
            <span>
              <span className="status-dot" />
              Explore. Connect. Simulate. Innovate.
            </span>
            <span>
              Local prototype · {s.circuit.parts.length} components ·{" "}
              {s.circuit.wires.length} connections
              {led && s.running
                ? ` · LED ${(ledCurrent * 1000).toFixed(2)} mA`
                : ""}
            </span>
            <button onClick={() => setModal("help")}>
              <CircleHelp size={14} />
              Lab guide
            </button>
          </footer>
        </main>
      </div>
      {notice && (
        <div className="toast" role="status">
          <CheckCircle2 size={17} />
          {notice}
        </div>
      )}
      {modal && (
        <Modal
          title={
            modal === "experiments"
              ? "Find your next discovery"
              : modal === "components"
                ? "Your component library"
                : modal === "data"
                  ? "Data & observations"
                  : modal === "workspace"
                    ? "Project workspace"
                    : modal === "settings"
                      ? "Make the lab yours"
                      : "Welcome to your virtual lab"
          }
          wide={["experiments", "data", "components"].includes(modal)}
          onClose={close}
        >
          {modal === "experiments" && (
            <>
              <p className="modal-intro">
                Three interactive DC explorations. The remaining Phase 1
                experiments are shown as planned, not implemented.
              </p>
              <div className="experiment-grid">
                {experiments.map((e, i) => (
                  <button
                    key={e.id}
                    disabled={!e.ready}
                    className="experiment-card"
                    onClick={() => load(e.id)}
                  >
                    <div className="experiment-card-top">
                      <span>{String(i + 1).padStart(2, "0")}</span>
                      <FlaskConical size={26} />
                      {!e.ready && <small>PLANNED</small>}
                    </div>
                    <span className="eyebrow">{e.topic}</span>
                    <h3>{e.title}</h3>
                    <p>{e.description}</p>
                    <div>
                      <span>{e.time}</span>
                      <span>{e.ready ? "Open lab →" : "Coming later"}</span>
                    </div>
                  </button>
                ))}
              </div>
            </>
          )}
          {modal === "components" && (
            <>
              <p className="modal-intro">
                Four procedural, simulated components. The PDD’s full
                50-component library is not yet implemented.
              </p>
              <div className="search-field">
                <Search size={17} />
                <input
                  aria-label="Search components"
                  placeholder="Search components…"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
              <div className="library-grid">
                {catalog
                  .filter((c) =>
                    `${c.name} ${c.detail}`
                      .toLowerCase()
                      .includes(query.toLowerCase()),
                  )
                  .map((c) => (
                    <article key={c.kind}>
                      <div className="library-art">
                        <span className={`part-art ${c.kind}`}>
                          {c.kind === "battery" ? "9V" : ""}
                        </span>
                      </div>
                      <span className="eyebrow">BASIC ELECTRONICS</span>
                      <h3>{c.name}</h3>
                      <p>{c.detail}</p>
                      <p className="small muted">Pins: {c.pins.join(" / ")}</p>
                      <button
                        className="button secondary full"
                        disabled={s.circuit.parts.length >= 40}
                        onClick={() => {
                          s.add(c.kind);
                          setModal(null);
                        }}
                      >
                        <Plus size={15} />
                        Add to bench
                      </button>
                    </article>
                  ))}
              </div>
              {!catalog.some((c) =>
                `${c.name} ${c.detail}`
                  .toLowerCase()
                  .includes(query.toLowerCase()),
              ) && <p>No matching components. Try “LED” or “resistor”.</p>}
            </>
          )}
          {modal === "data" && <DataView />}
          {modal === "workspace" && (
            <>
              <div className="notice">
                <FolderOpen size={25} />
                <div>
                  <strong>Your circuit. Ready to pass along.</strong>
                  <p>
                    Export a project file for another student to import and
                    edit. This is asynchronous file sharing, not live
                    collaboration.
                  </p>
                </div>
              </div>
              <div className="workspace-stats">
                <span>
                  <strong>{s.circuit.parts.length}</strong>components
                </span>
                <span>
                  <strong>{s.circuit.wires.length}</strong>connections
                </span>
                <span>
                  <strong>{s.samples.length}</strong>data points
                </span>
              </div>
              <div className="workspace-actions">
                <button
                  className="button primary"
                  onClick={() => exportProject(s.circuit)}
                >
                  <Download size={16} />
                  Export project JSON
                </button>
                <button
                  className="button secondary"
                  onClick={() => importRef.current?.click()}
                >
                  <Upload size={16} />
                  Import project
                </button>
                <button className="button secondary" onClick={pdf}>
                  <FileText size={16} />
                  Export PDF report
                </button>
              </div>
              <input
                type="file"
                accept=".json,application/json"
                hidden
                ref={importRef}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  try {
                    if (file.size > 200000)
                      throw Error("Project file must be smaller than 200 KB.");
                    const data = JSON.parse(await file.text());
                    if (
                      data.app !== "EES ElectroLab" ||
                      data.version !== 1 ||
                      !validateCircuit(data.circuit)
                    )
                      throw Error(
                        "This is not a valid EES ElectroLab v1 project.",
                      );
                    if (
                      !window.confirm(
                        "Replace your current circuit and clear its lesson progress and recorded data?",
                      )
                    )
                      return;
                    s.load("led");
                    s.change(data.circuit);
                    setNotice("Project imported. Ready to explore.");
                    setModal(null);
                  } catch (err) {
                    setNotice(
                      err instanceof Error
                        ? err.message
                        : "Unable to import project.",
                    );
                  }
                }}
              />
              <div className="roadmap-note">
                <Users size={22} />
                <div>
                  <h4>Cloud collaboration is not connected</h4>
                  <p>
                    Accounts, shared live projects, class batches, trainer
                    dashboards and cloud sync need a configured backend and
                    access-control testing. No student information is collected
                    in this local release.
                  </p>
                </div>
              </div>
              <button
                className="text-button"
                onClick={() => {
                  if (
                    confirm(
                      "Clear the bench and current recordings? Export first to keep a copy.",
                    )
                  ) {
                    s.load("led", true);
                    s.set({ guided: false });
                    setModal(null);
                  }
                }}
              >
                <Plus size={15} />
                New empty circuit
              </button>
            </>
          )}
          {modal === "settings" && (
            <div className="settings-content">
              <label>
                Graphics quality
                <select
                  value={s.quality}
                  onChange={(e) =>
                    s.set({ quality: e.target.value as typeof s.quality })
                  }
                >
                  <option value="low">Low · no shadows</option>
                  <option value="medium">Medium · balanced</option>
                  <option value="high">High · higher resolution</option>
                </select>
              </label>
              <label className="checkbox-label">
                <input
                  type="checkbox"
                  checked={s.reduced}
                  onChange={(e) => s.set({ reduced: e.target.checked })}
                />
                Reduced motion · static flow particles
              </label>
              <p className="muted small">
                Reduced motion uses your system preference on first visit. No
                automatic performance benchmark is implemented.
              </p>
              <h3>Keyboard & mouse</h3>
              <dl>
                <dt>Escape</dt>
                <dd>Select mode / cancel wiring</dd>
                <dt>Delete</dt>
                <dd>Remove selected component</dd>
                <dt>Ctrl / ⌘ + Z</dt>
                <dd>Undo edit</dd>
                <dt>Ctrl / ⌘ + Shift + Z</dt>
                <dd>Redo edit</dd>
                <dt>Left drag / touch</dt>
                <dd>Orbit the workbench</dd>
                <dt>Right drag / two fingers</dt>
                <dd>Pan the workbench</dd>
                <dt>Scroll / pinch</dt>
                <dd>Zoom in and out</dd>
              </dl>
              <p className="small muted">
                For keyboard-only building, add components with + and connect
                them using the Circuit tab. All circuit data and lesson progress
                are stored only in this browser.
              </p>
            </div>
          )}
          {modal === "help" && (
            <div className="help-content">
              <div className="notice">
                <Sparkles size={22} />
                <p>
                  Start with the sample LED circuit or choose “Start guided
                  experiment” for a step-by-step build.
                </p>
              </div>
              {[
                [
                  "1",
                  "Place your components",
                  "Drag a part onto the board or use its + button. Click a part to adjust it in the inspector.",
                ],
                [
                  "2",
                  "Make your connections",
                  "Choose Wire mode, then click two copper pins. Or use the From / To selectors in the Circuit tab. Holes are visual only; connect the pins explicitly.",
                ],
                [
                  "3",
                  "Run, measure, understand",
                  "Press Run simulation. Try changing resistance or supply voltage. Reset damaged parts after a fault.",
                ],
                [
                  "4",
                  "Keep your discoveries",
                  "Record data at 1 Hz, download a CSV or PDF report, and share your circuit as a JSON project file.",
                ],
              ].map(([n, h, p]) => (
                <div className="help-step" key={n}>
                  <span>{n}</span>
                  <div>
                    <h3>{h}</h3>
                    <p>{p}</p>
                  </div>
                </div>
              ))}
              <div className="roadmap-note">
                <Cpu size={20} />
                <p>
                  This first release uses simplified DC models. Full breadboard
                  topology, 50 component models, advanced coursework, transient
                  simulation, assessments and cloud collaboration remain future
                  work. Physical-device behaviour will differ.
                </p>
              </div>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
