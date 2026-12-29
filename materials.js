// How surfaces answer light: shadows near and far, depth in stone and asphalt, car paint, mirrors, light through leaves.
// graphics.js calls newMaterials() once, before it makes its first material, because the shadow code replaces pieces of three.js shaders.
function newMaterials(THREE, World, { renderer, scene, SUN, NOISE }) {
  const { T, LAYERS, H } = World, GLOSS = LAYERS.length, MIRROR = GLOSS + 1, gl = renderer.getContext();
  const glsl = n => { const s = String(+n.toFixed(6)); return /[.e]/.test(s) ? s : s + '.'; }, vec = v => `vec3(${[v.x, v.y, v.z].map(glsl)})`;
  const knob = new THREE.Vector4(1, 1, 1, 1); // strength of: depth in surfaces, mirrors, flakes, light through leaves

  // ---- Shadows: three squares around the drone (sharp, middle, far) in one depth picture. ----
  // Four big tiles: one is spare. A new square is drawn there a few pieces per frame and then takes the place of the old one, so no frame is long.
  // Below them one small tile for what moves, drawn again and again.
  const TILE = 2048, SMALL = 1024, HIGH = 2 * TILE + SMALL, SLICE = 45000; // SLICE: triangles per frame
  const SQUARES = [{ reach: 26, step: 6, sunward: 200, away: 120 }, { reach: 92, step: 20, sunward: 260, away: 200 }, { reach: 380, step: 90, sunward: 560, away: 640 }], LIVE = { reach: 20, sunward: 60, away: 60 };
  const right = new THREE.Vector3(SUN.z, 0, -SUN.x).normalize(), up = new THREE.Vector3().crossVectors(SUN, right);
  const depth = new THREE.DepthTexture(2 * TILE, HIGH, THREE.UnsignedShortType);
  depth.compareFunction = THREE.LessEqualCompare; depth.minFilter = depth.magFilter = THREE.LinearFilter;
  const target = new THREE.WebGLRenderTarget(2 * TILE, HIGH, { depthTexture: depth, format: THREE.RedFormat, generateMipmaps: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  renderer.setRenderTarget(target); renderer.clear(); renderer.setRenderTarget(null); target.scissorTest = true;
  // One matrix brings it all to every material that three.js lights: a column per square with its middle (right, up, sunward) and tile, the last one: how many squares are on, middle of the small one
  const where = new THREE.Matrix4().set(0, 0, 0, 3, 0, 0, 0, 0, -1e6, -1e6, -1e6, 0, 0, 1, 2, 0), e = where.elements;
  // One more small square, seen from straight above: what stands or hangs over a place keeps the light of the sky from it (corners, eaves, under trees)
  const SKY = { reach: 40, step: 12, sunward: 200, away: 60, axes: [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, -1), new THREE.Vector3(0, 1, 0)] }, ROOF = 256, roofAt = { value: new THREE.Vector4() }; // its middle; w: how strong, below 0 in the second of its two tiles
  const at = [...SQUARES, SKY].map(() => new THREE.Vector3(1e9, 0, 0)), late = [true, true, true, true];
  let spare = 3, roof = 1, job = null;

  const C = THREE.ShaderChunk, pick = key => `vec3(${SQUARES.map(s => glsl(key(s)))})`;
  C.shadowmap_pars_vertex = '#ifdef USE_SHADOWMAP\nvarying vec3 vSun;\n#endif';
  C.shadowmap_vertex = '#ifdef USE_SHADOWMAP\nvSun = worldPosition.xyz;\n#endif';
  C.shadowmap_pars_fragment = `#ifdef USE_SHADOWMAP
    uniform sampler2DShadow directionalShadowMap[1]; uniform highp mat4 directionalShadowMatrix[1]; varying vec3 vSun; uniform vec4 roofAt;
    float openness(vec3 n) { // 1: free sky, 0: something above on all four sides
      vec3 p = vSun + n * .3 - roofAt.xyz; float edge = max(abs(p.x), abs(p.z)) / ${glsl(SKY.reach)};
      if (roofAt.w == 0. || edge > .97) return 1.;
      const vec2 unit = vec2(${glsl(ROOF / 2 / TILE)}, ${glsl(ROOF / HIGH)});
      vec3 q = vec3((vec2(p.x, -p.z) * ${glsl(0.5 / SKY.reach)} + vec2(roofAt.w < 0. ? 1.5 : .5, .5)) * unit + vec2(${glsl(SMALL / 2 / TILE)}, ${glsl(2 * TILE / HIGH)}), clamp((${glsl(SKY.sunward - 0.35)} - p.y) * ${glsl(1 / (SKY.sunward + SKY.away))}, 0., 1.));
      const vec2 e = ${glsl(0.5 / SKY.reach)} * unit;
      float free = (textureLod(directionalShadowMap[0], q + vec3(vec2(-.8, -.3) * e, 0.), 0.) + textureLod(directionalShadowMap[0], q + vec3(vec2(.3, -.8) * e, 0.), 0.)
        + textureLod(directionalShadowMap[0], q + vec3(vec2(.8, .3) * e, 0.), 0.) + textureLod(directionalShadowMap[0], q + vec3(vec2(-.3, .8) * e, 0.), 0.)) * .25;
      return mix(1., free, abs(roofAt.w) * smoothstep(.97, .8, edge));
    }
    float sunlight(vec3 n) {
      mat4 m = directionalShadowMatrix[0]; mat3 turn = mat3(${vec(right)}, ${vec(up)}, ${vec(SUN)});
      vec3 l = vSun * turn, off = (vec4(n, 0.) * viewMatrix).xyz * turn; const vec2 unit = vec2(.5, ${glsl(TILE / HIGH)});
      vec2 a = abs(l.xy - m[0].xy), b = abs(l.xy - m[1].xy), c = abs(l.xy - m[2].xy), d = abs(l.xy - m[3].yz);
      int i = max(a.x, a.y) < ${glsl(SQUARES[0].reach * 0.98)} ? 0 : max(b.x, b.y) < ${glsl(SQUARES[1].reach * 0.98)} ? 1 : 2;
      float edge = max(c.x, c.y) / ${glsl(SQUARES[2].reach)};
      if (i == 2 && (edge > .98 || m[3].x < 2.5)) return 1.;
      vec4 k = m[i]; vec3 s = l + off * ${pick(s => s.reach * 3.2 / TILE)}[i] - k.xyz;
      vec3 q = vec3((s.xy * ${pick(s => 0.5 / s.reach)}[i] + .5 + vec2(mod(k.w, 2.), floor(k.w * .5))) * unit, min(1., (${pick(s => s.sunward)}[i] - s.z) * ${pick(s => 1 / (s.sunward + s.away))}[i]));
      const vec2 e = ${glsl(1 / TILE)} * unit;
      float lit = (textureLod(directionalShadowMap[0], q + vec3(vec2(-.9, -.35) * e, 0.), 0.) + textureLod(directionalShadowMap[0], q + vec3(vec2(.35, -.9) * e, 0.), 0.)
        + textureLod(directionalShadowMap[0], q + vec3(vec2(.9, .35) * e, 0.), 0.) + textureLod(directionalShadowMap[0], q + vec3(vec2(-.35, .9) * e, 0.), 0.)) * .25;
      if (lit > 0. && max(d.x, d.y) < ${glsl(LIVE.reach * 0.98)}) {
        s = l + off * .05; s.z -= m[3].w;
        lit = min(lit, textureLod(directionalShadowMap[0], vec3((s.xy - m[3].yz) * ${glsl(0.25 / LIVE.reach * SMALL / TILE)} + ${glsl(0.25 * SMALL / TILE)}, 0.) * vec3(1., ${glsl(2 * TILE / HIGH)}, 1.) + vec3(0., ${glsl(2 * TILE / HIGH)}, clamp((${glsl(LIVE.sunward)} - s.z) * ${glsl(1 / (LIVE.sunward + LIVE.away))}, 0., 1.)), 0.));
      }
      return i == 2 ? mix(lit, 1., smoothstep(.85, .98, edge)) : lit;
    }
  #endif`;
  const begin = C.lights_fragment_begin.replace(/directLight\.color \*= [^;]*directionalShadowMap[^;]*;/, 'directLight.color *= receiveShadow ? sunlight( geometryNormal ) : 1.;').replace('directionalLightShadow = directionalLightShadows[ i ];', '').replace('DirectionalLightShadow directionalLightShadow;', '');
  if (!begin.includes('sunlight(')) throw Error('another three.js version: the shadow line was not found');
  C.lights_fragment_begin = begin;

  // What is drawn: only depth, with holes where a leaf picture has none
  const thick = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1.5, polygonOffsetUnits: 2 }), leafy = new Map();
  const leaves = map => leafy.get(map) ?? leafy.set(map, new THREE.MeshBasicMaterial({ colorWrite: false, map, alphaTest: 0.4, side: THREE.DoubleSide })).get(map);
  const SUNNY = [right, up, SUN], stage = new THREE.Scene(), lens = new THREE.OrthographicCamera(), ball = new THREE.Sphere();
  stage.matrixWorldAutoUpdate = false; lens.matrixAutoUpdate = false;
  const alive = o => { while (o.parent) o = o.parent; return o === scene; };
  const moves = o => o.isInstancedMesh ? o.castShadow && !o.material.map : o.matrixAutoUpdate && o.material.type === 'MeshStandardMaterial' && !o.material.transparent;
  const middle = (p, reach) => { const ground = Math.max(0, World.floor(p[0], p[2])); return new THREE.Vector3(p[0], ground + Math.min(Math.max(0, p[1] - ground), reach / 2), p[2]); };
  const inside = (o, x, y, reach, [right, up] = SUNNY) => { ball.copy(o.geometry.boundingSphere ?? (o.geometry.computeBoundingSphere(), o.geometry.boundingSphere)).applyMatrix4(o.matrixWorld); return Math.abs(ball.center.dot(right) - x) < reach + ball.radius && Math.abs(ball.center.dot(up) - y) < reach + ball.radius; };
  function point({ reach, sunward, away, axes: [right, up, back] = SUNNY }, x, y, z, left, low, size) { // the shadow camera, and the part of the picture it draws
    lens.left = lens.bottom = -reach; lens.right = lens.top = reach; lens.near = -sunward; lens.far = away; lens.updateProjectionMatrix();
    lens.matrix.makeBasis(right, up, back).setPosition(right.clone().multiplyScalar(x).addScaledVector(up, y).addScaledVector(back, z)); lens.matrixWorldNeedsUpdate = true;
    for (const box of [target.viewport, target.scissor]) box.set(left, low, size, size);
  }
  function paint(work) { // draws into the depth picture. The picture of the frame comes after it, so the screen is set whatever happens here: a target that stays would swallow every later frame
    const wasClear = renderer.autoClear;
    renderer.autoClear = false; renderer.setRenderTarget(target);
    try { work(); } catch (error) { console.error('shadows:', error); } // an error would end the animation loop, a shadow is not worth that
    finally { stage.children = []; renderer.setRenderTarget(null); renderer.autoClear = wasClear; }
  }
  function begins(k, p) {
    const s = SQUARES[k] ?? SKY, axes = s.axes ?? SUNNY, centre = middle(p, s.reach), grid = s.reach * 2 / (k > 2 ? ROOF : TILE);
    const x = Math.round(centre.dot(axes[0]) / grid) * grid, y = Math.round(centre.dot(axes[1]) / grid) * grid, z = centre.dot(axes[2]); // whole texels, or the edges would crawl
    at[k].set(...p); late[k] = false;
    const list = [], far = mesh => k % 3 && (mesh.material.map?.isRenderTargetTexture && k > 1 || mesh.material.type === 'MeshStandardMaterial' && !mesh.material.transparent && !mesh.material.polygonOffset && !mesh.isInstancedMesh); // outlines of buildings and pictures of trees stand for the real ones
    scene.traverseVisible(o => {
      if (!o.isMesh || moves(o) || !o.castShadow && !far(o) || !o.isInstancedMesh && !o.isBatchedMesh && !inside(o, x, y, s.reach, axes)) return;
      list.push([o, o.material.map ? leaves(o.material.map) : thick, (o.isBatchedMesh ? 1e5 : (o.geometry.index ?? o.geometry.attributes.position).count / 3) * (o.isInstancedMesh ? o.count : 1)]);
    });
    list.sort((a, b) => a[1].id - b[1].id);
    job = { k, list, x, y, z, first: true };
  }
  function slice(limit) {
    const { k, list, x, y, z } = job;
    if (k > 2) point(SKY, x, y, z, SMALL + roof * ROOF, 2 * TILE, ROOF); else point(SQUARES[k], x, y, z, spare % 2 * TILE, (spare >> 1) * TILE, TILE);
    paint(() => {
      if (job.first) { renderer.clear(false, true, false); job.first = false; }
      for (let sum = 0; list.length && sum < limit;) {
        const material = list[0][1], some = [];
        while (list.length && list[0][1] === material && sum < limit) { const [o, , n] = list.shift(); if (alive(o)) { some.push(o); sum += n; } }
        stage.children = some; stage.overrideMaterial = material; renderer.render(stage, lens);
      }
    });
    if (list.length) return;
    if (k > 2) { roofAt.value.set(x, z, -y, roof ? -1 : 1); roof = 1 - roof; }
    else [e[k * 4], e[k * 4 + 1], e[k * 4 + 2], e[k * 4 + 3], spare] = [x, y, z, spare, e[k * 4 + 3]];
    job = null;
  }
  let movers = [], turn = 0;
  function live(p) { // people, cars, animals
    if (turn % 60 === 0) { movers = []; scene.traverse(o => { if (o.isMesh && moves(o)) movers.push(o); }); }
    if (turn++ % 2) return;
    const centre = middle(p, LIVE.reach), x = centre.dot(right), y = centre.dot(up), z = centre.dot(SUN), some = movers.filter(o => o.visible && alive(o) && (o.isInstancedMesh ? o.count : inside(o, x, y, LIVE.reach)));
    point(LIVE, x, y, z, 0, 2 * TILE, SMALL);
    paint(() => { renderer.clear(false, true, false); stage.children = some; stage.overrideMaterial = thick; renderer.render(stage, lens); });
    [e[13], e[14], e[15]] = [x, y, z];
  }
  function shadows(p, changed) { // changed: something came or went near the drone
    if (changed) late[0] = late[1] = late[3] = true;
    if (!job) {
      const due = [...SQUARES, SKY].map((s, k) => (k > 2 ? !knob.x : k >= quality.cascades) || k % 3 === 0 && p[1] - World.floor(p[0], p[2]) > 40 ? 0 : Math.max(Math.hypot(p[0] - at[k].x, p[1] - at[k].y, p[2] - at[k].z) / s.step, late[k] ? 1.01 : 0)), most = Math.max(...due);
      if (most > 1) begins(due.indexOf(most), p);
    }
    if (job) slice(SLICE);
    live(p);
    roofAt.value.w = Math.sign(roofAt.value.w) * Math.max(knob.x, 1e-6);
  }

  // ---- Relief: which way the surface leans, how rough it is and how high, from the same photo scans; loaded after the picture is up ----
  const DEPTH = { brick: 0.014, asphalt: 0.01, pavement: 0.012, stone: 0.035, roof: 0.05, rock: 0.09, grass: 0, sand: 0, bark: 0, dirt: 0, forest: 0, snow: 0 }, KINDS = Object.keys(DEPTH), PX = 1024, LEVELS = Math.log2(PX) + 1; // metres
  const cut = LAYERS.concat('gloss', 'mirror').map(name => new THREE.Vector3(Math.max(0, KINDS.indexOf(name)), 0, DEPTH[name] ?? 0)); // place in the array, loaded 0..1, depth
  const carving = new THREE.DataArrayTexture(null, PX, PX, KINDS.length), stones = gl.createTexture(), pieces = [];
  renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, stones);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, LEVELS, gl.RGBA8, PX, PX, KINDS.length);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharp) gl.texParameterf(gl.TEXTURE_2D_ARRAY, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 4);
  Object.assign(renderer.properties.get(carving), { __webglTexture: stones, __webglInit: true });
  // A photo and all its smaller sizes go to the graphics card in strips of half a megabyte: a whole one would hold up the picture
  const smaller = mean => `for (let s = levels[0].length ** .5 / 4; s >= 1; s /= 2) { const a = levels.at(-1), b = new Uint8ClampedArray(s * s * 4), w = s * 8; for (let y = 0, i = 0; y < s; y++) for (let x = 0; x < s; x++) for (let k = 0; k < 4; k++, i++) { const j = y * 2 * w + x * 8 + k, p = a[j], q = a[j + 4], r = a[j + w], t = a[j + w + 4]; b[i] = ${mean}; } levels.push(b); }`;
  const strips = (levels, slot) => levels.flatMap((a, level) => { const size = PX >> level, rows = Math.min(size, Math.ceil(131072 / size)); return Array.from({ length: size / rows }, (_, k) => [level, k * rows, slot, size, rows, a.subarray(k * rows * size * 4, (k + 1) * rows * size * 4)]); });
  function put(texture, [level, y, slot, size, rows, bytes]) {
    renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
    for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 4]]) gl.pixelStorei(k, v);
    gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, level, 0, y, slot, size, rows, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.length));
  }
  // Three photos become one: red and green lean, blue rough (its mean is the middle), alpha high. In a worker, with all smaller sizes, so the game never waits.
  const packer = `const c = new OffscreenCanvas(${PX}, ${PX}).getContext('2d', { willReadFrequently: true });
    onmessage = async ({ data }) => { try {
      const read = async u => { const a = await fetch(u); if (!a.ok) throw 0; const b = await createImageBitmap(await a.blob()); c.drawImage(b, 0, 0, ${PX}, ${PX}); b.close(); return c.getImageData(0, 0, ${PX}, ${PX}).data; };
      const [n, r, h] = [await read(data[0]), await read(data[1]), await read(data[2])], count = new Uint32Array(256), all = n.length / 4; let mean = 0, lo = 0, hi = 255;
      for (let i = 0; i < n.length; i += 4) { count[h[i]]++; mean += r[i] / all; }
      for (let s = 0; (s += count[lo]) < all * .02;) lo++; for (let s = 0; (s += count[hi]) < all * .02;) hi--;
      const levels = [new Uint8ClampedArray(n.length)];
      for (let i = 0, a = levels[0]; i < n.length; i += 4) { a[i] = n[i]; a[i + 1] = 255 - n[i + 1]; a[i + 2] = 128 + r[i] - mean; a[i + 3] = (h[i] - lo) / Math.max(1, hi - lo) * 255; }
      ${smaller('(p + q + r + t) / 4')}
      postMessage(levels, levels.map(l => l.buffer));
    } catch { postMessage(null); } };`;
  let worker, queue = null;
  function fetchNext() {
    const kind = queue.shift();
    if (!kind) return worker.terminate();
    worker.onmessage = ({ data }) => {
      const layer = LAYERS.indexOf(kind), slot = cut[layer].x;
      if (data) pieces.push(...strips(data, slot), cut[layer]);
      fetchNext();
    };
    const name = photoOf[kind], url = `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${name}/${name}_`;
    worker.postMessage(['nor_gl', 'rough', 'disp'].map(map => `${url}${map}_1k.jpg`));
  }
  let photoOf = {};
  function carve(dt) {
    if (!queue && performance.now() > 9000 && photoOf.brick) { queue = [...KINDS]; try { worker = new Worker(URL.createObjectURL(new Blob([packer]))); fetchNext(); } catch {} } // without it: the look of before
    for (const c of cut) if (c.y > 0 && c.y < 1) c.y = Math.min(c === cut[LAYERS.indexOf('asphalt')] ? 0.4 : 1, c.y + dt); // at full strength a road looks like felt
    const piece = pieces.shift();
    if (!piece) return;
    if (piece.isVector3) { piece.y = 0.001; return; }
    put(stones, piece);
  }

  // ---- Mirrors: a small cube picture around the drone. Not the real scene (too many pieces) but a simple town: sky, ground, buildings with windows, trees ----
  const FAR = 150, dull = new THREE.CubeTexture(), around = { value: null }, aroundAt = { value: new THREE.Vector3() };
  let town = null;
  function surround({ sky, growthMap, colours, SPAN, NORTHWARD, SEA }) {
    around.value = sky;
    const world = new THREE.Scene(), uniforms = { sky: { value: sky }, growth: { value: growthMap } }, cubes = [0, 1].map(() => new THREE.WebGLCubeRenderTarget(128, { type: THREE.HalfFloatType, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false })), eyes = new THREE.CubeCamera(0.3, 4000, cubes[0]);
    eyes.coordinateSystem = renderer.coordinateSystem; eyes.updateCoordinateSystem();
    const paper = (vertex, fragment, more) => new THREE.ShaderMaterial({ uniforms, toneMapped: false, vertexShader: `varying vec3 vAt, vN, vDye; varying float vKind; void main() { ${vertex} }`, fragmentShader: `varying vec3 vAt, vN, vDye; varying float vKind; uniform samplerCube sky; uniform sampler2D growth; ${NOISE}
      void main() { vec3 c; ${fragment} float far = smoothstep(200., 1700., distance(vAt, cameraPosition)); vec3 d = normalize(vAt - cameraPosition); gl_FragColor = vec4(mix(c, textureCube(sky, vec3(d.x, max(d.y, .02), d.z)).rgb, far), 1.); }`, ...more });
    const light = `c *= vec3(1.34, 1.22, 1.) * max(dot(vN, ${vec(SUN)}), 0.) + vec3(.42, .48, .56) * (.75 + .25 * vN.y);`, box = 'vec4 w = instanceMatrix * vec4(position, 1.); vAt = w.xyz; vN = normalize(mat3(instanceMatrix) * (normal / vec3(dot(instanceMatrix[0], instanceMatrix[0]), dot(instanceMatrix[1], instanceMatrix[1]), dot(instanceMatrix[2], instanceMatrix[2])))); vDye = instanceColor; gl_Position = projectionMatrix * viewMatrix * w;';
    const add = mesh => { mesh.frustumCulled = false; world.add(mesh); return mesh; };
    add(new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), new THREE.ShaderMaterial({ uniforms, side: THREE.BackSide, depthWrite: false, toneMapped: false, vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * vec4(mat3(viewMatrix) * position * 9., 1.); }', fragmentShader: 'varying vec3 way; uniform samplerCube sky; void main() { gl_FragColor = vec4(textureCube(sky, way).rgb, 1.); }' }))).renderOrder = -1;
    add(new THREE.Mesh(new THREE.PlaneGeometry(7000, 7000).rotateX(-Math.PI / 2), paper('vAt = position; vN = normal; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.);', `vec4 g = texture2D(growth, (vAt.xz + vec2(0., ${glsl(NORTHWARD)})) / ${glsl(SPAN)} + .5);
      c = mix(mix(vec3(.10, .15, .045), vec3(.42, .29, .10), step(.5, g.r)), vec3(.10, .10, .095), smoothstep(.3, .7, g.b)); ${light}
      if (vAt.z > ${glsl(World.COAST)}) c = vec3(.05, .13, .17) + .25 * textureCube(sky, reflect(normalize(vAt - cameraPosition), vec3(0., 1., 0.))).rgb;`)));
    const tiers = World.buildings.flatMap(b => { let y = 0; return b.tiers.map(t => { const low = y; y += b.kind === 'factory' ? World.HALLWAY : t.floors * H; return [b, t, low, y]; }); }), hold = new THREE.Matrix4(), dye = new THREE.Color();
    const houses = add(new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), paper(`${box} vKind = step(instanceColor.r, -.5);`, `float side = 1. - abs(vN.y); vec2 q = vec2(abs(vN.x) > .5 ? vAt.z : vAt.x, vAt.y) / vec2(2.8, ${glsl(H)}), f = abs(fract(q) - .5);
      float pane = side * (vKind > .5 ? step(f.x, .46) * step(f.y, .47) : step(f.x, .24) * step(f.y, .27)); c = vKind > .5 ? vec3(.5) : mix(vec3(.24, .13, .09), vDye, side); ${light}
      c = mix(c, vec3(.10, .15, .20) + .3 * textureCube(sky, reflect(normalize(vAt - cameraPosition), vN)).rgb, pane);`), tiers.length));
    tiers.forEach(([b, t, low, high], i) => { const f = colours[LAYERS[b.wall]] ?? [1, 1, 1]; houses.setMatrixAt(i, hold.makeScale(2 * t.w, high - low, 2 * t.l).setPosition(b.x, (low + high) / 2, b.z)); dye.set(b.colour); houses.setColorAt(i, b.kind === 'tower' ? dye.setRGB(-1, 0, 0) : dye.setRGB(dye.r * f[0], dye.g * f[1], dye.b * f[2])); });
    const trees = add(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), paper(box, `c = vDye * (.6 + .8 * noise(vAt.xz * 1.7 + vAt.y * 2.)); ${light}`), 500));
    trees.setColorAt(0, dye); trees.count = 0;
    town = { world, cubes, eyes, trees, face: 6, frame: 0 };
  }
  function mirror(p) {
    const { world, cubes, eyes, trees } = town;
    if (town.face > 5) {
      if (!knob.y || around.value === cubes[0].texture && eyes.position.distanceToSquared(eyes.up.fromArray(p)) < 2) return;
      eyes.position.fromArray(p); eyes.updateMatrixWorld(); town.face = 0;
      let n = 0; const { array } = trees.instanceMatrix, dye = trees.instanceColor.array;
      for (const c of World.chunks) if (c.forest) for (const kind of ['oak', 'pine']) { const { at, n: many } = c.forest[kind]; for (let i = 0; i < many * 16 && n < 500; i += 16) if (Math.hypot(at[i + 12] - p[0], at[i + 14] - p[2]) < 90) {
        const s = at[i + 5], [wide, tall, y, r, g, b] = kind === 'oak' ? [2.4, 2.2, 4.4, 0.10, 0.17, 0.04] : [1.5, 3.8, 4, 0.045, 0.09, 0.035];
        array.fill(0, n * 16, n * 16 + 16); array[n * 16] = array[n * 16 + 10] = wide * s; array[n * 16 + 5] = tall * s; array[n * 16 + 12] = at[i + 12]; array[n * 16 + 13] = at[i + 13] + y * s; array[n * 16 + 14] = at[i + 14]; array[n * 16 + 15] = 1; dye.set([r, g, b], n * 3); n++;
      } }
      trees.count = n; trees.instanceMatrix.needsUpdate = trees.instanceColor.needsUpdate = true;
    }
    if (town.frame++ % 2) return; // a face every second frame, then the new cube takes the place of the old one
    const cube = cubes[1];
    cube.texture.generateMipmaps = town.face === 5;
    renderer.setRenderTarget(cube, town.face); try { renderer.render(world, eyes.children[town.face]); } finally { renderer.setRenderTarget(null); }
    if (++town.face > 5) { cubes.reverse(); around.value = cubes[0].texture; aroundAt.value.copy(eyes.position); }
  }

  // ---- Pieces of shader for graphics.js ----
  const uniforms = { roofAt, knob: { value: knob }, cut: { value: cut }, carving: { value: carving }, around, aroundAt };
  const PARS = '#include <clipping_planes_pars_fragment>', seen = `uniform vec4 knob; uniform samplerCube around; uniform vec3 aroundAt;
    vec3 mirrored(vec3 n, float lod) { // a point sees what the drone sees, moved to where it stands
      vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition), n), viewMatrix), p = cameraPosition - (vec4(vViewPosition, 0.) * viewMatrix).xyz - aroundAt; float b = dot(p, r), c = dot(p, p), big = max(${glsl(FAR * FAR)}, c * 2.);
      return textureLod(around, p + r * (sqrt(b * b + big - c) - b), lod).rgb;
    }`;
  const pars = `${PARS}\n${seen}
    precision highp sampler2DArray; uniform sampler2DArray carving; uniform vec3 cut[${GLOSS + 2}]; vec2 carveAt, carveX, carveY; vec3 goX, goY;
    vec2 deeper(vec2 dx, vec2 dy) { // where the eye meets the bottom of a joint, as a shift of the photo
      vec3 p = -vViewPosition, c = cut[vLayer]; goX = dFdx(p); goY = dFdy(p);
      float far = length(p), deep = c.y * c.z * knob.x * (1. - smoothstep(6., 12., far));
      if (deep < .0005) return vec2(0.);
      vec3 n = normalize(cross(goX, goY)), v = p / far, a = cross(goY, n), b = cross(n, goX);
      vec2 run = (dx * dot(a, v) + dy * dot(b, v)) / dot(goX, a) * deep / max(-dot(v, n), .25);
      float lod = max(0., log2(max(dot(dx, dx), dot(dy, dy))) * .5 + ${glsl(LEVELS - 1)}), steps = far < 4. ? 9. : 5., d = 0., gap = 1. - textureLod(carving, vec3(vSpot, c.x), lod).a, was = gap;
      for (int i = 0; i < 9 && gap > 0. && d < 1.; i++) { was = gap; d += 1. / steps; gap = 1. - textureLod(carving, vec3(vSpot + run * d, c.x), lod).a - d; }
      return run * (d + gap / steps / max(was - gap, .001));
    }`;
  const relief = `{ vec3 c = cut[vLayer]; float close = c.y * (1. - smoothstep(26., 60., away));
    if (close > .01) {
      vec4 s = textureGrad(carving, vec3(carveAt, c.x), carveX, carveY); vec2 lean = s.xy * 2. - 1.;
      vec3 a = cross(goY, normal), b = cross(normal, goX); float turn = sign(dot(goX, a)); vec3 u = (carveX.x * a + carveY.x * b) * turn, v = (carveX.y * a + carveY.y * b) * turn;
      normal = normalize(normal * sqrt(max(.2, 1. - dot(lean, lean))) + (u * inversesqrt(max(dot(u, u), 1e-30)) * lean.x + v * inversesqrt(max(dot(v, v), 1e-30)) * lean.y) * close);
      roughnessFactor = clamp(roughnessFactor + (s.b - .5) * .8 * close, .04, 1.); diffuseColor.rgb *= 1. + (s.a - .6) * .4 * close;
    } }`;
  const shine = `#include <lights_fragment_maps>
    if (vLayer >= ${GLOSS} && knob.y > 0.) radiance = mix(radiance, mirrored(normal, vLayer == ${GLOSS} ? 2.5 : 0.) * .9, knob.y);`;
  const pane = `#include <lights_fragment_maps>
    if (dot(vTint, vec3(.333)) < .2) material.specularColor = mix(material.specularColor, vec3(.22, .25, .28), knob.y); // the coated glass of the towers
    vec3 warped = normalize(normal + (vec3(noise(vPlace.zy * .5), noise(vPlace.xz * .5 + vPlace.y), noise(vPlace.xy * .5)) - .5) * .03); // no pane is quite flat
    if (knob.y > 0.) radiance = mix(radiance, mirrored(warped, 0.) * 1.1, knob.y);`;
  const coat = `if (vLayer == ${GLOSS}) { // clear lacquer over paint with metal flakes
      vec3 h = normalize(geometryViewDir + directLight.direction); float cover = .04 + .96 * pow(1. - saturate(dot(normal, geometryViewDir)), 5.), size = exp2(ceil(log2(max(.0016, away * .0012)))); vec2 cell = floor(vSpot / size); // never smaller than a pixel
      vec3 flake = vec3(hash(cell), hash(cell + 17.3), hash(cell + 41.7)) - .5; float near = knob.z * (1. - smoothstep(12., 35., away));
      reflectedLight.indirectSpecular += mix(radiance, mirrored(normal, 0.) * .9, knob.y) * cover;
      reflectedLight.directSpecular += directLight.color * (pow(saturate(dot(normal, h)), 900.) * 30. * cover + pow(saturate(dot(normalize(normal + flake * .5), h)), 260.) * near * (.25 + vTint) * 2.);
      reflectedLight.indirectDiffuse *= 1. + flake.x * .5 * near; reflectedLight.directDiffuse *= 1. + flake.y * .5 * near;
    }`;
  const frost = `if (vLayer == ${LAYERS.indexOf('snow')}) { // light wanders through snow: past the edge of the shade, out again blue, and towards the sun it glows
      vec3 sun = directLight.color * material.diffuseColor * RECIPROCAL_PI; float facing = dot(normal, directLight.direction), behind = pow(saturate(-dot(geometryViewDir, directLight.direction)), 3.);
      reflectedLight.directDiffuse += sun * vec3(.42, .62, .85) * ((saturate(facing * .65 + .35) - saturate(facing)) * 1.2 + behind * .5); reflectedLight.indirectDiffuse *= vec3(.94, 1.02, 1.16);
      float size = exp2(ceil(log2(max(.004, away * .0018)))); vec2 cell = floor(vPlace.xz / size); vec3 grain = vec3(hash(cell), hash(cell + 17.3), hash(cell + 41.7)) - .5; // never smaller than a pixel
      reflectedLight.directSpecular += directLight.color * pow(saturate(dot(normalize(normal + grain * 1.6), normalize(geometryViewDir + directLight.direction))), 400.) * 3. * knob.z * (1. - smoothstep(10., 30., away));
    }`;
  const glow = `{ float through = knob.w * (pow(saturate(-dot(geometryViewDir, directLight.direction)), 4.) * 1.1 + .22 * saturate(-dot(normal, directLight.direction))); reflectedLight.directDiffuse += directLight.color * material.diffuseColor * vec3(.62, .72, .22) * through; }`; // the sun behind a leaf
  function mirrors(material) { // water: its own waves, the world around in them
    const build = material.onBeforeCompile;
    material.onBeforeCompile = (shader, r) => {
      build(shader, r); Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = shader.fragmentShader.replace(PARS, `${PARS}\n${seen}`).replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nif (knob.y > 0.) radiance = mix(radiance, mirrored(normal, 1.) * 1.2, knob.y);');
    };
  }

  const quality = { // all may change while flying: only numbers for the shaders, nothing is compiled again
    detail: 1, // down to a quarter: how much grass there is, and how far away small things, people and whole buildings are still drawn in full (graphics.js)
    get cascades() { return e[12]; }, set cascades(n) { e[12] = +n; }, // 3, or 2: no shadows beyond 90 m
  };
  ['parallax', 'reflections', 'flakes', 'glow'].forEach((name, i) => Object.defineProperty(quality, name, { enumerable: true, get: () => knob.getComponent(i), set: v => { knob.setComponent(i, +v); } }));
  // Every kind of material meets every kind of mesh once behind the loading screen, as a triangle without size: a shader made
  // when a thing comes into view for the first time would stop the picture for a tenth of a second.
  const dot = new THREE.BufferGeometry(), samples = new THREE.Group();
  for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]]) dot.setAttribute(name, new THREE.BufferAttribute(new Float32Array(3 * size), size));
  const known = new Set(), add = (material, like) => {
    const key = [material.uuid, like.isInstancedMesh, !!like.instanceColor, like.isBatchedMesh].join();
    if (known.has(key)) return;
    known.add(key);
    const m = like.isBatchedMesh ? new THREE.BatchedMesh(1, 3, 0, material) : like.isInstancedMesh ? new THREE.InstancedMesh(dot, material, 1) : new THREE.Mesh(dot, material);
    if (like.isBatchedMesh) { m.addInstance(m.addGeometry(dot)); if (like._colorsTexture) m.setColorAt(0, new THREE.Color()); }
    if (like.instanceColor) m.setColorAt(0, new THREE.Color());
    m.frustumCulled = false; m.receiveShadow = true; samples.add(m);
  };
  function wardrobe(list) { // before the start, so that the loading screen builds them with all others
    for (const m of list) for (const like of [{}, { isInstancedMesh: true }, { isInstancedMesh: true, instanceColor: true }, { isBatchedMesh: true, _colorsTexture: true }]) add(m, like);
    scene.add(samples);
  }
  let frames = 0;
  function warm() { // in the first picture: what is hidden now, and the shadows
    const spray = [];
    scene.traverse(o => { if (o.isPoints) spray.push(o.clone()); if (o.isMesh) for (const m of [o.material].flat()) if (!m.isShaderMaterial) add(m, o); });
    for (const o of spray) { o.visible = true; o.frustumCulled = false; samples.add(o); }
    paint(() => { for (const material of [thick, ...leafy.values()]) { stage.children = [...samples.children]; stage.overrideMaterial = material; renderer.render(stage, lens); } });
  }
  function tick(p, dt, changed) {
    if (++frames === 1) warm();
    if (frames === 3) { scene.remove(samples); for (const m of samples.children) if (m.isBatchedMesh) m.dispose(); samples.clear(); }
    shadows(p, changed); if (town) mirror(p); carve(dt);
  }
  return { quality, smaller, strips, put, tick, surround, mirrors, uniforms, glsl: { PARS, pars, relief, shine, pane, coat, frost, glow }, photos: list => { photoOf = list; }, wardrobe, shadowMap: { texture: depth }, shadowMatrix: where, _: { job: () => job, live, shadows, begins, slice, mirror, SQUARES, cut, pieces, get movers() { return movers; }, get town() { return town; }, target } };
}
