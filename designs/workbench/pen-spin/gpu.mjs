import { light } from "./rig.mjs";

const vs = `#version 300 es
precision highp float;
layout(location=0) in vec3 point;
layout(location=1) in vec3 normal;
layout(location=2) in vec2 tag;
uniform mat4 pose[25];
uniform mat4 view;
uniform mat4 sun;
uniform float radius;
out vec3 N;
out vec3 world;
out vec3 local;
out vec3 shadow;
flat out ivec2 id;
void main(){
  id = ivec2(tag+0.5);
  mat4 link=pose[id.x];
  local=point;
  if(id.x==24)local.yz*=radius;
  N=normalize(mat3(link)*normal);
  world=(link*vec4(local,1.)).xyz;
  shadow=(sun*vec4(world,1.)).xyz*.5+.5;
  gl_Position=view*vec4(world,1.);
}`;

const lighting = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
in vec3 N;
in vec3 world;
in vec3 local;
in vec3 shadow;
flat in ivec2 id;
uniform vec3 eye;
uniform vec3 key;
uniform sampler2D mark;
uniform sampler2DShadow depth;
uniform int mask;
uniform bool hull;
out vec4 pixel;

float visibility(float ndl){
  if(any(lessThan(shadow.xy,vec2(0.)))||any(greaterThan(shadow.xy,vec2(1.))))return 1.;
  vec3 p=shadow;
  p.z-=.00015 + .00015*(1.-ndl);
  float a=0.;
  for(int j=-1;j<=1;++j)
    for(int i=-1;i<=1;++i)
      a+=texture(depth,p+vec3(float(i),float(j),0.)*.00155);
  return .1111111*a;
}

float ring(float x,float width){
  float dx=fwidth(x)*.55+.03;
  return 1.-smoothstep(width-dx,width+dx,abs(x));
}
void main(){
  vec3 n=normalize(N);
  vec3 r=reflect(-eye,n);
  float ndl=clamp(dot(n,key),0.,1.);
  #ifdef LIGHTWEIGHT
    float visible=texture(depth,shadow-vec3(0.,0.,.00038));
  #else
    float visible=visibility(ndl);
  #endif
  float fres=pow(1.-clamp(dot(eye,n),0.,1.),3.);
  float sky=clamp(.48+.52*n.z,0.,1.);
  float left=clamp(dot(n,normalize(vec3(.7,.35,.8))),0.,1.);
  float strip=pow(max(dot(r,normalize(vec3(.14,-.25,.95))),0.),9.);
  float rim=pow(max(dot(r,normalize(vec3(-.1,.9,.1))),0.),12.);
  float high=pow(max(dot(r,key),0.),18.)*visible;
  float bounce=pow(max(dot(r,normalize(vec3(.97,.16,.08))),0.),6.);
  float occlusion=smoothstep(.025,.115,world.z);
  float soft=.54+.21*sky+.10*left+.19*ndl*visible+.035*occlusion;
  float light=.76+.24*visible;
  vec3 color;

  if(id.y==2){
    // Printed barrel with a contrasting pair of caps. The decoration
    // changes neither the contact radius nor the mass of the free pen.
    float x=local.x*1000.;
    float a=abs(x);
    float angle=atan(local.z,local.y);
    vec3 ink=vec3(1.,.318,.073);
    float lines=ring(a-88.5,.82)+ring(a-84.8,.46)+ring(a-93.,.45);
    ink=mix(ink,vec3(.994,.973,.94),clamp(lines,0.,1.));
    vec2 uv=vec2(.5+x/83.,fract(.5+angle/3.14159265));
    float label=texture(mark,uv).a*step(abs(x),41.5);
    ink=mix(ink,vec3(.14,.115,.11),label*.94);
    vec3 cap=x>0.?vec3(.16,.17,.19):vec3(.966,.963,.948);
    ink=mix(ink,cap,smoothstep(93.85,94.5,a));
    ink*=1.-.2*ring(a-94.28,.21);
    if(a>107.) ink*=1.-.16*ring(a-111.0,.24);
    color=ink*(.54+.30*sky+.22*left+.19*ndl*visible)*(.75+.25*visible);
    color+=vec3(.94,.966,1.)*(.12*strip+.34*high+.08*rim+.12*fres+.06*bounce);
    color+=vec3(.046,.034,.023)*exp(-abs(r.z-.78)*19.);
  }else if(id.y==1){
    vec3 rubber=vec3(.246,.263,.286);
    color=rubber*(soft*.93)*light+vec3(.056*strip+.061*high+.042*rim+.074*fres+.03*bounce);
    color*=.94+.06*occlusion;
  }else{
    vec3 metal=vec3(.81,.829,.855);
    color=metal*(.39+.28*sky+.14*left+.19*ndl*visible)*light;
    color+=vec3(.13*strip+.17*high+.10*rim+.11*fres+.13*bounce);
    color+=vec3(.064,.065,.065)*smoothstep(.6,.95,r.z);
    color*=.92+.08*occlusion;
  }
  if(hull&&id.y!=2){
    if((mask & (1<<id.x))!=0)color=mix(vec3(1.,.42,.1)*soft,color,.15);
    else color=mix(vec3(.18,.4,.46)*soft,color,.73);
  }
  pixel=vec4(color,1.);
}`;

function program(gl, fragment) {
  const p = gl.createProgram();
  for (const [kind, source] of [
    [gl.VERTEX_SHADER, vs],
    [gl.FRAGMENT_SHADER, fragment],
  ]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    gl.attachShader(p, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p));
  const get = (key) => gl.getUniformLocation(p, key);
  return {
    p,
    pose: get("pose[0]"),
    view: get("view"),
    sun: get("sun"),
    radius: get("radius"),
    eye: get("eye"),
    key: get("key"),
    mask: get("mask"),
    hull: get("hull"),
    depth: get("depth"),
    mark: get("mark"),
  };
}

function upload(gl, { vertices, indices }) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
  for (let i = 0; i < 3; i++) {
    gl.vertexAttribPointer(i, i === 2 ? 2 : 3, gl.FLOAT, false, 32, i * 12);
    gl.enableVertexAttribArray(i);
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  return { vao, count: indices.length };
}

function lightingMap(gl, size) {
  const depth = gl.createTexture(),
    target = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, target);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, depth);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.DEPTH_COMPONENT24,
    size,
    size,
    0,
    gl.DEPTH_COMPONENT,
    gl.UNSIGNED_INT,
    null,
  );
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
  gl.drawBuffers([gl.NONE]);
  gl.readBuffer(gl.NONE);
  if (gl.checkFramebufferStatus(gl.FRAMEBUFFER) !== gl.FRAMEBUFFER_COMPLETE)
    throw Error("阴影缓冲初始化失败");
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return target;
}

function printMark(gl) {
  const surface = document.createElement("canvas");
  surface.width = 1024;
  surface.height = 256;
  const ctx = surface.getContext("2d");
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 70px Arial, sans-serif";
  ctx.fillText("UNITREE    /    DEX5–S", 512, 128);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, surface);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.generateMipmap(gl.TEXTURE_2D);
}

export function createGPU(gl, mesh, small, lightweight) {
  const full = upload(gl, mesh),
    hull = upload(gl, small);
  const shader = program(
    gl,
    lightweight
      ? lighting.replace("#version 300 es", "#version 300 es\n#define LIGHTWEIGHT")
      : lighting,
  );
  const depth = program(
    gl,
    `#version 300 es
    precision highp float;
    void main(){}`,
  );
  const size = lightweight ? 512 : 1024;
  const target = lightingMap(gl, size);
  printMark(gl);
  gl.enable(gl.DEPTH_TEST);
  gl.enable(gl.CULL_FACE);
  gl.useProgram(shader.p);
  gl.uniform1i(shader.depth, 0);
  gl.uniform1i(shader.mark, 1);
  gl.uniformMatrix4fv(shader.sun, false, light.matrix.elements);
  gl.uniform3fv(shader.key, light.axis.toArray());
  function draw(pipe, obj, projection, data) {
    gl.useProgram(pipe.p);
    gl.bindVertexArray(obj.vao);
    gl.uniformMatrix4fv(pipe.pose, false, data.bones);
    gl.uniformMatrix4fv(pipe.view, false, projection.elements);
    gl.uniform1f(pipe.radius, data.mm / 16);
    if (pipe === shader) {
      gl.uniform1i(shader.mask, data.mask);
      gl.uniform1i(shader.hull, data.hull ? 1 : 0);
      gl.uniform3fv(shader.eye, data.view.axis.toArray());
    }
    gl.drawElements(gl.TRIANGLES, obj.count, gl.UNSIGNED_INT, 0);
  }
  return (data) => {
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.viewport(0, 0, size, size);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.2, 2);
    draw(depth, hull, light.matrix, data);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    draw(shader, data.hull ? hull : full, data.view.matrix, data);
  };
}
