import * as T from 'three';
import { shapes } from './palm.js';

const smooth = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
export function lightAt(date, weather) {
  const cur = weather?.current;
  const h = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
  let dawn = h - 6,
    dusk = 18 - h;
  if (weather?.sunrise && weather?.sunset && weather.sunset > weather.sunrise) {
    dawn = (date.getTime() / 1000 - weather.sunrise) / 3600;
    dusk = (weather.sunset - date.getTime() / 1000) / 3600;
  } else if (cur) {
    dawn = dusk = cur.is_day ? 6 : -6;
  }
  const altitude = Math.min(dawn, dusk);
  const sunset = 1 - smooth(0.05, 1.42, Math.abs(altitude - 0.14));
  const night = 1 - smooth(-0.84, 0.46, altitude);
  const code = cur?.weather_code || 0;
  const rain = code >= 51 && !(code >= 71 && code <= 77) && ![85, 86].includes(code);
  const snow = (code >= 71 && code <= 77) || code === 85 || code === 86;
  const overcast = (cur?.cloud_cover || 0) / 100;
  const wind = Math.min(1.7, (cur?.wind_speed_10m || 0) / 28);
  const direction = Math.sin(((cur?.wind_direction_10m || 0) * Math.PI) / 180);
  const strength = Math.min(1, 0.36 + (cur?.precipitation || 0) * 0.26);
  return {
    night,
    sunset,
    overcast,
    wind,
    direction,
    snow,
    rain,
    strength,
    storm: code >= 95,
    fog: code === 45 || code === 48,
    sunX: T.MathUtils.clamp((dusk - dawn) / Math.max(1, dawn + dusk), -1, 1),
  };
}

// A low ring of stones, crossed logs and overlapping tongues of flame.
function camp(scene) {
  const group = new T.Group();
  scene.add(group);
  group.position.set(119, 208, 15);
  const { oval, branch, finish } = shapes(group);
  for (let i = 0; i < 11; i++) {
    const a = (2 * Math.PI * i) / 11;
    oval([0x827076, 0x776667, 0x958074][i % 3], 29 * Math.cos(a), 23 * Math.sin(a), 1, 8, 7.5, 6, a);
  }
  oval(0x321f2a, 0, 0, 0, 25, 19, 3);
  for (const s of [-1, 1]) {
    branch(0x622b18, [-22, -15 * s, 4], [22, 14 * s, 9], 6);
    branch(0xd68645, [-23, -15 * s, 4], [-22, -15 * s, 4], 4.7);
  }
  finish();
  const flames = [];
  for (let i = 0; i < 9; i++) {
    const geo = new T.ConeGeometry(9, 1, 10, 6);
    const points = geo.attributes.position;
    for (let k = 0; k < points.count; k++) {
      const y = points.getY(k) + 0.5;
      points.setY(k, y);
      points.setX(k, points.getX(k) * (1 + Math.sin(y * 4) * 0.36) + Math.sin(y * 5) * 3);
    }
    const flame = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        color: [0xff531e, 0xff9322, 0xffe26e, 0xfff9c4][Math.floor(i * 0.42)],
        side: T.DoubleSide,
      }),
    );
    flame.position.set(Math.sin(8 * i) * (15 - i), -3 - i * 0.86, 9 + i * 2.7);
    flame.rotation.x = 0.45;
    group.add(flame);
    flames.push(flame);
  }
  const embers = [];
  for (let i = 0; i < 15; i++) {
    const spark = new T.Mesh(new T.SphereGeometry(1.2, 5, 4), new T.MeshBasicMaterial({ color: 0xffb344 }));
    group.add(spark);
    embers.push(spark);
  }
  const light = new T.PointLight(0xff8024, 0, 284, 2);
  light.position.set(0, 8, 66);
  group.add(light);
  return (time, night) => {
    const k = smooth(0.15, 0.83, night);
    group.visible = k > 0;
    if (!k) return;
    group.scale.setScalar(k);
    light.intensity = 32000 * (1 + 0.11 * Math.sin(13 * time) + 0.07 * Math.sin(21 * time));
    flames.forEach((f, i) => {
      f.rotation.z = 0.29 * Math.sin(time * 5 + i * 1.72) + 0.15 * Math.sin(9 * time);
      f.scale.y = (36 - 2.2 * i + 9 * Math.sin(i * 3.1)) * (1 + 0.22 * Math.sin(8 * time + i * 2.32));
    });
    embers.forEach((m, i) => {
      const d = (time * (0.54 + 0.14 * (i % 3)) + i * 0.618) % 1;
      m.position.set(Math.sin(i * 1.5) * 16 + 11 * Math.sin(4 * d + i), 21 + 56 * d, 24 + 26 * d);
      m.scale.setScalar(Math.sin(d * Math.PI) * 1.26);
    });
  };
}

function precipitation(scene) {
  const count = 1400;
  const positions = new T.BufferAttribute(new Float32Array(count * 6), 3);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', positions);
  const drops = new T.LineSegments(
    geometry,
    new T.LineBasicMaterial({ transparent: true, opacity: 0.45, color: 0xdaeeff, depthWrite: false }),
  );
  const snowGeo = new T.BufferGeometry();
  snowGeo.setAttribute('position', positions);
  const flakes = new T.Points(
    snowGeo,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'void main(){gl_PointSize=2.+mod(float(gl_VertexID),4.);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'void main(){gl_FragColor=vec4(1.,1.,1.,.78*(1.-smoothstep(.08,.51,length(gl_PointCoord-.5))));}',
    }),
  );
  scene.add(flakes, drops);
  drops.frustumCulled = flakes.frustumCulled = false;
  return (t, state, camera) => {
    drops.visible = state.rain;
    flakes.visible = state.snow;
    if (!state.rain && !state.snow) return;
    const w = camera.right - camera.left + 100,
      h = camera.top - camera.bottom + 100;
    const n = Math.floor(count * state.strength);
    const speed = state.snow ? 69 : 630;
    const wind = -state.wind * state.direction * (state.snow ? 63 : 260);
    geometry.setDrawRange(0, n * 2);
    snowGeo.setDrawRange(0, n * 2);
    for (let i = 0; i < n; i++) {
      const z = 1 + (i % 13) * 0.045,
        dx = t * wind * z;
      const x =
        camera.left - 50 + T.MathUtils.euclideanModulo(i * 353.88 + dx + Math.sin(t * 1.7 + i) * 12, w);
      const y = camera.top + 50 - T.MathUtils.euclideanModulo(i * 651.36 + t * speed * z, h);
      positions.setXYZ(i * 2, x, y, 360);
      positions.setXYZ(i * 2 + 1, x + wind * 0.018 * z, y - (state.snow ? 0 : 14 * z), 360);
    }
    positions.needsUpdate = true;
  };
}

export function sky(scene, camera, sun, ambient, plane, model, shadow) {
  const u = plane.material.uniforms;
  const fire = camp(scene),
    weather = precipitation(scene);
  let live = window.islandWeather ?? null,
    state;
  function refresh(data = live) {
    live = data;
    state = lightAt(new Date(), live);
    const { night, sunset, overcast, wind, fog } = state;
    document.body.dataset.night = night > 0.53 ? 'yes' : 'no';
    u.sky.value.set(night, sunset, overcast, wind);
    u.haze.value = fog ? 0.68 : 0;
    u.skySize.value.set(camera.right, camera.top);
    sun.position.set(110 + state.sunX * 380, 535, 860 - sunset * 210);
    sun.color.set(0xfff6df).lerp(new T.Color(0xff773f), sunset).lerp(new T.Color(0x93bdff), night);
    sun.intensity = 2.1 * (1 - 0.59 * night) * (1 - 0.73 * overcast);
    ambient.color
      .set(0xfffaf1)
      .lerp(new T.Color(0xffabac), sunset * 0.7)
      .lerp(new T.Color(0x6f75c1), night);
    ambient.intensity = 1.64 - 0.73 * night;
    ambient.groundColor.set(0xffdcb9).lerp(new T.Color(0x735689), night);
    shadow.material.opacity = 0.34 * (1 - overcast * 0.65);
    model.rig.traverse((m) => {
      if (m.material?.map)
        m.material.color.set(0xffffff).lerp(new T.Color(0xffc399), sunset).lerp(new T.Color(0xdfbcda), night);
    });
  }
  function draw(t) {
    const glow = 0.08 * Math.sin(13 * t) + 0.06 * Math.sin(21 * t);
    u.spark.value = 1 + glow;
    u.flash.value = state.storm ? 0.19 * Math.pow(Math.max(Math.sin(t * 0.66), 0), 94) : 0;
    fire(t, state.night);
    weather(t, state, camera);
  }
  return { refresh, draw, wind: () => state.wind };
}
