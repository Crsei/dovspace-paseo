import { makeBoard } from "./board.mjs";
import { software } from "./raster.mjs";
import { project, parts } from "./director.mjs";

const vertex = `#version 300 es
layout(location=0) in vec3 pos;
layout(location=1) in vec3 normal;
layout(location=2) in vec4 diffuse;
layout(location=3) in vec2 uv;
layout(location=4) in float id;
uniform vec4 move[24];
uniform vec4 orbit;
uniform vec3 target;
uniform vec3 origin;
uniform vec2 rotor;
uniform int pass;
out vec4 paint;
out vec3 n;
out vec3 world;
out vec2 coords;
flat out float group;

vec3 shade(vec3 p){
  return vec3((p.xy+p.z*vec2(.36,.22))/vec2(125.,106.),-p.z/130.);
}
void main() {
  vec3 p=pos;
  n=normal;
  group=id==23.?20.:id>20.?2.:id;
  if(move[int(id)].w>.5){
    gl_Position=vec4(2.,2.,2.,1.);return;
  }
  if(id==22.){
    mat2 spin=mat2(rotor.x,rotor.y,-rotor.y,rotor.x);
    p.xy=spin*(p.xy-vec2(34.,-28.))+vec2(34.,-28.);
    n.xy=spin*n.xy;
  }
  p+=move[int(id)].xyz;
  world=p;
  paint=diffuse;
  coords=uv;
  if(pass==0){gl_Position=vec4(shade(p),1.);return;}
  p-=target;
  vec2 a=mat2(orbit.x,orbit.y,-orbit.y,orbit.x)*p.xy;
  float d=a.y*orbit.z+p.z*orbit.w;
  vec2 xy=vec2(a.x,a.y*orbit.w-p.z*orbit.z);
  float w=1.-d/370.;
  vec2 offset=vec2(origin.x-336.,origin.y-191.);
  gl_Position=vec4((xy*origin.z+offset*w)/vec2(336.,-191.),-d/240.,w);
}`;
const fragment = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
uniform sampler2D atlas;
uniform sampler2DShadow shadows;
uniform vec4 orbit;
uniform vec3 target;
uniform float focus;
uniform int pass;
in vec4 paint;
in vec3 n;
in vec3 world;
in vec2 coords;
flat in float group;
out vec4 color;
float shadowAt(vec3 p,float bias){
  vec3 u=vec3((p.xy+p.z*vec2(.36,.22))/vec2(125.,106.),-p.z/130.)*.5+.5;
  u.z-=bias;
  vec2 e=vec2(.00039,.00039);
  return .25*(texture(shadows,u+vec3(e,0.))+texture(shadows,u-vec3(e,0.))+
        texture(shadows,u+vec3(e.x,-e.y,0.))+texture(shadows,u+vec3(-e.x,e.y,0.)));
}
void main() {
  if(pass==0){color=vec4(1.);return;}
  if(pass==2){
    color=vec4(group/255.,0.,0.,1.);
    return;
  }
  vec3 N=normalize(n);
  vec3 L=normalize(vec3(-.36,-.22,1.));
  vec3 V=normalize(vec3(orbit.y*orbit.z,orbit.x*orbit.z,orbit.w)*370.+target-world);
  vec3 H=normalize(L+V);
  float facing=abs(dot(V,N));
  float light=max(dot(L,N),0.);
  float s=shadowAt(world,.0012+.0013*(1.-light));
  if(paint.a<0.){
    color=vec4(.115,.105,.06,(1.-s)*.22);
    return;
  }
  vec3 base=paint.rgb;
  if(coords.x>=0.)base=texture(atlas,coords).rgb;
  float rough=paint.a;
  float ambient=.66+.109*N.z+.025*N.x;
  float key=(.204*light+.05)*(.17+.83*s);
  vec3 R=reflect(-V,N);
  float spot=pow(max(dot(N,H),0.),28.)*.56+pow(max(dot(N,H),0.),96.)*.75;
  float windowLight=smoothstep(.86,.995,dot(R,normalize(vec3(.3,-.71,.68))));
  float edge=pow(1.-facing,4.)*.15;
  float sheen=rough*(edge+.32*spot*s+.29*windowLight)+rough*rough*.09;
  float grit=fract(sin(dot(floor(world.xy*12.),vec2(12.6,17.1)))*1272.19)-.5;
  vec3 rgb=base*(ambient+key)+vec3(.91,.96,1.)*sheen+grit*.017;
  if(focus>0.&&group==focus)rgb+=vec3(.033,.13,.091);
  color=vec4(rgb,1.);
}`;
const shadowSize = 1536;
function createPipeline(gl, vs, fs) {
  const program = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fs],
  ]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  gl.useProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
  return program;
}

function gpu(gl, model) {
  const program = createPipeline(gl, vertex, fragment);
  const uniforms = Object.fromEntries(
    ["move", "orbit", "target", "origin", "rotor", "pass", "focus", "atlas", "shadows"].map((k) => [
      k,
      gl.getUniformLocation(program, k),
    ]),
  );
  const buf = (target, data) => {
    const b = gl.createBuffer();
    gl.bindBuffer(target, b);
    gl.bufferData(target, data, gl.STATIC_DRAW);
  };
  const ground = new Float32Array(
    [-270, -270, 270, -270, 270, 270, -270, 270].reduce(
      (list, x, i, array) =>
        i % 2 ? [...list, array[i - 1], x, -7.02, 0, 0, 1, 1, 1, 1, -1, -1, -1, 0] : list,
      [],
    ),
  );
  const vertices = new Float32Array(model.vertices.length + ground.length);
  vertices.set(model.vertices);
  vertices.set(ground, model.vertices.length);
  buf(gl.ARRAY_BUFFER, vertices);
  buf(gl.ELEMENT_ARRAY_BUFFER, model.indices);
  for (const [index, size, offset] of [
    [0, 3, 0],
    [1, 3, 3],
    [2, 4, 6],
    [3, 2, 10],
    [4, 1, 12],
  ]) {
    gl.enableVertexAttribArray(index);
    gl.vertexAttribPointer(index, size, gl.FLOAT, false, 52, offset * 4);
  }
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, model.texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.uniform1i(uniforms.atlas, 0);
  gl.activeTexture(gl.TEXTURE1);
  const depth = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, depth);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, shadowSize, shadowSize);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.uniform1i(uniforms.shadows, 1);
  const fbo = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw Error("Missing depth buffer");
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.enable(gl.DEPTH_TEST);
  gl.clearColor(0, 0, 0, 0);
  const mesh = () => gl.drawElements(gl.TRIANGLES, model.indices.length, gl.UNSIGNED_INT, 0);
  const w = () => gl.drawingBufferWidth,
    h = () => gl.drawingBufferHeight;
  const draw = (scene, picking = false) => {
    const { view, move, focus, time } = scene;
    gl.uniform4fv(uniforms.move, move);
    gl.uniform4fv(uniforms.orbit, project(view).rotation);
    gl.uniform3f(uniforms.target, view.x, view.y, view.z);
    gl.uniform3f(uniforms.origin, view.px, view.py, view.zoom * 3.005);
    gl.uniform2f(uniforms.rotor, Math.cos(time * 6), Math.sin(time * 6));
    gl.uniform1f(uniforms.focus, focus);
    if (!picking) {
      gl.bindTexture(gl.TEXTURE_2D, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.viewport(0, 0, shadowSize, shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.uniform1i(uniforms.pass, 0);
      mesh();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.bindTexture(gl.TEXTURE_2D, depth);
    }
    gl.viewport(0, 0, w(), h());
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(uniforms.pass, picking ? 2 : 1);
    if (!picking) gl.drawArrays(gl.TRIANGLE_FAN, model.vertices.length / 13, 4);
    mesh();
  };
  function pick(scene, x, y) {
    draw(scene, true);
    const pixel = new Uint8Array(4);
    gl.readPixels(
      Math.floor((x * w()) / 672),
      h() - 1 - Math.floor((y * h()) / 382),
      1,
      1,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      pixel,
    );
    draw(scene);
    return pixel[0];
  }
  return { draw, pick, kind: "WebGL 2" };
}

export function positions(scene, { offsets, hidden, active }) {
  const move = new Float32Array(24 * 4);
  for (let id = 0; id < 24; id++) {
    const parent = { 21: 2, 22: 2, 23: 20 }[id] ?? id;
    for (let axis = 0; axis < 3; axis++)
      move[id * 4 + axis] = scene.motion[parent][axis] + offsets[parent][axis];
    move[id * 4 + 3] = Number(hidden.has(parent));
  }
  for (const id of [21, 22]) move[4 * id + 2] += scene.motion[2][2] * 0.38;
  move[23 * 4 + 2] += scene.motion[20][2] * 0.4;
  scene.move = move;
  scene.focus = active;
  const { transform } = project(scene.view);
  scene.points = parts.map(({ id, x, y, z }) => {
    const index = ({ 2: 21, 20: 23 }[id] ?? id) * 4;
    return transform([x + move[index], y + move[index + 1], z + move[index + 2]]);
  });
}

export function renderer(canvas) {
  const model = makeBoard();
  const gl = canvas.getContext("webgl2", {
    alpha: true,
    premultipliedAlpha: false,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  if (gl) return gpu(gl, model);
  return software(canvas, model);
}
