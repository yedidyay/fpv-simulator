'use strict';
// What a boat leaves on the water: the track it really followed stays where it was and falls apart with age.
// Row 0 of a track is the boat now, the rows after it are where it was, every GAP metres.
(() => {
  const ROWS = 64, GAP = 2, SEA = -1.6, DROPS = 480;

  function track(boats) {
    const data = new Float32Array(boats * ROWS * 4); // x, z, when, metres travelled
    return {
      data,
      put(boat, x, z, now) {
        const o = boat * ROWS * 4, moved = Math.hypot(x - data[o], z - data[o + 1]);
        if (!data[o + 2] || moved > 12) for (let r = 0; r < ROWS; r++) data.set([x, z, now, 0], o + r * 4); // another boat took this place
        else if (data[o + 3] + moved - data[o + 7] >= GAP) data.copyWithin(o + 4, o, o + (ROWS - 1) * 4);
        data.set([x, z, now, data[o + 3] + (moved > 12 ? 0 : moved)], o);
      },
    };
  }

  function create({ THREE, renderer, scene, camera }, boats) {
    const tracks = track(boats), map = new THREE.DataTexture(tracks.data, ROWS, boats, THREE.RGBAFormat, THREE.FloatType), size = new THREE.Vector2();
    const uniforms = { track: { value: map }, now: { value: 0 }, pixels: { value: 900 } };
    const COMMON = `uniform highp sampler2D track; uniform float now; vec4 row(int r, int boat) { return texelFetch(track, ivec2(clamp(r, 0, ${ROWS - 1}), boat), 0); }`;
    const NOISE = `float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;

    // The surface: a churned strip behind the propeller, and two swells that run outwards from the bow
    const HALF = [[.25, 0], [.5, 0], [1, -1.5], [1, -.7], [1, 0], [1, .7], [1, 1.7]], ACROSS = [...HALF.map(([a, b]) => [-a, -b]).reverse(), [0, 0], ...HALF], at = [], idx = [];
    for (let r = 0; r < ROWS; r++) ACROSS.forEach(([a, b], i) => { at.push(a, b, r); if (r && i) { const v = r * ACROSS.length + i; idx.push(v, v - ACROSS.length, v - 1, v - 1, v - ACROSS.length, v - 1 - ACROSS.length); } });
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, i) => +(i % 3 === 1)), 3)); g.setIndex(idx);
    g.instanceCount = boats;
    const material = new THREE.MeshStandardMaterial({ color: '#1c4a55', roughness: .12, metalness: .1, envMapIntensity: 1.2, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -8 });
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\n${COMMON}\nvarying vec2 vFlat; varying vec4 vForm; varying vec3 vLife;`)
        .replace('#include <beginnormal_vertex>', `
          int r = int(position.z + .5); vec4 here = row(r, gl_InstanceID), fore = row(r - 1, gl_InstanceID), aft = row(r + 1, gl_InstanceID);
          vec2 dir = fore.xy - aft.xy; float gone = length(dir); dir = gone > .001 ? dir / gone : vec2(0., 1.); vec2 over = vec2(-dir.y, dir.x);
          float d = row(0, gl_InstanceID).w - here.w, age = now - here.z, power = smoothstep(1., 7.5, (fore.w - aft.w) / max(fore.z - aft.z, .01));
          float arm = .95 + 11. * (1. - exp(-d * .021)), thick = .3 + 1.3 * (1. - exp(-d * .03)), v = position.x * arm + position.y * thick, off = (abs(v) - arm) / thick;
          float fade = smoothstep(${(ROWS - 3) * GAP}., ${ROWS * GAP * 0.6}, d) * smoothstep(17., 9., age), rise = power * fade * (.17 + .09 * sin(here.x * 1.9 + here.y * 1.3 + position.x * 2.)) * smoothstep(0., 3., d) * exp(-d / 28.) * exp(-off * off), plume = power * fade * .3 * exp(-pow((d - 8.) / 2.2, 2.)) * exp(-v * v * 1.4);
          float slope = (-2. * off / thick * rise * sign(v)) - 2.8 * v * plume;
          vec3 objectNormal = normalize(vec3(-slope * over.x, 1., -slope * over.y));`)
        .replace('#include <begin_vertex>', `vec3 transformed = vec3(here.x + over.x * v, ${SEA} + .02 + rise + plume, here.y + over.y * v);
          vFlat = transformed.xz; vForm = vec4(d, v, arm, thick); vLife = vec3(power, fade, rise);`);
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform float now; varying vec2 vFlat; varying vec4 vForm; varying vec3 vLife; ${NOISE}\nfloat foam, lace;`)
        .replace('#include <color_fragment>', `
          float d = vForm.x, v = abs(vForm.y), off = (v - vForm.z) / vForm.w + (noise(vFlat * 1.3) - .5) * 1.1 * smoothstep(0., 6., d), wide = .8 + 2.1 * (1. - exp(-d * .035)), drift = now * .22;
          vec2 bent = vFlat + .35 * vec2(noise(vFlat * .9 + drift), noise(vFlat.yx * .9 - drift)); // the pattern lies still on the water and slowly curls
          float net = 1. - abs(2. * noise(bent * 1.25) - 1.), fine = 1. - abs(2. * noise(bent * 3.1 + drift * .6) - 1.);
          lace = net * .42 + fine * .3 + noise(bent * 7.) * .18 + noise(vFlat * 19.) * .1;
          float ragged = v + (noise(vFlat * .8) - .5) * .5 * wide, wash = smoothstep(wide, wide * .35, ragged) * smoothstep(1.5, 4., d) * exp(-max(d - 6., 0.) / 42.);
          float crest = exp(-off * off * (off > 0. ? 2.6 : .8)) * exp(-d / 19.) * smoothstep(0., 1.5, d), between = smoothstep(.4, -1.2, off) * .34 * exp(-d / 17.) * smoothstep(1., 5., d);
          float cover = clamp(max(wash * (.66 + .36 * exp(-d / 9.)), crest * .92) + between, 0., 1.) * vLife.x * vLife.y;
          foam = smoothstep(.98 - cover, 1.42 - cover, lace) * smoothstep(0., .12, cover);
          float lump = noise(bent * 4.6 + 3.) * .6 + noise(vFlat * 13.) * .4;
          diffuseColor.rgb = mix(mix(diffuseColor.rgb, vec3(.09, .34, .35), .4 + .6 * cover), mix(vec3(.42, .6, .64), vec3(.9, .93, .94), smoothstep(.2, .7, lump)), foam); // water full of air is light green
          diffuseColor.a = max(foam * .96, max(cover * .5, min(vLife.z * 3., .55)));`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, .95, foam);')
        .replace('#include <normal_fragment_maps>', `{ float near = 1. / (1. + length(vViewPosition) * .05); vec2 c = vFlat * 2.2 + now * .5; float h = noise(c) + .5 * noise(c * 2.6);
          normal = normalize(normal + (viewMatrix * vec4(h - noise(c + vec2(.2, 0.)) - .5 * noise((c + vec2(.2, 0.)) * 2.6), 0., h - noise(c + vec2(0., .2)) - .5 * noise((c + vec2(0., .2)) * 2.6), 0.)).xyz * 1.2 * near); }`);
    };
    const surface = new THREE.Mesh(g, material);
    surface.receiveShadow = true; surface.renderOrder = 1;

    // Spray: thrown sideways where the bow cuts the water, and up behind the propeller. Each drop is computed from its age, nothing is stored
    const seeds = Float32Array.from({ length: DROPS * boats * 4 }, (_, i) => i % 4 === 3 ? Math.floor(i / 4 / DROPS) : Math.random()), spray = new THREE.BufferGeometry();
    spray.setAttribute('position', new THREE.BufferAttribute(new Float32Array(DROPS * boats * 3), 3)); spray.setAttribute('drop', new THREE.BufferAttribute(seeds, 4));
    const mist = new THREE.Points(spray, new THREE.ShaderMaterial({
      uniforms, transparent: true, depthWrite: false,
      vertexShader: `${COMMON} attribute vec4 drop; uniform float pixels; varying float vShow;
        void main() { int boat = int(drop.w + .5); vec4 head = row(0, boat), last = row(2, boat); vec2 dir = head.xy - last.xy; float gone = length(dir); dir = gone > .001 ? dir / gone : vec2(0., 1.);
          float speed = (head.w - last.w) / max(head.z - last.z, .01), power = smoothstep(2.5, 10., speed) * step(now - head.z, .5), side = drop.x < .5 ? -1. : 1.;
          bool stern = drop.y > .62; float life = .4 + .35 * drop.z, age = fract(now / life + drop.x * 17.) * life, k = fract(drop.x * 37.);
          vec2 from = stern ? vec2(-4.2, side * .45 * k) : vec2(1.4 - 3.4 * k, side * (1.05 + .15 * k)), out2 = stern ? vec2(speed * .25, side * k * 1.3) : vec2(speed * .5, side * (1. + 2.4 * drop.z));
          float up = (stern ? 2. + 1.6 * k : 1.3 + 2.1 * fract(drop.z * 13.)) * power; vec2 p = from + out2 * age - vec2(speed * age, 0.); // the boat runs away from its drops
          vec3 w = vec3(head.x + dir.x * p.x - dir.y * p.y, ${SEA} + .12 + up * age - 4.9 * age * age, head.y + dir.y * p.x + dir.x * p.y);
          vShow = power * (drop.z > .6 ? .5 : .95) * (1. - age / life) * smoothstep(0., .06, age) * step(${SEA}, w.y);
          vec4 e = viewMatrix * vec4(w, 1.); gl_Position = vShow > 0. ? projectionMatrix * e : vec4(2., 2., 2., 1.); gl_PointSize = min(pixels * (.025 + .05 * k * k + (.1 + age * .7) * step(.6, drop.z) + age * .08) / max(-e.z, .3), 200.); }`,
      fragmentShader: `varying float vShow; void main() { float d = length(gl_PointCoord - .5) * 2.; gl_FragColor = vec4(vec3(.84, .88, .9), vShow * smoothstep(1., .2, d) * .8);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`,
    }));
    const around = new THREE.Box3(), spot = new THREE.Vector3();
    g.boundingSphere = spray.boundingSphere = new THREE.Sphere(); // around all boats, see draw()
    mist.renderOrder = 2;
    scene.add(surface, mist);

    // The stern sits deeper than the floor, so sea and wake would stand in the boat. An unseen lid just below the edge of the hull is drawn before all water and keeps it out.
    // Outline of MODELS.speedboat (harbour.js) at this height, in the middle of its plating; the bow is -z.
    const LID = 0.6, EDGE = [[1.145, 3.28], [1.18, -0.4], [0.975, -1.9], [0.56, -2.9], [0.03, -3.65]], hold = new THREE.ShapeGeometry(new THREE.Shape([...EDGE, ...EDGE.map(([x, z]) => [-x, z]).reverse()].map(([x, z]) => new THREE.Vector2(x, -z)))).rotateX(-Math.PI / 2).translate(0, LID, 0);
    const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true, side: THREE.DoubleSide }); // transparent: after everything solid

    return {
      put: tracks.put,
      lid() { const m = new THREE.Mesh(hold, unseen); m.renderOrder = -1; return m; }, // one for every boat, as a child of its mesh
      draw(now) {
        around.makeEmpty();
        for (let o = 0; o < tracks.data.length; o += ROWS * 4) around.expandByPoint(spot.set(tracks.data[o], SEA, tracks.data[o + 1]));
        around.getBoundingSphere(g.boundingSphere).radius += ROWS * GAP + 20;
        uniforms.now.value = now; map.needsUpdate = true; uniforms.pixels.value = renderer.getDrawingBufferSize(size).y * camera.projectionMatrix.elements[5] / 2;
      },
    };
  }

  const Wake = { ROWS, GAP, track, create };
  if (typeof module !== 'undefined') module.exports = Wake; else window.Wake = Wake;
})();
