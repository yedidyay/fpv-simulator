// Screen effects: sunbeams, smoke, rings on calm water, motion blur and hot air. The scene is drawn once into a picture that also knows how far every point is;
// small passes make their part from that, and one full-screen pass puts everything on the canvas.
globalThis.Effects = (() => {
  const SLOW = 0.0185, LATE = 0.025, SPAN = 1.3, SETTLE = 0.5; // seconds: frames that are too long on average (54 a second), one that missed its turn on the screen, how long is measured, and how long a new step takes to show
  const FULL = 0.0132, ROOM = 0.011; // seconds the graphics processor may need for one picture (a screen of 60 leaves 0.0167), and the most at which a better step, up to a fifth dearer, still fits

  // Which step of quality to use, 0 is the best. One step down as soon as the frames are too long; up again only after a calm time, and that time
  // doubles whenever the better step turned out to be too much, so the picture does not swing.
  // Where the browser tells how busy the graphics processor is, it steps down before a picture is late and never up to what will not fit.
  function ladder(last, level = 0) {
    let sum = 0, n = 0, late = 0, calm = 0, wait = 10, since = Infinity, long = 0, hold = 0;
    return (dt, busy = 0) => {
      if (dt <= 0.09) long = 0; else if (long++ < 20) return level; // a hitch says nothing about the picture, many in a row do
      if (hold > 0) { hold -= dt; since += dt; return level; }
      sum += dt; n++; late += dt > LATE;
      if (sum < SPAN && !(late > 5 && late > n * 0.3)) return level; // when many are late there is no need to go on counting: a third of a second is enough
      const mean = sum / n;
      since += sum; calm = mean < SLOW && late <= n * 0.03 && busy < ROOM ? calm + sum : 0; sum = n = late = 0; // counted, as a browser may show 56 a second and have time to spare
      if ((mean > SLOW || busy > FULL) && level < last) {
        wait = since < 12 ? Math.min(300, wait * 2) : Math.max(wait, Math.min(40, wait * 1.5)); // a place that was too much may come back
        level = Math.min(last, level + (mean > 0.027 ? 4 : mean > 0.0225 ? 3 : mean > 0.0205 ? 2 : 1)); since = Infinity; hold = SETTLE;
      } else if (calm >= wait && level) { level--; since = calm = 0; hold = SETTLE; }
      return level;
    };
  }
  // Every step draws less that is far away (quality.detail) and later fewer points of the picture, as that is where the time goes; from the step with its name on, an effect is off too (blur and hot air share a pass).
  const DETAIL = [1, 0.85, 0.7, 0.6, 0.52, 0.45, 0.38, 0.32, 0.27], SIZES = [1, 1, 0.92, 0.86, 0.8, 0.75, 0.68, 0.6, 0.52], BLUR = 4, PARALLAX = 5, REFLECTIONS = 5, RAYS = 6, SMOKE = 7, START = 3, PHONE = 5, LAST = SIZES.length - 1;

  const TURN = 0.2, SHUTTER = 0.7, CAP = 0.022; // how much of the camera's own turning smears, how long the shutter is open (of 1/60 s), longest smear (of the height)
  const WIDE = 20, GRID = 256, AIR = 40, PUFFS = 220, MOVERS = 24, SPOTS = 32; // metres of water that move around the drone, its grid, loose puffs of smoke, moving things that smear, places with hot air

  function create({ THREE, World, renderer, scene, camera, SUN, water, look }) {
    const { quality } = look, gl = renderer.getContext(), size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const picture = (w, h, more) => new THREE.WebGLRenderTarget(w, h, { depthBuffer: false, ...more });
    const target = picture(size.x, size.y, { depthBuffer: true, colorSpace: THREE.SRGBColorSpace }); // no multisampling: it takes 3 ms of every frame on a small card, and lastPass smooths the edges for a fraction of that
    target.isXRRenderTarget = true; target.texture.internalFormat = 'RGBA8'; // so the materials do tone mapping and colours exactly as for the canvas, and the shader reads the values as they are
    renderer.setRenderTarget(target);
    const fine = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    renderer.setRenderTarget(null);
    const chunks = THREE.ShaderChunk, plain = 'diffuseColor.a = 1.0;';
    if (!fine || !chunks.opaque_fragment.includes(plain)) { target.dispose(); return null; }
    // The solid materials write how far they are into the alpha of the picture (0.3 m to 2.4 km in 255 steps of 3.5%), nobody else reads it: to get a depth texture out of the antialiased target costs more than all passes here together.
    // shortcut: glass and water count as farther than they are; a depth texture when something needs their distance
    chunks.opaque_fragment = chunks.opaque_fragment.replace(plain, 'diffuseColor.a = clamp( log2( max( 1. / gl_FragCoord.w, .3 ) / .3 ) / 13., 0., 1. );');
    const half = v => Math.max(1, Math.ceil(v / 2)), motion = picture(half(size.x), half(size.y)), smoke = picture(half(size.x), half(size.y)), rays = picture(half(size.x / 2), half(size.y / 2), { format: THREE.RedFormat }), halo = picture(half(size.x / 2), half(size.y / 2), { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    renderer.setClearColor(0, 0); // the sky covers it in the scene; the smoke starts from nothing
    renderer.info.autoReset = false; // counted per frame, not per pass

    const noise = (() => { // soft noise that repeats, two different ones
      const N = 128, data = new Uint8Array(N * N * 4), lattice = Array.from({ length: 2 }, () => Float32Array.from({ length: N * N }, Math.random));
      const at = (l, x, y, step) => { // value noise with cells of `step` points
        const m = N / step, i = Math.floor(x / step), j = Math.floor(y / step), s = t => t * t * (3 - 2 * t), fx = s(x / step - i), fy = s(y / step - j), v = (a, b) => l[(b % m) * N + a % m + step];
        return (v(i, j) * (1 - fx) + v(i + 1, j) * fx) * (1 - fy) + (v(i, j + 1) * (1 - fx) + v(i + 1, j + 1) * fx) * fy;
      };
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) for (let k = 0; k < 2; k++) data[(y * N + x) * 4 + k] = 255 * (at(lattice[k], x, y, 32) * 0.5 + at(lattice[k], x, y, 16) * 0.27 + at(lattice[k], x, y, 8) * 0.15 + at(lattice[k], x, y, 4) * 0.08);
      const t = new THREE.DataTexture(data, N, N); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true;
      return t;
    })();

    const u = { // shared by all passes
      colour: { value: target.texture }, motion: { value: motion.texture }, smoke: { value: smoke.texture }, rays: { value: rays.texture }, halo: { value: halo.texture }, noise: { value: noise },
      scale: { value: new THREE.Vector2(1, 1) }, edge: { value: new THREE.Vector2(1, 1) }, tan2: { value: new THREE.Vector2(1, 1) }, texel: { value: new THREE.Vector2() },
      back: { value: new THREE.Matrix4() }, eye: { value: new THREE.Matrix4() }, shutter: { value: 0 }, heat: { value: 1 }, ground: { value: 0 }, sunView: { value: new THREE.Vector3() }, power: { value: 0 },
      time: { value: 0 }, amount: { value: 1 }, smoky: { value: 1 }, bright: { value: 1 }, moving: { value: 1 },
    };
    const COMMON = `
      uniform sampler2D colour, motion, smoke, rays, halo, noise; uniform vec2 scale, edge, tan2, texel; uniform mat4 back, eye; uniform vec3 sunView;
      uniform float shutter, heat, ground, power, time, amount, smoky, bright, moving; varying vec2 vUv;
      float far(float a) { return .3 * exp2(a * 13.); }
      float reach(vec2 at) { return far(textureLod(colour, min(at * scale, edge), 0.).a); }
      float speckle(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      vec2 smear(vec3 v, vec3 go) { // how far this point has moved in the picture; go: its own way since the last frame, all as the camera sees it
        vec4 was = back * vec4(v - go, 1.); vec2 s = (v.xy / -v.z - was.xy / max(-was.z, .05)) / tan2 * .5 * shutter;
        return s * min(1., ${CAP} / max(length(s * vec2(tan2.x / tan2.y, 1.)), 1e-6)); }
      vec2 pack(vec2 s) { return (s / ${CAP} * 127. + 128.) / 255.; }`;
    const FULL = 'varying vec2 vUv; void main() { vUv = position.xy * .5 + .5; gl_Position = vec4(position.xy, 0., 1.); }';
    const triangle = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const shader = (vertexShader, fragmentShader, more) => new THREE.ShaderMaterial({ uniforms: u, vertexShader, fragmentShader: COMMON + fragmentShader, depthTest: false, depthWrite: false, ...more });
    const pass = (...meshes) => { const s = new THREE.Scene(); meshes.forEach((m, i) => { m.frustumCulled = false; m.renderOrder = i; s.add(m); }); return s; }, whole = material => new THREE.Mesh(triangle, material);

    // ---- Sunbeams: how much of the air in front of a point the sun reaches, read from the middle square of the shadows in materials.js ----
    const lamp = { shade: { value: look.shadowMap.texture }, lamp: { value: new THREE.Matrix4() } }, { reach: reach, sunward, away } = look._.SQUARES[1], sheet = look.shadowMap.texture.image, tile = sheet.width / 2 / sheet.height;
    const right = new THREE.Vector3(SUN.z, 0, -SUN.x).normalize(), up = new THREE.Vector3().crossVectors(SUN, right);
    const rayPass = pass(whole(new THREE.ShaderMaterial({ uniforms: { ...u, ...lamp }, vertexShader: FULL, depthTest: false, depthWrite: false, fragmentShader: `${COMMON} uniform sampler2DShadow shade; uniform mat4 lamp;
      void main() {
      vec3 v = vec3((vUv * 2. - 1.) * tan2, -1.); float c1 = max(dot(normalize(v), sunView), 0.), glow = 1.3 * pow(c1, 1.6) + .7 * pow(c1, 8.); if (glow < .01) { gl_FragColor = vec4(0.); return; }
      ivec2 c = ivec2(gl_FragCoord.xy); int o = c.x ^ c.y; float j = (float((o & 1) * 8 + (c.y & 1) * 4 + (o & 2) + (c.y >> 1 & 1)) + .5) / 16., lit = 0., open = 0.;
      vec3 from = lamp[3].xyz, way = mat3(lamp) * v * min(reach(vUv), ${AIR}.) / 12.;
      for (int i = 0; i < 12; i++) { vec3 at = from + way * (float(i) + j); lit += textureLod(shade, at, 0.); }
      vec2 to = sunView.xy / -sunView.z / tan2 * .5 + .5 - vUv; to *= min(1., .7 / length(to * vec2(tan2.x / tan2.y, 1.))) / 12.;
      for (int i = 0; i < 12; i++) open += step(1200., reach(clamp(vUv + to * (float(i) + j), 0., 1.))); // gaps between leaves and walls on the way to the sun: they draw the single beams
      lit /= 12.; open /= 12.; gl_FragColor = vec4(2.1 * power * glow * smoothstep(0., 1., lit) * (1. - .75 * lit) * (.25 + 1.6 * open * (1.3 - open)), 0., 0., 1.); }` }))); // beams need shade beside them: air that is all in the sun gets only a little of it

    // ---- Glow around lamps and glints: only what is nearly white, but not the sky. The smaller sizes of this picture are the soft edge ----
    const haloPass = pass(whole(shader(FULL, `
      vec3 light(vec2 at) { vec4 c = textureLod(colour, clamp(at * scale, vec2(0.), edge), 0.); return max(c.rgb - .8, 0.) * 5. * step(far(c.a), 1900.); }
      void main() { vec2 t = texel; gl_FragColor = vec4((light(vUv + t) + light(vUv - t) + light(vUv + vec2(t.x, -t.y)) + light(vUv + vec2(-t.x, t.y))) * .25, 1.); }`)));

    // ---- Where every point was one frame ago, and where the air is hot ----
    const movers = new THREE.InstancedMesh(new THREE.BoxGeometry(2, 2, 2).setAttribute('go', new THREE.InstancedBufferAttribute(new Float32Array(MOVERS * 3), 3)).setAttribute('grow', new THREE.InstancedBufferAttribute(new Float32Array(MOVERS * 3), 3)), shader(`
      attribute vec3 go, grow; varying vec3 vAt; varying float vZ; flat varying vec3 vEye, vGo, vGrow; flat varying float vMid;
      void main() { vec4 w = viewMatrix * instanceMatrix * vec4(position, 1.); gl_Position = projectionMatrix * w; vAt = position; vZ = -w.z; vGrow = grow;
        vEye = (inverse(instanceMatrix) * vec4(cameraPosition, 1.)).xyz; vGo = (viewMatrix * vec4(go, 0.)).xyz; vMid = -(viewMatrix * instanceMatrix[3]).z; }`, `
      varying vec3 vAt; varying float vZ; flat varying vec3 vEye, vGo, vGrow; flat varying float vMid;
      void main() { vec2 at = gl_FragCoord.xy * texel * 2.; float z = reach(at); vec3 ray = vec3((at * 2. - 1.) * tan2, -1.);
        z += clamp(vMid - z, -.02 * z, .02 * z); bool on = all(lessThan(abs(mix(vEye, vAt, z / vZ)), vGrow)); // the distance is only known in steps
        if (!on && z < vMid) discard;
        vec2 s = smear(ray * (on ? z : max(vMid, .5)), vGo); if (!on && length(s) <= length(smear(ray * z, vec3(0.))) + .001) discard; // what is behind keeps its own smear
        gl_FragColor = vec4(pack(s), on ? 1. : .5, 0.); }`, { side: THREE.BackSide }), MOVERS);
    const spots = new THREE.InstancedBufferGeometry(); spots.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); spots.setIndex([0, 1, 2, 0, 2, 3]);
    spots.setAttribute('spot', new THREE.InstancedBufferAttribute(new Float32Array(SPOTS * 4), 4));
    const motionPass = pass(whole(shader(FULL, `void main() {
      vec4 c = textureLod(colour, min(vUv * scale, edge), 0.); float z = far(c.a); vec3 v = vec3((vUv * 2. - 1.) * tan2, -1.) * z, w = (eye * vec4(v, 1.)).xyz;
      float high = eye[3].y - ground, warm = heat * smoothstep(45., 130., z) * step(z, 1900.) * (1. - smoothstep(4., 11., high)) * (1. - smoothstep(.5, 1.8, w.y - ground)) * step(ground - .6, w.y)
        * (1. - smoothstep(.07, .16, max(c.r, max(c.g, c.b)) - min(c.r, min(c.g, c.b)))); // grey ground is a road
      gl_FragColor = vec4(pack(z < .4 ? vec2(0.) : smear(v, vec3(0.))), 0., warm * .4); }`)), movers, new THREE.Mesh(spots, shader(`
      attribute vec4 spot; varying vec2 vAt; varying float vZ;
      void main() { vAt = position.xy; vec4 w = viewMatrix * vec4(spot.xyz, 1.); w.xy += position.xy * spot.w * vec2(1., 1.8); vZ = -w.z; gl_Position = projectionMatrix * w; }`, `
      varying vec2 vAt; varying float vZ;
      void main() { float r = 1. - dot(vAt, vAt), z = reach(gl_FragCoord.xy * texel * 2.); if (r < 0.) discard; gl_FragColor = vec4(0., 0., 0., heat * r * smoothstep(-.2, .6, z - vZ) * smoothstep(60., 25., vZ)); }`,
      { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor })));

    // ---- Smoke: puffs that need no work per frame, their place follows from their age ----
    const wells = []; // [x, y, z, size at the mouth, size at the end, life, thickness, how fast it rises, puffs]
    for (const f of World.factories ?? []) for (const s of f.stacks) wells.push([s.x, s.top + 0.3, s.z, 0.4, 3.4, 9, 0.34, 1.5, 16]);
    (World.buildings ?? []).filter(b => b.flue).forEach((b, i) => { if (i % 3 === 0) wells.push([b.flue.x, b.floors * World.H + b.tiers.at(-1).w * 0.62 + 1.1, b.flue.z, 0.35, 1.9, 6, 0.22, 0.9, 9]); });
    const camp = World.FOREST?.camp;
    if (camp) for (const at of [[3, 0, 0], [-8, 0, 8]]) { const p = camp.p(...at); wells.push([p[0], p[1] + 0.9, p[2], 0.3, 2.2, 7, 0.26, 1.1, 12]); }
    const fixed = wells.reduce((n, w) => n + w[8], 0), puffs = new Float32Array((fixed + PUFFS) * 12).fill(-1e6), buffer = new THREE.InstancedInterleavedBuffer(puffs, 12);
    { let i = 0; for (const [x, y, z, r0, r1, life, thick, rise, n] of wells) for (let k = 0; k < n; k++, i++) puffs.set([x, y, z, (k + Math.random() * 0.6) / n * life, -life, r0, r1, thick, 0, rise * 0.8, 0, rise * 0.45], i * 12); }
    buffer.setUsage(THREE.DynamicDrawUsage);
    let next = 0;
    // One loose puff: place, way (m/s), how fast it rises on its own, sizes, life, thickness (0..1) plus what it is made of: 0 smoke, 1 water, 2 dust, 3 snow
    function puff(x, y, z, vx, vy, vz, rise, r0, r1, life, thick) {
      const i = (fixed + next) * 12; next = (next + 1) % PUFFS;
      puffs[i] = x; puffs[i + 1] = y; puffs[i + 2] = z; puffs[i + 3] = u.time.value; puffs[i + 4] = life; puffs[i + 5] = r0; puffs[i + 6] = r1; puffs[i + 7] = thick; puffs[i + 8] = vx; puffs[i + 9] = vy; puffs[i + 10] = vz; puffs[i + 11] = rise;
      buffer.needsUpdate = true;
    }
    const cloud = new THREE.InstancedBufferGeometry(); cloud.instanceCount = fixed + PUFFS; cloud.setAttribute('position', spots.attributes.position); cloud.setIndex(spots.index);
    ['from', 'form', 'way'].forEach((n, i) => cloud.setAttribute(n, new THREE.InterleavedBufferAttribute(buffer, 4, i * 4)));
    const smokePass = pass(new THREE.Mesh(cloud, shader(`
      uniform float time, amount; attribute vec4 from, form, way; varying vec2 vAt; varying vec3 vSeed, vMid; varying float vThick, vSize; flat varying int vMade;
      void main() {
        vMade = int(form.w); float life = abs(form.x), age = form.x < 0. ? mod(time + from.w, life) : time - from.w, k = age / life, seed = fract(float(gl_InstanceID) * .618034), slow = (1. - exp(-1.1 * age)) / 1.1;
        vThick = fract(form.w) * clamp((amount - seed) * 6., 0., 1.) * smoothstep(0., .12, k) * pow(max(1. - k, 0.), 1.2);
        vec3 p = from.xyz + way.xyz * slow + vec3(1.1, way.w, .45) * (age - slow) + .12 * age * vec3(sin(seed * 40. + age), 0., cos(seed * 70. + age * .8));
        vSize = mix(form.y, form.z, sqrt(clamp(k, 0., 1.))); vMid = (viewMatrix * vec4(p, 1.)).xyz;
        vThick *= (vMade > 0 ? smoothstep(vSize * .2, vSize * .8 + .15, -vMid.z) : smoothstep(vSize * .3, vSize * 1.2 + .8, -vMid.z)) * smoothstep(420., 260., -vMid.z); // thin around the pilot's eyes
        vAt = position.xy; vSeed = vec3(seed * 7.3, seed * 3.1 - age * .05, seed * 6.28 + age * .15);
        gl_Position = k < 0. || k >= 1. || vThick < .004 ? vec4(2., 2., 2., 1.) : projectionMatrix * vec4(vMid + vec3(position.xy * vSize, 0.), 1.); }`, `
      varying vec2 vAt; varying vec3 vSeed, vMid; varying float vThick, vSize; flat varying int vMade;
      const vec3 DARK[4] = vec3[4](vec3(.47, .5, .56), vec3(.5, .57, .63), vec3(.4, .32, .24), vec3(.66, .74, .87)), LIGHT[4] = vec3[4](vec3(.97, .94, .89), vec3(.95, .97, .98), vec3(.84, .73, .58), vec3(1.));
      void main() {
        float r = dot(vAt, vAt); if (r > 1.) discard;
        float cs = cos(vSeed.z), sn = sin(vSeed.z); vec2 q = mat2(cs, sn, -sn, cs) * vAt; float n = texture(noise, q * .22 + vSeed.xy).r * .62 + texture(noise, q * .6 - vSeed.yx).g * .38;
        float body = smoothstep(.0, .75, 1. - r) * smoothstep(.3, .72, n + (1. - r) * .22), bulge = sqrt(1. - r);
        float a = vThick * body * clamp((reach(gl_FragCoord.xy * texel * 2.) + vMid.z + bulge * vSize * .4) / (vSize * .7), 0., 1.); // it fades where it meets the ground
        vec3 up = normalize(vec3(vAt + (n - .5) * .9, bulge + .25)); float lit = clamp(dot(up, sunView) * .5 + .5 + (n - .5) * .5, 0., 1.), glow = pow(max(dot(normalize(vMid), sunView), 0.), 6.);
        vec3 c = mix(mix(DARK[vMade], LIGHT[vMade], lit) + glow * .25, vec3(.76, .83, .89), smoothstep(80., 420., -vMid.z) * .6);
        gl_FragColor = vec4(c * a, a); }`,
      { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor })));

    // ---- Everything together ----
    const lastPass = pass(whole(shader(FULL, `
      vec4 pick(vec2 at) { return textureLod(colour, clamp(at * scale, vec2(0.), edge), 0.); }
      vec3 smoothed(vec2 at, vec3 c) { // FXAA: finds an edge from the four corners and blends along it
        const vec3 L = vec3(.299, .587, .114); vec2 o = texel / scale;
        float m = dot(c, L), a = dot(pick(at - o).rgb, L), b = dot(pick(at + vec2(o.x, -o.y)).rgb, L), d = dot(pick(at + vec2(-o.x, o.y)).rgb, L), e = dot(pick(at + o).rgb, L);
        float low = min(m, min(min(a, b), min(d, e))), high = max(m, max(max(a, b), max(d, e)));
        if (high - low < max(.03, high * .1)) return c;
        vec2 way = vec2(d + e - a - b, a + d - b - e);
        way = clamp(way / (min(abs(way.x), abs(way.y)) + max((a + b + d + e) / 32., 1. / 128.)), -8., 8.) * o;
        vec3 near = .5 * (pick(at - way / 6.).rgb + pick(at + way / 6.).rgb), wide = near * .5 + .25 * (pick(at - way * .5).rgb + pick(at + way * .5).rgb); float w = dot(wide, L);
        return w < low || w > high ? near : wide; }
      void main() {
        vec2 at = vUv; vec4 m = vec4(128. / 255., 128. / 255., 0., 0.); if (moving > 0.) m = texture(motion, at);
        if (m.a > .01) { vec2 n = texture(noise, vec2(at.x * tan2.x / tan2.y, at.y) * vec2(1.7, 1.1) - vec2(0., time * .22)).rg + texture(noise, vec2(at.x * 5., at.y * 2.6 - time * .5)).gr - 1.; at += n * vec2(.7, 1.) * min(m.a, 1.) * .011; m = texture(motion, at); }
        vec4 seen = pick(at); vec3 c = seen.rgb; vec2 s = (m.rg * 255. - 128.) / 127. * ${CAP};
        if (length(s / texel) > 1.2) {
          vec3 sum = c; float j = speckle(gl_FragCoord.xy), n = clamp(ceil(length(s / texel) * .5), 3., 8.); // a short one needs few samples
          for (float i = 0.; i < n; i++) { vec2 to = at + s * ((i + j) / n - .5); float f = textureLod(motion, to, 0.).b; sum += (m.b > .75 || (m.b > .25 ? f > .75 : f < .75)) ? pick(to).rgb : c; } // a sharp car does not leak into the road, a fast one does
          c = sum / (n + 1.);
        } else c = smoothed(at, c);
        if (smoky > 0.) { vec4 g = texture(smoke, at); c = c * (1. - g.a) + g.rgb; }
        if (power > 0.) { vec2 t = texel * 4.; float z = far(seen.a), r = (texture(rays, vUv + t).r + texture(rays, vUv - t).r + texture(rays, vUv + vec2(t.x, -t.y)).r + texture(rays, vUv - vec2(t.x, -t.y)).r) * .25; // evens out the speckle
          c += (1. - c) * r * vec3(1., .91, .74) * (z < 1900. ? 1. - exp(-z / 9.) : .3); }
        if (bright > 0.) c += (1. - c) * bright * (textureLod(halo, vUv, 1.).rgb * .26 + textureLod(halo, vUv, 2.5).rgb * .3 + textureLod(halo, vUv, 4.).rgb * .2);
        // the look of film: less garish, a soft curve, cool shade and warm light, darker corners
        float l = dot(c, vec3(.2126, .7152, .0722)); vec2 rim = vUv - .5;
        c = mix(vec3(l), c, .93); c = mix(c, c * c * (3. - 2. * c), .18); c *= mix(mix(vec3(.96, .99, 1.06), vec3(1.03, 1., .95), smoothstep(.05, .5, l)), vec3(1.), smoothstep(.5, .85, l)) * (1. - .36 * dot(rim, rim));
        gl_FragColor = vec4(c, 1.); }`)));

    // ---- Calm water around the drone: a small field of heights that waves run through ----
    const field = [0, 1].map(() => picture(GRID, GRID, { type: THREE.HalfFloatType, format: THREE.RGBAFormat })), drops = Array.from({ length: 8 }, () => new THREE.Vector4());
    const pond = { was: { value: field[0].texture }, shift: { value: new THREE.Vector2() }, drops: { value: drops } }, ripple = { rings: { value: field[0].texture }, ringsAt: { value: new THREE.Vector4(0, 0, 1 / WIDE, 0) } };
    const pondPass = pass(whole(new THREE.ShaderMaterial({ uniforms: pond, vertexShader: FULL, depthTest: false, depthWrite: false, fragmentShader: `
      uniform sampler2D was; uniform vec2 shift; uniform vec4 drops[8]; varying vec2 vUv;
      void main() { vec2 at = vUv + shift, d = vec2(1. / ${GRID}., 0.), c = texture(was, at).rg; float rim = max(abs(vUv.x - .5), abs(vUv.y - .5));
        float h = c.r + (c.r - c.g) * .985 + .16 * (texture(was, at + d).r + texture(was, at - d).r + texture(was, at + d.yx).r + texture(was, at - d.yx).r - 4. * c.r);
        for (int i = 0; i < 8; i++) { vec2 o = (vUv - .5) * ${WIDE}. - drops[i].xy; h += drops[i].w * exp(-dot(o, o) / (drops[i].z * drops[i].z + .001)); }
        gl_FragColor = vec4(vec2(h, c.r) * (1. - smoothstep(.42, .495, rim)) * step(max(abs(at.x - .5), abs(at.y - .5)), .5), 0., 1.); }` })));
    if (water) { // before its first use, so nothing is compiled twice
      const before = water.onBeforeCompile;
      water.onBeforeCompile = s => {
        before(s); Object.assign(s.uniforms, ripple);
        const line = 'normal = normalize((viewMatrix * vec4(wave, 0.)).xyz);';
        if (!s.fragmentShader.includes(line)) return console.warn('effects: no rings on the water, its normal is made in another way now');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D rings; uniform vec4 ringsAt;').replace(line, `if (ringsAt.w > 0.) { vec2 at = (vFlat - ringsAt.xy) * ringsAt.z + .5, d = vec2(1. / ${GRID}., 0.);
          if (all(lessThan(abs(at - .5), vec2(.5)))) wave = normalize(wave + ringsAt.w * vec3(texture(rings, at - d).r - texture(rings, at + d).r, 0., texture(rings, at - d.yx).r - texture(rings, at + d.yx).r)); }
          ${line}`);
      };
    }
    const forest = World.FOREST, SEA = -1.6;
    const level = (x, z) => { // height of the water below, if there is any
      if (World.inLake(x, z)) return 0.03;
      const river = World.RIVER?.surface(x, z); if (river < Infinity) return river;
      if (forest?.LAKE && Math.hypot(x - forest.LAKE[0], z - forest.LAKE[1]) < 39 && World.floor(x, z) < forest.WATER) return forest.WATER;
      return World.floor(x, z) <= SEA ? SEA : -Infinity;
    };
    let turn = 0, owed = 0, used = 0, wetUntil = 0, over = true, mist = 0;
    const drop = (x, z, r, deep) => { const { x: cx, y: cz } = ripple.ringsAt.value; if (used < 8 && Math.abs(x - cx) < WIDE / 2 && Math.abs(z - cz) < WIDE / 2) drops[used++].set(x - cx, z - cz, r, deep); };
    function pool(p, dt, now) {
      const y = level(p[0], p[2]), high = p[1] - y, at = ripple.ringsAt.value;
      if (high < 12) wetUntil = now + 4;
      if (now > wetUntil) { at.w = 0; return; }
      if (!at.w) { for (const f of field) { renderer.setRenderTarget(f); renderer.clear(); } at.x = at.y = 1e6; } // old rings from another place
      at.w = 14; // steeper than true, so that the rings can be seen from the drone
      owed = Math.min(owed + dt * 60, 3);
      while (owed >= 1) {
        owed--; used = 0;
        const cell = WIDE / GRID, x = Math.round(p[0] / cell) * cell, z = Math.round(p[2] / cell) * cell;
        pond.shift.value.set((x - at.x) / WIDE, (z - at.y) / WIDE); at.x = x; at.y = z;
        if (high > 0.05 && high < 2.5) { // the air from the rotors
          const push = (1 - high / 2.5) ** 1.5, a = now * 13;
          drop(p[0], p[2], 0.28, 0.01 * push * Math.sin(a)); drop(p[0] + 0.5 * Math.sin(a * 0.31), p[2] + 0.5 * Math.cos(a * 0.43), 0.16, 0.012 * push * Math.sin(a * 1.7));
          if ((mist += push * 0.55) > 1) { mist--; const w = Math.random() * 6.283, r = 0.35 + high * 0.3; puff(p[0] + Math.sin(w) * r, y + 0.05, p[2] + Math.cos(w) * r, Math.sin(w) * 2.4, 0.5 + push * 0.6, Math.cos(w) * 2.4, -0.5, 0.07, 0.55, 0.8, 1 + 0.3 * push); }
        }
        const under = high < 0.05 && high > -3;
        if (under && !over) { drop(p[0], p[2], 0.45, -0.4); for (let i = 0; i < 16; i++) { const w = i / 16 * 6.283; puff(p[0], y + 0.1, p[2], Math.sin(w) * (1 + i % 3), 2.2 + i % 4 * 0.7, Math.cos(w) * (1 + i % 3), -3.5, 0.1, 0.5, 0.9, 1.7); } }
        over = under;
        for (const m of birds) if (m.fast > 0.05 && m.fast < 3 && Math.abs(m.o.position.y - y) < 0.35) drop(m.o.position.x, m.o.position.z, 0.2, 0.006 * Math.sin(now * 11 + m.id));
        for (let i = used; i < 8; i++) drops[i].w = 0;
        pond.was.value = field[turn].texture; turn = 1 - turn; renderer.setRenderTarget(field[turn]); renderer.render(pondPass, flat);
      }
      ripple.rings.value = field[turn].texture;
    }

    // The air from the rotors lifts dust and snow, in a ring that runs outward
    let loose = 0;
    function wash(p, dt) {
      const y = World.floor(p[0], p[2]), high = p[1] - y;
      if (high < 0.03 || high > 2.5 || !fx.on.smoke) return;
      const soil = World.soil?.(p[0], p[2]);
      if (!soil || World.insides?.some(r => Math.abs(p[0] - r.x) < r.w && Math.abs(p[2] - r.z) < r.l && p[1] > r.lo && p[1] < r.hi)) return;
      const push = (1 - high / 2.5) ** 1.5;
      for (loose = Math.min(loose + push * dt * 45, 4); loose > 1; loose--) {
        const w = Math.random() * 6.283, r = 0.3 + high * 0.35, x = p[0] + Math.sin(w) * r, z = p[2] + Math.cos(w) * r;
        puff(x, World.floor(x, z) + 0.05, z, Math.sin(w) * 2.8, 0.35 + push * 0.5, Math.cos(w) * 2.8, soil === 3 ? -0.25 : 0.05, 0.08, 0.75, 1.5, soil + 0.25 + 0.45 * push);
      }
    }

    // ---- Things that move: cars, boats and other models that turn with the order YXZ, and ducks on the water ----
    const flat = new THREE.Camera(), known = new Map(), box = new THREE.Box3(), part = new THREE.Box3(), inv = new THREE.Matrix4(), m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), big = new THREE.Vector3(), birds = [], slack = new THREE.Vector3(0.12, 0, 0.05); // wheels stand out a little and are drawn apart from the race cars
    let things = [], soon = 0;
    function find() {
      for (const o of scene.children) {
        if (known.has(o)) continue;
        const duck = !!o.shade && !!o.wings, car = o.rotation.order === 'YXZ';
        if (!duck && !car) { known.set(o, null); continue; }
        o.updateMatrixWorld(true); inv.copy(o.matrixWorld).invert(); box.makeEmpty();
        o.traverse(c => { if (c.isMesh && !c.material.transparent) { c.geometry.boundingBox ?? c.geometry.computeBoundingBox(); box.union(part.copy(c.geometry.boundingBox).applyMatrix4(m4.multiplyMatrices(inv, c.matrixWorld))); } }); // without the shadow below it
        if (box.isEmpty()) { known.set(o, null); continue; }
        known.set(o, { o, duck, id: known.size, mid: box.getCenter(new THREE.Vector3()), half: box.getSize(new THREE.Vector3()).multiplyScalar(0.5).add(slack), was: o.position.clone(), go: new THREE.Vector3(), fast: 0, yaw: o.rotation.y, slide: 0, owed: 0, wash: 0, red: car && o.children.some(c => c.isGroup) }); // the red ones have a duck at the wheel
      }
      for (const o of known.keys()) if (o.parent !== scene) known.delete(o);
      things = [...known.values()].filter(Boolean);
    }
    const go = movers.geometry.attributes.go, grow = movers.geometry.attributes.grow, spot = spots.attributes.spot, stacks = wells.filter(w => w[5] > 6.5);
    function follow(p, dt) {
      if ((soon -= dt) < 0) { soon = 0.7; find(); }
      let n = 0, hot = 0; birds.length = 0;
      for (const w of stacks) if (hot < SPOTS && Math.hypot(w[0] - p[0], w[1] - p[1], w[2] - p[2]) < 60) spot.setXYZW(hot++, w[0], w[1] + 0.9, w[2], 0.75);
      for (const t of things) {
        const { o, half } = t, d = o.position;
        t.go.subVectors(d, t.was); t.was.copy(d);
        const way = t.go.length(), far = Math.hypot(d.x - p[0], d.y - p[1], d.z - p[2]);
        if (way > dt * 110 + 0.05) t.go.set(0, 0, 0); // it was put somewhere else
        const fast = t.go.length() / dt, spin = Math.atan2(Math.sin(o.rotation.y - t.yaw), Math.cos(o.rotation.y - t.yaw)) / dt; t.yaw = o.rotation.y;
        const pull = (fast - t.fast) / dt; t.fast = fast;
        if (!o.visible || far > 130) continue;
        if (t.duck && far < WIDE / 2) birds.push(t);
        if (fast > 0.5 && n < MOVERS && u.shutter.value > 0) {
          const e = m4.copy(o.matrixWorld), g = way * 0.6 + 0.1;
          v3.copy(t.mid); v3.applyMatrix4(e); e.scale(big.set(half.x + g, half.y + g * 0.4, half.z + g)); e.setPosition(v3);
          movers.setMatrixAt(n, e); go.setXYZ(n, t.go.x, t.go.y, t.go.z); grow.setXYZ(n++, half.x / (half.x + g), half.y / (half.y + g * 0.4), half.z / (half.z + g));
        }
        if (t.duck || half.z > 4 || half.y > 1.4 || d.y < -1) continue; // from here on: cars
        if (fast > 1.5 && far < 40 && hot < SPOTS) { v3.set(0.45, 0.45, -half.z - 0.5).applyMatrix4(o.matrixWorld); spot.setXYZW(hot++, v3.x, v3.y, v3.z, 0.5); }
        if (fast > 3 && far < 60 && (t.wash += dt * Math.min(fast, 15) * 3) > 1) { // wheels throw up what they roll through
          t.wash = Math.min(t.wash - 1, 1); const side = (t.left = !t.left) ? 0.8 : -0.8;
          v3.set(side, 0.12, -half.z * 0.62).applyMatrix4(o.matrixWorld);
          const soil = World.soil?.(v3.x, v3.z);
          if (soil) puff(v3.x, v3.y, v3.z, t.go.x / dt * 0.3, soil === 1 ? 1.6 + fast * 0.08 : 0.6, t.go.z / dt * 0.3, soil === 2 ? 0.2 : -4, 0.15, 0.9 + fast * 0.05, soil === 2 ? 2 : 0.8, soil + Math.min(0.9, 0.45 + fast * 0.03));
        }
        if (!t.red && fast < 14) continue;
        t.slide += (Math.min(1, Math.max(0, Math.abs(spin) * fast - 4) / 7 + Math.max(0, Math.abs(pull) - 5) / 12) - t.slide) * Math.min(1, dt * 6); // tyres give way in a bend and at a start
        if ((t.owed += t.slide * dt * 34) > 1) {
          t.owed = Math.min(t.owed - 1, 1); const side = (t.left = !t.left) ? 0.8 : -0.8;
          v3.set(side, 0.18, -half.z * 0.62).applyMatrix4(o.matrixWorld);
          puff(v3.x, v3.y, v3.z, t.go.x / dt * 0.25, 0.3, t.go.z / dt * 0.25, 0.35, 0.3, 1.5 + t.slide, 2.2, 0.2 + 0.4 * t.slide);
        }
      }
      if (movers.count = n) movers.instanceMatrix.needsUpdate = go.needsUpdate = grow.needsUpdate = true;
      movers.visible = n > 0; spots.instanceCount = hot; spot.needsUpdate = hot > 0; motionPass.children[2].visible = hot > 0 && u.heat.value > 0;
    }

    // ---- One frame ----
    const step = ladder(LAST, Math.min(LAST, +(localStorage.getItem('quality') ?? (matchMedia('(pointer: coarse)').matches ? PHONE : START)) || 0)), was = new THREE.Vector3(), wasQ = new THREE.Quaternion(), q = new THREE.Quaternion(), qNow = new THREE.Quaternion(), back = new THREE.Matrix4(), one = new THREE.Vector3(1, 1, 1), glide = (v, to, dt) => v < to ? Math.min(to, v + dt) : Math.max(to, v - dt);
    let ratio = 1, haze = 1, blur = 1, thick = 1, sun = 1, deep = 1, shine = 1, first = true;
    const timer = gl.getExtension('EXT_disjoint_timer_query_webgl2'), query = timer && gl.createQuery(); let asked = false;
    const fx = { target, puff, level: 0, auto: true, busy: 0, on: { rays: 1, blur: 1, haze: 1, smoke: 1, rings: 1, halo: 1 }, draw };
    function draw(p, dt) {
      const { on } = fx, now = performance.now() / 1000;
      if (asked && gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE)) { if (!gl.getParameter(timer.GPU_DISJOINT_EXT)) fx.busy += (gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e9 - fx.busy) * 0.2; asked = false; }
      const ask = query && !asked; if (ask) gl.beginQuery(timer.TIME_ELAPSED_EXT, query);
      if (fx.auto) { const last = fx.level; fx.level = step(dt, fx.busy); if (fx.level !== last) localStorage.setItem('quality', fx.level); } // the next flight starts with what this computer can do
            // all of it changes slowly, so no step can be seen; the canvas keeps its size, only the part of the picture that is drawn gets smaller
      // shortcut: points (spray, wakes) take their size from the canvas, so they are up to 1.9 times bigger at the lowest step
      haze = glide(haze, fx.level < BLUR && on.haze ? 1 : 0, dt); blur = glide(blur, fx.level < BLUR && on.blur ? 1 : 0, dt); sun = glide(sun, fx.level < RAYS && on.rays ? 1 : 0, dt); thick = glide(thick, fx.level < SMOKE && on.smoke ? 1 : 0, dt);
      quality.parallax = deep = glide(deep, fx.level < PARALLAX ? 1 : 0, dt); quality.reflections = shine = glide(shine, fx.level < REFLECTIONS ? 1 : 0, dt);
      ratio = glide(ratio, SIZES[fx.level], dt * (SIZES[fx.level] < ratio ? 0.9 : 0.3)); quality.detail = glide(quality.detail, DETAIL[fx.level], dt * (DETAIL[fx.level] < quality.detail ? 1.2 : 0.4)); // less at once: a late picture is seen more than a coarser one
      renderer.getDrawingBufferSize(size);
      if (size.x !== target.width || size.y !== target.height) { target.setSize(size.x, size.y); motion.setSize(half(size.x), half(size.y)); smoke.setSize(half(size.x), half(size.y)); rays.setSize(half(size.x / 2), half(size.y / 2)); halo.setSize(half(size.x / 2), half(size.y / 2)); }
      const w = Math.round(size.x * ratio), h = Math.round(size.y * ratio);
      target.viewport.set(0, 0, w, h); target.scissor.set(0, 0, w, h); target.scissorTest = ratio < 1;
      renderer.info.reset();
      u.time.value = now;
      dt = Math.max(dt, 0.004);
      if (on.rings) pool(p, dt, now); else ripple.ringsAt.value.w = 0;
      wash(p, dt);
      renderer.setRenderTarget(target); renderer.render(scene, camera);

      const e = camera.projectionMatrix.elements, eye = camera.matrixWorld;
      u.scale.value.set(w / size.x, h / size.y); u.edge.value.set((w - 0.5) / size.x, (h - 0.5) / size.y); u.texel.value.set(1 / size.x, 1 / size.y);
      u.tan2.value.set(1 / e[0], 1 / e[5]); u.eye.value.copy(eye);
      v3.setFromMatrixPosition(eye); q.setFromRotationMatrix(eye); inv.compose(v3, q, one);
      const jump = first || v3.distanceTo(was) > 4; first = false;
      u.shutter.value = jump ? 0 : blur * SHUTTER / 60 / dt;
      qNow.copy(q); q.slerp(wasQ, jump ? 0 : TURN); back.compose(was, q, one).invert(); u.back.value.multiplyMatrices(back, inv);
      was.copy(v3); wasQ.copy(qNow);
      u.heat.value = haze; u.ground.value = World.floor(p[0], p[2]); u.amount.value = thick * 1.2; u.smoky.value = thick > 0 ? 1 : 0; u.bright.value = on.halo ? thick : 0; u.moving.value = haze + blur;
      const s = u.sunView.value.copy(SUN).transformDirection(camera.matrixWorldInverse), front = sun * Math.min(1, Math.max(0, (-s.z - 0.12) / 0.35));
      u.power.value = front;
      if (front) { // from the camera to a place in the sheet: column 1 of the matrix is the middle of the square and the tile it is in
        const k = look.shadowMatrix.elements, c = 0.5 / reach, d = 1 / (sunward + away);
        lamp.lamp.value.set(right.x * c / 2, right.y * c / 2, right.z * c / 2, (0.5 - k[4] * c + k[7] % 2) / 2, up.x * c * tile, up.y * c * tile, up.z * c * tile, (0.5 - k[5] * c + (k[7] >> 1)) * tile, -SUN.x * d, -SUN.y * d, -SUN.z * d, (sunward + k[6]) * d, 0, 0, 0, 1).multiply(eye);
      }

      follow(p, dt);
      if (u.power.value) { renderer.setRenderTarget(rays); renderer.render(rayPass, flat); }
      if (haze + blur > 0) { renderer.setRenderTarget(motion); renderer.render(motionPass, camera); }
      if (thick > 0) { renderer.setRenderTarget(smoke); renderer.render(smokePass, camera); }
      if (u.bright.value) { renderer.setRenderTarget(halo); renderer.render(haloPass, flat); }
      renderer.setRenderTarget(null); renderer.render(lastPass, flat);
      if (ask) { gl.endQuery(timer.TIME_ELAPSED_EXT); asked = true; }
    }
    for (const [s, to] of [[rayPass, rays], [motionPass, motion], [smokePass, smoke], [haloPass, halo], [pondPass, field[1]], [lastPass, null]]) { renderer.setRenderTarget(to); renderer.render(s, s === motionPass || s === smokePass ? camera : flat); } // all programs are ready before the first flight
    renderer.setRenderTarget(null);
    return fx;
  }
  return { ladder, create, LAST };
})();
if (typeof module !== 'undefined') module.exports = Effects;
