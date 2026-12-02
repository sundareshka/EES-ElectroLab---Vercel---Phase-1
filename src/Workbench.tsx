import { Component, useEffect, useLayoutEffect, useMemo, useRef } from "react";
import type { ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import type { ThreeEvent } from "@react-three/fiber";
import { Html, Line, OrbitControls, RoundedBox } from "@react-three/drei";
import * as THREE from "three";
import { useLab } from "./store";
import { pinPosition, catalog } from "./model";
import type { Part, Wire } from "./model";

class CanvasBoundary extends Component<
  { children: ReactNode },
  { error: boolean }
> {
  state = { error: false };
  static getDerivedStateFromError() {
    return { error: true };
  }
  render() {
    return this.state.error ? (
      <div className="canvas-error">
        <h3>3D graphics could not start</h3>
        <p>
          Enable WebGL 2 or hardware acceleration, then reload. Circuit editing
          and readings remain available in the Circuit tab.
        </p>
      </div>
    ) : (
      this.props.children
    );
  }
}
function Lead({
  a,
  b,
  color = "#a5afb0",
  radius = 0.045,
}: {
  a: number[];
  b: number[];
  color?: string;
  radius?: number;
}) {
  const av = new THREE.Vector3(...a),
    bv = new THREE.Vector3(...b),
    d = bv.clone().sub(av);
  return (
    <mesh
      position={av.clone().add(bv).multiplyScalar(0.5)}
      quaternion={new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        d.clone().normalize(),
      )}
    >
      <cylinderGeometry args={[radius, radius, d.length(), 10]} />
      <meshStandardMaterial color={color} metalness={0.75} roughness={0.24} />
    </mesh>
  );
}
function Holes() {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const o = new THREE.Object3D();
    let i = 0;
    for (let x = -5.7; x <= 5.71; x += 0.3)
      for (let z = -3; z <= 3.01; z += 0.3) {
        if (Math.abs(z) < 0.18 || (Math.abs(z) > 2.25 && Math.abs(z) < 2.55))
          continue;
        o.position.set(x, 0.255, z);
        o.updateMatrix();
        ref.current!.setMatrixAt(i++, o.matrix);
      }
    ref.current!.count = i;
    ref.current!.instanceMatrix.needsUpdate = true;
  }, []);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, 900]}>
      <cylinderGeometry args={[0.053, 0.053, 0.025, 8]} />
      <meshStandardMaterial color="#667a7b" roughness={0.95} />
    </instancedMesh>
  );
}
function Board({ moving, onMoved }: { moving: boolean; onMoved: () => void }) {
  const s = useLab();
  return (
    <group>
      <RoundedBox
        args={[13, 0.35, 8]}
        radius={0.18}
        position={[0, -0.05, 0]}
        receiveShadow
      >
        <meshStandardMaterial color="#f0f0df" roughness={0.7} />
      </RoundedBox>
      <mesh
        position={[0, 0.14, 0]}
        onClick={(e) => {
          if (moving && s.selected) {
            e.stopPropagation();
            s.update(s.selected, {
              x: Math.round(THREE.MathUtils.clamp(e.point.x, -5, 5) * 2) / 2,
              z: Math.round(THREE.MathUtils.clamp(e.point.z, -3, 3) * 2) / 2,
            });
            onMoved();
          }
        }}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <planeGeometry args={[12.8, 7.8]} />
        <meshStandardMaterial color="#f6f6e9" />
      </mesh>
      <Holes />
      <Line
        points={[
          [-6, 0.27, -3.35],
          [6, 0.27, -3.35],
        ]}
        color="#da7468"
        lineWidth={1.3}
      />
      <Line
        points={[
          [-6, 0.27, 3.35],
          [6, 0.27, 3.35],
        ]}
        color="#6ca9c8"
        lineWidth={1.3}
      />
      <Line
        points={[
          [-6, 0.27, 0],
          [6, 0.27, 0],
        ]}
        color="#d1d7ce"
        lineWidth={4}
      />
      <Html position={[-6, 0.3, -3.6]} center className="board-label">
        + &nbsp; EES • ELECTROLAB
      </Html>
      <Html position={[5.3, 0.3, 3.65]} center className="board-label">
        DC WORKBENCH
      </Html>
    </group>
  );
}
function Device({ p }: { p: Part }) {
  const s = useLab();
  const reading = s.result.readings[p.id];
  const failed = s.failed.includes(p.id);
  const lit =
    s.running &&
    !failed &&
    p.kind === "led" &&
    (reading?.current ?? 0) > 0.0001;
  const selected = s.selected === p.id;
  const click = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    s.set({ selected: p.id });
  };
  return (
    <group
      position={[p.x, 0.4, p.z]}
      rotation={[0, (-p.rotation * Math.PI) / 180, 0]}
    >
      {selected && (
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.09, 0]}>
          <ringGeometry args={[0.78, 0.83, 40]} />
          <meshBasicMaterial color="#2d9e8d" transparent opacity={0.7} />
        </mesh>
      )}
      <group
        onClick={click}
        onPointerOver={() => (document.body.style.cursor = "pointer")}
        onPointerOut={() => (document.body.style.cursor = "auto")}
      >
        <Lead a={[-1, 0, 0]} b={[-0.5, 0.24, 0]} />
        <Lead a={[0.5, 0.24, 0]} b={[1, 0, 0]} />
        {p.kind === "resistor" && (
          <group position={[0, 0.25, 0]}>
            <mesh rotation={[0, 0, Math.PI / 2]} castShadow>
              <cylinderGeometry args={[0.18, 0.18, 1.15, 20]} />
              <meshStandardMaterial
                color={
                  failed
                    ? "#3e352f"
                    : (reading?.power ?? 0) > 0.2 && s.running
                      ? "#ba683a"
                      : "#c7ab7d"
                }
                roughness={0.7}
              />
            </mesh>
            {["#cc803c", "#f2f0e5", "#714922", "#d9b352"].map((color, i) => (
              <mesh
                key={i}
                position={[-0.36 + i * 0.23, 0, 0]}
                rotation={[0, 0, Math.PI / 2]}
              >
                <cylinderGeometry args={[0.184, 0.184, 0.065, 20]} />
                <meshStandardMaterial color={color} />
              </mesh>
            ))}
          </group>
        )}
        {p.kind === "led" && (
          <group position={[0, 0.25, 0]}>
            <mesh position={[0, 0.25, 0]} castShadow>
              <sphereGeometry
                args={[0.32, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2]}
              />
              <meshStandardMaterial
                color={failed ? "#403b3a" : "#e74746"}
                transparent
                opacity={0.92}
                emissive={lit ? "#ff2424" : "#6d0b0b"}
                emissiveIntensity={
                  lit ? Math.min(3, (reading?.current ?? 0) * 150) : 0.1
                }
                roughness={0.18}
              />
            </mesh>
            <mesh position={[0, 0.08, 0]}>
              <cylinderGeometry args={[0.32, 0.32, 0.34, 24]} />
              <meshStandardMaterial
                color={failed ? "#403b3a" : "#ed5a57"}
                emissive={lit ? "#ff2020" : "#350c0c"}
                emissiveIntensity={lit ? 1.5 : 0.1}
                roughness={0.22}
              />
            </mesh>
            <mesh position={[0, -0.09, 0]}>
              <cylinderGeometry args={[0.37, 0.37, 0.08, 24]} />
              <meshStandardMaterial color="#b73532" />
            </mesh>
            {lit && (
              <pointLight color="#ff4c37" intensity={1.5} distance={2.5} />
            )}
          </group>
        )}
        {p.kind === "battery" && (
          <group>
            <RoundedBox
              args={[1.15, 0.85, 1.0]}
              radius={0.1}
              position={[0, 0.45, 0]}
              castShadow
            >
              <meshStandardMaterial color="#293a3e" roughness={0.48} />
            </RoundedBox>
            <RoundedBox
              args={[1.18, 0.32, 1.02]}
              radius={0.07}
              position={[0, 0.85, 0]}
            >
              <meshStandardMaterial
                color="#dfa64f"
                metalness={0.3}
                roughness={0.3}
              />
            </RoundedBox>
            <Html position={[0, 0.9, 0]} center className="battery-label">
              {p.value}V
            </Html>
          </group>
        )}
        {p.kind === "switch" && (
          <group>
            <RoundedBox
              args={[1.15, 0.34, 0.7]}
              radius={0.07}
              position={[0, 0.15, 0]}
              castShadow
            >
              <meshStandardMaterial color="#284b48" />
            </RoundedBox>
            <RoundedBox
              args={[0.43, 0.18, 0.48]}
              radius={0.035}
              position={[p.closed ? 0.25 : -0.25, 0.4, 0]}
            >
              <meshStandardMaterial color={p.closed ? "#76cbb5" : "#8c9c9c"} />
            </RoundedBox>
          </group>
        )}
      </group>
      {[0, 1].map((side) => (
        <group
          key={side}
          position={[side === 0 ? -1 : 1, 0.015, 0]}
          onClick={(e) => {
            e.stopPropagation();
            s.clickPin(`${p.id}:${side}`);
          }}
          onPointerOver={() =>
            (document.body.style.cursor =
              s.mode === "wire" ? "crosshair" : "pointer")
          }
          onPointerOut={() => (document.body.style.cursor = "auto")}
        >
          <mesh>
            <sphereGeometry args={[0.13, 14, 14]} />
            <meshStandardMaterial
              color={
                s.wireStart === `${p.id}:${side}`
                  ? "#ffe16b"
                  : side === 0
                    ? "#da9570"
                    : "#7195a5"
              }
              metalness={0.7}
              roughness={0.2}
            />
          </mesh>
          <Html
            position={[0, -0.03, side === 0 ? -0.28 : 0.28]}
            center
            className="pin-label"
          >
            {p.kind === "led" || p.kind === "battery"
              ? side === 0
                ? "+"
                : "−"
              : side === 0
                ? "A"
                : "B"}
          </Html>
        </group>
      ))}
      <Html
        position={[0, 1.2, 0]}
        center
        className={`part-label ${selected ? "active" : ""}`}
      >
        {catalog.find((c) => c.kind === p.kind)?.name}
        <span>
          {p.kind === "resistor"
            ? `${p.value} Ω`
            : p.kind === "battery"
              ? `${p.value} V`
              : p.kind === "switch"
                ? p.closed
                  ? "CLOSED"
                  : "OPEN"
                : "2 V · RED"}
        </span>
      </Html>
    </group>
  );
}
function Cable({ w, voltage }: { w: Wire; voltage: boolean }) {
  const s = useLab();
  const pa = s.circuit.parts.find((p) => w.from.startsWith(p.id + ":")),
    pb = s.circuit.parts.find((p) => w.to.startsWith(p.id + ":"));
  const start = pa ? pinPosition(pa, Number(w.from.split(":")[1])) : [0, 0, 0],
    end = pb ? pinPosition(pb, Number(w.to.split(":")[1])) : [0, 0, 0];
  const curve = useMemo(
    () =>
      new THREE.CatmullRomCurve3([
        new THREE.Vector3(...start),
        new THREE.Vector3(start[0], 0.9, start[2]),
        new THREE.Vector3(
          (start[0] + end[0]) / 2,
          1.05,
          (start[2] + end[2]) / 2,
        ),
        new THREE.Vector3(end[0], 0.9, end[2]),
        new THREE.Vector3(...end),
      ]),
    [...start, ...end],
  );
  const particles = useRef<THREE.InstancedMesh>(null);
  const current = pa ? Math.abs(s.result.readings[pa.id]?.current ?? 0) : 0;
  useFrame(({ clock }) => {
    if (!particles.current) return;
    const o = new THREE.Object3D();
    for (let i = 0; i < 5; i++) {
      const t =
        ((s.reduced ? 0 : clock.elapsedTime * Math.min(1, current * 25)) +
          i / 5) %
        1;
      o.position.copy(curve.getPointAt(t));
      o.updateMatrix();
      particles.current.setMatrixAt(i, o.matrix);
    }
    particles.current.instanceMatrix.needsUpdate = true;
  });
  if (!pa || !pb) return null;
  const v = s.result.nodes[w.from] ?? 0;
  const supply = s.circuit.parts.find((p) => p.kind === "battery")?.value ?? 9;
  const color =
    voltage && s.running
      ? new THREE.Color("#5d9fce").lerp(
          new THREE.Color("#ee8468"),
          THREE.MathUtils.clamp(v / supply, 0, 1),
        )
      : new THREE.Color(w.color);
  return (
    <group>
      <Line
        points={curve.getPoints(32)}
        color={color}
        lineWidth={s.selected === w.id ? 5 : 3}
        onClick={(e) => {
          e.stopPropagation();
          s.set({ selected: w.id });
        }}
      />
      {s.running && current > 0.00001 && (
        <instancedMesh ref={particles} args={[undefined, undefined, 5]}>
          <sphereGeometry args={[0.065, 8, 8]} />
          <meshBasicMaterial color="#fff5be" />
        </instancedMesh>
      )}
      {voltage && s.running && (
        <Html position={curve.getPointAt(0.5)} center className="voltage-label">
          {v.toFixed(2)} V
        </Html>
      )}
    </group>
  );
}
function DropTarget() {
  const { gl, camera } = useThree();
  useEffect(() => {
    const el = gl.domElement;
    const drag = (e: DragEvent) => e.preventDefault();
    const drop = (e: DragEvent) => {
      e.preventDefault();
      const kind = e.dataTransfer?.getData("application/electrolab");
      if (!catalog.some((c) => c.kind === kind)) return;
      const rect = el.getBoundingClientRect();
      const ray = new THREE.Raycaster();
      ray.setFromCamera(
        new THREE.Vector2(
          ((e.clientX - rect.left) / rect.width) * 2 - 1,
          (-(e.clientY - rect.top) / rect.height) * 2 + 1,
        ),
        camera,
      );
      const point = new THREE.Vector3();
      ray.ray.intersectPlane(
        new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.4),
        point,
      );
      useLab
        .getState()
        .add(
          kind as Part["kind"],
          Math.round(THREE.MathUtils.clamp(point.x, -5, 5) * 2) / 2,
          Math.round(THREE.MathUtils.clamp(point.z, -3, 3) * 2) / 2,
        );
    };
    el.addEventListener("dragover", drag);
    el.addEventListener("drop", drop);
    return () => {
      el.removeEventListener("dragover", drag);
      el.removeEventListener("drop", drop);
    };
  }, [gl, camera]);
  return null;
}
export default function Workbench({
  voltage,
  moving,
  onMoved,
  cameraKey,
}: {
  voltage: boolean;
  moving: boolean;
  onMoved: () => void;
  cameraKey: number;
}) {
  const s = useLab();
  const supported = useMemo(() => {
    try {
      return !!document.createElement("canvas").getContext("webgl2");
    } catch {
      return false;
    }
  }, []);
  return (
    <CanvasBoundary>
      {supported ? (
        <Canvas
          key={cameraKey}
          shadows={s.quality !== "low"}
          dpr={s.quality === "high" ? [1, 2] : [1, 1.5]}
          camera={{ position: [10, 12, 12], fov: 42 }}
          onCreated={({ gl }) => {
            gl.setClearColor("#e8eeeb");
          }}
        >
          <ambientLight intensity={1.6} />
          <hemisphereLight args={["#ffffff", "#8a9996", 1.3]} />
          <directionalLight
            position={[-4, 10, 5]}
            intensity={2.5}
            castShadow
            shadow-mapSize={[1024, 1024]}
            shadow-camera-left={-12}
            shadow-camera-right={12}
            shadow-camera-top={12}
            shadow-camera-bottom={-12}
          />
          <mesh
            rotation={[-Math.PI / 2, 0, 0]}
            position={[0, -0.5, 0]}
            receiveShadow
          >
            <planeGeometry args={[200, 200]} />
            <meshStandardMaterial color="#e5ebe7" roughness={1} />
          </mesh>
          <gridHelper
            args={[60, 60, "#cbd8d1", "#d7e1db"]}
            position={[0, -0.49, 0]}
          />
          <Board moving={moving} onMoved={onMoved} />
          {s.circuit.parts.map((p) => (
            <Device key={p.id} p={p} />
          ))}
          {s.circuit.wires.map((w) => (
            <Cable key={w.id} w={w} voltage={voltage} />
          ))}
          <OrbitControls
            makeDefault
            enabled={!moving}
            minDistance={10}
            maxDistance={29}
            minPolarAngle={0.15}
            maxPolarAngle={Math.PI / 2.3}
            enableDamping={!s.reduced}
          />
          <DropTarget />
        </Canvas>
      ) : (
        <div className="canvas-error">
          <h3>WebGL 2 is required for the 3D bench</h3>
          <p>
            Enable hardware acceleration in your browser. You can still edit and
            measure circuits using the Circuit tab.
          </p>
        </div>
      )}
    </CanvasBoundary>
  );
}
