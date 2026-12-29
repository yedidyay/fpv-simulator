// Draws what world.js describes. Each chunk is baked into one mesh when the drone comes near, and all meshes share one material.
// Photos come from Poly Haven (CC0) while the simulator already runs; until a photo arrives, or without it, the surface has a flat colour.
function newView(THREE, World) {
  const { T, H } = World;
  const SUN = new THREE.Vector3(0.52, 0.62, 0.36).normalize(), FAR = 3000, HAZE = '#c3d3e2';

  const renderer = new THREE.WebGLRenderer({ antialias: !globalThis.Effects, /* effects.js smooths the edges in its own picture; here it cost 4 ms a frame for nothing */ powerPreference: 'high-performance' });
  const gl = renderer.getContext();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // materials.js draws them
  document.body.prepend(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(90, 1, 0.05, FAR);
  scene.fog = new THREE.Fog(HAZE, 140, 1750);
  function resize() {
    renderer.setSize(innerWidth, innerHeight);
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  addEventListener('resize', resize);
  resize();

  const NOISE = `
    float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }`;

  // ---- Sky: worked out once into a cube map; a second one without the sun lights the scene ----
  function bakeSky(size, disc) {
    const target = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType });
    const material = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, toneMapped: false, uniforms: { sun: { value: SUN }, disc: { value: disc } },
      vertexShader: 'varying vec3 way; void main() { way = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `varying vec3 way; uniform vec3 sun; uniform float disc; ${NOISE}
        float cloud(vec2 p) { float n = 0., a = .5; for (int i = 0; i < 6; i++) { n += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return n; }
        void main() {
          vec3 d = normalize(way); float up = max(d.y, 0.), near = max(dot(d, sun), 0.);
          vec3 low = vec3(.60, .74, .92), c = mix(vec3(.10, .27, .68), low, exp(-up * 3.6));
          c += vec3(1., .78, .5) * (pow(near, 6.) * .12 + pow(near, 60.) * .3);
          vec2 q = d.xz / (up + .13) * 1.15 + 3.;
          float n = cloud(q), thick = smoothstep(.50, .80, n), lit = clamp(.62 + (n - cloud(q + sun.xz * .16)) * 3.2, 0., 1.);
          c = mix(c, mix(vec3(.62, .68, .78), vec3(1.35, 1.3, 1.22), lit) + pow(near, 12.) * .5, thick * smoothstep(.02, .22, d.y) * .94);
          c += disc * (vec3(40., 34., 24.) * smoothstep(.99965, .9999, near) + vec3(1.2, 1., .7) * pow(near, 900.) * 2.);
          if (d.y < 0.) c = mix(low * .92, vec3(.15, .17, .10), (1. - disc) * smoothstep(0., .22, -d.y)); // seen from a summit it is haze, the light from below stays that of the ground
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    const room = new THREE.Scene(), box = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2), material);
    room.add(box);
    new THREE.CubeCamera(0.1, 10, target).update(renderer, room);
    box.geometry.dispose(); material.dispose();
    return target.texture;
  }
  const look = newMaterials(THREE, World, { renderer, scene, SUN, NOISE }), dimSky = bakeSky(128, 0);
  scene.background = bakeSky(1024, 1);
  scene.environment = new THREE.PMREMGenerator(renderer).fromCubemap(dimSky).texture;
  scene.environmentIntensity = 0.85;

  const sun = new THREE.DirectionalLight('#ffe6bf', 4.2), REACH = 92;
  sun.castShadow = true; sun.position.copy(SUN); sun.shadow.map = look.shadowMap; sun.shadow.matrix = look.shadowMatrix; // materials.js draws the shadows
  scene.add(sun);
  let litAt = [0, 0], stale = 0;

  // ---- Surfaces: size of one photo in metres, roughness, and whether the photo gives only the pattern (the colour comes from world.js) ----
  const GLOSS = World.LAYERS.length, MIRROR = GLOSS + 1;
  const surface = (photo, size, rough, flat = [1, 1, 1], pattern = false, bump = 0) => ({ photo, size, rough, flat: flat.map(n => (n / 255) ** 2.2), pattern, bump });
  const SURFACES = {
    plain: surface(null, 1, 0.55, [255, 255, 255]), glow: surface(null, 1, 0.6, [255, 255, 255]), metal: surface(null, 1, 0.36, [255, 255, 255]),
    plaster: surface('white_plaster_02', 2, 0.92, [255, 255, 255], true, 0.5), paint: surface('painted_plaster_wall', 2, 0.85, [255, 255, 255], true, 0.3),
    brick: surface('red_brick', 1.4, 0.9, [160, 116, 92], false, 1.6), concrete: surface('concrete_floor_02', 2, 0.88, [160, 152, 138], false, 0.6),
    roof: surface('roof_09', 4, 0.85, [134, 116, 97], false, 1.6), floor: surface('laminate_floor_02', 1.7, 0.42, [155, 128, 99], false, 0.4),
    wood: surface('oak_veneer_01', 1.83, 0.55, [178, 142, 102], false, 0.3), tile: surface('floor_tiles_06', 3, 0.3, [150, 140, 135], false, 0.6),
    fabric: surface('dirty_carpet', 0.6, 0.97, [255, 255, 255], true, 0.7), asphalt: surface('clean_asphalt', 2.1, 0.93, [84, 84, 84], false, 0.8),
    pavement: surface('concrete_pavement', 1.8, 0.92, [142, 131, 117], false, 1), grass: surface('leafy_grass', 2, 0.95, [255, 255, 255], true, 0.8),
    stone: surface('castle_wall_slates', 2, 0.9, [138, 126, 102], false, 1.8), bark: surface('bark_brown_02', 1, 0.95, [95, 86, 64], false, 1.6),
    sand: surface('coast_sand_01', 2, 0.95, [170, 150, 120], false, 0.7), rock: surface('rock_face_03', 5, 0.93, [150, 136, 116], false, 2),
    snow: surface('snow_02', 3, 0.8, [255, 255, 255], true, 0.8), dirt: surface('dirt_floor', 2.5, 0.97, [148, 118, 86], false, 1), forest: surface('forest_ground_04', 2.5, 0.97, [92, 78, 54], false, 1.4),
    gloss: surface(null, 1, 0.22, [255, 255, 255]), mirror: surface(null, 1, 0.05, [255, 255, 255]),
  };
  const LIST = Object.values(SURFACES), PX = 1024, LAYERS = World.LAYERS.length;
  const photos = new THREE.DataArrayTexture(null, PX, PX, LAYERS); // allocated and filled below with plain WebGL, one layer at a time
  const array = gl.createTexture(), levels = Math.log2(PX) + 1;
  renderer.state.bindTexture(gl.TEXTURE_2D_ARRAY, array);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, gl.SRGB8_ALPHA8, PX, PX, LAYERS);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
  if (sharp) gl.texParameterf(gl.TEXTURE_2D_ARRAY, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 6);
  Object.assign(renderer.properties.get(photos), { __webglTexture: array, __webglInit: true });

  const puddles = new THREE.DataTexture(World.POOL.data, World.POOL.n, World.POOL.n, THREE.RedFormat);
  puddles.wrapS = puddles.wrapT = THREE.RepeatWrapping; puddles.magFilter = THREE.LinearFilter; puddles.minFilter = THREE.LinearMipmapLinearFilter; puddles.generateMipmaps = puddles.needsUpdate = true; puddles.anisotropy = 4;
  const shared = {
    photos: { value: photos }, time: { value: 0 }, puddles: { value: puddles },
    gain: { value: new Float32Array(LIST.length * 3).fill(1) }, flatColour: { value: new Float32Array(LIST.flatMap(s => s.flat)) }, // flat: three.js copies an array of vectors again and again
    ready: { value: new Float32Array(LIST.length) }, rough: { value: new Float32Array(LIST.map(s => s.rough)) }, bumpy: { value: new Float32Array(LIST.map(s => s.bump)) },
  };
  const uploads = []; // strips of photos, and after the last strip of each photo its layer
  const painter = `const c = new OffscreenCanvas(${PX}, ${PX}).getContext('2d', { willReadFrequently: true });
    onmessage = async ({ data: [url, layer] }) => { let levels = null; try {
      const a = await fetch(url); if (!a.ok) throw 0; const b = await createImageBitmap(await a.blob()); c.drawImage(b, 0, 0, ${PX}, ${PX}); b.close(); levels = [c.getImageData(0, 0, ${PX}, ${PX}).data];
      ${look.smaller('Math.sqrt((p * p + q * q + r * r + t * t) / 4)')}
    } catch {} postMessage([layer, levels], levels ? levels.map(l => l.buffer) : []); };`;
  let left = 0; // photos on their way
  try { // in a worker, so the game never waits; without it everything keeps its flat colour
    const worker = new Worker(URL.createObjectURL(new Blob([painter])));
    worker.onmessage = ({ data: [layer, levels] }) => {
      if (!--left) worker.terminate();
      if (!levels) return;
      const sum = [0, 0, 0];
      levels.find(l => l.length === 4096).forEach((n, i) => { if (i % 4 < 3) sum[i % 4] += (n / 255) ** 2.2 / 1024; }); // 32 x 32
      if (LIST[layer].pattern) shared.gain.value.set(sum.map(n => 1 / n), layer * 3); // average becomes white
      else { const f = LIST[layer].flat, k = (f[0] + f[1] + f[2]) / (sum[0] + sum[1] + sum[2]); shared.gain.value.set([k, k, k], layer * 3); }
      uploads.push(...look.strips(levels, layer), layer);
    };
    LIST.forEach(({ photo }, layer) => { if (photo) { left++; worker.postMessage([`https://dl.polyhaven.org/file/ph-assets/Textures/jpg/1k/${photo}/${photo}_diff_1k.jpg`, layer]); } });
  } catch {}
  let room = Infinity; // bytes per picture. Before the first one, still behind the loading screen, everything that is there
  function upload() {
    for (let sent = 0; uploads.length && sent < room;) {
      const next = uploads.shift();
      if (next.length) { look.put(array, next); sent += next[5].length; } else shared.ready.value[next] = 0.001;
    }
    room = 500000;
  }

  const { COAST, HARBOUR } = World, SEA = -1.6, MAP = 2400, SPAN = 1200, NORTHWARD = 120, N = World.NORTH, growth = document.createElement('canvas'), field = growth.getContext('2d', { willReadFrequently: true }), growthMap = new THREE.CanvasTexture(growth);

  // ---- Roads and trails of the north: red dirt roads, green trails, blue asphalt; one pixel is a metre ----
  const WAYS = -300 - N.Z0, waysCanvas = document.createElement('canvas'), waysInk = waysCanvas.getContext('2d'), waysMap = new THREE.CanvasTexture(waysCanvas);
  waysCanvas.width = N.X1 - N.X0; waysCanvas.height = WAYS;
  waysInk.fillStyle = '#000'; waysInk.fillRect(0, 0, waysCanvas.width, WAYS);
  waysInk.lineJoin = waysInk.lineCap = 'round'; waysInk.globalCompositeOperation = 'lighten';
  const trace = (ink, way, x0, z0, scale, wide, colour) => { ink.strokeStyle = colour; ink.lineWidth = wide * scale; ink.beginPath(); for (const [x, z] of way) ink.lineTo((x - x0) * scale, (z - z0) * scale); ink.stroke(); };
  for (const { way, w, kind } of N.paths) if (kind !== 'piste') trace(waysInk, way, N.X0, N.Z0, 1, w, { dirt: '#f00', trail: '#0f0', asphalt: '#00f' }[kind]);
  waysInk.globalCompositeOperation = 'source-over';
  for (const { way, w, kind } of N.paths) if (kind === 'dirt' && w > 3) trace(waysInk, way, N.X0, N.Z0, 1, 0.9, '#500'); // grass between the wheel tracks
  waysMap.flipY = false; waysMap.generateMipmaps = true; waysMap.anisotropy = 8;

  // ---- The one material ----
  function dress(material, { glass = false, indoor = false, land = false, lines = false } = {}) {
    material.onBeforeCompile = shader => {
      Object.assign(shader.uniforms, shared, look.uniforms, land && { growth: { value: growthMap } });
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
          attribute vec4 tint; attribute vec4 info; attribute vec2 spot; ${land ? 'varying vec2 vWild;' : ''}
          varying vec3 vTint; varying vec2 vSpot; varying vec3 vPlace; varying float vRoom; flat varying int vLayer;`)
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vTint = pow(tint.rgb, vec3(2.2)); vLayer = int(info.x + .5); ${land ? 'vWild = info.zw / 255.;' : ''} vRoom = ${indoor ? '1.' : 'info.y'}; vSpot = spot; vPlace = (modelMatrix * ${'\n#ifdef USE_INSTANCING\n'} instanceMatrix * ${'\n#endif\n'} vec4(position, 1.)).xyz;`);
      shader.fragmentShader = shader.fragmentShader.replace(look.glsl.PARS, look.glsl.pars)
        .replace('#include <common>', `#include <common>
          precision highp sampler2DArray;
          uniform sampler2DArray photos; uniform vec3 gain[${LIST.length}]; uniform vec3 flatColour[${LIST.length}]; uniform float ready[${LIST.length}]; uniform float rough[${LIST.length}]; uniform float bumpy[${LIST.length}];
          varying vec3 vTint; varying vec2 vSpot; varying vec3 vPlace; varying float vRoom; flat varying int vLayer;
          float grain, shade, wet = 0.; uniform sampler2D puddles; ${NOISE}
          ${land ? `varying vec2 vWild; uniform sampler2D growth, ways; int lay;
          vec3 skin(int l, vec2 at, vec2 dx, vec2 dy) { return mix(flatColour[l], mix(textureGrad(photos, vec3(at, float(l)), dx, dy).rgb, textureGrad(photos, vec3(at.yx * .21, float(l)), dx.yx * .21, dy.yx * .21).rgb, .45) * gain[l], ready[l]); } // a photo that is not there yet is black` : ''}`)
        .replace('#include <map_fragment>', `
          vec3 photo = flatColour[vLayer]; grain = .5;
          vec2 sx = dFdx(vSpot), sy = dFdy(vSpot), spot = vSpot + deeper(sx, sy); carveAt = spot; carveX = sx; carveY = sy;
          vec3 real = vLayer > 2 && vLayer < ${LAYERS} ? textureGrad(photos, vec3(spot, float(vLayer)), sx, sy).rgb * gain[vLayer] : photo;
          if (vLayer == ${T.grass} || vLayer == ${T.asphalt} || vLayer == ${T.sand} || vLayer == ${T.rock}) { // hides the repeating, and gives large areas some life
            real = mix(real, textureGrad(photos, vec3(spot.yx * .21, float(vLayer)), sx.yx * .21, sy.yx * .21).rgb * gain[vLayer], .45);
            real *= .72 + .56 * noise(vPlace.xz * .045) * (.6 + .8 * noise(vPlace.xz * .31));
          }
          if (vLayer == ${T.plaster} || vLayer == ${T.paint} || vLayer == ${T.fabric}) real = mix(vec3(1.), real, .45); // clean walls and cloth
          grain = dot(real, vec3(.333)); photo = mix(photo, real, ready[vLayer]);
          diffuseColor.rgb = vTint * photo;
          ${land ? `vec4 grows = texture2D(growth, (vPlace.xz + vec2(0., ${NORTHWARD}.)) / ${SPAN}. + .5); lay = vLayer; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.10, .10, .095), smoothstep(.3, .7, grows.b)); // a road, until its own piece is loaded
          float beach = smoothstep(${COAST - 26}., ${COAST - 21}., vPlace.z + 7. * noise(vPlace.xz * .07)) * smoothstep(${HARBOUR.x0}., ${HARBOUR.x0 - 5}., vPlace.x + 3. * noise(vPlace.xz * .16));
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(flatColour[${T.sand}], (textureGrad(photos, vec3(vSpot * .7, ${T.sand}.), sx * .7, sy * .7).rgb + textureGrad(photos, vec3(vSpot.yx * .17, ${T.sand}.), sx.yx * .17, sy.yx * .17).rgb) * .5 * gain[${T.sand}], ready[${T.sand}]) * vec3(1.16, 1.08, .92) * (.9 + .2 * noise(vPlace.xz * .11)), beach);
          vec4 way = texture2D(ways, (vPlace.xz - vec2(${N.X0}., ${N.Z0}.)) / vec2(${N.X1 - N.X0}., ${WAYS}.));
          if (vLayer == ${T.grass} && (vWild.x + vWild.y + way.r + way.g + way.b > .01 || vPlace.y > 1.)) { // the wild land: forest floor, roads, bare rock where it is steep, snow
            vec3 rise = inverseTransformDirection(normalize(vNormal), viewMatrix); vec2 at = vPlace.xz / 2.5, dx = dFdx(at), dy = dFdy(at);
            float fine = mix(noise(vPlace.xz * 1.1), .5, smoothstep(.15, .7, length(dx) * 2.5)), wide = noise(vPlace.xz * .13), edge = (fine - .5) * .4;
            float wood = smoothstep(.25, .75, vWild.x + edge + (wide - .5) * .4) * .85, mud = smoothstep(.3, .6, max(way.r, way.g) + edge), tar = smoothstep(.4, .6, way.b), steep = smoothstep(.15, .28, 1. - rise.y + (wide - .5) * .10 + edge * .06) * (1. - max(mud, tar));
            float white = smoothstep(.4, .6, vWild.y + edge * .8 + (wide - .5) * .4) * (1. - steep * .85) * (1. - tar * .75) * (1. - mud * .5);
            vec3 c = diffuseColor.rgb;
            if (wood > .01) { c = mix(c, skin(${T.forest}, at, dx, dy) * (.75 + .5 * wide), wood); if (wood > .5) { lay = ${T.forest}; carveAt = at; carveX = dx; carveY = dy; } }
            if (mud > .01) { c = mix(c, skin(${T.dirt}, at, dx, dy) * (way.g > way.r ? .8 : 1.) * (.85 + .3 * wide), mud); if (mud > .5) { lay = ${T.dirt}; carveAt = at; carveX = dx; carveY = dy; } }
            c = mix(c, vec3(.10, .10, .095), tar);
            if (steep > .01) {
              vec2 a = vPlace.zy / 6., b = vPlace.xy / 6.; float turn = smoothstep(-.15, .15, abs(rise.x) - abs(rise.z));
              c = mix(c, mix(skin(${T.rock}, b, dFdx(b), dFdy(b)), skin(${T.rock}, a, dFdx(a), dFdy(a)), turn) * vec3(.62, .74, .92) * (.7 + .6 * wide), steep); if (steep > .5) { lay = ${T.rock}; carveAt = turn > .5 ? a : b; carveX = turn > .5 ? dFdx(a) : dFdx(b); carveY = turn > .5 ? dFdy(a) : dFdy(b); }
            }
            if (white > .01) { c = mix(c, skin(${T.snow}, at, dx, dy) * vec3(.70, .75, .82) * (.9 + .14 * wide), white); if (white > .5) { lay = ${T.snow}; carveAt = at; carveX = dx; carveY = dy; } }
            diffuseColor.rgb = c;
          }` : ''}
          vec3 stepX = dFdx(vPlace), stepY = dFdy(vPlace), worldNormal = normalize(cross(stepX, stepY));
          ${glass || indoor ? '' : `int below = ${land ? 'lay' : 'vLayer'};
          float upright = ${land ? 'inverseTransformDirection(normalize(vNormal), viewMatrix).y' : 'worldNormal.y'};
          if (upright > .985 && vRoom < .5 && (below == ${T.asphalt} || below == ${T.dirt}${lines ? ` || below == ${T.paint}` : ''}) && !(vPlace.x > ${N.RACE.x0}. && vPlace.x < ${N.RACE.x1}. && vPlace.z > ${N.RACE.z0}. && vPlace.z < ${N.RACE.z1}.)) { // puddles with a damp rim; the race track is dry
            float deep = textureGrad(puddles, vPlace.xz / ${World.POOL.size}., stepX.xz / ${World.POOL.size}., stepY.xz / ${World.POOL.size}.).r + (grain - .5) * .1, level = smoothstep(.985, .996, upright);
            wet = smoothstep(.48, .54, deep) * level; diffuseColor.rgb *= 1. - .55 * smoothstep(.2, .5, deep) * level;
          }`}
          float side = 1. - smoothstep(.4, .8, abs(worldNormal.y)), storey = mod(vPlace.y + .01, ${H.toFixed(2)});
          shade = mix(mix(1., .6 + .4 * smoothstep(0., 1.1, vPlace.y), side), mix(1., .62 + .38 * smoothstep(0., .5, storey), side) * mix(1., .72 + .28 * smoothstep(0., .35, ${(H - 0.16).toFixed(2)} - storey), side), vRoom);
          ${land ? `if (vLayer == ${T.grass}) shade = 1.;` : ''}`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rough[vLayer] + (.5 - grain) * .25 * ready[vLayer], .04, 1.);')
        .replace('#include <metalnessmap_fragment>', `float metalnessFactor = vLayer == ${T.metal} ? .75 : 0.;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float away = length(vViewPosition), relief = bumpy[vLayer] * ready[vLayer] * (1. - smoothstep(14., 30., away)) * (1. - .4 * cut[vLayer].y);
          if (relief > .01) { // light and dark of the photo stand for high and low
            vec3 weigh = vec3(.333) * gain[vLayer]; float kx = max(1., .0015 / length(sx)), ky = max(1., .0015 / length(sy)), at = dot(textureGrad(photos, vec3(vSpot, float(vLayer)), sx, sy).rgb, weigh);
            vec2 slope = vec2((dot(textureGrad(photos, vec3(vSpot + sx * kx, float(vLayer)), sx, sy).rgb, weigh) - at) / kx, (dot(textureGrad(photos, vec3(vSpot + sy * ky, float(vLayer)), sx, sy).rgb, weigh) - at) / ky) * relief * .012;
            vec3 px = dFdx(-vViewPosition), py = dFdy(-vViewPosition), rx = cross(py, normal), ry = cross(normal, px);
            float det = dot(px, rx);
            normal = normalize(abs(det) * normal - sign(det) * (slope.x * rx + slope.y * ry));
          }
          ${look.glsl.relief}
          if (wet > 0.) { roughnessFactor = mix(roughnessFactor, .05, wet); normal = normalize(mix(normal, viewMatrix[1].xyz, wet)); }`)
        .replace('#include <emissivemap_fragment>', `if (vLayer == ${T.glow}) totalEmissiveRadiance += vTint * 1.6;`)
        .replace('#include <lights_fragment_maps>', land ? '#include <lights_fragment_maps>' : glass ? look.glsl.pane : look.glsl.shine)
        .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>
          if (wet > 0. && knob.y > 0.) radiance = mix(radiance, mirrored(normal, 0.), knob.y * wet);`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          ${land || glass ? '' : look.glsl.coat} ${glass ? '' : look.glsl.frost}
          #ifdef USE_SHADOWMAP
            if (vRoom < .5) shade *= .4 + .6 * openness(worldNormal); // darker where things meet
          #endif
          reflectedLight.indirectDiffuse *= shade * mix(1., .42, vRoom);
          reflectedLight.indirectSpecular *= shade * mix(1., .45, vRoom);
          vec3 upward = inverseTransformDirection(normal, viewMatrix);
          // the lamps give dark wood up to six times the light, or a room lined with it is black; pale walls get 1.4 times
          reflectedLight.indirectDiffuse += vRoom * shade * material.diffuseColor * (1. + 5. / (1. + 14. * dot(material.diffuseColor, vec3(.333)))) * vec3(1., .84, .64) * (.30 + .10 * upward.y + .05 * upward.x);`);
      if (glass) shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', `
        diffuseColor.a = mix(dot(vTint, vec3(.333)) > .2 ? .22 : .80, 1., pow(1. - abs(dot(normal, normalize(vViewPosition))), 3.) * .8);
        #include <opaque_fragment>`);
    };
    const build = material.onBeforeCompile;
    if (land) material.onBeforeCompile = shader => { // light and relief follow the ground that is really there
      build(shader);
      shader.uniforms.ways = { value: waysMap };
      const [colour, rest] = shader.fragmentShader.split('float roughnessFactor');
      shader.fragmentShader = `${colour}float roughnessFactor${rest.replaceAll('vLayer', 'lay')}`;
    };
    material.customProgramCacheKey = () => glass ? 'glass' : indoor ? 'indoor' : land ? 'land' : lines ? 'lines' : 'world';
    return material;
  }
  const solid = dress(new THREE.MeshStandardMaterial());
  const copied = dress(new THREE.MeshStandardMaterial()); // like solid, for crowds only: one material for both kinds of mesh makes three.js look up its program at every change between them
  const lamplit = dress(new THREE.MeshStandardMaterial(), { indoor: true }); // for moving things while they are in a room
  const marking = dress(new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }), { lines: true });
  const ground = dress(new THREE.MeshStandardMaterial({ polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 8 }), { land: true });
  const depthOnly = new THREE.MeshBasicMaterial({ colorWrite: false, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
  const glass = dress(new THREE.MeshStandardMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true, roughness: 0.05, envMapIntensity: 1.4 }), { glass: true });

  // ---- Shapes: unit-size corner points, normals and triangles ----
  const shapeOf = geometry => {
    const { position, normal } = geometry.attributes, idx = geometry.index ? [...geometry.index.array] : Array.from({ length: position.count }, (_, i) => i);
    return { n: position.count, pos: [...position.array], nor: [...normal.array], idx };
  };
  const join = parts => parts.map(shapeOf).reduce((a, b) => ({ n: a.n + b.n, pos: [...a.pos, ...b.pos], nor: [...a.nor, ...b.nor], idx: [...a.idx, ...b.idx.map(i => i + a.n)] }));
  const part = (sx, sy, sz, x, y, z) => new THREE.BoxGeometry(sx, sy, sz).translate(x, y, z);
  const profile = (points, wide, bevel) => { // side view [z, y] of a car body, given its width
    const shape = new THREE.Shape(points.map(([z, y]) => new THREE.Vector2(z, y)));
    return shapeOf(new THREE.ExtrudeGeometry(shape, { depth: wide - 2 * bevel, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, bevelOffset: -bevel, curveSegments: 6 }).translate(0, 0, -wide / 2 + bevel).rotateY(-Math.PI / 2));
  };
  const rounded = { ...shapeOf(new THREE.BoxGeometry(2, 2, 2)), round: true }; // pos holds which corner a point belongs to; bake() rounds it by a real radius: 6 faces, one smooth strip along each edge, one triangle at each corner
  {
    const { pos, nor, idx } = rounded, at = (corner, axis) => { for (let i = 0; i < 24; i++) if (nor[i * 3 + axis] && corner.every((v, k) => v === pos[i * 3 + k])) return i; };
    const put = (...t) => { // turned so that it faces outwards
      const [a, b, c] = t.map(i => new THREE.Vector3().fromArray(pos, i * 3).addScaledVector(new THREE.Vector3().fromArray(nor, i * 3), 0.1));
      idx.push(...b.clone().sub(a).cross(c.clone().sub(a)).dot(a) > 0 ? t : t.reverse());
    };
    for (const u of [-1, 1]) for (const v of [-1, 1]) for (let k = 0; k < 3; k++) {
      const l = (k + 1) % 3, m = (k + 2) % 3, [p, q] = [-1, 1].map(s => { const c = []; c[k] = s; c[l] = u; c[m] = v; return [at(c, l), at(c, m)]; });
      put(p[0], q[0], p[1]); put(q[0], q[1], p[1]);
      if (!k) for (const s of [-1, 1]) put(at([s, u, v], 0), at([s, u, v], 1), at([s, u, v], 2));
    }
  }
  const gable = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([
    -.5, -.5, .5, .5, -.5, .5, 0, .5, .5, .5, -.5, -.5, -.5, -.5, -.5, 0, .5, -.5,
    .5, -.5, .5, .5, -.5, -.5, 0, .5, -.5, .5, -.5, .5, 0, .5, -.5, 0, .5, .5,
    -.5, -.5, -.5, -.5, -.5, .5, 0, .5, .5, -.5, -.5, -.5, 0, .5, .5, 0, .5, -.5,
    -.5, -.5, -.5, .5, -.5, -.5, .5, -.5, .5, -.5, -.5, -.5, .5, -.5, .5, -.5, -.5, .5], 3));
  gable.computeVertexNormals();
  const SHAPE = {
    flat: shapeOf(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), box: shapeOf(new THREE.BoxGeometry(1, 1, 1)), soft: rounded, prism: shapeOf(gable),
    cyl: shapeOf(new THREE.CylinderGeometry(0.5, 0.5, 1, 14)), ball: shapeOf(new THREE.SphereGeometry(0.5, 14, 10)), cone: shapeOf(new THREE.ConeGeometry(0.5, 1, 14)),
    post: shapeOf(new THREE.CylinderGeometry(0.5, 0.5, 1, 6)), lump: shapeOf(new THREE.SphereGeometry(0.5, 6, 4)), spike: shapeOf(new THREE.ConeGeometry(0.5, 1, 6)), // for what is far
    bead: shapeOf(new THREE.SphereGeometry(0.5, 9, 6)), peg: shapeOf(new THREE.CylinderGeometry(0.5, 0.5, 1, 9)), // for what is small
    legs: join([-1, 1].flatMap(x => [-1, 1].map(z => part(0.08, 1, 0.08, x * 0.46, 0, z * 0.46)))),
    frame: join([part(1, 0.05, 1, 0, 0.475, 0), part(1, 0.05, 1, 0, -0.475, 0), part(0.06, 0.9, 1, 0.47, 0, 0), part(0.06, 0.9, 1, -0.47, 0, 0)]),
    body: profile([[-2.15, 0.32], [-2.2, 0.6], [-2.1, 0.92], [-1.2, 0.98], [0.75, 0.96], [1.75, 0.82], [2.15, 0.66], [2.2, 0.4], [2.1, 0.3]], 1.8, 0.1),
    cabin: profile([[-1.85, 0.9], [-1.25, 1.4], [-0.9, 1.45], [0.05, 1.45], [0.35, 1.4], [1.15, 0.9]], 1.6, 0.14),
    van: profile([[-2.3, 0.35], [-2.3, 2.0], [-2.1, 2.1], [1.0, 2.1], [1.35, 1.95], [1.85, 1.2], [2.3, 1.05], [2.35, 0.4]], 1.9, 0.12),
  };

  // ---- Far things: one colour per corner, the sun, and the light of the sky from its six sides, for less than half the work of `solid` ----
  const SIX = [[.329, .413, .532], [.278, .369, .502], [.353, .481, .782], [.161, .184, .123], [.323, .408, .529], [.294, .386, .519]].map(c => `vec3(${c})`); // measured from scene.environment: measure again when bakeSky changes
  function distant(name, material, build) {
    material.onBeforeCompile = shader => {
      build(shader);
      shader.vertexShader = shader.vertexShader.replace('#include <batching_vertex>', '#ifdef USE_BATCHING\nmat4 batchingMatrix = mat4(1.);\n#endif'); // see together()
      shader.fragmentShader = shader.fragmentShader.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
        vec3 up = inverseTransformDirection(normal, viewMatrix), six = up * up;
        reflectedLight.indirectDiffuse += (material.diffuseColor + .02) * ${scene.environmentIntensity.toFixed(2)} * (six.x * (up.x > 0. ? ${SIX[0]} : ${SIX[1]}) + six.y * (up.y > 0. ? ${SIX[2]} : ${SIX[3]}) + six.z * (up.z > 0. ? ${SIX[4]} : ${SIX[5]})
          + vec3(.10, .11, .16) * pow(max(dot(up, vec3(${SUN.toArray().map(n => n.toFixed(4))})), 0.), 4.));`);
    };
    material.customProgramCacheKey = () => name;
    return material;
  }
  const dyed = shader => {
    shader.uniforms.flatColour = shared.flatColour;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 tint; attribute vec4 info; uniform vec3 flatColour[${LIST.length}]; varying vec3 vTint; varying float vGlow;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nint layer = int(info.x + .5); vTint = pow(tint.rgb, vec3(2.2)) * flatColour[layer]; vGlow = layer == ${T.glow} ? 1.6 : 0.;`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTint; varying float vGlow;').replace('#include <map_fragment>', 'diffuseColor.rgb = vTint;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vTint * vGlow;');
  };
  const plain = distant('plain', new THREE.MeshLambertMaterial(), dyed);
  // Everything in these lies where it was made, so there are no matrices to look up, and what is next to each other in the buffer is drawn as one part, with the little that may be between.
  // Three.js would look at every matrix and draw every building by itself, a thousand of them in the mountains.
  function together(batch) {
    const GAP = 300, eye = new THREE.Frustum(), sight = new THREE.Matrix4(), ball = new THREE.Sphere();
    Object.assign(batch, { sortObjects: false, frustumCulled: false }); // its own sphere is measured once, while still empty
    batch._indirectTexture.needsUpdate = true; // the shadows draw with a plain material that still looks matrices up: all parts read the first one
    batch.onBeforeRender = (renderer, scene, camera) => {
      eye.setFromProjectionMatrix(sight.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
      const { _instanceInfo: slots, _geometryInfo: shapes, _multiDrawStarts: starts, _multiDrawCounts: counts } = batch, bytes = batch.geometry.index.array.BYTES_PER_ELEMENT; // three.js has no public way to do this: 0.170 keeps them here
      let n = 0, first = 0, end = -1;
      for (const { visible, geometryIndex } of slots) {
        if (!visible) { end = -1; continue; }
        const shape = shapes[geometryIndex], { start, count } = shape;
        if (!shape.boundingSphere) batch.getBoundingSphereAt(geometryIndex, ball);
        if (!count || !eye.intersectsSphere(shape.boundingSphere)) continue;
        if (end >= 0 && start - end <= GAP) counts[n - 1] = start + count - first; else { starts[n] = start * bytes; counts[n++] = count; first = start; }
        end = start + count;
      }
      batch._multiDrawCount = n;
    };
    return batch;
  }

  // Rooms are darker and lit by lamps: a corner that lies inside one of these boxes counts as indoors
  const insides = [...World.insides ?? [], ...World.buildings.flatMap(b => { let y = 0; return b.tiers.map(t => ({ x: b.x, z: b.z, w: t.w - 0.03, l: t.l - 0.03, lo: y - 0.2, hi: (y += b.kind === 'factory' ? World.HALLWAY : t.floors * H) - 0.05 })); }),
    ...World.shelters.filter(h => !h.rooms && !World.buildings.some(b => b.x === h.x && b.z === h.z)).map(h => ({ x: h.x, z: h.z, w: h.w - 0.03, l: h.l - 0.03, lo: -0.2, hi: h.h - 0.05 }))];

  function light(object, { x, y, z }) {
    const inside = insides.some(r => Math.abs(x - r.x) < r.w && Math.abs(z - r.z) < r.l && y > r.lo && y < r.hi);
    if (object.inside === inside) return;
    object.inside = inside;
    object.traverse(m => { if (m.material === solid || m.material === lamplit) { m.material = inside ? lamplit : solid; m.receiveShadow = true; } });
  }

  // Rows [shape, layer, colour, x, y, z, sx, sy, sz, rx, ry, rz] to one geometry. It pauses every 3000 points, so that a big chunk can be spread over several frames
  function* baking(rows, rooms = []) {
    let points = 0, corners = 0;
    for (const row of rows) { points += SHAPE[row[0]].n; corners += SHAPE[row[0]].idx.length; }
    const pos = new Float32Array(points * 3), nor = new Int8Array(points * 4), spot = new Float32Array(points * 2), tint = new Uint8Array(points * 4), info = new Uint8Array(points * 4);
    const idx = points > 65535 ? new Uint32Array(corners) : new Uint16Array(corners), low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9];
    let v = 0, e = 0, pause = 3000;
    for (const row of rows) {
      if (v > pause) { pause = v + 3000; yield; }
      const [name, layer, colour, x, y, z, sx, sy, sz, rx, ry, rz] = row, { n, pos: at, nor: up, idx: order, round } = SHAPE[name], cx = Math.cos(rx), dx = Math.sin(rx), cy = Math.cos(ry), dy = Math.sin(ry), cz = Math.cos(rz), dz = Math.sin(rz), radius = round ? Math.min(0.05, 0.3 * Math.min(sx, sy, sz)) : 0;
      const m0 = cy * cz + dy * dx * dz, m1 = -cy * dz + dy * dx * cz, m2 = dy * cx, m3 = cx * dz, m4 = cx * cz, m5 = -dx, m6 = -dy * cz + cy * dx * dz, m7 = dy * dz + cy * dx * cz, m8 = cy * cx; // YXZ
      const size = LIST[layer].size, red = colour >> 16, green = colour >> 8 & 255, blue = colour & 255, upright = layer === T.wood && sy > Math.max(sx, sz), ex = sx / 2 - radius, ey = sy / 2 - radius, ez = sz / 2 - radius;
      const reach = (sx + sz + sy) / 2, near = rooms.filter(r => Math.abs(x - r.x) < r.w + reach && Math.abs(z - r.z) < r.l + reach && y > r.lo - reach && y < r.hi + reach);
      for (let i = 0; i < order.length; i++) idx[e++] = order[i] + v;
      for (let i = 0; i < n * 3; i += 3, v++) {
        let nx = up[i], ny = up[i + 1], nz = up[i + 2], px, py, pz;
        if (round) { px = at[i] * ex + nx * radius; py = at[i + 1] * ey + ny * radius; pz = at[i + 2] * ez + nz * radius; }
        else {
          px = at[i] * sx; py = at[i + 1] * sy; pz = at[i + 2] * sz; nx /= sx; ny /= sy; nz /= sz;
          const l = Math.sqrt(nx * nx + ny * ny + nz * nz); nx /= l; ny /= l; nz /= l;
        }
        // the photo lies flat on the side that the surface mostly faces, and goes on from one piece to the next
        const ax = Math.abs(nx), ay = Math.abs(ny), az = Math.abs(nz), flat = ay >= ax && ay >= az, p = flat || ax <= az ? px + x : pz + z, q = flat ? pz + z : py + y;
        spot[v * 2] = (upright ? q : p) / size; spot[v * 2 + 1] = (upright ? p : q) / size;
        const wx = m0 * px + m1 * py + m2 * pz + x, wy = m3 * px + m4 * py + m5 * pz + y, wz = m6 * px + m7 * py + m8 * pz + z, o = v * 4;
        pos[v * 3] = wx; pos[v * 3 + 1] = wy; pos[v * 3 + 2] = wz;
        if (wx < low[0]) low[0] = wx; if (wx > high[0]) high[0] = wx; if (wy < low[1]) low[1] = wy; if (wy > high[1]) high[1] = wy; if (wz < low[2]) low[2] = wz; if (wz > high[2]) high[2] = wz;
        nor[o] = 127 * (m0 * nx + m1 * ny + m2 * nz); nor[o + 1] = 127 * (m3 * nx + m4 * ny + m5 * nz); nor[o + 2] = 127 * (m6 * nx + m7 * ny + m8 * nz);
        tint[o] = red; tint[o + 1] = green; tint[o + 2] = blue; tint[o + 3] = 255;
        info[o] = layer;
        for (const r of near) if (Math.abs(wx - r.x) < r.w && Math.abs(wz - r.z) < r.l && wy > r.lo && wy < r.hi) { info[o + 1] = 1; break; }
      }
    }
    const geometry = new THREE.BufferGeometry(), middle = new THREE.Vector3().addVectors(new THREE.Vector3(...low), new THREE.Vector3(...high)).multiplyScalar(0.5);
    geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    geometry.setAttribute('spot', new THREE.BufferAttribute(spot, 2));
    geometry.setAttribute('tint', new THREE.BufferAttribute(tint, 4, true));
    geometry.setAttribute('info', new THREE.BufferAttribute(info, 4));
    geometry.setIndex(new THREE.BufferAttribute(idx, 1));
    geometry.boundingSphere = new THREE.Sphere(middle, rows.length ? middle.distanceTo(new THREE.Vector3(...high)) : 0);
    geometry.boundingBox = new THREE.Box3(new THREE.Vector3(...low), new THREE.Vector3(...high));
    return geometry;
  }
  const finish = work => { let step; do step = work.next(); while (!step.done); return step.value; };
  const bake = (rows, rooms) => finish(baking(rows, rooms));
  // A ready-made surface { position, normal?, index, layer, colour, tint? }: on each triangle the photo lies flat on the side it mostly faces, so corners between two sides are doubled
  function carve({ position, normal, index, layer, colour, tint }) {
    // plain loops without small arrays: a river bed has 20,000 triangles, and it is made during the flight
    const g = new THREE.BufferGeometry(), { size } = LIST[layer], copy = new Int32Array(position.length).fill(-1), from = new Uint32Array(position.length), idx = new Uint32Array(index.length);
    if (!normal) {
      normal = new Float32Array(position.length);
      for (let t = 0; t < index.length; t += 3) {
        const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3, x = position[b], y = position[b + 1], z = position[b + 2];
        const ux = position[c] - x, uy = position[c + 1] - y, uz = position[c + 2] - z, vx = position[a] - x, vy = position[a + 1] - y, vz = position[a + 2] - z, nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
        normal[a] += nx; normal[a + 1] += ny; normal[a + 2] += nz; normal[b] += nx; normal[b + 1] += ny; normal[b + 2] += nz; normal[c] += nx; normal[c + 1] += ny; normal[c + 2] += nz;
      }
      for (let i = 0; i < normal.length; i += 3) { const l = Math.sqrt(normal[i] ** 2 + normal[i + 1] ** 2 + normal[i + 2] ** 2) || 1; normal[i] /= l; normal[i + 1] /= l; normal[i + 2] /= l; }
    }
    let n = 0;
    for (let t = 0; t < index.length; t += 3) {
      const a = index[t] * 3, b = index[t + 1] * 3, c = index[t + 2] * 3;
      const x = Math.abs(normal[a] + normal[b] + normal[c]), y = Math.abs(normal[a + 1] + normal[b + 1] + normal[c + 1]), z = Math.abs(normal[a + 2] + normal[b + 2] + normal[c + 2]), side = y > x && y > z ? 1 : x > z ? 0 : 2;
      for (let k = t; k < t + 3; k++) { const at = index[k] * 3 + side; if (copy[at] < 0) { from[n] = at; copy[at] = n++; } idx[k] = copy[at]; }
    }
    const pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), spot = new Float32Array(n * 2), dye = new Uint8Array(n * 4).fill(255), info = new Uint8Array(n * 4);
    const box = new THREE.Box3().makeEmpty(), { min, max } = box;
    for (let i = 0; i < n; i++) {
      const side = from[i] % 3, v = from[i] - side, x = position[v], y = position[v + 1], z = position[v + 2];
      if (x < min.x) min.x = x; if (x > max.x) max.x = x; if (y < min.y) min.y = y; if (y > max.y) max.y = y; if (z < min.z) min.z = z; if (z > max.z) max.z = z;
      for (let k = 0; k < 3; k++) { pos[i * 3 + k] = position[v + k]; nor[i * 4 + k] = normal[v + k] * 127; dye[i * 4 + k] = tint ? tint[v + k] * 255 : colour >> 16 - k * 8 & 255; }
      spot[i * 2] = position[v + (side ? 0 : 2)] / size; spot[i * 2 + 1] = position[v + (side === 1 ? 2 : 1)] / size;
      info[i * 4] = layer;
    }
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setAttribute('spot', new THREE.BufferAttribute(spot, 2)); g.setAttribute('tint', new THREE.BufferAttribute(dye, 4, true)); g.setAttribute('info', new THREE.BufferAttribute(info, 4));
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    return g;
  }
  // Several geometries of one material as one: every mesh costs a draw call
  function joined(parts) {
    if (parts.length < 2) return parts[0];
    const all = new THREE.BufferGeometry(), idx = new Uint32Array(parts.reduce((n, g) => n + g.index.count, 0));
    for (const [name, { array, itemSize, normalized }] of Object.entries(parts[0].attributes)) {
      const data = new array.constructor(parts.reduce((n, g) => n + g.attributes[name].array.length, 0)); let at = 0;
      for (const g of parts) { data.set(g.attributes[name].array, at); at += g.attributes[name].array.length; }
      all.setAttribute(name, new THREE.BufferAttribute(data, itemSize, normalized));
    }
    let e = 0, first = 0;
    for (const g of parts) { for (const v of g.index.array) idx[e++] = v + first; first += g.attributes.position.count; }
    if (parts.every(g => g.boundingSphere)) { all.boundingSphere = parts[0].boundingSphere.clone(); for (const g of parts) all.boundingSphere.union(g.boundingSphere); }
    return all.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  // The same rows as world.js uses, but y is the centre: for things that move
  const crowd = (rows, count) => { // many of the same: the caller sets their matrices and colours
    const sized = rows.map(r => [...r, 0, 0, 0].slice(0, 12)).sort((a, b) => seenAs(b) - seenAs(a)), mesh = new THREE.InstancedMesh(bake(sized), copied, count);
    mesh.cuts = cutsOf(sized, seenAs, mesh.geometry.index.count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    scene.add(mesh); crowds.push(mesh);
    return mesh;
  };
  const crowds = [];
  function gather() { // the ball around each crowd as it stands now, so that a crowd out of sight is not drawn
    for (const m of crowds) {
      const { array: a, version } = m.instanceMatrix;
      if (m.boundingSphere) {
        let away = camera.position.distanceTo(m.boundingSphere.center) - m.boundingSphere.radius;
        if (m.count < 40) { // a few that stand far apart, like the cabins of the cable car: the nearest of them counts
          const { x, y, z } = camera.position, a = m.instanceMatrix.array; let least = Infinity;
          for (let i = 0; i < m.count * 16; i += 16) if (a[i + 5] || a[i]) least = Math.min(least, Math.hypot(a[i + 12] - x, a[i + 13] - y, a[i + 14] - z));
          if (least < Infinity) away = Math.max(away, least - m.reach);
        }
        m.layers.mask = away < 330 * Math.sqrt(look.quality.detail) * m.reach ? 1 : 0; // farther away one of them is about four dots high, also in the coarser pictures
        m.geometry.drawRange.count = cutAt(m.cuts, away / m.scaled, SPECK);
      }
      if (m.seen === version && m.had === m.count) continue;
      m.seen = version; m.had = m.count;
      const low = [1e9, 1e9, 1e9], high = [-1e9, -1e9, -1e9]; let size = 0;
      for (let i = 0; i < m.count * 16; i += 16) {
        const s = Math.max(a[i] ** 2 + a[i + 1] ** 2 + a[i + 2] ** 2, a[i + 4] ** 2 + a[i + 5] ** 2 + a[i + 6] ** 2, a[i + 8] ** 2 + a[i + 9] ** 2 + a[i + 10] ** 2);
        if (!s) continue;
        size = Math.max(size, s);
        for (let k = 0; k < 3; k++) { const at = a[i + 12 + k]; if (at < low[k]) low[k] = at; if (at > high[k]) high[k] = at; }
      }
      const own = m.geometry.boundingSphere ?? (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere);
      m.boundingSphere ??= new THREE.Sphere(); m.frustumCulled = true;
      m.scaled = Math.sqrt(size) || 1; m.reach = own.radius * Math.sqrt(size);
      if (size) { m.boundingSphere.center.set(...low.map((v, k) => (v + high[k]) / 2)); m.boundingSphere.radius = Math.hypot(...low.map((v, k) => high[k] - v)) / 2 + (own.center.length() + own.radius) * Math.sqrt(size) + 2; } // 2 m for what moves after this
      else m.boundingSphere.makeEmpty();
    }
  }
  const model = (rows, material = solid) => new THREE.Mesh(bake(rows.map(r => [...r, 0, 0, 0].slice(0, 12))), material);
  const still = (geometry, material, casts = true) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.castShadow = casts;
    mesh.receiveShadow = true;
    mesh.matrixAutoUpdate = false;
    return mesh;
  };

  // ---- Trees: a trunk and many small cards with leaves drawn on them ----
  const leaves = document.createElement('canvas'), ink = leaves.getContext('2d'), dice = World.rng(5);
  leaves.width = 1024; leaves.height = 512;
  const leaf = (x, y, long, wide, turn, colour) => { ink.fillStyle = colour; ink.beginPath(); ink.ellipse(x + Math.cos(turn) * long / 2, y + Math.sin(turn) * long / 2, long / 2, wide / 2, turn, 0, 7); ink.fill(); };
  ink.fillStyle = '#6a5138'; ink.fillRect(0, 0, 32, 512); // bark
  for (let i = 0; i < 90; i++) { ink.fillStyle = dice() < 0.5 ? '#4b3826' : '#7d6347'; ink.fillRect(dice() * 30, dice() * 512, 2, 30 + dice() * 60); }
  for (let i = 0; i < 230; i++) { // a leafy twig
    const a = dice() * 6.3, r = Math.sqrt(dice()) * 185, shade = 0.55 + 0.45 * i / 230;
    leaf(288 + Math.cos(a) * r, 256 + Math.sin(a) * r, 40 + dice() * 22, 17 + dice() * 9, a + (dice() - 0.5) * 2, `rgb(${(88 + dice() * 34) * shade | 0},${(122 + dice() * 34) * shade | 0},${(46 + dice() * 18) * shade | 0})`);
  }
  for (const s of [-1, 0, 1]) for (let i = 0; i < 150; i++) { // a fir branch with two side branches
    const t = i / 150, x = 560 + t * (s ? 300 : 440), y = 256 + s * t * 150;
    for (const o of [-1, 1]) leaf(x, y, (62 - t * 34) * (0.8 + dice() * 0.4), 7, Math.atan2(s * 0.5, 1) + o * (0.75 + dice() * 0.35), `rgb(${52 + dice() * 30 | 0},${84 + dice() * 36 | 0},${50 + dice() * 20 | 0})`);
  }
  const leafMap = new THREE.CanvasTexture(leaves);
  leafMap.colorSpace = THREE.SRGBColorSpace;
  leafMap.anisotropy = 4;
  const treeMaterial = new THREE.MeshStandardMaterial({ map: leafMap, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.85, envMapIntensity: 0.9 });
  treeMaterial.onBeforeCompile = shader => { // both sides of a leaf are lit the same way, and light shines through
    shader.uniforms.knob = look.uniforms.knob;
    shader.fragmentShader = shader.fragmentShader.replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);')
      .replace('#include <color_fragment>', `if (vColor.r > 1.5) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.72, .77, .84), smoothstep(.25, .75, fract(vMapUv.x * 7.3 + vMapUv.y * 2.1) * .5 + fract(vMapUv.y * 5.7) * .5) * .72); else diffuseColor.rgb *= vColor;`)
      .replace(look.glsl.PARS, `${look.glsl.PARS}\nuniform vec4 knob;`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nif (vMapUv.x > .04) ${look.glsl.glow}`);
  };
  function tree(kind, detail) {
    const r = World.rng(31), pos = [], nor = [], uv = [], idx = [];
    const quad = (points, normals, u0, u1, v0 = 0, v1 = 1) => {
      const n = pos.length / 3;
      points.forEach((p, i) => { pos.push(...p); nor.push(...normals[i]); uv.push(i === 1 || i === 2 ? u1 : u0, i > 1 ? v1 : v0); });
      idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    };
    const limb = (a, b, ra, rb, sides) => { // from a to b
      const way = new THREE.Vector3(...b).sub(new THREE.Vector3(...a)).normalize(), u = new THREE.Vector3(way.y, -way.x, 0.01).normalize(), w = new THREE.Vector3().crossVectors(way, u);
      const ring = (c, rad, t) => [0, 1, 2].map(k => c[k] + rad * (u.getComponent(k) * Math.cos(t) + w.getComponent(k) * Math.sin(t)));
      for (let i = 0; i < sides; i++) { const t = i / sides * 2 * Math.PI, s = (i + 1) / sides * 2 * Math.PI, n = [t, s].map(q => ring([0, 0, 0], 1, q)); quad([ring(a, ra, t), ring(a, ra, s), ring(b, rb, s), ring(b, rb, t)], [n[0], n[1], n[1], n[0]], 0.004, 0.028); }
    };
    if (kind === 'oak') {
      const tops = [[0, 5.2, 0, 1.9], [1.5, 4.3, 0.5, 1.5], [-1.3, 4.5, 0.8, 1.5], [0.3, 4.2, -1.6, 1.5], [-0.8, 3.7, -0.9, 1.3], [0.6, 3.6, 1.5, 1.3]];
      limb([0, -0.1, 0], [0, 2.6, 0], 0.24, 0.16, 7);
      for (const [x, y, z] of tops.slice(0, detail > 1 ? 6 : 1)) limb([0, 2.3, 0], [x * 0.8, y, z * 0.8], 0.12, 0.03, 5);
      for (const [x, y, z, big] of tops) for (let i = 0; i < 9 * detail; i++) {
        const d = new THREE.Vector3(r() - 0.5, r() - 0.4, r() - 0.5).normalize(), c = [x + d.x * big * 0.75, y + d.y * big * 0.65, z + d.z * big * 0.75], half = (detail > 1 ? 0.62 : 1.05) * (0.8 + r() * 0.4);
        const a = new THREE.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), b = new THREE.Vector3().crossVectors(a, d).normalize(), u = new THREE.Vector3().crossVectors(b, a);
        const n = new THREE.Vector3(c[0], (c[1] - 3.9) * 1.2, c[2]).normalize().toArray();
        quad([[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([p, q]) => [c[0] + half * (b.x * p + u.x * q), c[1] + half * (b.y * p + u.y * q), c[2] + half * (b.z * p + u.z * q)]), [n, n, n, n], 0.07, 0.49);
      }
    } else {
      limb([0, -0.1, 0], [0, 7.6, 0], 0.17, 0.02, 6);
      const levels = detail > 1 ? 13 : 8;
      for (let k = 0; k < levels; k++) {
        const t = k / (levels - 1), y = 1.2 + t * 6.2, long = 2.1 * (1 - t) ** 0.85 + 0.3, count = Math.round((detail > 1 ? 9 : 6) - t * 3);
        for (let i = 0; i < count; i++) {
          const a = (i + r() * 0.5 + k * 0.4) / count * 2 * Math.PI, c = Math.cos(a), s = Math.sin(a), drop = 0.35 + 0.25 * (1 - t), half = long * 0.42, lift = (r() - 0.5) * 0.2;
          const n = [c * 0.7, 0.72, s * 0.7];
          quad([[0, -half, 0], [long, -half, drop * long], [long, half, drop * long], [0, half, 0]].map(([d, w, down]) => [c * d - s * w, y - down + lift + (d ? 0 : 0.1), s * d + c * w]), [n, n, n, n], 0.52, 0.99, 0.12, 0.88);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    return g;
  }
  const TREES = { oak: [tree('oak', 1), tree('oak', 2)], pine: [tree('pine', 1), tree('pine', 2)] };
  const WOOD = Object.entries(TREES).flatMap(([kind, shapes]) => shapes.map((shape, close) => {
    const mesh = new THREE.InstancedMesh(shape, treeMaterial, 4000);
    mesh.setColorAt(0, new THREE.Color()); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false;
    scene.add(mesh);
    return { kind, close, mesh };
  }));
  function plant(list) {
    const place = new THREE.Object3D(), hue = new THREE.Color();
    return Object.fromEntries(['oak', 'pine'].map(kind => {
      const some = list.filter(t => t[3] === kind), at = new Float32Array(some.length * 16), dye = new Float32Array(some.length * 3);
      some.forEach(([x, z, scale, , r], i) => {
        place.position.set(x, World.floor(x, z), z); place.rotation.y = r * 6.28; place.scale.set(scale, scale * (0.88 + r * 0.24), scale); place.updateMatrix();
        place.matrix.toArray(at, i * 16); hue.setRGB(0.82 + r * 0.3, 0.9 + (r * 7 % 1) * 0.16, 0.8); if (kind === 'pine' && N.inside(x, z) && N.snow(x, z) > 0.45) hue.r += 2; // a sign for the shader: snow on it
        hue.toArray(dye, i * 3);
      });
      return [kind, { at, dye, n: some.length }];
    }));
  }
  // ---- The forest from afar: every tree is three pictures of itself, taken here. Near the drone the real trees stand in their place ----
  const BLEND = 105, eyeAt = { value: new THREE.Vector4() }; // where the camera is, and quality.detail
  const pictures = {}; // kind: [shape, material]
  function forestAfar() {
    const stage = new THREE.Scene(), lens = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 40), was = renderer.getClearColor(new THREE.Color()), wasAlpha = renderer.getClearAlpha(), wasClear = renderer.autoClear;
    for (const kind of ['oak', 'pine']) {
      const tall = kind === 'oak' ? 7.4 : 8, wide = kind === 'oak' ? 3.7 : 2.6, photo = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
      const model = new THREE.Mesh(TREES[kind][1], new THREE.MeshBasicMaterial({ map: leafMap, alphaTest: 0.42, side: THREE.DoubleSide }));
      model.material.onBeforeCompile = s => { // leaves inside the tree are darker
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <opaque_fragment>', `outgoingLight *= mix(.45, 1.1, smoothstep(.3, 1., length(vAt.xz) / ${wide.toFixed(1)} + vAt.y / ${(tall * 2).toFixed(1)}));\n#include <opaque_fragment>`);
      };
      stage.add(model);
      renderer.setRenderTarget(photo); renderer.setClearColor(kind === 'oak' ? 0x2c4415 : 0x1c3018, 0); renderer.autoClear = false; renderer.clear();
      for (const top of [0, 1]) {
        Object.assign(lens, top ? { left: -wide, right: wide, top: wide, bottom: -wide } : { left: -wide, right: wide, top: tall, bottom: 0 }); lens.updateProjectionMatrix();
        lens.position.set(0, top ? 20 : 0, top ? 0 : 20); lens.rotation.set(top ? -Math.PI / 2 : 0, 0, 0);
        photo.viewport.set(top * 256, 0, 256, 256); renderer.setRenderTarget(photo); renderer.render(stage, lens);
      }
      renderer.setRenderTarget(null); stage.remove(model);
      const pos = [], nor = [], uv = [], idx = [], add = (points, normals, u) => { const n = pos.length / 3; points.forEach(p => pos.push(...p)); normals.forEach(p => nor.push(...p)); uv.push(u, 0, u + 0.5, 0, u + 0.5, 1, u, 1); idx.push(n, n + 1, n + 2, n, n + 2, n + 3); };
      for (const [c, s] of [[1, 0], [0, 1]]) add([[-wide * c, 0, -wide * s], [wide * c, 0, wide * s], [wide * c, tall, wide * s], [-wide * c, tall, -wide * s]], [[-c * 0.7, 0.5, -s * 0.7], [c * 0.7, 0.5, s * 0.7], [c * 0.4, 0.9, s * 0.4], [-c * 0.4, 0.9, -s * 0.4]], 0);
      const y = tall * (kind === 'oak' ? 0.55 : 0.32); add([[-wide, y, wide], [wide, y, wide], [wide, y, -wide], [-wide, y, -wide]], Array(4).fill([0, 1, 0]), 0.5);
      const shape = new THREE.BufferGeometry();
      shape.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); shape.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); shape.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); shape.setIndex(idx);
      pictures[kind] = [shape, distant('treesAfar', new THREE.MeshLambertMaterial({ map: photo.texture, alphaTest: 0.3, side: THREE.DoubleSide }), s => {
        treeMaterial.onBeforeCompile(s); s.uniforms.eyeAt = eyeAt; s.fragmentShader = s.fragmentShader.replace('fract(vMapUv.x * 7.3 + vMapUv.y * 2.1)', 'fract(vMapUv.x * 31. + vMapUv.y * 9.)').replace('fract(vMapUv.y * 5.7)', 'fract(vMapUv.y * 23.)');
        // The camera sees one card that turns to it, from the side or from above: a third of the work of the three cards that throw the shadow
        s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform vec4 eyeAt; varying float vTop;').replace('#include <beginnormal_vertex>', `
          mat3 stand = mat3(instanceMatrix); float tall = length(stand[1]), wide = length(stand[0]) * ${wide.toFixed(1)};
          vec3 way = eyeAt.xyz - instanceMatrix[3].xyz; way.y -= tall * ${(tall * 0.5).toFixed(2)}; float off = length(way); way /= off; vTop = smoothstep(.2, .85, way.y);
          vec3 side = normalize(vec3(way.z, 0., -way.x) + vec3(1e-4, 0., 0.)), above = cross(way, side); vec2 spot = vec2(uv.x * 4. - 1., uv.y - .5);
          spot.x *= mix(${kind === 'pine' ? '1. - .75 * uv.y' : '1.'}, 1., vTop); // a pine is narrow at the top: no empty corners to fill
          float keep = mix(1., .2 + .5 * eyeAt.w, smoothstep(130., 300. + 700. * eyeAt.w, off)), grown = clamp((keep * 1.13 - fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898, 78.233))) * 437.5)) * 8., 0., 1.); // from afar fewer trees make the same forest; they shrink away one by one
          wide *= 1.35 - .35 * keep;
          vec3 leafward = normalize(mix(vec3(way.x, 1.1, way.z), vec3(0., 1., 0.), vTop) + side * spot.x * .5), place = side * spot.x * wide + above * spot.y * mix(tall * ${tall.toFixed(1)}, wide * 2., vTop);
          place.y += tall * mix(${(tall * 0.5).toFixed(2)}, ${(tall * 0.6).toFixed(2)}, vTop);
          place *= grown; vMapUv.x = (spot.x + 1.) * .25; vec3 objectNormal = leafward * stand;`).replace('#include <begin_vertex>', `vec3 transformed = off < ${BLEND.toFixed(1)} ? vec3(0.) : place * stand / vec3(dot(stand[0], stand[0]), dot(stand[1], stand[1]), dot(stand[2], stand[2]));`);
        s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vTop;').replace('#include <map_fragment>', 'diffuseColor *= mix(texture2D(map, vMapUv), texture2D(map, vMapUv + vec2(.5, 0.)), vTop);');
      })];
    }
    renderer.setClearColor(was, wasAlpha); renderer.autoClear = wasClear;
  }
  function plantAfar(list) {
    const plots = new Map();
    for (const t of list) { const key = `${t[3]},${Math.floor(t[0] / 480)},${Math.floor(t[1] / 480)}`; if (!plots.has(key)) plots.set(key, []); plots.get(key).push(t); }
    for (const some of plots.values()) {
      const kind = some[0][3], { at, dye, n } = plant(some)[kind], [{ attributes, index }, material] = pictures[kind];
      const mesh = new THREE.InstancedMesh(Object.assign(new THREE.BufferGeometry(), { attributes, index }), material, n); // the same numbers on the card, but a geometry of its own: with a shared one everything is bound again for every plot
      mesh.instanceMatrix.array.set(at); mesh.instanceColor = new THREE.InstancedBufferAttribute(dye, 3);
      mesh.onBeforeRender = (r, room, eye) => { mesh.geometry.drawRange.count = eye === camera ? 6 : Infinity; };
      mesh.matrixAutoUpdate = false; scene.add(mesh);
    }
  }
  forestAfar();
  plantAfar(N.plant());
  const eye = new THREE.Frustum(), sight = new THREE.Matrix4(), bulk = new THREE.Sphere();
  const woods = new Set(); // the loaded pieces that have trees
  function grow(p) { // what the camera sees, and what is close enough for its shadow to be seen
    camera.updateMatrixWorld();
    eye.setFromProjectionMatrix(sight.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    for (const w of WOOD) w.n = 0;
    eyeAt.value.set(...p, look.quality.detail);
    for (const c of woods) {
      const d = near(c, p);
      if (d > BLEND || d > 90 && !eye.intersectsSphere(bulk.set(bulk.center.set(c.x, c.y + 4, c.z), c.r + 6))) continue;
      for (const w of WOOD) { // tree by tree, the others are in the picture from afar
        const { at, dye, n } = c.forest[w.kind];
        for (let i = 0; i < n && w.n < 4000; i++) {
          const far = Math.hypot(at[i * 16 + 12] - p[0], at[i * 16 + 13] - p[1], at[i * 16 + 14] - p[2]);
          if (far >= BLEND || (far < 40) !== !!w.close) continue;
          for (let q = 0; q < 16; q++) w.mesh.instanceMatrix.array[w.n * 16 + q] = at[i * 16 + q];
          for (let q = 0; q < 3; q++) w.mesh.instanceColor.array[w.n * 3 + q] = dye[i * 3 + q];
          w.n++;
        }
      }
    }
    for (const { mesh, n } of WOOD) {
      mesh.count = n;
      for (const [attribute, size] of [[mesh.instanceMatrix, 16], [mesh.instanceColor, 3]]) { attribute.clearUpdateRanges(); attribute.addUpdateRange(0, n * size); attribute.needsUpdate = n > 0; }
    }
  }

  // ---- Grass: tufts in a square that follows the drone. A map says where grass (green) or wheat (red) may grow, and where there is a road (blue) ----
  growth.width = growth.height = MAP;
  const px = n => (n + SPAN / 2) * MAP / SPAN, pz = n => px(n + NORTHWARD);
  field.fillStyle = '#0f0'; field.fillRect(0, 0, MAP, MAP);
  field.fillStyle = '#f00'; field.fillRect(px(World.FIELD.x - World.FIELD.w), pz(World.FIELD.z - World.FIELD.l), World.FIELD.w * 4, World.FIELD.l * 4);
  field.fillStyle = '#000';
  field.beginPath(); field.ellipse(px(World.LAKE.x), pz(World.LAKE.z), (World.LAKE.rx + 2.5) * 2, (World.LAKE.rz + 2.5) * 2, 0, 0, 7); field.fill();
  field.beginPath(); field.arc(px(0), pz(0), 5, 0, 7); field.fill();
  field.fillRect(0, pz(COAST - 24), MAP, MAP);
  for (let k = 0; k < N.NZ; k++) for (let j = 0, from = -1; j <= N.NX; j++) { // no tufts on the hills
    const hill = j < N.NX && N.high[k * N.NX + j] > 0.02;
    if (hill && from < 0) from = j; else if (!hill && from >= 0) { field.fillRect(px(N.X0 + (from - 1) * N.CELL), pz(N.Z0 + (k - 1) * N.CELL), (j - from + 1) * N.CELL * 2, N.CELL * 4); from = -1; }
  }
  for (const { way, w } of N.paths) trace(field, way, -SPAN / 2, -SPAN / 2 - NORTHWARD, 2, w + 0.6, '#000');
  field.fillRect(px(HARBOUR.x0), pz(HARBOUR.z0), (HARBOUR.x1 - HARBOUR.x0) * 2, MAP);
  field.fillStyle = '#00f';
  for (const { axis, at, from, to } of World.ROADS) { const long = (to - from + 2 * World.EDGE) * 2, wide = World.EDGE * 4; if (axis === 'x') field.fillRect(px(from - World.EDGE), pz(at - World.EDGE), long, wide); else field.fillRect(px(at - World.EDGE), pz(from - World.EDGE), wide, long); }
  growthMap.generateMipmaps = false; growthMap.minFilter = THREE.LinearFilter; growthMap.flipY = false;
  const paved = []; // what has changed on the map since it went to the graphics card: [x0, y0, x1, y1]
  function pave(rows) { // nothing grows under what lies on the ground
    const box = [MAP, MAP, 0, 0];
    for (const [, layer, , x, y, z, sx, sy, sz, rx, ry] of rows) {
      if (y - sy / 2 > 0.3 || layer === T.grass || rx || sx * sz < 0.3) continue;
      field.save(); field.translate(px(x), pz(z)); field.rotate(-ry); field.fillRect(-sx - 0.5, -sz - 0.5, sx * 2 + 1, sz * 2 + 1); field.restore();
      const far = Math.hypot(sx, sz) + 2;
      for (const k of [0, 1]) { const at = Math.floor(k ? pz(z) : px(x)); box[k] = Math.max(0, Math.min(box[k], Math.floor(at - far))); box[k + 2] = Math.min(MAP, Math.max(box[k + 2], Math.ceil(at + far))); }
    }
    if (box[2] > box[0] && box[3] > box[1]) paved.push(box);
  }
  function regrow() { // only the changed parts: the whole map takes 12 to 50 ms
    const texture = renderer.properties.get(growthMap).__webglTexture;
    if (!texture || !paved.length) return;
    renderer.state.bindTexture(gl.TEXTURE_2D, texture);
    for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 4]]) gl.pixelStorei(k, v);
    for (let area = 0; paved.length && area < 2e5;) {
      const [x0, y0, x1, y1] = paved.shift(), w = x1 - x0, h = y1 - y0;
      gl.texSubImage2D(gl.TEXTURE_2D, 0, x0, y0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(field.getImageData(x0, y0, w, h).data.buffer));
      area += w * h;
    }
  }
  const TUFTS = 8200, TILE = 34, AHEAD = 10, blades = new THREE.InstancedBufferGeometry(), bladePos = [], bladeUv = [];
  for (let i = 0; i < 5; i++) {
    const a = i * 2.4, lean = 0.05 + i * 0.022, x = Math.cos(a) * 0.05, z = Math.sin(a) * 0.05, w = 0.011;
    bladePos.push(x - Math.sin(a) * w, 0, z + Math.cos(a) * w, x + Math.sin(a) * w, 0, z - Math.cos(a) * w, x + Math.cos(a) * lean, 0.2 + (i % 3) * 0.05, z + Math.sin(a) * lean);
    bladeUv.push(0, 0, 0, 0, 1, 1);
  }
  blades.setAttribute('position', new THREE.Float32BufferAttribute(bladePos, 3));
  blades.setAttribute('normal', new THREE.Float32BufferAttribute(bladePos.map((_, i) => i % 3 === 1 ? 1 : 0), 3));
  blades.setAttribute('high', new THREE.Float32BufferAttribute(bladeUv.filter((_, i) => i % 2), 1));
  blades.setAttribute('seed', new THREE.InstancedBufferAttribute(Float32Array.from({ length: TUFTS * 4 }, (_, i) => i % 4 < 2 ? dice() * TILE : dice()), 4));
  blades.instanceCount = TUFTS;
  const middle = new THREE.Vector2(), grassMaterial = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide });
  grassMaterial.onBeforeCompile = shader => {
    Object.assign(shader.uniforms, { middle: { value: middle }, growth: { value: growthMap }, time: shared.time, knob: look.uniforms.knob });
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 seed; attribute float high; uniform vec2 middle; uniform sampler2D growth; uniform float time; varying vec3 vBlade;')
      .replace('#include <begin_vertex>', `
        vec2 root = seed.xy + floor((middle - seed.xy) / ${TILE}. + .5) * ${TILE}.;
        vec4 grows = texture2D(growth, (root + vec2(0., ${NORTHWARD}.)) / ${SPAN}. + .5);
        float wheat = step(.5, grows.r), size = step(.7, max(grows.r, grows.g)) * (1. - smoothstep(${TILE * 0.32}, ${TILE * 0.49}, distance(root, middle))) * (.55 + .75 * seed.z);
        float turn = seed.w * 6.28, c = cos(turn), s = sin(turn);
        vec3 transformed = vec3(c * position.x - s * position.z, position.y * (1. + wheat * 2.6), s * position.x + c * position.z) * size;
        transformed.xz += high * high * size * (.05 + wheat * .14) * vec2(sin(time * 1.7 + root.x * .35 + root.y * .2), cos(time * 1.3 + root.y * .4));
        transformed.xz += root;
        vBlade = mix(mix(vec3(.075, .12, .028), vec3(.17, .29, .07) * (.75 + .5 * seed.w), high), mix(vec3(.30, .20, .07), vec3(.80, .56, .20), high), wheat);
        if (seed.w > .975 && wheat < .5) vBlade = mix(vBlade, seed.z > .5 ? vec3(.9, .85, .8) : vec3(.95, .7, .08), high * high);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vBlade;').replace('#include <map_fragment>', 'diffuseColor.rgb = vBlade;')
      .replace(look.glsl.PARS, `${look.glsl.PARS}\nuniform vec4 knob;`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${look.glsl.glow}`)
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vBlade * vec3(.5, .56, .62);') // the light of the sky: Lambert materials get none from the environment, so shade was black
      .replace('float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;', 'float faceDirection = 1.;').replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
  };
  const grass = new THREE.Mesh(blades, grassMaterial);
  grass.frustumCulled = false;
  grass.receiveShadow = true;
  scene.add(grass);

  // ---- Ground, lake and hills ----
  const land = new Map(), PLOT = 240, plots = [], coarse = new Map(); // plots: the ground in squares; coarse: a hilly one with a quarter and with a sixteenth of the triangles, for far away
  const lay = geometry => { const mesh = still(geometry, ground, false); mesh.renderOrder = 1; geometry.computeBoundingBox(); plots.push(mesh); scene.add(mesh); }; // last of the solid things: it costs most per pixel, so what stands on it hides it first
  for (let x = -16; x < 16; x++) for (let z = -6; z < COAST / 60; z++) if (z >= 6 || x >= -8 && x < 8) {
    const key = `${Math.floor(x / 4)},${Math.floor((z * 60 - N.Z0) / PLOT)}`;
    if (!land.has(key)) land.set(key, []);
    land.get(key).push(['flat', T.grass, 0x66763f, x * 60 + 30, 0, z * 60 + 30, 60, 1, 60, 0, 0, 0]);
  }
  for (const rows of land.values()) lay(bake(rows));
  for (const side of [-1, 1]) lay(bake([['flat', T.grass, 0x66763f, side * 2960, 0, COAST - 2000, 4000, 1, 4000, 0, 0, 0]])); // the coast goes on into the haze
  scene.add(still(bake([-1, 1].map(side => ['box', T.stone, 0xa39a8a, side < 0 ? -695 : 570, -1.4, COAST + 0.3, side < 0 ? 530 : 780, 3.8, 0.8, 0, 0, 0])), ground, false)); // a sea wall where there is no beach
  const { LAKE, FIELD } = World;
  const flat = [['box', T.grass, 0xb08a48, FIELD.x, 0.004, FIELD.z, FIELD.w * 2, 0.008, FIELD.l * 2, 0, 0, 0],
    ['cyl', T.pavement, 0xffffff, 0, 0.006, 0, 5, 0.012, 5, 0, 0, 0], ['cyl', T.paint, 0xff8a00, 0, 0.012, 0, 1.6, 0.012, 1.6, 0, 0, 0], ['cyl', T.pavement, 0xffffff, 0, 0.018, 0, 1.25, 0.012, 1.25, 0, 0, 0],
    ['box', T.paint, 0xffffff, -0.25, 0.022, 0, 0.12, 0.012, 0.8, 0, 0, 0], ['box', T.paint, 0xffffff, 0.25, 0.022, 0, 0.12, 0.012, 0.8, 0, 0, 0], ['box', T.paint, 0xffffff, 0, 0.022, 0, 0.4, 0.012, 0.12, 0, 0, 0]];
  scene.add(still(bake(flat), marking, false));
  const shore = still(bake([['cyl', T.sand, 0xffffff, 0, 0, 0, 1, 1, 1, 0, 0, 0]]), marking, false);
  { // the unit cylinder has too few sides for a lake
    const ring = new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), n = ring.attributes.position.count, fill = (size, value) => Array.from({ length: n * size }, (_, i) => value[i % size]);
    const g = shore.geometry = new THREE.BufferGeometry(), at = ring.attributes.position;
    const wobble = i => 1 + 0.02 * Math.sin(i * 1.3) + 0.015 * Math.sin(i * 0.37);
    g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [LAKE.x + at.getX(i) * (LAKE.rx + 2.4) * wobble(i), 0.012, LAKE.z + at.getZ(i) * (LAKE.rz + 2.4) * wobble(i)]).flat(), 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(fill(3, [0, 1, 0]), 3));
    g.setAttribute('spot', new THREE.Float32BufferAttribute(Array.from({ length: n }, (_, i) => [at.getX(i) * LAKE.rx / 2, at.getZ(i) * LAKE.rz / 2]).flat(), 2));
    g.setAttribute('tint', new THREE.Float32BufferAttribute(fill(4, [1, 1, 1, 1]), 4)); g.setAttribute('info', new THREE.Float32BufferAttribute(fill(4, [T.sand, 0, 0, 0]), 4));
    g.setIndex(ring.index);
  }
  scene.add(shore);
  const waterMaterial = new THREE.MeshStandardMaterial({ color: '#1c4a55', roughness: 0.06, metalness: 0.1, envMapIntensity: 1.3, transparent: true, opacity: 0.93, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  waterMaterial.onBeforeCompile = shader => {
    shader.uniforms.time = shared.time;
    shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vFlat;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvFlat = (modelMatrix * vec4(position, 1.)).xz;');
    shader.fragmentShader = shader.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vFlat; uniform float time; ${NOISE}
      float swell(vec2 p) { return noise(p * .9 + time * .35) * .5 + noise(p.yx * 2.3 - time * .5) * .26 + noise(p * 5.1 + time * .8) * .12; }`)
      .replace('#include <normal_fragment_maps>', `
        float h = swell(vFlat), fade = 1. / (1. + length(vViewPosition) * .035);
        vec3 wave = normalize(vec3((h - swell(vFlat + vec2(.12, 0))) * 1.5 * fade, 1., (h - swell(vFlat + vec2(0, .12))) * 1.5 * fade));
        normal = normalize((viewMatrix * vec4(wave, 0.)).xyz);`);
  };
  look.mirrors(waterMaterial);
  look.wardrobe([solid, lamplit, marking, ground, glass]); look.photos(Object.fromEntries(Object.entries(SURFACES).map(([name, s]) => [name, s.photo]))); look.surround({ sky: dimSky, growthMap, colours: Object.fromEntries(Object.entries(SURFACES).map(([name, s]) => [name, s.flat])), SPAN, NORTHWARD, SEA });
  const water = new THREE.Mesh(new THREE.CircleGeometry(1, 96).rotateX(-Math.PI / 2), waterMaterial);
  water.scale.set(LAKE.rx, 1, LAKE.rz);
  water.position.set(LAKE.x, 0.03, LAKE.z);
  water.receiveShadow = true;
  scene.add(water);
  { // the sea has holes where a ship lies, or the water would stand in its rooms
    const dry = World.dry ?? [], wide = new THREE.PlaneGeometry(8000, 4000).rotateX(-Math.PI / 2).translate(0, 0, COAST + 1999), seaMaterial = waterMaterial.clone();
    seaMaterial.onBeforeCompile = shader => {
      waterMaterial.onBeforeCompile(shader);
      shader.uniforms.dry = { value: dry.map(r => new THREE.Vector4(r.x, r.z, r.w, r.l)) };
      shader.fragmentShader = shader.fragmentShader.replace('uniform float time;', `uniform float time; ${dry.length ? `uniform vec4 dry[${dry.length}];` : ''}`)
        .replace('#include <color_fragment>', `${dry.length ? `for (int i = 0; i < ${dry.length}; i++) if (all(lessThan(abs(vFlat - dry[i].xy), dry[i].zw))) discard;` : ''}
          float shallow = 1. - smoothstep(${COAST + 5}., ${COAST + 26}., vFlat.y), open = max(step(vFlat.x, ${HARBOUR.x0}.), step(${HARBOUR.x1}., vFlat.x));
          float lap = vFlat.y - ${COAST + 6}. - 1.6 * noise(vFlat * .13 + time * .12) - 1.3 * sin(time * .55 + vFlat.x * .03), foam = open * noise(vFlat * 2.6 + time * .3) * (smoothstep(2.6, .2, abs(lap)) + .7 * smoothstep(1.1, .1, abs(lap - 6.5)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09, .30, .30), open * shallow * .8) + smoothstep(.28, .7, foam) * .75;
          diffuseColor.a = mix(diffuseColor.a, .55, open * smoothstep(${COAST + 16}., ${COAST + 6}., vFlat.y));
          #include <color_fragment>`);
    };
    seaMaterial.customProgramCacheKey = () => 'sea'; seaMaterial.polygonOffset = false; // with the lake's offset, far water is drawn over the hulls that stand in it
    const sea = new THREE.Mesh(wide, seaMaterial);
    sea.position.y = SEA; sea.receiveShadow = true;
    scene.add(sea);
    const beyond = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: 0x5d6f4a })); // from a summit one sees past the last hills: haze, not a hole
    beyond.position.y = -14; scene.add(beyond);
  }
  for (let x0 = N.X0; x0 < N.X1; x0 += PLOT) for (let z0 = N.Z0; z0 < N.Z1; z0 += PLOT) { // hills and mountains, always there
    if (z0 >= N.FLAT.z && Math.abs(x0 + 120) < N.FLAT.x) continue;
    const fine = hilly(x0, z0, N.CELL); coarse.set(fine, [2, 4].map(k => hilly(x0, z0, N.CELL * k))); lay(fine);
  }
  function hilly(x0, z0, cell) {
    const m = PLOT / cell + 1, n = m * m, pos = new Float32Array(n * 3), nor = new Int8Array(n * 4), spot = new Float32Array(n * 2), dye = new Uint8Array(n * 4), info = new Uint8Array(n * 4), idx = [], g = new THREE.BufferGeometry();
    for (let k = 0, i = 0; k < m; k++) for (let j = 0; j < m; j++, i++) {
      const x = x0 + j * cell, z = z0 + k * cell, y = N.height(x, z), a = N.height(x + 4, z) - N.height(x - 4, z), b = N.height(x, z + 4) - N.height(x, z - 4), l = Math.hypot(a, 8, b) / 127;
      pos.set([x, y, z], i * 3); nor.set([-a / l, 8 / l, -b / l, 0], i * 4); spot.set([x / 2, z / 2], i * 2); dye.set([0x66, 0x76, 0x3f, 255], i * 4); info.set([T.grass, 0, N.woods(x, z) * 255, N.snow(x, z, y) * 255], i * 4);
      if (j && k) idx.push(i - m - 1, i, i - m, i - m - 1, i - 1, i);
    }
    for (const [name, array, size, unit] of [['position', pos, 3], ['normal', nor, 4, true], ['spot', spot, 2], ['tint', dye, 4, true], ['info', info, 4]]) g.setAttribute(name, new THREE.BufferAttribute(array, size, unit));
    g.setIndex(idx); return g;
  }

  // ---- The ground from afar: a picture of it from above, one pixel is a metre, taken square by square and once more when the photos are there ----
  const above = new THREE.WebGLRenderTarget(N.X1 - N.X0, 2400, { colorSpace: THREE.SRGBColorSpace, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8, wrapS: THREE.MirroredRepeatWrapping, wrapT: THREE.MirroredRepeatWrapping });
  const table = new THREE.Scene(), lens = new THREE.OrthographicCamera(-PLOT / 2, PLOT / 2, PLOT / 2, -PLOT / 2, 1, 1000), fromAbove = ground.clone(), painted = new THREE.MeshBasicMaterial({ fog: false });
  fromAbove.fog = false; fromAbove.customProgramCacheKey = () => 'above';
  const FADE = 'smoothstep(100., 130., length(vViewPosition)) - .99 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) - .001', dressed = ground.onBeforeCompile;
  fromAbove.onBeforeCompile = shader => { dressed(shader); shader.fragmentShader = shader.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor = vec4(diffuseColor.rgb, 1.);'); };
  painted.onBeforeCompile = dyed;
  table.background = new THREE.Color(...LIST[T.sand].flat);
  for (const { geometry } of plots) table.add(still(geometry, fromAbove, false));
  lens.rotation.x = -Math.PI / 2;
  const groundAfar = distant('groundAfar', new THREE.MeshLambertMaterial({ map: above.texture, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 8 }), shader => {
    shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `vMapUv = vec2((position.x - ${N.X0}.) / ${above.width}., 1. - (position.z - ${N.Z0}.) / ${above.height}.);`);
    shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', `if (${FADE} <= 0.) discard;`).replace('#include <common>', `#include <common>\n${NOISE}`)
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec2 at = vMapUv * vec2(${above.width}., ${above.height}.); // beside the picture: woods and meadows, or the race track would lie there once more, mirrored
        diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.13, .18, .05), vec3(.035, .065, .018), smoothstep(.4, .55, noise(at / 170.) * .7 + noise(at / 37.) * .3)) * (.8 + .4 * noise(at / 9.)), smoothstep(-20., 60., abs(at.x - ${above.width / 2}.) - ${above.width / 2}. + 40. * noise(at / 60.)));`);
  });
  // the photos end where the picture begins, pixel by pixel: no edge to see, and no work for what is far
  ground.onBeforeCompile = shader => { dressed(shader); shader.fragmentShader = shader.fragmentShader.replace('#include <clipping_planes_fragment>', `if (${FADE} > 0.) discard;`); };
  const bare = g => new THREE.BufferGeometry().setAttribute('position', g.attributes.position).setAttribute('normal', g.attributes.normal).setIndex(g.index), versions = plots.map(({ geometry: g }) => [g, ...coarse.get(g) ?? []]), sum = pick => versions.flat().reduce((n, g) => n + pick(g).count, 0);
  const wide = together(new THREE.BatchedMesh(versions.flat().length, sum(g => g.attributes.position), sum(g => g.index), groundAfar)); // all with one call, each square as fine as its distance asks for
  Object.assign(wide, { renderOrder: 2, matrixAutoUpdate: false }); scene.add(wide);
  const squares = versions.map(list => ({ box: list[0].boundingBox, slots: list.map(g => wide.addInstance(wide.addGeometry(bare(g)))), shown: -1 }));
  coarse.clear();
  let square = 0, seen = -1; // the square that is taken next, and how many photos the picture has
  function survey() {
    const photos = shared.ready.value.filter(v => v === 1).length, across = above.width / PLOT, all = across * above.height / PLOT;
    if (square >= all) { if (photos === seen || uploads.length || shared.ready.value.some(v => v > 0 && v < 1)) return; square = 0; }
    if (!square) seen = photos;
    const i = square % across, k = Math.floor(square / across);
    above.scissorTest = true;
    for (const part of [above.viewport, above.scissor]) part.set(i * PLOT, above.height - (k + 1) * PLOT, PLOT, PLOT);
    lens.position.set(N.X0 + (i + 0.5) * PLOT, 900, N.Z0 + (k + 0.5) * PLOT);
    above.texture.generateMipmaps = ++square === all;
    renderer.setRenderTarget(above); renderer.render(table, lens); renderer.setRenderTarget(null);
  }

  // ---- Soft shadow under things that move ----
  const spotCanvas = document.createElement('canvas'), spotInk = spotCanvas.getContext('2d');
  spotCanvas.width = spotCanvas.height = 64;
  const fadeOut = spotInk.createRadialGradient(32, 32, 0, 32, 32, 32);
  fadeOut.addColorStop(0, '#000b'); fadeOut.addColorStop(0.55, '#0007'); fadeOut.addColorStop(1, '#0000');
  spotInk.fillStyle = fadeOut; spotInk.fillRect(0, 0, 64, 64);
  const blobMaterial = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(spotCanvas), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -10 });
  const blobShape = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
  const blobs = new THREE.InstancedMesh(blobShape, blobMaterial, 512); let under = []; // all with one call
  blobs.instanceMatrix.setUsage(THREE.DynamicDrawUsage); blobs.frustumCulled = blobs.matrixAutoUpdate = false; blobs.renderOrder = -2; blobs.count = 0; scene.add(blobs);
  const blob = (sx, sz, y = 0.03) => { const m = new THREE.Object3D(); m.scale.set(sx, 1, sz); m.position.y = y; under.push(m); return m; };
  function shade() {
    let n = 0, lost = false;
    for (const m of under) {
      let o = m, seen = true;
      while (o.parent) { seen &&= o.visible; o = o.parent; }
      if (o !== scene) { lost ||= m.placed; continue; }
      m.placed = true;
      if (seen && n < 512) blobs.setMatrixAt(n++, m.matrixWorld);
    }
    if (lost) under = under.filter(m => { let o = m; while (o.parent) o = o.parent; return o === scene || !m.placed; }); // what was hit is gone for good
    blobs.count = n; blobs.instanceMatrix.clearUpdateRanges(); blobs.instanceMatrix.addUpdateRange(0, n * 16); blobs.instanceMatrix.needsUpdate = n > 0;
  }

  // ---- Loading: only what is near, first what is in front of the camera, a few milliseconds per frame ----
  const near = (c, p) => Math.hypot(c.x - p[0], c.y - p[1], c.z - p[2]) - c.r;
  // The bricks of a piece lie at the end of its geometry from large to small. From afar the ones smaller than about a pixel are left out: cuts holds how much is left at each step of size
  const SPECK = 0.0045, STEP = 1.4, STEPS = Array.from({ length: 15 }, (_, k) => 0.05 * STEP ** k), sizeOf = row => Math.max(row[6], row[7], row[8]),
    seenAs = row => { const [, b, a] = row.slice(6, 9).map(Math.abs).sort((x, y) => x - y); return Math.sqrt(a * b) * (row[0] === 'legs' || row[0] === 'frame' ? 0.25 : 1); }; // a pole or a window frame is thin, however long it is. SPECK: m of size per m of distance; furniture seen through a window may be left out much sooner
  // rows: from large to small. How much of them is left when everything smaller than each step is left out
  const cutsOf = (rows, measure, at) => { let i = rows.length; return STEPS.map(size => { while (i && measure(rows[i - 1]) < size) at -= SHAPE[rows[--i][0]].idx.length; return at; }); };
  const cutAt = (cuts, away, speck) => cuts[Math.min(STEPS.length - 1, Math.floor(Math.log(away * speck / look.quality.detail / STEPS[0]) / Math.log(STEP)))] ?? Infinity;
  function sorted(mesh, rows, measure, speck) {
    const g = mesh.geometry;
    g.cuts = cutsOf(rows, measure, g.index.count);
    if (!g.boundingBox) g.computeBoundingBox();
    mesh.onBeforeRender = () => { g.drawRange.count = cutAt(g.cuts, g.boundingBox.distanceToPoint(camera.position), speck); };
  }
  const fronts = new Set(); // the depth of what is close is drawn before everything else, so that nothing is spent on what walls hide: a third less work inside a house
  function* showing(c) { // in steps, so that a big piece can be spread over several frames; it appears when it is whole
    const { bricks, glass: panes, marks, trees, meshes = [] } = World.load(c), group = new THREE.Group();
    const rooms = insides.filter(r => Math.abs(r.x - c.x) < r.w + c.r && Math.abs(r.z - c.z) < r.l + c.r);
    yield;
    if (panes.length) group.add(still(yield* baking(panes), glass, false));
    const measure = c.indoor ? sizeOf : seenAs, rows = bricks.map(row => sizeOf(row) < (c.indoor ? 0.5 : 0.75) && (row[0] === 'ball' || row[0] === 'cyl') ? [row[0] === 'ball' ? 'bead' : 'peg', ...row.slice(1)] : row).sort((a, b) => measure(b) - measure(a)), parts = [rows.length ? [yield* baking(rows, rooms)] : [], marks.length ? [yield* baking(marks)] : []];
    for (const m of meshes) { yield; if (m.flat) parts[1].push(carve(m)); else parts[0].unshift(carve(m)); }
    for (const [i, some] of parts.entries()) if (some.length) { yield; const mesh = still(joined(some), i ? marking : solid, !i); if (i) mesh.renderOrder = -3; /* under the soft shadows */ if (!i) { sorted(mesh, rows, measure, c.indoor ? 0.03 : SPECK); c.front = still(mesh.geometry, depthOnly, false); c.front.renderOrder = -10; c.front.visible = false; fronts.add(c.front); group.add(c.front); } group.add(mesh); }
    if (!c.indoor && !c.paved) { yield; pave(bricks); c.paved = true; }
    if (trees.length) { c.forest = plant(trees); woods.add(c); }
    group.matrixAutoUpdate = false; group.stays = true;
    c.shown = group; if (group.children.length) scene.add(group);
    if (Math.hypot(c.x - litAt[0], c.z - litAt[1]) < REACH + c.r) stale ||= performance.now();
  }
  function hide(c) {
    fronts.delete(c.front);
    scene.remove(c.shown);
    c.shown.traverse(m => m.geometry?.dispose());
    c.shown = c.forest = c.front = null; woods.delete(c); live[c.i] = 0;
  }
  // Pieces that would leave nothing when they are hidden get a simple version here: what is large enough as boxes, what lies flat in the picture of the ground, the trees in the pictures of the forest
  let orchard = []; // until everything is loaded
  function plainly(c) {
    const { bricks, glass: panes, marks, trees, meshes } = World.load(c), least = (c.near / 400) ** 2, rows = [], flat = [];
    for (const t of trees) orchard.push(t);
    for (const row of [...bricks, ...marks, ...panes]) {
      let [shape, layer, colour, x, y, z, sx, sy, sz, rx, ry, rz] = row;
      const car = shape === 'body' || shape === 'cabin' || shape === 'van', [wide, long] = [sx, shape === 'flat' ? 0 : sy, sz].map(Math.abs).sort((a, b) => b - a);
      if (shape === 'legs' || shape === 'frame' || !car && wide * long < least) continue;
      if (!car && (shape === 'flat' || Math.abs(sy) < 0.12) && Math.abs(y - World.floor(x, z)) < 0.4) { flat.push(shape === 'cyl' ? row : ['flat', layer, colour, x, y, z, sx, 1, sz, rx, ry, rz]); continue; }
      if (panes.includes(row)) { if ((colour >> 8 & 255) > 128) continue; layer = T.paint; } // clear glass is not seen from afar, dark glass is
      rows.push([{ soft: 'box', cyl: 'post', cone: 'spike', ball: 'lump' }[shape] ?? shape, layer, colour, x, y, z, sx, sy, sz, rx, ry, rz]);
    }
    for (const g of [...flat.length ? [bake(flat)] : [], ...meshes.filter(m => m.flat).map(carve)]) table.add(still(g, painted, false));
    return { bricks: rows, trees: [], boxes: [], meshes: c.near > 250 ? meshes.filter(m => !m.flat) : [] };
  }
  const covered = new Set(World.chunks.flatMap(c => c.of ?? [])), later = World.chunks.filter(c => covered.has(c) && !c.indoor && c.near >= 170); // later: takes long to make, so not during the flight
  const chunks = [...World.chunks, ...World.chunks.filter(c => c.near < Infinity && !c.indoor && !c.far && !c.wild && !covered.has(c)).map(c => ({ x: c.x, y: c.y, z: c.z, r: c.r, near: Infinity, far: true, of: [c], make: () => plainly(c) }))];
  // Simple versions of everything, for when the real ones are not loaded: one mesh, drawn with one call
  const skyline = together(new THREE.BatchedMesh(chunks.length, 1 << 19, 1 << 20, plain));
  scene.add(skyline);
  let corners = 1 << 19, sides = 1 << 20, usedCorners = 0, usedSides = 0;
  function* outlining(c) {
    const { bricks, meshes = [] } = World.load(c), parts = [];
    yield;
    for (const m of meshes) { parts.push(carve(m)); yield; }
    const rows = [...bricks].sort((a, b) => seenAs(b) - seenAs(a));
    if (rows.length) parts.push(yield* baking(rows));
    c.slots = parts.map((g, k) => {
      const v = g.attributes.position.count, i = g.index.count;
      if (usedCorners + v > corners || usedSides + i > sides) skyline.setGeometrySize(corners = Math.max(corners * 2, usedCorners + v), sides = Math.max(sides * 2, usedSides + i));
      usedCorners += v; usedSides += i;
      const id = skyline.addGeometry(g), slot = skyline.addInstance(id);
      if (k === meshes.length) { skyline.getBoundingSphereAt(id, bulk); c.range = skyline._geometryInfo[id]; c.cuts = cutsOf(rows, seenAs, i); } // three.js has no public way to draw a part of it, 0.170 keeps the count here
      g.dispose();
      return slot;
    });
    c.shown = true;
  }
  const doubles = chunks.filter(c => c.of), live = new Uint8Array(chunks.length), spots = new Float32Array(chunks.length * 5); // all in one row: thousands are looked at in every frame
  const phone = matchMedia('(pointer: coarse)').matches; // its processor is slower: from less far away it shows the simple versions
  chunks.forEach((c, i) => { c.i = i; spots.set([c.x, c.y, c.z, c.r, c.near], i * 5); });
  const landmark = new Uint8Array(chunks.length); for (const c of doubles) for (const n of c.of) if (n.near >= 130) landmark[n.i] = 1; // towers and cliffs: their simple version is easily seen, so they keep the real one for longer
  let work = null, missing = [], turn = 0; // the piece that is being made now, for as many frames as it takes; what is near and not there yet; every fourth frame all pieces are looked at, in the others the drone has hardly moved
  // Returns how many pieces near the drone are still missing
  function stream(p, ahead, budget) {
    if (orchard) budget = 120; // still loading: the picture is hidden, and every frame costs more than its pieces
    const start = performance.now(), share = phone ? 0.4 : Math.max(0.4, look.quality.detail);
    let changed = false;
    const whole = orchard || !(turn++ % 4);
    if (whole) missing = [];
    for (let i = 0, k = 0; whole && i < live.length; i++, k += 5) {
      const x = spots[k] - p[0], y = spots[k + 1] - p[1], z = spots[k + 2] - p[2], most = spots[k + 4], reach = most < Infinity ? Math.min(most, Math.max(60, most * (landmark[i] ? Math.sqrt(share) : share))) : most, d = Math.sqrt(x * x + y * y + z * z) - spots[k + 3];
      if (live[i]) {
        if (d > reach * 1.3) { hide(chunks[i]); changed = true; }
        else if (chunks[i].cuts) chunks[i].range.count = Math.min(chunks[i].cuts[0], cutAt(chunks[i].cuts, d, SPECK));
      } else if (d < reach) {
        const facing = (x * ahead[0] + z * ahead[2]) / (Math.hypot(x, z) || 1);
        missing.push([Math.max(0, d) * (facing > 0.5 || d < 5 ? 1 : 2.5), chunks[i], d]);
      }
    }
    if (whole) missing.sort((a, b) => a[0] - b[0]);
    let done = 0;
    while ((work || done < missing.length) && performance.now() - start < budget) {
      if (!work) { const c = missing[done++][1]; if (live[c.i]) continue; work = { c, steps: (c.far ? outlining : showing)(c) }; }
      if (work.steps.next().done) { live[work.c.i] = 1; work = null; changed = true; }
    }
    // last, so that a building never misses both its versions for one frame
    if (changed) for (const c of doubles) if (live[c.i]) {
      const on = c.of.some(near => !near.shown);
      if (c.on !== on) for (const slot of c.slots) skyline.setVisibleAt(slot, on);
      c.on = on;
    }
    const rest = missing.filter(([, c, d]) => !live[c.i] && (d < 90 || c.near === Infinity)).length;
    while (!rest && later.length && performance.now() - start < budget) World.load(later.pop());
    if (!rest && orchard) { plantAfar(orchard); orchard = null; do survey(); while (square % 80); }
    return rest + later.length;
  }

  // The storeys of a tower or a house: through a window one sees only a few of them, the floors hide the others. Unloading is left to stream()
  const spotOf = c => `${c.x},${c.z}`, once = new Set(), stacked = new Set();
  for (const c of World.chunks) if (c.indoor) (once.has(spotOf(c)) ? stacked : once).add(spotOf(c));
  const storeys = World.chunks.filter(c => c.indoor && stacked.has(spotOf(c)));
  function storeysInSight([x, y, z]) {
    for (const { shown } of storeys) if (shown?.children.length) {
      const { min, max } = shown.children[0].geometry.boundingBox ?? (shown.children[0].geometry.computeBoundingBox(), shown.children[0].geometry.boundingBox);
      shown.visible = Math.max(0, min.y - y, y - max.y) < 4 + 0.9 * Math.hypot(Math.max(0, min.x - x, x - max.x), Math.max(0, min.z - z, z - max.z));
    }
  }

  // ---- One frame ----
  const fx = globalThis.Effects?.create?.({ THREE, World, renderer, scene, camera, SUN, water: waterMaterial, look }); // effects.js: sunbeams, smoke and so on, and a simpler picture when the computer is too slow
  scene.matrixWorldAutoUpdate = false; // done here, only for what is shown and can move
  function draw(p, dt, clearance) {
    const now = performance.now();
    for (const o of scene.children) if (o.visible && !o.stays) o.updateMatrixWorld();
    shade();
    shared.time.value = now / 1000 % 1000;
    shared.ready.value.forEach((v, i, all) => { if (v > 0 && v < 1) all[i] = Math.min(1, v + dt * 2); });
    upload();
    regrow();
    gather();
    storeysInSight(p);
    const { detail } = look.quality, eye = camera.matrixWorld.elements;
    middle.set(p[0] - eye[8] * AHEAD, p[2] - eye[10] * AHEAD); // none is spent on what lies behind
    grass.visible = p[1] < 24; blades.instanceCount = TUFTS * detail * Math.min(1, 1.1 - p[1] / 24) | 0; // thinner with height
    grow(p);
    litAt = [p[0], p[2]]; look.tick(p, dt, stale && now - stale > 400 && !(stale = 0));
    // far things flicker when the nearest distance is tiny, so it is tiny only next to something
    const closest = Math.min(0.3, Math.max(0.03, clearance * 0.5));
    if (Math.abs(camera.near / closest - 1) > 0.1) { camera.near = closest; camera.updateProjectionMatrix(); }
    if (!orchard) survey();
    for (const m of fronts) m.visible = m.geometry.boundingBox.distanceToPoint(camera.position) < 40 * Math.sqrt(detail); // it costs the processor, which has the least to spare where detail is low
    for (const m of plots) m.visible = m.geometry.boundingBox.distanceToPoint(camera.position) < 130;
    for (const s of squares) {
      const d = s.box.distanceToPoint(camera.position), k = Math.min(s.slots.length - 1, d < 200 ? 0 : d < 200 + 400 * detail ? 1 : 2);
      if (k !== s.shown) { s.slots.forEach((slot, i) => wide.setVisibleAt(slot, i === k)); s.shown = k; }
    }
    scene.fog.near = 140 + Math.min(200, p[1]) * 3; scene.fog.far = 1750 + Math.min(200, p[1]) * 6; // the higher, the further one sees
    if (fx) fx.draw(p, dt); else renderer.render(scene, camera);
  }

  return { quality: look.quality, look, fx, water: waterMaterial, THREE, renderer, scene, camera, model, crowd, light, blob, stream, draw, photosLeft: () => left, GLOSS, MIRROR, chunksShown: () => World.chunks.filter(c => c.shown).length };
}
