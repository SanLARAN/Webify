import * as T from 'three';

// A second pass on Yste's existing WebGL context. Sampling at cell centres
// keeps the type grid still while the model moves behind it.
export function asciiPass(renderer) {
  const columns = 43,
    rows = 49;
  const target = new T.WebGLRenderTarget(columns * 2, rows * 2, { samples: 4 });
  const letters = '.:-+=/xX%#@*';
  const atlas = document.createElement('canvas');
  atlas.width = letters.length * 32;
  atlas.height = 32;
  const ctx = atlas.getContext('2d');
  ctx.font = 'bold 31px Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = 'white';
  for (let i = 0; i < letters.length; i++) ctx.fillText(letters[i], i * 32 + 16, 17);
  const texture = new T.CanvasTexture(atlas);
  const screen = new T.Scene();
  const view = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const material = new T.ShaderMaterial({
    uniforms: {
      image: { value: target.texture },
      atlas: { value: texture },
      grid: { value: new T.Vector2(columns, rows) },
    },
    depthWrite: false,
    depthTest: false,
    blending: T.NoBlending,
    vertexShader: `
      varying vec2 coord;
      void main(){
        coord=uv;
        gl_Position=vec4(position.xy,0.,1.);
      }
    `,
    fragmentShader: `
      varying vec2 coord;
      uniform sampler2D image,atlas;
      uniform vec2 grid;
      void main(){
        vec2 cell=floor(coord*grid);
        vec2 p=(cell+.5)/grid;
        vec2 local=fract(coord*grid);
        vec4 s=texture2D(image,p);
        if(s.a<.32) discard;
        vec3 base=sqrt(s.rgb/max(.001,s.a));
        float light=dot(base,vec3(.23,.64,.13));
        float warm=smoothstep(.03,.13,base.r-base.b);
        float iris=smoothstep(.32,.54,base.r-base.g);
        // Keep the eyes distinct from the face. The cool ramp separates
        // Yste's dark jacket, outline and hair against the deep water.
        vec3 tone=mix(vec3(.045,.07,.17),vec3(.45,.32,1.),smoothstep(.085,.29,light));
        tone=mix(tone,vec3(.12,.88,1.),smoothstep(.25,.42,light));
        tone=mix(tone,vec3(1.,.71,.56),warm);
        tone=mix(tone,vec3(1.,.065,.38),iris);
        float rim=1.-texture2D(image,p+vec2(-1.,1.)/grid).a;
        tone=mix(tone,vec3(.33,1.,.95),rim*.82);
        float noise=fract(sin(dot(cell,vec2(17.23,9.45)))*417.31);
        float k=clamp(floor(1.+light*10.+noise*3.),0.,11.);
        vec2 glyphUV=vec2((k+local.x)/12.,local.y);
        float letter=texture2D(atlas,glyphUV).a;
        float border=max(abs(local.x-.5),abs(local.y-.5));
        float tile=1.-smoothstep(.37,.5,border);
        vec3 pixel=tone*(.26+tile*.36+letter*.75)+letter*.10;
        gl_FragColor=vec4(pixel,1.);
      }
    `,
  });
  screen.add(new T.Mesh(new T.PlaneGeometry(2, 2), material));
  return (scene, camera) => {
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    renderer.render(screen, view);
  };
}
