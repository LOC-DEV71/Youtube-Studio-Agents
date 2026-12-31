/* Light 3D sets with drawn stick people for HyperFrames films. Needs three.min.js (r147) before it.
   Everything is a pure function of film time, so frames may be drawn in any order. */
(() => {
  const T = window.THREE;
  T.ColorManagement.legacyMode = false; // colours come out as they are written
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
  const ease = {
    line: (t) => t,
    soft: (t) => t * t * (3 - 2 * t),
    out: (t) => 1 - (1 - t) ** 3,
    in: (t) => t ** 3,
    hit: (t) => 1 - (1 - t) ** 5,
  };
  /** 0 before a, 1 after b, eased between. */
  const during = (t, a, b, how = "soft") => ease[how](clamp((t - a) / (b - a)));
  const seeded = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return x - Math.floor(x);
  };

  // ---------- looks ----------
  const SKIES = {
    day: { top: "#2f7fd6", low: "#bfe3f7", sun: "#fff3d6", power: 3.1, fill: 1.35, sky: "#cfe8ff", ground: "#8c9a62", grass: "#7fae45", leaf: "#4f8f35", road: "#8b8d94", person: "#ffffff", from: [-14, 22, 12], stars: 0 },
    dusk: { top: "#33407e", low: "#f0a26a", sun: "#ffb072", power: 3, fill: 1.15, sky: "#b9b0f0", ground: "#8d7068", grass: "#6d7d45", leaf: "#465f38", road: "#6d6a78", person: "#ffe9da", from: [-20, 9, -12], stars: 0.25 },
    night: { top: "#0b1c55", low: "#2a4fa0", sun: "#a9c0ff", power: 1.5, fill: 1.25, sky: "#93a6de", ground: "#2b3350", grass: "#3c5a48", leaf: "#2c5044", road: "#6a6c78", person: "#e6ecff", from: [-10, 20, 14], stars: 1 },
  };

  const canvasOf = (w, h, draw) => {
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    draw(canvas.getContext("2d"), w, h);
    const texture = new T.CanvasTexture(canvas);
    texture.encoding = T.sRGBEncoding;
    texture.anisotropy = 8;
    return texture;
  };
  const paint = (color, extra = {}) =>
    new T.MeshStandardMaterial({ color, roughness: 0.62, metalness: 0.05, ...extra });
  const glow = (color, power = 2) =>
    new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: power, roughness: 0.5 });
  const mesh = (geometry, material, at = [0, 0, 0], turn = [0, 0, 0]) => {
    const m = new T.Mesh(geometry, material);
    m.position.set(...at);
    m.rotation.set(...turn);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  /** A box with softened edges: nothing on screen should have a razor corner. */
  const box = (w, h, d, material, at, turn, soft = 0.04) => {
    const r = Math.min(soft, w / 3, h / 3, d / 3);
    const s = new T.Shape();
    s.moveTo(-w / 2 + r, -h / 2 + r);
    s.lineTo(w / 2 - r, -h / 2 + r);
    s.lineTo(w / 2 - r, h / 2 - r);
    s.lineTo(-w / 2 + r, h / 2 - r);
    s.closePath();
    const g = new T.ExtrudeGeometry(s, { depth: d - 2 * r, bevelThickness: r, bevelSize: r, bevelSegments: 2 });
    g.translate(0, 0, -(d - 2 * r) / 2);
    return mesh(g, material, at, turn);
  };
  const tube = (r, h, material, at, turn, r2 = r) =>
    mesh(new T.CylinderGeometry(r2, r, h, 20), material, at, turn);
  /** A bar from one point to another. */
  const bar = (a, b, thick, material, deep = thick) => {
    const [from, to] = [new T.Vector3(...a), new T.Vector3(...b)];
    const m = mesh(new T.BoxGeometry(thick, from.distanceTo(to), deep), material);
    m.position.copy(from).add(to).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), to.clone().sub(from).normalize());
    return m;
  };
  const group = (...things) => {
    const g = new T.Group();
    g.add(...things.flat().filter(Boolean));
    return g;
  };
  /** A side view (points as [x, y]) given a width: the quickest way to a vehicle, a boat, a sofa. */
  const slab = (points, width, material, holes = [], soft = 0.05) => {
    const s = new T.Shape(points.map(([x, y]) => new T.Vector2(x, y)));
    for (const h of holes) s.holes.push(new T.Path(h.map(([x, y]) => new T.Vector2(x, y))));
    const g = new T.ExtrudeGeometry(s, { depth: width - 2 * soft, bevelThickness: soft, bevelSize: soft, bevelSegments: 3 });
    g.translate(0, 0, -(width - 2 * soft) / 2);
    return mesh(g, material);
  };
  const halo = canvasOf(128, 128, (c) => {
    const g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.18, "rgba(255,255,255,.55)");
    g.addColorStop(0.5, "rgba(255,255,255,.12)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 128, 128);
  });
  /** Light seen in the lens: cheaper than bloom, and it never eats detail. */
  const flare = (color, size, at = [0, 0, 0], strength = 0.8) => {
    const s = new T.Sprite(
      new T.SpriteMaterial({ map: halo, color, transparent: true, opacity: strength, depthWrite: false, blending: T.AdditiveBlending }),
    );
    s.scale.set(size, size, 1);
    s.position.set(...at);
    s.userData.strength = strength;
    return s;
  };
  const sign = (text, w, h, { ink = "#1b1b1b", back = "#f2f2ea", font = "800 64px Arial" } = {}) =>
    mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshStandardMaterial({
        roughness: 0.6,
        map: canvasOf(512, Math.round((512 * h) / w), (c, W, H) => {
          c.fillStyle = back;
          c.fillRect(0, 0, W, H);
          c.fillStyle = ink;
          c.font = font;
          c.textAlign = "center";
          c.textBaseline = "middle";
          text.split("\n").forEach((line, i, all) => c.fillText(line, W / 2, (H * (i + 0.5)) / all.length, W * 0.94));
        }),
      }),
    );

  // ---------- vehicles: x is forward, y up ----------
  const wheel = (r, x, z) => {
    const g = group(
      tube(r, 0.26, paint("#17181c", { roughness: 0.9 }), [0, 0, 0], [Math.PI / 2, 0, 0]),
      tube(r * 0.62, 0.28, paint("#aeb4bd", { metalness: 0.5, roughness: 0.35 }), [0, 0, 0], [Math.PI / 2, 0, 0]),
      tube(r * 0.5, 0.285, paint("#2a2c33"), [0, 0, 0], [Math.PI / 2, 0, 0]),
      [0, 1, 2, 3, 4].map((i) => {
        const a = (i / 5) * Math.PI * 2;
        return box(r * 0.56, r * 0.15, 0.3, paint("#c9ced6", { metalness: 0.5, roughness: 0.35 }), [Math.cos(a) * r * 0.3, Math.sin(a) * r * 0.3, 0], [0, 0, a], 0.01);
      }),
    );
    g.position.set(x, r, z);
    return g;
  };
  const arch = (x, r, y) => {
    const points = [];
    for (let i = 0; i <= 10; i++) {
      const a = (i / 10) * Math.PI;
      points.push([x - Math.cos(a) * r, y + Math.sin(a) * r]);
    }
    return points;
  };
  const BODIES = {
    car: { half: 2.3, wide: 1.8, wheel: 0.36, axles: [-1.4, 1.42], low: 0.3, top: [[2.3, 0.62], [2.18, 0.78], [1.05, 0.93], [-1.55, 0.98], [-2.22, 0.94], [-2.3, 0.7]], front: [1.05, 0.93], back: [-1.75, 0.98], roof: [0.2, -1.05, 1.43], mid: -0.42 },
    pickup: { half: 2.85, wide: 1.98, wheel: 0.45, axles: [-1.75, 1.85], low: 0.48, top: [[2.85, 1.12], [2.72, 1.24], [1.2, 1.32], [-2.8, 1.32], [-2.85, 1.2]], front: [1.2, 1.32], back: [-0.95, 1.32], roof: [0.62, -0.8, 2.06], mid: 0.02 },
    van: { half: 2.6, wide: 1.95, wheel: 0.4, axles: [-1.6, 1.7], low: 0.38, top: [[2.6, 1.0], [2.45, 1.15], [1.7, 1.28], [-2.55, 1.28], [-2.6, 1.1]], front: [1.7, 1.28], back: [-2.5, 1.28], roof: [0.95, -2.4, 2.2], mid: 0.2 },
  };
  function vehicle({ kind = "car", color = "#b8aa88", plate = "ABC 123", name = "", lights = true } = {}) {
    const b = BODIES[kind];
    const skin = paint(color, { roughness: 0.38, metalness: 0.12 });
    const dark = paint("#23252b", { roughness: 0.75 });
    const r = b.wheel + 0.09;
    const [rear, fore] = b.axles;
    const outline = [
      [-b.half + 0.05, b.low],
      ...arch(rear, r, b.low),
      ...arch(fore, r, b.low),
      [b.half - 0.05, b.low],
      ...b.top,
    ];
    const z = b.wide / 2;
    const [rf, rb, ry] = b.roof;
    const in1 = z - 0.2;
    const post = (from, x, y) => [-1, 1].map((s) => bar([from[0], from[1], s * (z - 0.08)], [x, y, s * in1], 0.09, skin, 0.08));
    const glass = new T.MeshStandardMaterial({ color: "#bcd7ec", transparent: true, opacity: 0.16, roughness: 0.08, depthWrite: false });
    const pane = (x1, y1, x2, y2) => {
      const p = mesh(new T.PlaneGeometry(b.wide - 0.3, Math.hypot(x2 - x1, y2 - y1)), glass, [(x1 + x2) / 2, (y1 + y2) / 2, 0]);
      p.rotation.set(0, Math.PI / 2, 0);
      const tilt = Math.atan2(x2 - x1, y2 - y1);
      p.rotation.order = "ZYX";
      p.rotation.z = -tilt;
      p.material.side = T.DoubleSide;
      p.castShadow = false;
      return p;
    };
    const lampY = b.top[1][1] - 0.2;
    const lampZ = z - 0.3;
    const headOn = glow("#fff3cf", 2.2);
    const tailOn = glow("#ff2a22", 1.3);
    const body = group(
      slab(outline, b.wide, skin),
      box(rf - rb + 0.2, 0.09, in1 * 2 + 0.12, skin, [(rf + rb) / 2, ry, 0]),
      post(b.front, rf, ry),
      post([b.mid, b.front[1]], b.mid, ry),
      post(b.back, rb, ry),
      pane(...b.front, rf, ry),
      pane(...b.back, rb, ry),
      // inside: dashboard, seats and wheel, seen through the windows
      box(0.35, 0.16, b.wide - 0.35, dark, [b.front[0] - 0.28, b.front[1] + 0.05, 0]),
      [-1, 1].map((s) => box(0.16, 0.62, 0.5, paint("#7d5a45", { roughness: 0.8 }), [b.mid - 0.12, b.front[1] + 0.16, s * 0.42], [0, 0, 0.14])),
      mesh(new T.TorusGeometry(0.17, 0.022, 8, 24), dark, [b.front[0] - 0.42, b.front[1] + 0.04, 0.42], [0, Math.PI / 2, 0]),
      // nose
      box(0.06, 0.3, b.wide * 0.56, dark, [b.half + 0.03, lampY - 0.04, 0]),
      [0, 1, 2].map((i) => box(0.08, 0.025, b.wide * 0.54, paint("#c4c8ce", { metalness: 0.6, roughness: 0.3 }), [b.half + 0.035, lampY - 0.12 + i * 0.08, 0], undefined, 0.01)),
      [-1, 1].map((s) => box(0.14, 0.2, 0.32, headOn, [b.half + 0.01, lampY, s * lampZ])),
      box(0.16, 0.2, b.wide + 0.02, kind === "car" ? skin : paint("#d9d4c4"), [b.half + 0.02, b.low + 0.13, 0]),
      // tail
      [-1, 1].map((s) => box(0.08, 0.18, 0.34, tailOn, [-b.half - 0.01, lampY + 0.03, s * lampZ])),
      box(0.14, 0.2, b.wide + 0.02, dark, [-b.half - 0.02, b.low + 0.1, 0]),
      // sides
      [-1, 1].flatMap((s) => [
        box(0.12, 0.17, 0.22, dark, [b.front[0] - 0.16, b.front[1] + 0.14, s * (z + 0.13)]),
        box(0.2, 0.035, 0.03, dark, [b.mid - 0.02 + 0.2, b.front[1] - 0.16, s * (z + 0.005)], undefined, 0.01),
        box(0.015, 0.5, 0.012, dark, [b.mid - 0.12, b.front[1] - 0.36, s * z], undefined, 0.004),
        box(0.015, 0.5, 0.012, dark, [b.front[0] - 0.12, b.front[1] - 0.36, s * z], undefined, 0.004),
      ]),
    );
    for (const [x, turn] of [[b.half + 0.12, Math.PI / 2], [-b.half - 0.1, -Math.PI / 2]]) {
      const p = sign(plate, 0.44, 0.17, { font: "800 110px Arial" });
      p.position.set(x, b.low + 0.16, 0);
      p.rotation.y = turn;
      body.add(p);
    }
    if (name) {
      for (const s of [-1, 1]) {
        const p = sign(name, 0.95, 0.42, { back: color, font: "900 130px Impact, Arial" });
        p.position.set(b.mid + 0.45, b.front[1] - 0.42, s * (z + 0.012));
        p.rotation.y = s > 0 ? 0 : Math.PI;
        body.add(p);
      }
    }
    const wheels = b.axles.flatMap((x) => [-1, 1].map((s) => wheel(b.wheel, x, s * (z - 0.1))));
    const flares = [
      ...[-1, 1].map((s) => flare("#ffe9b8", 1.5, [b.half + 0.16, lampY, s * lampZ])),
      ...[-1, 1].map((s) => flare("#ff3a2a", 0.75, [-b.half - 0.14, lampY, s * lampZ], 0.6)),
    ];
    const beam = new T.SpotLight("#ffe8bb", 0, 34, 0.5, 1, 1.1);
    beam.position.set(b.half + 0.1, lampY, 0);
    beam.target.position.set(b.half + 12, -0.6, 0);
    const root = group(body, wheels, flares, beam, beam.target);
    /** km: metres driven (turns the wheels), bump: shake, lamps 0..1, brake 0..1 */
    root.pose = ({ km = 0, bump = 0, lamps = lights ? 1 : 0, brake = 0 } = {}) => {
      for (const w of wheels) w.rotation.z = -km / b.wheel;
      body.position.y = Math.sin(km * 1.9) * 0.012 + bump;
      headOn.emissiveIntensity = lamps * 2.2;
      tailOn.emissiveIntensity = 0.25 + lamps * 0.8 + brake * 2.5;
      flares.forEach((f, i) => {
        f.material.opacity = f.userData.strength * (i < 2 ? lamps : Math.max(lamps * 0.7, brake));
      });
      beam.intensity = lamps * 5;
      return root;
    };
    /** Puts a person (made with bust: true) behind the wheel, or beside the driver with side = -1. */
    root.sit = (who, side = 1) => {
      const high = ry - b.front[1];
      who.scale.setScalar((high * 0.38) / (0.156 * who.tall));
      who.position.set(b.mid + 0.34, b.front[1] + high * 0.44 - high * 0.38 * (0.744 / 0.156), side * 0.4);
      body.add(who);
      return who;
    };
    root.half = b.half;
    return root.pose();
  }

  // ---------- road works ----------
  const cone = () =>
    group(
      box(0.42, 0.04, 0.42, paint("#e2531f"), [0, 0.02, 0], undefined, 0.01),
      tube(0.16, 0.64, paint("#f2601f", { roughness: 0.5 }), [0, 0.36, 0], undefined, 0.035),
      tube(0.115, 0.12, paint("#f4f4f0"), [0, 0.42, 0], undefined, 0.09),
      tube(0.08, 0.08, paint("#f4f4f0"), [0, 0.56, 0], undefined, 0.063),
    );
  function arrowBoard({ width = 2.2 } = {}) {
    const h = width * 0.5;
    const spots = [];
    for (let i = -4; i <= 4; i++) spots.push([i * 0.095, 0]);
    for (const s of [-1, 1]) for (let i = 1; i <= 2; i++) for (const v of [-1, 1]) spots.push([s * (0.38 - i * 0.075), v * i * 0.085]);
    const on = glow("#ffb327", 2.4);
    const lamps = spots.map(([x, y]) =>
      group(tube(width * 0.024, 0.05, on, [x * width, y * width, 0.06], [Math.PI / 2, 0, 0]), flare("#ff9d1f", width * 0.14, [x * width, y * width, 0.12], 0.7)),
    );
    const root = group(
      box(width, h, 0.1, paint("#15161a", { roughness: 0.8 })),
      [-1, 1].map((s) => box(0.08, 0.7, 0.08, paint("#d8dadd"), [s * width * 0.3, -h / 2 - 0.3, -0.05])),
      lamps,
    );
    /** lit 0..1; blinking is lit = Math.floor(t * 2) % 2 */
    root.pose = ({ lit = 1 } = {}) => {
      on.emissiveIntensity = 0.15 + lit * 2.4;
      for (const l of lamps) l.children[1].material.opacity = lit * 0.7;
      return root;
    };
    return root.pose();
  }
  const chevrons = canvasOf(512, 384, (c, W, H) => {
    c.fillStyle = "#f7c21a";
    c.fillRect(0, 0, W, H);
    c.fillStyle = "#17181b";
    for (let i = -2; i < 8; i++) {
      for (const s of [-1, 1]) {
        c.beginPath();
        const y = i * 92;
        c.moveTo(W / 2, y);
        c.lineTo(W / 2 + (s * W) / 2, y + 200);
        c.lineTo(W / 2 + (s * W) / 2, y + 246);
        c.lineTo(W / 2, y + 46);
        c.fill();
      }
    }
  });
  /** The crash cushion on a road-works truck. It reaches from x = 0 back to -length and folds like an accordion. */
  function cushion({ length = 5, folds = 14 } = {}) {
    const plateLength = (length / folds) * 1.28;
    const metal = paint("#d4d9e0", { metalness: 0.35, roughness: 0.4 });
    const edge = paint("#f0b416");
    const plates = Array.from({ length: folds }, (_, i) =>
      group(
        [-1, 1].map((s) => box(0.05, 1.05, plateLength, metal, [0, 0.85, 0], undefined, 0.01)).slice(0, 1),
        i % 3 === 0 && box(0.08, 1.14, 0.09, edge, [0, 0.85, plateLength / 2], undefined, 0.02),
      ),
    );
    const sides = [-1, 1].map((s) => group(plates.map((p) => p.clone())));
    const face = mesh(new T.PlaneGeometry(1.9, 1.2), new T.MeshStandardMaterial({ map: chevrons, roughness: 0.5 }), [-0.09, 0.9, 0], [0, -Math.PI / 2, 0]);
    const head = group(
      box(0.14, 1.3, 2.05, edge, [0, 0.9, 0]),
      face,
      [-1, 1].map((s) => wheel(0.17, 0.25, s * 0.8)),
      [-1, 1].map((s) => tube(0.09, 0.04, glow("#ff3322", 1.6), [-0.1, 1.38, s * 0.8], [0, 0, Math.PI / 2])),
    );
    const top = box(1, 0.06, 1.5, metal, [0, 1.32, 0]);
    const root = group(sides, head, top);
    /** fold: 0 stretched out, 1 squeezed flat */
    root.pose = ({ fold = 0 } = {}) => {
      const now = length * mix(1, 0.24, clamp(fold));
      const step = now / folds;
      const lean = Math.acos(clamp(step / plateLength));
      sides.forEach((side, n) => {
        const s = n ? 1 : -1;
        side.children.forEach((p, i) => {
          p.position.set(-(i + 0.5) * step, 0, s * 0.8);
          p.rotation.y = Math.PI / 2 + (i % 2 ? lean : -lean) * s;
        });
      });
      head.position.x = -now;
      top.scale.x = now;
      top.position.x = -now / 2;
      root.length = now;
      return root;
    };
    return root.pose();
  }

  // ---------- scenery ----------
  function tree({ kind = "round", leaf = "#4f8f35", seed = 1, size = 1 } = {}) {
    const bark = paint("#6a4a34", { roughness: 0.95 });
    const root = group(tube(0.17, 1.7, bark, [0, 0.85, 0], undefined, 0.11));
    const base = new T.Color(leaf);
    if (kind === "pine") {
      for (let i = 0; i < 4; i++) {
        const green = paint(base.clone().offsetHSL(0, 0, i * 0.02 - 0.03), { roughness: 0.9 });
        root.add(mesh(new T.ConeGeometry(1.15 - i * 0.23, 1.35, 9), green, [0, 1.6 + i * 0.75, 0], [0, i, 0]));
      }
    } else {
      for (let i = 0; i < 9; i++) {
        const g = new T.IcosahedronGeometry(0.62 + seeded(seed * 9 + i) * 0.4, 1);
        const a = i * 2.4;
        const wide = i === 0 ? 0 : 0.75;
        const green = paint(base.clone().offsetHSL(0, 0, (seeded(seed + i * 3) - 0.5) * 0.09), { roughness: 0.95, flatShading: true });
        root.add(mesh(g, green, [Math.cos(a) * wide, 2.3 + seeded(seed * 5 + i) * 1.1, Math.sin(a) * wide]));
      }
    }
    root.scale.setScalar(size);
    return root;
  }
  const rock = ({ color = "#7c7f88", seed = 1, size = 1 } = {}) => {
    const g = new T.IcosahedronGeometry(0.6, 1);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 0.78 + seeded(Math.round(p.getX(i) * 31 + p.getY(i) * 57 + p.getZ(i) * 91) + seed) * 0.4;
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k * 0.7, p.getZ(i) * k);
    }
    g.computeVertexNormals();
    const m = mesh(g, paint(color, { flatShading: true, roughness: 0.95 }), [0, 0.2, 0]);
    m.scale.setScalar(size);
    return group(m);
  };
  function house({ wide = 5, deep = 4, high = 2.8, wall = "#d9c7a3", roof = "#8a3f32", lit = false } = {}) {
    const pane = lit ? glow("#ffcf7a", 1.4) : paint("#6f9cc0", { roughness: 0.15 });
    const trim = paint("#f0ebe0");
    return group(
      box(wide, high, deep, paint(wall, { roughness: 0.85 }), [0, high / 2, 0]),
      slab([[-deep / 2 - 0.35, high], [deep / 2 + 0.35, high], [0, high + deep * 0.42]], wide + 0.5, paint(roof, { roughness: 0.8 })).rotateY(Math.PI / 2),
      box(0.95, 1.95, 0.08, paint("#5a3d2b"), [0, 0.98, deep / 2]),
      [-1, 1].flatMap((s) => [
        box(1.1, 1.05, 0.06, trim, [s * wide * 0.31, high * 0.58, deep / 2]),
        box(0.9, 0.85, 0.09, pane, [s * wide * 0.31, high * 0.58, deep / 2 + 0.005]),
        box(0.05, 0.85, 0.12, trim, [s * wide * 0.31, high * 0.58, deep / 2 + 0.005], undefined, 0.01),
      ]),
    );
  }
  function building({ wide = 8, deep = 8, floors = 10, color = "#8793a8", lit = 0.4, seed = 1 } = {}) {
    const high = floors * 3.1;
    const face = (emissive) =>
      canvasOf(512, 1024, (c, W, H) => {
        c.fillStyle = emissive ? "#000" : color;
        c.fillRect(0, 0, W, H);
        const across = 6;
        for (let f = 0; f < floors; f++) {
          for (let i = 0; i < across; i++) {
            const on = seeded(seed * 77 + f * 13 + i) < lit;
            c.fillStyle = emissive ? (on ? "#ffcb74" : "#000") : on ? "#ffdf9e" : "#2f3c55";
            c.fillRect((i + 0.18) * (W / across), (f + 0.2) * (H / floors), (W / across) * 0.64, (H / floors) * 0.55);
          }
        }
      });
    const side = new T.MeshStandardMaterial({ map: face(false), emissive: "#ffffff", emissiveMap: face(true), emissiveIntensity: 0.9, roughness: 0.7 });
    const top = paint(color);
    const m = mesh(new T.BoxGeometry(wide, high, deep), [side, side, top, top, side, side], [0, high / 2, 0]);
    return group(m, box(wide + 0.3, 0.4, deep + 0.3, top, [0, high, 0]));
  }
  const hut = ({ color = "#a5794c", size = 1 } = {}) => {
    const hide = paint(color, { roughness: 1, flatShading: true });
    const wood = paint("#5d4027", { roughness: 1 });
    const root = group(
      mesh(new T.ConeGeometry(1.7, 2.7, 9, 1), hide, [0, 1.35, 0]),
      mesh(new T.CircleGeometry(0.55, 3), paint("#20150f", { side: T.DoubleSide }), [0, 0.52, 1.36], [-0.5, 0, Math.PI / 2]),
      [0, 1, 2, 3, 4].map((i) => bar([Math.cos(i * 1.26) * 1.7, 0.05, Math.sin(i * 1.26) * 1.7], [-Math.cos(i * 1.26) * 0.32, 3.2, -Math.sin(i * 1.26) * 0.32], 0.07, wood)),
    );
    root.scale.setScalar(size);
    return root;
  };
  /** Fire flickers by film time: call pose({ t }). */
  function fire({ size = 1 } = {}) {
    const flame = canvasOf(256, 384, (c) => {
      const drop = (k, color) => {
        c.save();
        c.translate(128, 372);
        c.scale(k, k);
        c.beginPath();
        c.moveTo(0, 0);
        c.bezierCurveTo(-150, -10, -118, -150, -58, -196);
        c.bezierCurveTo(-52, -160, -36, -150, -26, -146);
        c.bezierCurveTo(-40, -230, 0, -300, 22, -352);
        c.bezierCurveTo(26, -270, 122, -200, 112, -92);
        c.bezierCurveTo(108, -30, 60, 0, 0, 0);
        c.fillStyle = color;
        c.fill();
        c.restore();
      };
      drop(1, "#f4511e");
      drop(0.74, "#ff9d1c");
      drop(0.46, "#ffe27a");
    });
    const flames = [[0, 1.25], [-0.2, 0.8], [0.2, 0.85]].map(([x, h]) => {
      const f = new T.Sprite(new T.SpriteMaterial({ map: flame, transparent: true, depthWrite: false, toneMapped: false }));
      f.center.set(0.5, 0.02);
      f.position.set(x, 0.12, 0);
      f.userData.high = h;
      return f;
    });
    const light = new T.PointLight("#ff8a35", 7, 13, 1.7);
    light.position.y = 0.9;
    const shine = flare("#ff8a30", 3, [0, 0.6, 0], 0.38);
    const wood = paint("#4a3020", { roughness: 1 });
    const root = group(flames, light, shine, [0, 1, 2, 3].map((i) => bar([Math.cos(i * 1.57) * 0.45, 0.06, Math.sin(i * 1.57) * 0.45], [-Math.cos(i * 1.57) * 0.12, 0.22, -Math.sin(i * 1.57) * 0.12], 0.1, wood)));
    root.scale.setScalar(size);
    root.pose = ({ t = 0 } = {}) => {
      flames.forEach((f, i) => {
        const h = f.userData.high * size;
        f.scale.set(h * 0.66 * (1 + Math.sin(t * 9 + i * 2) * 0.1), h * (1 + Math.sin(t * 13 + i * 1.7) * 0.14), 1);
        f.material.rotation = Math.sin(t * 7 + i * 2) * 0.09;
      });
      light.intensity = 6.5 + Math.sin(t * 17) * 0.7 + Math.sin(t * 11) * 0.7;
      return root;
    };
    return root.pose();
  }
  const lampPost = ({ high = 6 } = {}) => {
    const steel = paint("#6b7280", { metalness: 0.4 });
    const light = new T.SpotLight("#ffd79a", 6, high * 3, 0.85, 0.8, 1.2);
    light.position.set(1.2, high - 0.1, 0);
    light.target.position.set(1.4, 0, 0);
    return group(tube(0.08, high, steel, [0, high / 2, 0], undefined, 0.05), bar([0, high, 0], [1.3, high + 0.1, 0], 0.08, steel), box(0.5, 0.1, 0.22, glow("#ffe2ad", 2.4), [1.3, high, 0]), flare("#ffd08a", 2.2, [1.3, high - 0.1, 0], 0.6), light, light.target);
  };
  /** Sparks, dust or debris thrown from one point at time 0: call pose({ t }) with seconds since. */
  function burst({ count = 26, color = "#ffd25e", speed = 5, size = 0.09, fall = 9, life = 0.9, shiny = true } = {}) {
    const material = shiny ? new T.MeshBasicMaterial({ color }) : paint(color, { roughness: 1 });
    const bits = Array.from({ length: count }, () => mesh(new T.IcosahedronGeometry(size, 0), material));
    const root = group(bits);
    root.pose = ({ t = -1 } = {}) => {
      root.visible = t >= 0 && t < life;
      bits.forEach((b, i) => {
        const a = seeded(i + 1) * Math.PI * 2;
        const up = 0.35 + seeded(i + 40) * 0.9;
        const v = speed * (0.4 + seeded(i + 90) * 0.7);
        b.position.set(Math.cos(a) * v * t, Math.max(0, up * v * t - (fall * t * t) / 2), Math.sin(a) * v * t);
        b.scale.setScalar(Math.max(0.01, 1 - t / life));
      });
      return root;
    };
    return root.pose();
  }

  // ---------- people: drawn by hand on a card that turns to the camera ----------
  const INK = "#1c1a1d";
  const W = 512;
  const H = 960;
  const HAIR = {
    none: () => {},
    messy: (c, color) => {
      c.beginPath();
      c.moveTo(118, 205);
      for (const [x, y] of [[96, 150], [132, 158], [120, 92], [172, 118], [186, 48], [232, 92], [274, 34], [300, 90], [358, 60], [356, 116], [412, 116], [386, 160], [414, 212]]) c.lineTo(x, y);
      c.quadraticCurveTo(372, 150, 262, 148);
      c.quadraticCurveTo(160, 148, 118, 205);
      fillInk(c, color, 9);
    },
    spiky: (c, color) => {
      c.beginPath();
      c.moveTo(112, 222);
      for (const [x, y] of [[92, 130], [138, 128], [146, 30], [206, 86], [268, 8], [292, 84], [372, 38], [366, 112], [424, 120], [402, 226]]) c.lineTo(x, y);
      c.quadraticCurveTo(366, 158, 300, 166);
      c.lineTo(262, 142);
      c.lineTo(224, 168);
      c.quadraticCurveTo(142, 160, 112, 222);
      fillInk(c, color, 9);
    },
    long: (c, color) => {
      c.beginPath();
      c.moveTo(108, 372);
      c.quadraticCurveTo(66, 70, 256, 66);
      c.quadraticCurveTo(446, 70, 404, 372);
      c.lineTo(364, 362);
      c.quadraticCurveTo(392, 200, 344, 158);
      c.quadraticCurveTo(230, 190, 152, 170);
      c.quadraticCurveTo(122, 250, 148, 362);
      c.closePath();
      fillInk(c, color, 9);
    },
    grey: (c, color) => {
      for (const s of [-1, 1]) {
        c.beginPath();
        c.ellipse(256 + s * 146, 232, 26, 52, 0, 0, 7);
        fillInk(c, color, 8);
      }
    },
  };
  const HAT = {
    helmet: (c, color) => {
      c.beginPath();
      c.moveTo(112, 176);
      c.quadraticCurveTo(116, 46, 256, 42);
      c.quadraticCurveTo(396, 46, 400, 176);
      c.closePath();
      fillInk(c, color, 9);
      c.beginPath();
      c.roundRect(88, 160, 336, 30, 14);
      fillInk(c, color, 9);
      c.beginPath();
      c.roundRect(222, 34, 68, 96, 20);
      fillInk(c, color, 7);
    },
    cap: (c, color) => {
      c.beginPath();
      c.moveTo(116, 178);
      c.quadraticCurveTo(126, 58, 256, 56);
      c.quadraticCurveTo(388, 60, 394, 178);
      c.closePath();
      fillInk(c, color, 9);
      c.beginPath();
      c.roundRect(226, 160, 224, 28, 14);
      fillInk(c, color, 9);
    },
    crown: (c, color) => {
      c.beginPath();
      c.moveTo(142, 156);
      for (const [x, y] of [[130, 44], [192, 98], [256, 26], [320, 98], [382, 44], [370, 156]]) c.lineTo(x, y);
      c.closePath();
      fillInk(c, color, 9);
    },
  };
  function fillInk(c, color, width) {
    c.fillStyle = color;
    c.fill();
    c.lineWidth = width;
    c.strokeStyle = INK;
    c.lineJoin = "round";
    c.stroke();
  }
  const EYES = {
    open: { rx: 31, ry: 34 },
    wide: { rx: 40, ry: 44, dot: 9 },
    angry: { rx: 30, ry: 28, brow: 0.42 },
    sad: { rx: 29, ry: 31, brow: -0.36 },
    tired: { rx: 31, ry: 32, lid: 0.55 },
    closed: { shut: 1 },
    happy: { shut: -1 },
  };
  const MOUTHS = {
    smile: (c) => arcLine(c, -34, 0, 0, 34, 34, 0),
    flat: (c) => arcLine(c, -26, 6, 0, 4, 26, 6),
    sad: (c) => arcLine(c, -30, 20, 0, -10, 30, 20),
    o: (c) => open(c, 17, 21),
    talk: (c, a) => open(c, 24, 5 + a * 26),
    shout: (c) => open(c, 44, 42, true),
    teeth: (c) => {
      c.beginPath();
      c.roundRect(-40, -8, 80, 36, 14);
      fillInk(c, "#fff", 8);
      c.beginPath();
      for (const x of [-20, 0, 20]) c.moveTo(x, -8), c.lineTo(x, 28);
      c.moveTo(-40, 10);
      c.lineTo(40, 10);
      c.lineWidth = 4;
      c.stroke();
    },
  };
  function arcLine(c, x1, y1, x2, y2, x3, y3) {
    c.beginPath();
    c.moveTo(x1, y1);
    c.quadraticCurveTo(x2, y2, x3, y3);
    c.lineWidth = 9;
    c.lineCap = "round";
    c.strokeStyle = INK;
    c.stroke();
  }
  function open(c, rx, ry, teeth) {
    c.beginPath();
    c.ellipse(0, 8, rx, ry, 0, 0, 7);
    fillInk(c, "#5a1a22", 8);
    if (!teeth) return;
    c.save();
    c.clip();
    c.fillStyle = "#fff";
    c.fillRect(-rx, 8 - ry, rx * 2, 17);
    c.restore();
  }
  function limb(c, x, y, [a, b], l1, l2, end, color, sleeve) {
    const [mx, my] = [x + Math.sin(a) * l1, y + Math.cos(a) * l1];
    const [ex, ey] = [mx + Math.sin(a + b) * l2, my + Math.cos(a + b) * l2];
    c.lineCap = c.lineJoin = "round";
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(mx, my);
    c.lineTo(ex, ey);
    c.strokeStyle = INK;
    c.lineWidth = 19;
    c.stroke();
    if (sleeve) {
      const [sx, sy] = [x + (mx - x) * 0.72, y + (my - y) * 0.72];
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(sx, sy);
      c.lineWidth = 44;
      c.stroke();
      c.strokeStyle = sleeve;
      c.lineWidth = 28;
      c.stroke();
    }
    c.beginPath();
    if (end === "foot") {
      c.moveTo(ex, ey);
      c.lineTo(ex + 34, ey + 4);
      c.strokeStyle = INK;
      c.lineWidth = 21;
      c.stroke();
    } else {
      c.arc(ex, ey, 15, 0, 7);
      c.fillStyle = color;
      c.fill();
    }
    return [ex, ey];
  }
  const CLOTHES = {
    shirt: (c, color) => {
      c.beginPath();
      c.moveTo(256, 420);
      c.lineTo(256, 640);
      for (const y of [470, 530, 590]) c.moveTo(268, y), c.arc(268, y, 3, 0, 7);
      c.lineWidth = 5;
      c.strokeStyle = INK;
      c.stroke();
    },
    vest: (c) => {
      c.fillStyle = "#e9f03a";
      c.fillRect(196, 400, 26, 250);
      c.fillRect(290, 400, 26, 250);
      c.fillRect(170, 560, 172, 26);
    },
    suit: (c) => {
      c.beginPath();
      c.moveTo(214, 396);
      c.lineTo(256, 500);
      c.lineTo(298, 396);
      c.closePath();
      c.fillStyle = "#fff";
      c.fill();
      c.beginPath();
      c.moveTo(246, 404);
      c.lineTo(266, 404);
      c.lineTo(270, 480);
      c.lineTo(256, 500);
      c.lineTo(242, 480);
      c.fillStyle = "#b3261e";
      c.fill();
    },
    fur: (c) => {
      c.fillStyle = "rgba(60,36,18,.55)";
      for (let i = 0; i < 9; i++) {
        c.beginPath();
        c.ellipse(190 + seeded(i + 3) * 130, 420 + seeded(i + 30) * 210, 13, 8, seeded(i) * 3, 0, 7);
        c.fill();
      }
    },
    plain: () => {},
  };
  const POSES = {
    stand: { armL: [-0.28, 0.1], armR: [0.28, -0.1], legL: [-0.13, 0], legR: [0.13, 0] },
    drive: { armL: [-0.55, 1.5], armR: [0.55, -1.5], legs: false },
    shout: { armL: [-2.3, -0.35], armR: [2.3, 0.35], legL: [-0.25, 0], legR: [0.25, 0] },
    point: { armL: [-0.3, 0.1], armR: [1.55, 0.05], legL: [-0.15, 0], legR: [0.15, 0] },
    shrug: { armL: [-0.75, -1.5], armR: [0.75, 1.5], legL: [-0.13, 0], legR: [0.13, 0] },
    hold: { armL: [-0.5, 1.15], armR: [0.5, -1.15], legL: [-0.18, 0], legR: [0.18, 0] },
    sleep: { armL: [-0.3, 0.7], armR: [0.3, -0.7], legs: false, tilt: 0.3 },
  };
  /**
   * who: { hair, hairColor, hat, hatColor, clothes, color, tall }
   * pose: { pose, walk (steps taken), eyes, look: [x, y], mouth, talk 0..1, tilt, flip, t }
   */
  function person({ hair = "messy", hairColor = "#b98146", hat, hatColor = "#f2b81c", clothes = "shirt", color = "#a6303a", tall = 1.75, bust = false, beard = false } = {}) {
    const canvas = document.createElement("canvas");
    canvas.width = W;
    canvas.height = H;
    const c = canvas.getContext("2d");
    const map = new T.CanvasTexture(canvas);
    map.encoding = T.sRGBEncoding;
    map.anisotropy = 8;
    const material = new T.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.35, side: T.DoubleSide });
    const g = new T.PlaneGeometry((tall * W) / H, tall);
    g.translate(0, tall / 2, 0);
    const card = new T.Mesh(g, material);
    card.castShadow = true;
    const root = group(card);
    root.isPerson = true;
    root.tall = tall;
    let last = "";
    root.pose = (now = {}) => {
      const { pose = "stand", walk, eyes = "open", look = [0, 0], mouth = "smile", talk, flip = false, t = 0 } = now;
      const p = { ...POSES[pose], ...now };
      if (walk !== undefined) {
        const s = Math.sin(walk * Math.PI);
        Object.assign(p, { legL: [s * 0.5, -Math.max(0, -s) * 0.6], legR: [-s * 0.5, -Math.max(0, s) * 0.6], armL: [-s * 0.55, 0.35], armR: [s * 0.55, 0.35] });
      }
      const blink = (t + tall * 7) % 3.4 < 0.12 && !EYES[eyes].shut;
      const key = JSON.stringify([p, eyes, look, mouth, talk && Math.round(talk * 8), blink]);
      card.scale.x = flip ? -1 : 1;
      if (key === last) return root;
      last = key;
      c.clearRect(0, 0, W, H);
      if (p.legs !== false && !bust) {
        limb(c, 236, 660, p.legL, 128, 128, "foot", INK);
        limb(c, 276, 660, p.legR, 128, 128, "foot", INK);
      }
      limb(c, 194, 428, p.armL, 98, 92, "hand", INK, color);
      c.beginPath();
      c.moveTo(186, 408);
      c.quadraticCurveTo(256, 376, 326, 408);
      c.quadraticCurveTo(352, 540, 336, 668);
      c.quadraticCurveTo(256, 690, 176, 668);
      c.quadraticCurveTo(160, 540, 186, 408);
      fillInk(c, color, 10);
      c.save();
      c.clip();
      CLOTHES[clothes](c, color);
      c.fillStyle = "rgba(10,10,40,.13)";
      c.fillRect(292, 370, 80, 330);
      c.restore();
      limb(c, 318, 428, p.armR, 98, 92, "hand", INK, color);
      // head
      c.save();
      c.translate(256, 400);
      c.rotate(p.tilt ?? 0);
      c.translate(-256, -400);
      if (hair === "long") HAIR.long(c, hairColor);
      c.beginPath();
      c.ellipse(256, 246, 150, 146, 0, 0, 7);
      const skin = c.createRadialGradient(214, 190, 30, 256, 246, 170);
      skin.addColorStop(0, "#ffffff");
      skin.addColorStop(0.7, "#fbf9f6");
      skin.addColorStop(1, "#d9d5dc");
      fillInk(c, skin, 11);
      const fx = look[0] * 24;
      const fy = look[1] * 16;
      const kind = EYES[eyes];
      for (const s of [-1, 1]) {
        const x = 256 + s * 52 + fx;
        const y = 238 + fy;
        if (kind.shut || blink) {
          const up = kind.shut === -1 ? -22 : 20;
          c.beginPath();
          c.moveTo(x - 28, y);
          c.quadraticCurveTo(x, y + up, x + 28, y);
          c.lineWidth = 9;
          c.lineCap = "round";
          c.strokeStyle = INK;
          c.stroke();
          continue;
        }
        c.beginPath();
        c.ellipse(x, y, kind.rx, kind.ry, 0, 0, 7);
        fillInk(c, "#fff", 8);
        c.beginPath();
        c.arc(x + look[0] * kind.rx * 0.5, y + look[1] * kind.ry * 0.5 + (kind.lid ? 8 : 0), kind.dot ?? 12, 0, 7);
        c.fillStyle = INK;
        c.fill();
        if (kind.lid) {
          c.beginPath();
          c.rect(x - 44, y - 50, 88, 50 - kind.ry + kind.ry * 2 * kind.lid - 8);
          c.save();
          c.clip();
          c.beginPath();
          c.ellipse(x, y, kind.rx, kind.ry, 0, 0, 7);
          fillInk(c, "#e4e0e6", 8);
          c.restore();
        }
        if (kind.brow) {
          c.beginPath();
          c.moveTo(x - 38, y - 46 - s * kind.brow * -38);
          c.lineTo(x + 38, y - 46 + s * kind.brow * -38);
          c.lineWidth = 13;
          c.lineCap = "round";
          c.strokeStyle = INK;
          c.stroke();
        }
      }
      if (beard) {
        c.beginPath();
        c.ellipse(256 + fx, 304 + fy, 62, 22, 0, 0, 7);
        fillInk(c, hairColor, 8);
      }
      c.save();
      c.translate(256 + fx, 322 + fy);
      if (talk !== undefined) MOUTHS.talk(c, talk);
      else MOUTHS[mouth](c);
      c.restore();
      if (hair !== "long" && !(hat && hair !== "grey")) HAIR[hair](c, hairColor);
      if (hat) HAT[hat](c, hatColor);
      c.restore();
      map.needsUpdate = true;
      return root;
    };
    root.tint = (color) => material.color.set(color);
    return root.pose();
  }
  const waiting = [];
  /** A picture file as a texture. The film waits for it before its first frame. */
  const texture = (src) => {
    const map = new T.Texture();
    map.encoding = T.sRGBEncoding;
    map.anisotropy = 8;
    const image = new Image();
    // Studio's preview is a sealed frame: WebGL refuses a picture that was not asked for this way.
    if (location.protocol !== "file:") image.crossOrigin = "anonymous";
    waiting.push(
      new Promise((done, fail) => {
        image.onload = () => {
          map.image = image;
          map.needsUpdate = true;
          done();
        };
        image.onerror = () => fail(new Error(`Picture not found: ${src}`));
        image.src = src;
      }),
    );
    return map;
  };
  /**
   * A cut-out picture (png from cut_out) standing in the set: a tree, a house, an animal, a person.
   * width and height are the file's own pixels, tall is metres. It turns to the camera unless flat is true.
   */
  function picture({ src, width, height, tall = 2, flat = false, lit = false }) {
    const wide = (tall * width) / height;
    const g = new T.PlaneGeometry(wide, tall).translate(0, tall / 2, 0);
    const map = texture(src);
    const options = { map, transparent: true, alphaTest: 0.3, side: T.DoubleSide };
    const material = lit ? new T.MeshStandardMaterial({ ...options, roughness: 0.9 }) : new T.MeshBasicMaterial(options);
    const card = new T.Mesh(g, material);
    card.castShadow = true;
    const root = group(card);
    root.isPerson = !flat;
    root.tall = tall;
    root.tint = (color) => !lit && material.color.set(color);
    return root;
  }

  /** Mouth opening while somebody speaks: words come at an uneven, repeatable beat. */
  const talking = (t) => clamp(0.5 + Math.sin(t * 19) * 0.35 + Math.sin(t * 31 + 1) * 0.3);

  // ---------- the stage ----------
  function create({ canvas, sky = "day", fog = [30, 150] }) {
    const root = canvas.closest("[data-composition-id]");
    const w = Number(root.dataset.width);
    const h = Number(root.dataset.height);
    canvas.width = w;
    canvas.height = h;
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    renderer.outputEncoding = T.sRGBEncoding;
    renderer.toneMapping = T.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(40, w / h, 0.1, 400);
    const sun = new T.DirectionalLight("#fff", 1);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0006;
    sun.shadow.normalBias = 0.03;
    Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 80 });
    const fill = new T.HemisphereLight("#fff", "#888", 1);
    const dome = new T.Mesh(
      new T.SphereGeometry(300, 32, 20),
      new T.ShaderMaterial({
        side: T.BackSide,
        depthWrite: false,
        toneMapped: false,
        uniforms: { top: { value: new T.Color() }, low: { value: new T.Color() }, stars: { value: 0 } },
        vertexShader: "varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
        fragmentShader: `uniform vec3 top, low; uniform float stars; varying vec3 p;
          float r(vec3 q){ return fract(sin(dot(q, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
          void main(){
            float up = clamp(p.y * 1.9, 0., 1.);
            vec3 c = mix(low, top, pow(up, .62));
            vec3 g = p * 105.; vec3 cell = floor(g);
            float s = step(.9965, r(cell)) * smoothstep(.34, .05, length(fract(g) - .5));
            c += s * stars * smoothstep(.02, .25, p.y) * (.35 + .65 * r(cell + 3.));
            gl_FragColor = linearToOutputTexel(vec4(c, 1.));
          }`,
      }),
    );
    dome.renderOrder = -2;
    scene.add(sun, sun.target, fill, dome);
    const stage = { scene, camera, renderer, sun, look: null };

    /** Changes the hour: "day", "dusk", "night", or a mix of two with how far between. */
    stage.sky = (a, b = a, how = 0) => {
      const [x, y] = [SKIES[a], SKIES[b]];
      const color = (k) => new T.Color(x[k]).lerp(new T.Color(y[k]), how);
      const num = (k) => mix(x[k], y[k], how);
      dome.material.uniforms.top.value.copy(color("top"));
      dome.material.uniforms.low.value.copy(color("low"));
      dome.material.uniforms.stars.value = num("stars");
      sun.color.copy(color("sun"));
      sun.intensity = num("power");
      fill.color.copy(color("sky"));
      fill.groundColor.copy(color("ground"));
      fill.intensity = num("fill");
      scene.fog = new T.Fog(color("low"), ...fog);
      stage.look = { person: color("person"), from: mix3(x.from, y.from, how), leaf: x.leaf };
      for (const [m, k] of stage.painted ?? []) m.color.copy(color(k));
      return stage;
    };
    stage.painted = [];
    const hour = (key, extra) => {
      const m = paint("#fff", { roughness: 0.95, ...extra });
      stage.painted.push([m, key]);
      return m;
    };

    /** Ground, a road along x, and trees and hills on both sides. */
    stage.road = ({ lanes = 3, lane = 3.6, length = 260, trees = 46, seed = 1, hills = true } = {}) => {
      const wide = lanes * lane + 3;
      const speckle = canvasOf(1024, 1024, (c, S) => {
        c.fillStyle = "#e2e2e2";
        c.fillRect(0, 0, S, S);
        for (let i = 0; i < 9000; i++) {
          const v = 196 + Math.floor(seeded(i) * 59);
          c.fillStyle = `rgba(${v},${v},${v},.5)`;
          c.fillRect(seeded(i + 0.3) * S, seeded(i + 0.6) * S, 2 + seeded(i + 0.1) * 3, 2);
        }
        c.strokeStyle = "rgba(90,90,105,.55)";
        c.lineWidth = 4;
        for (let i = 0; i < 4; i++) {
          c.beginPath();
          let [x, y] = [seeded(i + 700) * S, seeded(i + 800) * S];
          c.moveTo(x, y);
          for (let j = 0; j < 9; j++) c.lineTo((x += (seeded(i * 11 + j) - 0.35) * 90), (y += (seeded(i * 17 + j) - 0.5) * 70));
          c.stroke();
        }
      });
      speckle.wrapS = speckle.wrapT = T.RepeatWrapping;
      speckle.repeat.set(length / 12, wide / 12);
      const flat = (l, d, material, y, z = 0, x = 0) => {
        const m = mesh(new T.PlaneGeometry(l, d), material, [x, y, z], [-Math.PI / 2, 0, 0]);
        m.castShadow = false;
        return m;
      };
      const white = hour("person", { roughness: 0.7 });
      const yellow = paint("#e6b422");
      const things = [flat(600, 600, hour("grass"), -0.06), flat(length, wide, hour("road", { map: speckle }), 0)];
      things.push(flat(length, 0.16, white, 0.012, (lanes * lane) / 2), flat(length, 0.16, yellow, 0.012, (-lanes * lane) / 2));
      const dashes = new T.InstancedMesh(new T.PlaneGeometry(3, 0.16).rotateX(-Math.PI / 2), white, Math.floor(length / 9) * (lanes - 1));
      const at = new T.Matrix4();
      let n = 0;
      for (let l = 1; l < lanes; l++) for (let i = 0; i < Math.floor(length / 9); i++) dashes.setMatrixAt(n++, at.makeTranslation(-length / 2 + i * 9, 0.012, (l - lanes / 2) * lane));
      dashes.receiveShadow = true;
      things.push(dashes);
      const kinds = [1, 2, 3].map((s) => tree({ seed: s, leaf: stage.look.leaf }));
      for (let i = 0; i < trees; i++) {
        const t = kinds[i % 3].clone();
        const side = i % 2 ? 1 : -1;
        t.position.set((seeded(seed + i) - 0.5) * length * 0.95, -0.06, side * (wide / 2 + 5 + seeded(seed + i + 50) ** 2 * 34));
        t.scale.setScalar(0.9 + seeded(seed + i + 99) * 1.1);
        t.rotation.y = i;
        things.push(t);
      }
      if (hills) {
        const green = hour("leaf", { flatShading: true });
        for (let i = 0; i < 18; i++) {
          const a = (i / 18) * Math.PI * 2;
          const m = mesh(new T.IcosahedronGeometry(20 + seeded(seed + i) * 16, 2), green, [Math.cos(a) * 150, -9, Math.sin(a) * 120]);
          m.scale.y = 0.55;
          m.castShadow = false;
          things.push(m);
        }
      }
      const g = group(things);
      scene.add(g);
      stage.sky(...(stage.hour ?? [sky]));
      return g;
    };
    /** Open land without a road. */
    stage.land = ({ trees = 40, clear = 9, kind = "round", seed = 1, hills = true, color } = {}) => {
      const g = stage.road({ lanes: 1, lane: 0.01, length: 1, trees: 0, hills });
      g.children.slice(1, 5).forEach((m) => (m.visible = false));
      if (color) {
        g.children[0].material = paint(color, { roughness: 1 });
      }
      for (let i = 0; i < trees; i++) {
        const t = tree({ kind, seed: (i % 4) + 1, leaf: stage.look.leaf });
        const a = i * 2.39996;
        const r = clear + seeded(seed + i) * 45;
        t.position.set(Math.cos(a) * r, -0.06, Math.sin(a) * r);
        t.scale.setScalar(0.9 + seeded(seed + i + 9) * 1);
        g.add(t);
      }
      return g;
    };
    stage.add = (thing, at = [0, 0, 0], turn = 0) => {
      thing.position.set(...at);
      thing.rotation.y = turn;
      scene.add(thing);
      return thing;
    };
    /**
     * A painted 16:9 background behind everything, as in a theatre: it follows the camera, so it seems far away. Look towards -z.
     * With ground, plain land runs up to it in that colour.
     */
    stage.backdrop = ({ src, distance = 60, high = 54, lift = 5, ground } = {}) => {
      const material = new T.MeshBasicMaterial({ map: texture(src), fog: false, depthWrite: false, toneMapped: false });
      const wall = new T.Mesh(new T.PlaneGeometry((high * 16) / 9, high), material);
      wall.renderOrder = -1;
      scene.add(wall);
      stage.behind = { wall, distance, lift };
      if (ground) {
        const floor = mesh(new T.PlaneGeometry(400, 400), paint(ground, { roughness: 1 }), [0, -0.02, 0], [-Math.PI / 2, 0, 0]);
        floor.castShadow = false;
        scene.add(floor);
      }
      return wall;
    };
    /** Streaks past the lens while something drives fast. */
    const wind = group(Array.from({ length: 26 }, () => mesh(new T.PlaneGeometry(1, 0.012), new T.MeshBasicMaterial({ color: "#fff", transparent: true, opacity: 0.35, side: T.DoubleSide, depthWrite: false }))));
    wind.visible = false;
    scene.add(wind);
    stage.wind = (t, around, power = 1) => {
      wind.visible = power > 0;
      wind.children.forEach((l, i) => {
        const x = ((seeded(i) * 30 - t * 38) % 30 + 30) % 30 - 15;
        l.position.set(around[0] + x, 0.4 + seeded(i + 5) * 3, around[2] + (seeded(i + 9) - 0.5) * 9);
        l.scale.x = 1.5 + seeded(i + 2) * 2.5;
        l.material.opacity = 0.3 * power;
        l.castShadow = false;
      });
    };

    let shots = [];
    /**
     * Shots in order: { at, from: { eye, to, fov }, till: { eye, to, fov }, ease, shake, play(t, s, p) }.
     * at: film second it begins; s: seconds into the shot; p: 0..1 through it.
     */
    stage.shots = (list) => {
      const total = Number(root.dataset.duration);
      shots = list.map((s, i) => ({ ...s, end: list[i + 1]?.at ?? total }));
      const seek = (event) => stage.draw(event.detail.time);
      window.addEventListener("hf-seek", seek);
      stage.draw(0);
      if (waiting.length) {
        window.__hf = window.__hf || {};
        window.__hf.buildReady = window.__hf.buildReady || {};
        window.__hf.buildReady.stage3d = Promise.all(waiting).then(() => stage.draw(stage.now ?? 0));
      }
      return stage;
    };
    const v = new T.Vector3();
    stage.draw = (time) => {
      stage.now = time;
      const shot = shots.findLast((s) => time >= s.at - 1e-6) ?? shots[0];
      if (!shot) return;
      const s = Math.max(0, time - shot.at);
      const p = clamp(s / (shot.end - shot.at));
      wind.visible = false;
      shot.play?.(time, s, p);
      const from = typeof shot.from === "function" ? shot.from(time, s, p) : shot.from;
      const till = typeof shot.till === "function" ? shot.till(time, s, p) : (shot.till ?? from);
      const k = ease[shot.ease ?? "soft"](p);
      const eye = mix3(from.eye, till.eye, k);
      const to = mix3(from.to, till.to, k);
      const power = typeof shot.shake === "function" ? shot.shake(s) : (shot.shake ?? 0.012);
      eye[0] += Math.sin(time * 7.3) * power;
      eye[1] += Math.sin(time * 9.1 + 1) * power;
      to[1] += Math.sin(time * 6.1 + 2) * power;
      camera.fov = mix(from.fov ?? 40, till.fov ?? from.fov ?? 40, k);
      camera.updateProjectionMatrix();
      camera.position.set(...eye);
      camera.lookAt(...to);
      dome.position.copy(camera.position);
      if (stage.behind) {
        const { wall, distance, lift } = stage.behind;
        camera.getWorldDirection(v);
        // Turning the camera slides it a little: enough to feel far away, too little to show its edge.
        const aside = Math.max(-1.2, Math.min(1.2, v.x / Math.max(0.2, -v.z)));
        wall.position.set(eye[0] * 0.92 + aside * distance * 0.88, eye[1] * 0.92 + lift, eye[2] - distance);
      }
      // Shadows stay sharp where the camera looks.
      sun.target.position.set(...to);
      sun.position.set(to[0] + stage.look.from[0], to[1] + stage.look.from[1], to[2] + stage.look.from[2]);
      scene.traverse((o) => {
        if (!o.isPerson) return;
        o.getWorldPosition(v);
        const turn = Math.atan2(camera.position.x - v.x, camera.position.z - v.z);
        let parent = 0;
        for (let q = o.parent; q; q = q.parent) parent += q.rotation.y;
        o.rotation.y = turn - parent;
        o.tint(stage.look.person);
      });
      renderer.render(scene, camera);
    };
    return stage.sky(sky);
  }

  window.Stage3D = { create, during, ease, mix, clamp, seeded, talking, paint, glow, box, tube, bar, slab, group, mesh, sign, flare, vehicle, cone, arrowBoard, cushion, tree, rock, house, building, hut, fire, lampPost, burst, person, picture };
})();
