# EES ElectroLab
### From Elysium Embedded School

A browser-based electronics learning prototype, built with React 19, TypeScript, Vite, Three.js, React Three Fiber, Drei, Tailwind CSS and Zustand. No application account or backend is required.

## Run

```sh
npm ci
npm run dev
npm test
npm run build
```

Deploys as a static Vite application using `vercel.json`. `dist/` is the build output. No environment variables are needed. Browser requires WebGL 2 for 3D. Without it, HTML-based component editing, connection controls and readings remain accessible.

## Implemented

- Procedural resistor, red LED, adjustable DC supply and SPST switch; drag-and-drop placement or accessible Add buttons; select/move/rotate/delete; undo/redo.
- Explicit click-to-connect pin wiring with selectable wire colors. Keyboard-accessible From/To connection selectors in the Circuit tab.
- Web Worker nodal DC solver: ideal source (one per circuit), linear resistors, 0.05-ohm switch, 2 V constant-drop red LED with small series resistance. Per-part voltage/current/power; safe solver warnings. Source short, LED overcurrent and resistor overpower detection. Component damage latches until reset.
- Live current particles, voltage wire colors, LED emission, resistor heat tint and damaged-part appearance. These are simplified visual responses, not validated thermal or physical models.
- Six-step LED lesson with data-defined checks, hints after two failed checks and local progress. Additional open exploration circuits for Ohm's law and voltage division. Remaining seven PDD experiments explicitly marked planned.
- Local autosave, 1 Hz supply data logging (latest 600 samples), chart/table, CSV and PDF lab report. Reports include circuit connections, calculated readings, observed faults and retained logs.
- Validated JSON project import/export for asynchronous project sharing; not real-time collaboration. No credentials or student personal data collected.
- Responsive mobile layout, semantic controls, keyboard connection editing, reduced motion and manual graphics tiers.
- 19 automated reference, lesson-gating and input-validation tests.

## Scope and outstanding PDD requirements

This is a first-release prototype, **not the complete Phase 1 or formal G1 acceptance**. In particular, the breadboard is a visual placement surface: its holes and internal strips do not generate electrical nets. Connections must be made explicitly between component pins. Controls differ from the PDD in places, and performance/accessibility targets have not been formally measured.

Not implemented: all 50 component models and 20 feature pages; diode variants/transistors/capacitors/RC transients; physical multimeter probes; exploded-view and scrubbable principle animations; bloom post-processing; full staged failure sequences; 0.25x simulation and electron-flow selection; all ten gated lessons; quizzes and troubleshooting; cloud accounts/consent/batches/trainer tools; realtime collaboration; automated graphics benchmark; context-loss recovery; reference-device performance and UAT. A reload restores the last locally saved circuit, but context loss is not automatically handled.

Accounts and collaboration require a separate backend design, credentials configured by the owner, row-level authorization, privacy/guardian-consent implementation and security tests. No fake sign-in or live users are shown.

The original PDD prescribes implementing and accepting the first LED lesson before expanding the full component library. Formal SME review, full breadboard topology and acceptance testing remain necessary.

## Preview verification

The root route `/` is fully reachable signed out, using a prebuilt LED sample. To test:
1. Run simulation: expect about 17.95 mA at 9 V and 390 ohms.
2. Select R1, set resistance to 100 ohms while running: LED and resistor faults latch; reset damaged parts to recover.
3. Start data recording while running, open Data log, then export CSV/PDF.
4. Workspace exports/imports JSON; invalid files produce an error without replacing the circuit.
5. Start guided experiment (confirmation replaces the sample), add and wire parts using the six instructions. Checks block incorrect work; hints appear after two failed attempts.
6. Settings supports reduced motion; use the Circuit tab for keyboard-only wiring.

Local project data is stored under `ees-electrolab-v1` in localStorage. Browser storage can be cleared by the browser and is not a cloud backup. Recording is paused by default after refresh. Latest 600 samples are retained; export data before changing experiments. No external fonts, 3D assets or sign-in services are required.
