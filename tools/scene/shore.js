import * as T from 'three';

// One seamless packed tile: ocean slope XY, light filaments and broad coastal noise.
function reefTexture() {
  let seed = 812;
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const n = 256,
    pixels = new Uint8Array(4 * n * n),
    field = new Float32Array(n * n);
  for (let k = 4; k <= 128; k *= 2) {
    const grid = Float32Array.from({ length: k * k }, () => rand() - 0.5);
    const smooth = (x) => x * x * (3 - 2 * x);
    for (let i = 0; i < field.length; i++) {
      const x = ((i % n) * k) / n,
        y = ((i >> 8) * k) / n,
        a = x | 0,
        b = y | 0;
      const s = smooth(x - a),
        t = smooth(y - b);
      const xx = (a + 1) % k,
        yy = (b + 1) % k;
      const top = grid[a + b * k] * (1 - s) + grid[xx + b * k] * s;
      const bottom = grid[a + yy * k] * (1 - s) + grid[xx + yy * k] * s;
      field[i] += (top * (1 - t) + bottom * t) * Math.pow(4 / k, 0.93);
    }
  }
  const points = Array.from({ length: 64 }, () => [rand() * 0.84 + 0.08, rand() * 0.84 + 0.08]);
  const unit = (x) => Math.max(0, Math.min(255, x * 255));
  for (let i = 0; i < field.length; i++) {
    const x = i % n,
      y = i >> 8;
    const dx = field[y * n + ((x + 1) % n)] - field[y * n + ((x + n - 1) % n)];
    const dy = field[(i + n) % field.length] - field[(i + n * (n - 1)) % field.length];
    const u = x / 32,
      v = y / 32;
    let first = 9,
      second = 9;
    for (let a = (u | 0) - 1; a <= (u | 0) + 1; a++)
      for (let b = (v | 0) - 1; b <= (v | 0) + 1; b++) {
        const pt = points[((a + 8) % 8) + 8 * ((b + 8) % 8)];
        const d = (pt[0] + a - u) ** 2 + (pt[1] + b - v) ** 2;
        if (d < first) {
          second = first;
          first = d;
        } else if (d < second) second = d;
      }
    const edge = Math.sqrt(second) - Math.sqrt(first);
    pixels.set(
      [unit(0.5 + dx * 8), unit(0.5 + dy * 8), unit(Math.exp(-14 * edge)), unit(0.5 + field[i] * 0.78)],
      4 * i,
    );
  }
  const tex = new T.DataTexture(pixels, n, n);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = T.LinearMipMapLinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// Single-stroke numerals. Draw a height mask, so light falls across the cuts like the beach.
const digits = [
  'M39 2 C6 -4 -6 92 19 98 C55 111 78 1 36 2',
  'M5 31 Q18 24 42 2 L30 100',
  'M4 23 C33 -14 74 1 53 33 Q44 48 0 96 Q22 94 58 98',
  'M5 10 Q37 -2 58 3 Q40 28 20 44 C86 33 51 115 0 95',
  'M47 98 L54 2 M34 1 L0 60 L65 57',
  'M60 2 L14 5 L6 49 C72 12 70 106 3 98',
  'M54 0 C4 22 -20 98 22 99 C58 98 79 25 6 55',
  'M3 4 L62 1 Q31 48 14 99',
  'M33 44 C-2 23 23 1 39 1 C66 0 67 28 33 44 C-23 65 -1 106 28 98 C53 92 74 65 33 44',
  'M13 100 Q51 71 59 20 C58 -17 0 4 5 38 Q12 68 55 38',
];
export function engraving() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  ctx.scale(2, 2);
  const map = new T.CanvasTexture(canvas);
  let stamp;
  function refresh() {
    const time = document.getElementById('clock');
    const date = document.getElementById('date').textContent;
    const key = time.textContent + date + time.hidden;
    if (stamp === key) return;
    stamp = key;
    ctx.clearRect(0, 0, 512, 256);
    ctx.strokeStyle = ctx.fillStyle = 'white';
    ctx.lineJoin = ctx.lineCap = 'round';
    ctx.lineWidth = 9;
    if (!time.hidden) {
      let x = 94;
      for (const [i, c] of [...time.textContent].entries()) {
        ctx.save();
        ctx.translate(x, 31 + [1, -2, 0, 2, -1][i]);
        ctx.rotate([-0.028, 0.018, 0, -0.015, 0.026][i]);
        if (c === ':') {
          ctx.beginPath();
          ctx.moveTo(14, 32);
          ctx.lineTo(13, 36);
          ctx.moveTo(9, 74);
          ctx.lineTo(7, 78);
          ctx.stroke();
          x += 32;
        } else {
          ctx.stroke(new Path2D(digits[Number(c)]));
          x += 74;
        }
        ctx.restore();
      }
    }
    ctx.font = 'bold ' + (time.hidden ? '38' : '29') + 'px "Segoe Print", cursive';
    ctx.textAlign = 'center';
    ctx.fillText(
      time.hidden ? document.getElementById('hello').textContent : date,
      256,
      time.hidden ? 144 : 192,
      384,
    );
    map.needsUpdate = true;
  }
  refresh();
  return { map, refresh };
}

export function coastline(text) {
  const uniforms = {
    seconds: { value: 0 },
    sky: { value: new T.Vector4() },
    skySize: { value: new T.Vector2() },
    spark: { value: 1 },
    haze: { value: 0 },
    flash: { value: 0 },
    reef: { value: reefTexture() },
    lettering: { value: text },
    offset: { value: -144 },
    ripples: { value: Array.from({ length: 7 }, () => new T.Vector4(0, 0, -30, 0)) },
  };
  const shader = new T.ShaderMaterial({
    uniforms,
    vertexShader: `
      varying vec2 world;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);
        world=p.xy;
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader: `
    varying vec2 world;
    uniform sampler2D reef,lettering;
    uniform float seconds,offset,spark,haze,flash;
    uniform vec4 sky;
    uniform vec2 skySize;
    uniform vec4 ripples[7];
    float grains(vec2 p){
      vec3 h=fract(vec3(p.xyx)*.1031);
      h+=dot(h,h.yzx+33.33);
      return fract((h.x+h.y)*h.z);
    }
    float noise(vec2 p){return texture2D(reef,p).a;}
    float stroke(vec2 q){
      vec2 uv=q/vec2(512.,256.)+.5;
      return texture2D(lettering,uv).a;
    }
    vec3 beach(vec2 p,float d,float n,float grit){
      float slope=smoothstep(-54.,4.,d);
      float wet=smoothstep(-31.,2.,d);
      vec3 col=mix(vec3(1.,.876,.623),vec3(.86,.61,.345),wet*.76+slope*.19);
      float ridges=sin(.4*p.y-.16*p.x+14.*n+6.*noise(p*.005));
      col+=(.031*ridges*smoothstep(-132.,5.,d)+.1*(n-.5)+.1*(noise(p*.017)-.5));
      col+=.094*(grit-.5)-.13*step(.986,grit);
      vec2 q=p-vec2(offset,63.);
      if(abs(q.x)<232. && abs(q.y)<117.){
        q+=vec2(noise(p*.044),noise(p.yx*.039)) * 1.7 + .75*(grit-.5);
        vec2 l=vec2(-1.,1.6);
        float core=stroke(q), dark=stroke(q-l), light=stroke(q+l);
        float dust=stroke(q-l*2.)+stroke(q+l*2.);
        col=mix(col,vec3(.42,.232,.111)+grit*.144,core*.95);
        col-=.255*dark*(1.-light);
        col+=.32*light*(1.-dark);
        col+=.15*dust*(1.-core)*grit;
      }
      vec3 dusk=col*vec3(1.,.794,.66)+vec3(.055,.014,.025);
      // Moonlight picks up the lip of each groove. Firelight warms the nearby sand.
      vec3 moon=col*vec3(.22,.255,.47)+vec3(.01,.005,.054);
      if(abs(q.x)<232. && abs(q.y)<117.){
        float cut=stroke(q);
        moon+=vec3(.95,.83,.62)*cut+.12*stroke(q+vec2(-1.,1.));
      }
      moon+=vec3(1.,.43,.068)*spark*exp(-length(p-vec2(119.,208.))*.012);
      col=mix(mix(col,dusk,sky.y),moon,sky.x);
      col*=1.-sky.z*.19;
      return mix(col,vec3(.76,.79,.87),haze*.38)+flash;
    }
    void main(){
      vec2 p=world;
      float time=seconds;
      vec2 island=p/vec2(459.,296.);
      float phi=atan(island.y,island.x);
      float n=noise(p*.0028);
      float grain=grains(floor(p*1.35));
      // Long coves, then rough shoals at three smaller scales.
      float d=(pow(dot(pow(abs(island),vec2(2.42)),vec2(1.)),1./2.42)-1.)*318.;
      d+=10.*sin(3.*phi+.8)+9.*cos(5.*phi-1.6)+7.*sin(9.*phi+1.)+5.*sin(15.*phi);
      d+=39.*(n-.5)+12.*(noise(p*.015)-.5)+4.*(noise(p*.052)-.5);
      if(d < -20.){gl_FragColor=vec4(beach(p,d,n,grain),1.);return;}

      vec2 drift=time*vec2(.014,.011)*(1.+sky.w*.48);
      vec2 uv=p*vec2(.0016,.0023);
      vec4 a=texture2D(reef,uv+drift);
      vec4 b=texture2D(reef,uv.yx*1.74-drift.yx+a.a*.042);
      vec4 c=texture2D(reef,uv*3.4+drift*2.+b.a*.041);
      vec2 slope=(a.rg-.5)*.51+(b.gr-.5)*.38+(c.rg-.5)*.22;
      slope*=1.+sky.w*.31;
      float impact=0.;
      for(int i=0;i<7;i++){
        vec4 wave=ripples[i];
        float age=time-wave.z;
        if(age<0. || age>2.65 || wave.w<=0.)continue;
        vec2 delta=p-wave.xy;
        float r=length(delta);
        float phase=r-100.*age;
        float amp=wave.w*(1.-smoothstep(.0,2.65,age))*exp(-.0014*phase*phase);
        slope+=delta/max(1.,r)*cos(phase*.37)*amp*.48;
        impact+=amp*(.5+.5*cos(phase*.37));
      }
      float warp=(a.a-.5)*15.+(b.a-.5)*7.+(c.a-.5)*3.;
      float depth=d+warp+42.*(noise(p*.001)-.5);
      float near=1.-smoothstep(0.,192.,depth);
      vec3 color=mix(vec3(.015,.205,.405),vec3(.005,.62,.686),1.-smoothstep(18.,385.,depth));
      color=mix(color,vec3(.39,.89,.802),near*.78);
      color+=vec3(.02,.14,.115)*(noise(p*.0019+slope*.058)-.51);
      vec2 bed=p*.0029+slope*.026+a.a*.071;
      float light=texture2D(reef,bed+drift*.61).b;
      float twin=texture2D(reef,bed.yx*1.13-drift*.46).b;
      color+=(.026+.187*near)*(light+twin)*vec3(.76,1.,.94);
      color+=vec3(.125,.225,.21)*(slope.x-slope.y);
      // The sun catches only the facets aligned with the light.
      vec2 sun=slope-vec2(.20,-.25)+.000068*p;
      float shine=dot(sun,sun);
      color+=vec3(1.,.99,.86)*(.8*exp(-shine*610.)+.19*exp(-shine*52.));
      color+=vec3(.27,.49,.5)*impact;
      // Small schools below the surface, refracted by the same normal field.
      vec2 group=p-vec2(-546.+52.*cos(time*.24),127.+166.*sin(time*.24));
      if(length(group)<109.){
        float heading=1.57+.32*sin(time*.24)+3.14*smoothstep(-.4,.4,-cos(time*.24));
        vec2 axis=vec2(cos(heading),sin(heading));
        for(int i=0;i<6;i++){
          float id=float(i);
          vec2 pos=group+vec2(cos(13.7*id)*31.+9.*sin(time*.83+id),sin(11.9*id)*56.+16.*cos(time*.91+id));
          pos+=slope*5.;
          vec2 v=vec2(dot(pos,axis),dot(pos,vec2(-axis.y,axis.x)));
          v.y+=sin(time*6.+id+v.x*.2)*(.6-.073*v.x);
          float fish=1.-smoothstep(.76,1.17,length(v/vec2(12.,3.45)));
          if(v.x< -9. && v.x> -16.)fish=max(fish,1.-smoothstep(.2,1.3,abs(v.y)+.64*(v.x+10.)));
          color*=1.-fish*.39*smoothstep(18.,56.,d);
        }
      }
      float foam=0., sea=1.;
      if(d<78.){
        float tide=sin(.011*p.x+.019*p.y+time*1.56+2.7*n)*6.;
        float shore=d+warp+tide;
        float froth=noise(p*.043+slope*.048+drift*.48);
        float lace=texture2D(reef,p*.012+drift*.46+slope*.021).b;
        float crest=abs(shore-2.-froth*6.);
        foam=(1.-smoothstep(2.,11.,crest))*(.32+froth*.79+lace*.63);
        float surf=sin(shore*.185+time*2.35+froth*1.1);
        foam+=smoothstep(.51,1.,surf)*smoothstep(1.,18.,shore)*(1.-smoothstep(22.,64.,shore))*(lace+.65*froth);
        sea=smoothstep(-4.,13.,shore);
      }
      vec2 body=vec2(-min(skySize.x*.802,667.),skySize.y*.613);
      vec2 rel=p-body;
      float gold=exp(-abs(rel.x)*.0022-max(-rel.y,0.)*.0012);
      float cloud=sky.z*(.66+.34*noise(p*.001+drift*.12));
      float ripple=(slope.x*.8+slope.y*.2);
      float angle=abs(rel.x+warp*1.7+ripple*45.)/(45.+abs(rel.y)*.14);
      float ribbon=exp(-angle*angle)*exp(-abs(rel.y)*.0035)*(1.-smoothstep(18.,158.,rel.y));
      float moonDist=length(rel+vec2(.8*warp,ripple*33.));
      float disk=1.-smoothstep(27.,31.,moonDist);
      float halo=exp(-.009*moonDist);
      float glints=smoothstep(.02,.31,ripple+warp*.016);
      float reflection=(disk*.98+halo*.41+ribbon*(glints*1.27+.05))*(1.-cloud*.91)*smoothstep(4.,38.,d);
      vec3 night=color*vec3(.075,.178,.284)+vec3(.014,.014,.097);
      night+=vec3(.65,.83,1.)*reflection+vec3(.22,.35,.55)*exp(-shine*280.)*(1.-cloud);
      night+=vec3(.08,.38,.48)*impact;
      vec3 evening=mix(vec3(.18,.086,.36),vec3(.98,.28,.23),gold);
      evening+=color*vec3(.58,.19,.32)+vec3(.27,.12,.02)*(slope.x-slope.y);
      evening+=vec3(1.,.66,.25)*reflection;
      evening+=vec3(1.,.69,.34)*exp(-shine*240.)*.84;
      color=mix(mix(color,evening,sky.y),night,sky.x);
      color=mix(color,vec3(dot(color,vec3(.28,.54,.18)))*vec3(.82,.89,1.03),cloud*.64);
      color=mix(color,vec3(.67,.74,.85),haze*.8)+flash;
      if(sea<1.)color=mix(beach(p,d,n,grain),color,sea);
      vec3 surfColor=mix(mix(vec3(.94,1.,.98),vec3(1.,.78,.65),sky.y),vec3(.35,.566,.79),sky.x);
      gl_FragColor=vec4(mix(color,surfColor,clamp(foam,0.,1.)),1.);
    }`,
  });
  return new T.Mesh(new T.PlaneGeometry(1, 1), shader);
}
