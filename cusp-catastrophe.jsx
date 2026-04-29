import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";

// ============================================================
// CUSP CATASTROPHE — mathematical setup
// ============================================================
// Equilibrium surface: x³ + a·x + b = 0  →  b = -x³ - a·x
// Control parameters: a (fragility), b (policy / demand stance)
// State variable: x (activity / risk appetite)
// Cusp curve in (a,b):  4a³ + 27b² = 0  (only real for a ≤ 0)
// Fold at x = ±√(-a/3) for a < 0
// Upper sheet stable, middle sheet unstable, lower sheet stable
// ============================================================

const A_MIN = -1.25;
const A_MAX = 0.45;
const X_MIN = -1.25;
const X_MAX = 1.25;

function surfaceB(x, a) {
  return -x * x * x - a * x;
}

// 3x² + a > 0 → stable
function stabilityIndex(x, a) {
  return 3 * x * x + a;
}

function foldX(a) {
  return a >= 0 ? 0 : Math.sqrt(-a / 3);
}

function cuspB(a) {
  return a >= 0 ? 0 : (2 / (3 * Math.sqrt(3))) * Math.pow(-a, 1.5);
}

// ============================================================
// HISTORICAL TRAJECTORY (a, x) with b derived from equilibrium.
// Synthesized but macro-calibrated: 2006 → 2026 Q1.
// Captures 2008 GFC fold crossing + 2020 COVID fold crossing.
// HMM regime: bull / neutral / bear (GLD/SPY model).
// ============================================================
const RAW = [
  ["2006 Q1", -0.30,  0.70, "bull",    "Low-vol expansion"],
  ["2007 Q1", -0.45,  0.62, "bull",    "Subprime stress building"],
  ["2007 Q4", -0.70,  0.55, "bull",    "Credit markets tighten", true],
  ["2008 Q1", -0.90,  0.58, "neutral", "Bear Stearns collapse"],
  ["2008 Q3", -1.15,  0.65, "bear",    "Lehman — on the fold edge", true],
  ["2008 Q4", -1.05, -1.05, "bear",    "The fall — catastrophic drop", true],
  ["2009 Q2", -0.90, -0.95, "bear",    "Lower sheet, QE1"],
  ["2010 Q2", -0.70, -0.80, "neutral", "Slow recovery"],
  ["2011 Q4", -0.45, -0.65, "neutral", "Euro crisis, debt ceiling"],
  ["2013 Q2", -0.25, -0.45, "neutral", "Taper tantrum"],
  ["2014 Q4", -0.05, -0.20, "neutral", "Bifurcation closing"],
  ["2015 Q4",  0.15,  0.30, "bull",    "Single equilibrium regime", true],
  ["2017 Q1",  0.25,  0.55, "bull",    "Low-vol globalism"],
  ["2018 Q4", -0.15,  0.42, "neutral", "Vol-pocalypse, Fed pivot"],
  ["2019 Q4", -0.10,  0.52, "bull",    "Late-cycle drift"],
  ["2020 Q1", -0.75,  0.58, "bear",    "COVID — racing toward fold", true],
  ["2020 Q2", -1.20, -1.10, "bear",    "Fastest fold drop in history", true],
  ["2020 Q4", -0.55, -0.70, "neutral", "Policy bridge, lower sheet"],
  ["2021 Q1", -0.10,  0.45, "bull",    "Anomalous upper-jump", true],
  ["2022 Q2", -0.15,  0.45, "neutral", "Hiking cycle begins"],
  ["2023 Q2", -0.35,  0.48, "neutral", "SVB, regional bank stress"],
  ["2024 Q2", -0.15,  0.58, "bull",    "Soft-landing optimism"],
  ["2025 Q2", -0.35,  0.48, "neutral", "Tariff pass-through"],
  ["2025 Q4", -0.55,  0.52, "neutral", "Fragility re-accumulating"],
  ["2026 Q1", -0.70,  0.55, "bear",    "Current — near the edge", true, true],
];

const TRAJECTORY = RAW.map(([date, a, x, hmm, note, event, current]) => ({
  date, a, x, b: surfaceB(x, a), hmm, note,
  event: !!event, current: !!current,
}));

// ============================================================
// COMPONENT
// ============================================================
export default function CuspCatastrophe() {
  const mountRef = useRef(null);
  const stateRef = useRef({});
  const [mode, setMode] = useState("concept"); // "concept" | "data"
  const [activeIdx, setActiveIdx] = useState(TRAJECTORY.length - 1);
  const [conceptPlaying, setConceptPlaying] = useState(true);

  // Editorial fonts
  useEffect(() => {
    const id = "cusp-fonts";
    if (document.getElementById(id)) return;
    const link = document.createElement("link");
    link.id = id;
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,300;0,9..144,400;0,9..144,500;1,9..144,300;1,9..144,400&family=JetBrains+Mono:wght@400;500;600&family=IBM+Plex+Sans:wght@300;400;500&display=swap";
    document.head.appendChild(link);
  }, []);

  // ---------- Three.js scene ----------
  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let width = mount.clientWidth;
    let height = mount.clientHeight;

    const scene = new THREE.Scene();
    scene.fog = new THREE.Fog(0x06080f, 5, 14);

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 100);
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(width, height);
    mount.appendChild(renderer.domElement);

    // Scales → world coords
    const A_SCALE = 2.0; // world-x per unit a
    const B_SCALE = 1.3; // world-z per unit b
    const X_SCALE = 1.1; // world-y per unit x

    // ---------- Cusp surface ----------
    const SEG = 110;
    const geometry = new THREE.PlaneGeometry(
      (A_MAX - A_MIN) * A_SCALE,
      (X_MAX - X_MIN) * X_SCALE,
      SEG,
      SEG
    );
    const aCenter = (A_MAX + A_MIN) / 2;
    const xCenter = (X_MAX + X_MIN) / 2;

    const pos = geometry.attributes.position;
    const colors = new Float32Array(pos.count * 3);

    // Colors: upper sheet (expansion) = cool teal/mint
    //         lower sheet (recession) = amber/ember
    //         middle unstable sheet   = muted violet/gray
    function vertexColor(a, x) {
      const s = stabilityIndex(x, a);
      if (s < 0) {
        // unstable middle sheet
        return [0.38, 0.32, 0.55];
      }
      if (x > 0) {
        // upper stable — expansion
        const depth = Math.min(1, Math.max(0, (x - foldX(a)) / 0.9));
        return [0.30 + 0.15 * depth, 0.72 + 0.12 * depth, 0.68 + 0.05 * depth];
      }
      // lower stable — recession
      const depth = Math.min(1, Math.max(0, (-x - foldX(a)) / 0.9));
      return [0.88 + 0.08 * depth, 0.42 + 0.12 * depth, 0.22 + 0.08 * depth];
    }

    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const a = aCenter + px / A_SCALE;
      const x = xCenter + py / X_SCALE;
      const b = surfaceB(x, a);
      // Set vertex directly in the unified world coord system used by all overlays
      pos.setX(i, a * A_SCALE);
      pos.setY(i, x * X_SCALE);
      pos.setZ(i, -b * B_SCALE);
      const [r, g, bl] = vertexColor(a, x);
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = bl;
    }
    geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geometry.computeVertexNormals();

    const material = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.7,
      metalness: 0.12,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.94,
    });
    const surface = new THREE.Mesh(geometry, material);
    // PlaneGeometry vertices are (a, x, -b). No rotation needed:
    // world X = fragility (a), world Y = activity (x, vertical), world Z = -policy (b, depth).
    scene.add(surface);

    // Wireframe overlay — gives the analytical-plot feel
    const wireGeom = new THREE.WireframeGeometry(geometry);
    const wireMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.04,
    });
    const wire = new THREE.LineSegments(wireGeom, wireMat);
    scene.add(wire);

    // ---------- Fold edges (the sharp crease) ----------
    const upperFoldPts = [];
    const lowerFoldPts = [];
    for (let a = A_MIN; a <= -0.0001; a += 0.015) {
      const xf = foldX(a);
      const bUp = surfaceB(xf, a);
      const bLo = surfaceB(-xf, a);
      upperFoldPts.push(
        new THREE.Vector3(a * A_SCALE, xf * X_SCALE + 0.01, -bUp * B_SCALE)
      );
      lowerFoldPts.push(
        new THREE.Vector3(a * A_SCALE, -xf * X_SCALE - 0.01, -bLo * B_SCALE)
      );
    }
    const upperFoldGeom = new THREE.BufferGeometry().setFromPoints(upperFoldPts);
    const lowerFoldGeom = new THREE.BufferGeometry().setFromPoints(lowerFoldPts);
    const foldMat = new THREE.LineBasicMaterial({
      color: 0xff6b3a,
      transparent: true,
      opacity: 0.9,
    });
    scene.add(new THREE.Line(upperFoldGeom, foldMat));
    scene.add(new THREE.Line(lowerFoldGeom, foldMat));

    // ---------- Cusp projection on the floor ----------
    const floorY = -1.4;
    const cuspPts = [];
    for (let a = 0.01; a >= -1.25; a -= 0.01) {
      const bc = cuspB(a);
      cuspPts.push(new THREE.Vector3(a * A_SCALE, floorY, -bc * B_SCALE));
    }
    for (let a = -1.25; a <= 0.01; a += 0.01) {
      const bc = -cuspB(a);
      cuspPts.push(new THREE.Vector3(a * A_SCALE, floorY, -bc * B_SCALE));
    }
    const cuspGeom = new THREE.BufferGeometry().setFromPoints(cuspPts);
    const cuspMat = new THREE.LineDashedMaterial({
      color: 0xfbbf24,
      dashSize: 0.06,
      gapSize: 0.04,
      transparent: true,
      opacity: 0.7,
    });
    const cuspLine = new THREE.Line(cuspGeom, cuspMat);
    cuspLine.computeLineDistances();
    scene.add(cuspLine);

    // Subtle floor
    const floorGeom = new THREE.PlaneGeometry(6, 6);
    const floorMat = new THREE.MeshBasicMaterial({
      color: 0x0a0d18,
      transparent: true,
      opacity: 0.55,
    });
    const floor = new THREE.Mesh(floorGeom, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = floorY - 0.002;
    scene.add(floor);

    // Axis hint lines on floor
    const axisMat = new THREE.LineBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.12,
    });
    const axA = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(A_MIN * A_SCALE, floorY + 0.001, 0),
      new THREE.Vector3(A_MAX * A_SCALE, floorY + 0.001, 0),
    ]);
    const axB = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, floorY + 0.001, -1.5 * B_SCALE),
      new THREE.Vector3(0, floorY + 0.001, 1.5 * B_SCALE),
    ]);
    scene.add(new THREE.Line(axA, axisMat));
    scene.add(new THREE.Line(axB, axisMat));

    // ---------- Data trajectory (tube + HMM coloring) ----------
    const HMM_COLORS = {
      bull:    new THREE.Color(0x3ee0b5),
      neutral: new THREE.Color(0xfbbf24),
      bear:    new THREE.Color(0xef4444),
    };

    const trajGroup = new THREE.Group();

    function trajPoint(p) {
      return new THREE.Vector3(
        p.a * A_SCALE,
        p.x * X_SCALE,
        -p.b * B_SCALE
      );
    }

    // Build piecewise tube with per-segment color
    const trajPoints = TRAJECTORY.map(trajPoint);
    for (let i = 0; i < TRAJECTORY.length - 1; i++) {
      const p0 = TRAJECTORY[i];
      const p1 = TRAJECTORY[i + 1];
      const v0 = trajPoints[i];
      const v1 = trajPoints[i + 1];
      // Slightly curved midpoint for smoothness
      const mid = v0.clone().add(v1).multiplyScalar(0.5);
      const curve = new THREE.CatmullRomCurve3([v0, mid, v1], false, "catmullrom", 0.3);
      const segGeom = new THREE.TubeGeometry(curve, 24, 0.022, 8, false);
      const color = HMM_COLORS[p1.hmm] || HMM_COLORS.neutral;
      const segMat = new THREE.MeshBasicMaterial({ color });
      const seg = new THREE.Mesh(segGeom, segMat);
      trajGroup.add(seg);
    }

    // Event markers
    const eventSpheres = [];
    TRAJECTORY.forEach((p, idx) => {
      if (!p.event) return;
      const geo = new THREE.SphereGeometry(0.045, 16, 16);
      const col = p.current ? 0xffffff : HMM_COLORS[p.hmm].getHex();
      const mat = new THREE.MeshBasicMaterial({ color: col });
      const s = new THREE.Mesh(geo, mat);
      s.position.copy(trajPoints[idx]).add(new THREE.Vector3(0, 0.01, 0));
      s.userData.idx = idx;
      trajGroup.add(s);
      eventSpheres.push(s);
    });

    // Active marker
    const activeGeo = new THREE.SphereGeometry(0.075, 24, 24);
    const activeMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    const activeMarker = new THREE.Mesh(activeGeo, activeMat);
    trajGroup.add(activeMarker);

    const ringGeo = new THREE.RingGeometry(0.11, 0.13, 48);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.6,
      side: THREE.DoubleSide,
    });
    const activeRing = new THREE.Mesh(ringGeo, ringMat);
    trajGroup.add(activeRing);

    scene.add(trajGroup);
    trajGroup.visible = false; // starts in concept mode

    function setActiveMarker(idx) {
      const p = trajPoints[idx];
      activeMarker.position.copy(p).add(new THREE.Vector3(0, 0.02, 0));
      activeRing.position.copy(p).add(new THREE.Vector3(0, 0.02, 0));
    }
    setActiveMarker(activeIdx);

    // ---------- Concept-mode animated ball (hysteresis loop) ----------
    const conceptGroup = new THREE.Group();

    const ballGeo = new THREE.SphereGeometry(0.08, 20, 20);
    const ballMat = new THREE.MeshBasicMaterial({ color: 0xfff1d8 });
    const ball = new THREE.Mesh(ballGeo, ballMat);
    conceptGroup.add(ball);

    const ballRingGeo = new THREE.RingGeometry(0.12, 0.14, 48);
    const ballRingMat = new THREE.MeshBasicMaterial({
      color: 0xfff1d8,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
    });
    const ballRing = new THREE.Mesh(ballRingGeo, ballRingMat);
    conceptGroup.add(ballRing);

    // Ghost trail
    const trailPts = [];
    const MAX_TRAIL = 140;
    const trailGeom = new THREE.BufferGeometry();
    trailGeom.setAttribute(
      "position",
      new THREE.BufferAttribute(new Float32Array(MAX_TRAIL * 3), 3)
    );
    trailGeom.setAttribute(
      "color",
      new THREE.BufferAttribute(new Float32Array(MAX_TRAIL * 3), 3)
    );
    const trailMat = new THREE.LineBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.7,
    });
    const trail = new THREE.Line(trailGeom, trailMat);
    conceptGroup.add(trail);

    scene.add(conceptGroup);

    // ---------- Lighting ----------
    scene.add(new THREE.AmbientLight(0xffffff, 0.45));
    const key = new THREE.DirectionalLight(0xfff4e0, 0.85);
    key.position.set(3, 4, 5);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x8fa3ff, 0.35);
    rim.position.set(-4, 2, -3);
    scene.add(rim);

    // ---------- Camera ----------
    let azimuth = -0.7;
    let elevation = 0.5;
    const focal = new THREE.Vector3(-1.0, 0.0, 0);
    function dist() { return width < 520 ? 5.6 : 4.8; }
    function updateCamera() {
      const d = dist();
      camera.position.x = focal.x + Math.sin(azimuth) * Math.cos(elevation) * d;
      camera.position.y = focal.y + Math.sin(elevation) * d;
      camera.position.z = focal.z + Math.cos(azimuth) * Math.cos(elevation) * d;
      camera.lookAt(focal);
    }
    updateCamera();

    // ---------- Interaction ----------
    let dragging = false;
    let lx = 0, ly = 0;
    const el = renderer.domElement;

    const start = (cx, cy) => {
      dragging = true; lx = cx; ly = cy;
      stateRef.current.userRotated = true;
    };
    const move = (cx, cy) => {
      if (!dragging) return;
      azimuth -= (cx - lx) * 0.007;
      elevation = Math.max(0.15, Math.min(1.3, elevation + (cy - ly) * 0.006));
      lx = cx; ly = cy;
      updateCamera();
    };
    const end = () => { dragging = false; };

    const md = (e) => start(e.clientX, e.clientY);
    const mm = (e) => move(e.clientX, e.clientY);
    const ts = (e) => e.touches.length === 1 && start(e.touches[0].clientX, e.touches[0].clientY);
    const tm = (e) => {
      if (e.touches.length === 1) {
        e.preventDefault();
        move(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    el.addEventListener("mousedown", md);
    window.addEventListener("mousemove", mm);
    window.addEventListener("mouseup", end);
    el.addEventListener("touchstart", ts, { passive: true });
    window.addEventListener("touchmove", tm, { passive: false });
    window.addEventListener("touchend", end);

    // ---------- Animation loop ----------
    const clock = new THREE.Clock();
    let conceptT = 0;
    let currentX = 0.7;       // ball state (on upper sheet initially)
    let lastCrossed = 0;       // for detecting fold crossings
    let animId;
    let readoutTick = 0;

    function animate() {
      const dt = clock.getDelta();

      // Concept ball dynamics
      if (stateRef.current.mode === "concept" && stateRef.current.conceptPlaying) {
        conceptT += dt * 0.35;
        // Circular loop in (a, b) control space
        const a = -0.55 + 0.45 * Math.cos(conceptT);
        const b = 0.45 * Math.sin(conceptT);

        // Find nearest stable equilibrium to current x given (a, b)
        // Solve x³ + a·x + b = 0, pick the stable root closest to currentX
        const roots = solveDepressedCubic(1, a, b);
        const stableRoots = roots.filter(r => stabilityIndex(r, a) > 0);
        if (stableRoots.length > 0) {
          // Prefer root closest to currentX
          stableRoots.sort((p, q) => Math.abs(p - currentX) - Math.abs(q - currentX));
          const target = stableRoots[0];
          // If the current sheet still exists, stay. If not, drop/jump to new sheet.
          const onSameSheet = stableRoots.some(r => Math.sign(r) === Math.sign(currentX) && Math.abs(r - currentX) < 0.6);
          if (onSameSheet) {
            const best = stableRoots.filter(r => Math.sign(r) === Math.sign(currentX))
                                    .sort((p, q) => Math.abs(p - currentX) - Math.abs(q - currentX))[0];
            currentX += (best - currentX) * Math.min(1, dt * 4);
          } else {
            // Fold crossing — jump fast
            currentX += (target - currentX) * Math.min(1, dt * 12);
          }
        }

        const bx = a * A_SCALE;
        const by = currentX * X_SCALE;
        const bz = -b * B_SCALE;
        ball.position.set(bx, by + 0.02, bz);
        ballRing.position.set(bx, by + 0.02, bz);
        ballRing.lookAt(camera.position);

        // Update trail
        trailPts.push([bx, by + 0.015, bz, currentX > 0 ? 1 : 0]);
        if (trailPts.length > MAX_TRAIL) trailPts.shift();
        const positions = trail.geometry.attributes.position.array;
        const cols = trail.geometry.attributes.color.array;
        for (let i = 0; i < MAX_TRAIL; i++) {
          const idx = i * 3;
          if (i < trailPts.length) {
            const t = trailPts[i];
            positions[idx] = t[0]; positions[idx + 1] = t[1]; positions[idx + 2] = t[2];
            const fade = i / MAX_TRAIL;
            if (t[3] > 0.5) {
              cols[idx] = 0.24 * fade; cols[idx + 1] = 0.88 * fade; cols[idx + 2] = 0.71 * fade;
            } else {
              cols[idx] = 0.94 * fade; cols[idx + 1] = 0.4 * fade; cols[idx + 2] = 0.2 * fade;
            }
          } else {
            positions[idx] = 0; positions[idx + 1] = 0; positions[idx + 2] = 0;
            cols[idx] = 0; cols[idx + 1] = 0; cols[idx + 2] = 0;
          }
        }
        trail.geometry.attributes.position.needsUpdate = true;
        trail.geometry.attributes.color.needsUpdate = true;
        trail.geometry.setDrawRange(0, trailPts.length);

        // Live readout (throttled — update every ~6th frame)
        readoutTick++;
        if (readoutTick % 6 === 0) {
          const elA = document.getElementById("cusp-ball-a");
          const elB = document.getElementById("cusp-ball-b");
          const elX = document.getElementById("cusp-ball-x");
          const elS = document.getElementById("cusp-ball-sheet");
          if (elA) elA.textContent = (a >= 0 ? "+" : "") + a.toFixed(2);
          if (elB) elB.textContent = (b >= 0 ? "+" : "") + b.toFixed(2);
          if (elX) elX.textContent = (currentX >= 0 ? "+" : "") + currentX.toFixed(2);
          if (elS) {
            if (currentX > 0.25) { elS.textContent = "UPPER"; elS.style.color = "#3ee0b5"; }
            else if (currentX < -0.25) { elS.textContent = "LOWER"; elS.style.color = "#ef4444"; }
            else { elS.textContent = "CROSSING"; elS.style.color = "#fbbf24"; }
          }
        }
      }

      // Pulse active marker
      const p = Math.sin(clock.getElapsedTime() * 3) * 0.2 + 1;
      activeMarker.scale.setScalar(p);
      activeRing.scale.setScalar(1 + 0.2 * Math.sin(clock.getElapsedTime() * 2));
      activeRing.lookAt(camera.position);
      ringMat.opacity = 0.35 + 0.3 * (1 - Math.abs(Math.sin(clock.getElapsedTime() * 2)));

      // Gentle auto-rotate in concept mode until user interacts
      if (stateRef.current.mode === "concept" && !stateRef.current.userRotated) {
        azimuth += dt * 0.08;
        updateCamera();
      }

      renderer.render(scene, camera);
      animId = requestAnimationFrame(animate);
    }

    animId = requestAnimationFrame(animate);

    // Resize
    const onResize = () => {
      width = mount.clientWidth;
      height = mount.clientHeight;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
      updateCamera();
    };
    window.addEventListener("resize", onResize);

    stateRef.current.setActiveMarker = setActiveMarker;
    stateRef.current.setModeVisibility = (m) => {
      trajGroup.visible = m === "data";
      conceptGroup.visible = m === "concept";
    };
    stateRef.current.mode = "concept";
    stateRef.current.conceptPlaying = true;

    return () => {
      cancelAnimationFrame(animId);
      el.removeEventListener("mousedown", md);
      window.removeEventListener("mousemove", mm);
      window.removeEventListener("mouseup", end);
      el.removeEventListener("touchstart", ts);
      window.removeEventListener("touchmove", tm);
      window.removeEventListener("touchend", end);
      window.removeEventListener("resize", onResize);
      if (el.parentNode === mount) mount.removeChild(el);
      renderer.dispose();
      scene.traverse((o) => {
        if (o.geometry) o.geometry.dispose?.();
        if (o.material) {
          if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
          else o.material.dispose?.();
        }
      });
    };
  }, []);

  useEffect(() => {
    stateRef.current.mode = mode;
    stateRef.current.setModeVisibility?.(mode);
  }, [mode]);

  useEffect(() => {
    stateRef.current.conceptPlaying = conceptPlaying;
  }, [conceptPlaying]);

  useEffect(() => {
    stateRef.current.setActiveMarker?.(activeIdx);
  }, [activeIdx]);

  const active = TRAJECTORY[activeIdx];

  const serif = `"Fraunces", "IBM Plex Serif", Georgia, serif`;
  const sans  = `"IBM Plex Sans", ui-sans-serif, system-ui, sans-serif`;
  const mono  = `"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;

  const hmmColors = {
    bull:    "#3ee0b5",
    neutral: "#fbbf24",
    bear:    "#ef4444",
  };

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        minHeight: "100vh",
        background: "radial-gradient(ellipse at 40% 25%, #131928 0%, #08101a 55%, #03060c 100%)",
        color: "#e5e7eb",
        fontFamily: sans,
        overflow: "hidden",
      }}
    >
      {/* Grain */}
      <div style={{
        position: "absolute", inset: 0, opacity: 0.05, pointerEvents: "none",
        backgroundImage: "repeating-radial-gradient(circle at 10% 20%, rgba(255,255,255,0.35) 0px, rgba(255,255,255,0) 1px, rgba(255,255,255,0.15) 2px)",
        mixBlendMode: "overlay",
      }} />

      {/* Header */}
      <div style={{ position: "relative", padding: "18px 20px 6px", zIndex: 5 }}>
        <div style={{ fontFamily: mono, fontSize: 10, letterSpacing: "0.22em", color: "#fbbf24", textTransform: "uppercase", marginBottom: 6 }}>
          Thom · Catastrophe Theory · Recession Fold
        </div>
        <h1 style={{ fontFamily: serif, fontWeight: 300, fontSize: "clamp(24px, 6vw, 38px)", lineHeight: 1.05, margin: 0, color: "#f5f5f0", letterSpacing: "-0.02em" }}>
          The Cusp
        </h1>
        <p style={{ fontFamily: serif, fontStyle: "italic", fontWeight: 300, fontSize: 13.5, color: "#9ca3af", margin: "6px 0 0", maxWidth: 560, lineHeight: 1.4 }}>
          Expansion and recession are not two states. They are two <em>sheets</em> of the same folded surface —
          smooth along one axis, catastrophic across the other.
        </p>
      </div>

      {/* Mode toggle */}
      <div style={{ padding: "10px 20px 4px", display: "flex", gap: 8, position: "relative", zIndex: 5 }}>
        {["concept", "data"].map((m) => (
          <button key={m} onClick={() => setMode(m)}
            style={{
              fontFamily: mono, fontSize: 10, letterSpacing: "0.18em", padding: "7px 13px",
              background: mode === m ? "rgba(251,191,36,0.14)" : "transparent",
              color: mode === m ? "#fbbf24" : "#9ca3af",
              border: `1px solid ${mode === m ? "rgba(251,191,36,0.4)" : "rgba(255,255,255,0.12)"}`,
              cursor: "pointer", textTransform: "uppercase",
            }}>
            {mode === m ? "◉ " : "○ "}{m}
          </button>
        ))}
      </div>

      {/* Canvas */}
      <div ref={mountRef} style={{
        position: "relative", width: "100%", height: "55vh", minHeight: 340,
        cursor: "grab", touchAction: "none",
      }} />

      {/* Sheet legend overlay */}
      <div style={{
        position: "absolute", top: 130, right: 16, fontFamily: mono, fontSize: 9.5,
        lineHeight: 1.7, pointerEvents: "none", zIndex: 4, textAlign: "right",
      }}>
        <div style={{ color: "#3ee0b5" }}>■ UPPER SHEET · expansion</div>
        <div style={{ color: "#b87a3f" }}>■ LOWER SHEET · recession</div>
        <div style={{ color: "#8b7eb5", opacity: 0.7 }}>■ MIDDLE · unstable</div>
        <div style={{ color: "#ff6b3a", marginTop: 4 }}>— fold edge</div>
        <div style={{ color: "#fbbf24" }}>- - cusp projection</div>
      </div>

      {/* Axis labels */}
      <div style={{
        position: "absolute", bottom: "calc(45vh + 20px)", left: 18,
        fontFamily: mono, fontSize: 9, color: "#6b7280", pointerEvents: "none", zIndex: 4,
      }}>
        ↑ ACTIVITY (x) &nbsp; → FRAGILITY (a) &nbsp; ↗ POLICY (b)
      </div>

      {/* Mode-specific controls */}
      {mode === "concept" ? (
        <div style={{ padding: "12px 20px 4px", position: "relative", zIndex: 3 }}>
          <div style={{
            border: "1px solid rgba(255,255,255,0.08)",
            borderLeft: "3px solid #fff1d8",
            background: "rgba(8,12,22,0.72)",
            backdropFilter: "blur(8px)",
            padding: "12px 14px",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 4 }}>
              <span style={{ fontFamily: mono, fontSize: 10, color: "#fbbf24", letterSpacing: "0.16em" }}>
                HYSTERESIS LOOP
              </span>
              <button onClick={() => setConceptPlaying((v) => !v)}
                style={{
                  fontFamily: mono, fontSize: 9.5, letterSpacing: "0.14em",
                  background: "transparent", color: "#9ca3af",
                  border: "1px solid rgba(255,255,255,0.15)", padding: "4px 8px", cursor: "pointer",
                }}>
                {conceptPlaying ? "❙❙ PAUSE" : "▶ PLAY"}
              </button>
            </div>
            <div style={{ fontFamily: serif, fontSize: 14, color: "#f5f5f0", lineHeight: 1.45 }}>
              <strong style={{ color: "#fff1d8" }}>The ball is the economy.</strong> Its position on the floor
              — <span style={{ color: "#fbbf24" }}>fragility × policy</span> — is what policymakers set.
              Its height — <span style={{ color: "#fbbf24" }}>activity</span> — is what the economy does in response.
              Controls cycle in a closed loop. The economy should too, but it can't. Where the upper sheet ends,
              the ball falls. Climbing back requires the <em>other</em> fold edge. Path in ≠ path out.
            </div>
            <div id="cusp-ball-readout" style={{
              fontFamily: mono, fontSize: 10, color: "#6b7280", marginTop: 8,
              display: "flex", gap: 14, letterSpacing: "0.08em",
            }}>
              <span>a <span id="cusp-ball-a" style={{ color: "#fbbf24" }}>0.00</span></span>
              <span>b <span id="cusp-ball-b" style={{ color: "#fbbf24" }}>0.00</span></span>
              <span>x <span id="cusp-ball-x" style={{ color: "#fff1d8" }}>0.00</span></span>
              <span>sheet <span id="cusp-ball-sheet" style={{ color: "#3ee0b5" }}>UPPER</span></span>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div style={{ padding: "12px 20px 4px", position: "relative", zIndex: 3 }}>
            <div style={{
              border: "1px solid rgba(255,255,255,0.08)",
              borderLeft: `3px solid ${hmmColors[active.hmm]}`,
              background: "rgba(8,12,22,0.72)",
              backdropFilter: "blur(8px)",
              padding: "12px 14px",
            }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontFamily: mono, fontSize: 11, color: "#fbbf24", letterSpacing: "0.08em" }}>
                  {active.date}
                </span>
                <span style={{ fontFamily: mono, fontSize: 9, letterSpacing: "0.18em", color: hmmColors[active.hmm], textTransform: "uppercase" }}>
                  HMM · {active.hmm}
                </span>
              </div>
              <div style={{ fontFamily: serif, fontSize: 15, color: "#f5f5f0", lineHeight: 1.35, marginTop: 3 }}>
                {active.note}
              </div>
              <div style={{ fontFamily: mono, fontSize: 10, color: "#6b7280", display: "flex", gap: 12, marginTop: 4 }}>
                <span>a {active.a >= 0 ? "+" : ""}{active.a.toFixed(2)}</span>
                <span>b {active.b >= 0 ? "+" : ""}{active.b.toFixed(2)}</span>
                <span>x {active.x >= 0 ? "+" : ""}{active.x.toFixed(2)}</span>
                <span style={{ color: stabilityIndex(active.x, active.a) > 0 ? "#3ee0b5" : "#ef4444" }}>
                  {stabilityIndex(active.x, active.a) > 0 ? "STABLE" : "UNSTABLE"}
                </span>
              </div>
            </div>
          </div>

          <div style={{ padding: "10px 20px 14px", position: "relative", zIndex: 3 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontFamily: mono, fontSize: 9.5, color: "#6b7280", letterSpacing: "0.14em", marginBottom: 8 }}>
              <span>{TRAJECTORY[0].date}</span>
              <span>{TRAJECTORY[TRAJECTORY.length - 1].date}</span>
            </div>
            <input type="range" min={0} max={TRAJECTORY.length - 1} value={activeIdx}
              onChange={(e) => setActiveIdx(parseInt(e.target.value))}
              style={{ width: "100%", accentColor: "#fbbf24", cursor: "pointer" }} />
            <div style={{ position: "relative", height: 14, marginTop: 2 }}>
              {TRAJECTORY.map((p, idx) => {
                if (!p.event) return null;
                const left = `${(idx / (TRAJECTORY.length - 1)) * 100}%`;
                return (
                  <button key={idx} onClick={() => setActiveIdx(idx)} title={`${p.date} — ${p.note}`}
                    style={{
                      position: "absolute", left, top: 0, transform: "translateX(-50%) rotate(45deg)",
                      width: 8, height: 8, padding: 0, border: "none",
                      background: p.current ? "#ffffff" : hmmColors[p.hmm],
                      opacity: idx === activeIdx ? 1 : 0.55,
                      cursor: "pointer",
                    }} />
                );
              })}
            </div>
          </div>
        </>
      )}

      {/* Reading guide */}
      <div style={{ padding: "0 20px 20px", position: "relative", zIndex: 3 }}>
        <div style={{
          borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: 14,
          display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14,
        }}>
          <div>
            <div style={{ fontFamily: mono, fontSize: 9, color: "#fbbf24", letterSpacing: "0.2em", marginBottom: 6 }}>
              01 · FRAGILITY  (a)
            </div>
            <div style={{ fontFamily: serif, fontSize: 12.5, color: "#d1d5db", lineHeight: 1.5 }}>
              Leverage, credit stress, balance-sheet concentration. Negative a opens the cusp. More negative = wider bifurcation zone.
            </div>
          </div>
          <div>
            <div style={{ fontFamily: mono, fontSize: 9, color: "#fbbf24", letterSpacing: "0.2em", marginBottom: 6 }}>
              02 · POLICY / DEMAND  (b)
            </div>
            <div style={{ fontFamily: serif, fontSize: 12.5, color: "#d1d5db", lineHeight: 1.5 }}>
              Net of monetary and fiscal stance. Sweeps the ball across the surface. Combined with fragility, determines which fold edge catches it.
            </div>
          </div>
          <div>
            <div style={{ fontFamily: mono, fontSize: 9, color: "#fbbf24", letterSpacing: "0.2em", marginBottom: 6 }}>
              03 · THE FOLD
            </div>
            <div style={{ fontFamily: serif, fontSize: 12.5, color: "#d1d5db", lineHeight: 1.5 }}>
              Where the upper stable sheet terminates. A small policy move at the edge triggers an order-of-magnitude drop in activity. Lehman. March 2020.
            </div>
          </div>
        </div>
      </div>

      <div style={{ padding: "0 20px 20px", fontFamily: mono, fontSize: 9, color: "#4b5563", letterSpacing: "0.14em", textAlign: "center" }}>
        DRAG TO ROTATE
      </div>
    </div>
  );
}

// Solve x³ + p·x + q = 0 using Cardano's formula.
// Returns 1 or 3 real roots.
function solveDepressedCubic(_, p, q) {
  const discriminant = -(4 * p * p * p + 27 * q * q);
  const roots = [];
  if (discriminant < 0) {
    // one real root
    const sq = Math.sqrt(q * q / 4 + p * p * p / 27);
    const u = Math.cbrt(-q / 2 + sq);
    const v = Math.cbrt(-q / 2 - sq);
    roots.push(u + v);
  } else {
    // three real roots via trigonometric method
    const r = Math.sqrt(-p / 3);
    const cosArg = (3 * q) / (2 * p) / r;
    const clamp = Math.max(-1, Math.min(1, cosArg));
    const theta = Math.acos(clamp);
    for (let k = 0; k < 3; k++) {
      const root = 2 * r * Math.cos((theta - 2 * Math.PI * k) / 3);
      roots.push(-root);
    }
  }
  return roots;
}
