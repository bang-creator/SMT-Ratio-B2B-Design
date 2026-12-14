import { drawCameras } from './step1-media.js';

const vertex = `
attribute vec2 position;
varying vec2 uv;
void main() {
  uv = position * vec2(.5, -.5) + .5;
  gl_Position = vec4(position, 0., 1.);
}`;

const fragment = `
precision highp float;
varying vec2 uv;
uniform sampler2D frame;
uniform vec2 size;
uniform float time;
uniform int mode;

float luma(vec2 p) {
  return dot(texture2D(frame, p).rgb, vec3(.2126, .7152, .0722));
}

void main() {
  vec2 px = 1. / size;
  vec3 pearl = vec3(1., .93, .78);
  vec3 ice = vec3(.55, .89, 1.);
  vec4 source = texture2D(frame, uv);
  float phase = fract(time / 2.65);
  float d = uv.x + .13 * (uv.y - .5) - mix(-.34, 1.34, phase);
  float a = abs(d);
  float band = 1. - smoothstep(.045, .27, a);
  float fade = smoothstep(0., .25, time);
  vec3 color;
  float alpha;
  if (mode == 1) {
    // Bend the picture toward the centre of a moving glass strip.
    float lens = 1. - smoothstep(.09, .148, a);
    vec2 shift = vec2(d * .19, (uv.y - .5) * .055) * lens;
    float bevel = 1. - smoothstep(.001, .006, abs(a - .126));
    color = texture2D(frame, uv - shift).rgb + ice * (.09 + .46 * bevel);
    alpha = lens;
  } else if (mode == 2) {
    vec2 h = vec2(px.x * 1.5, 0.);
    vec2 v = vec2(0., px.y * 1.5);
    float edge = length(vec2(luma(uv+h) - luma(uv-h), luma(uv+v) - luma(uv-v)));
    float line = 1. - smoothstep(0., .006, a);
    color = source.rgb * .32 + mix(ice, pearl, smoothstep(-.1,.1,d))
          * (smoothstep(.035, .34, edge) + .28 * line);
    alpha = band * .94;
  } else {
    // Quantize at fixed scales so cells stay anchored while the wave moves.
    vec2 cell = vec2(14.);
    vec2 index = floor(uv * size / cell);
    float jitter = fract(sin(dot(index, vec2(41.3, 71.9))) * 951.7);
    float wave = abs(uv.x * .78 + uv.y * .22 - mix(-.46, 1.46, phase) + .11 * (jitter - .5));
    vec2 local = abs(fract(uv * size / cell) - .5);
    float grid = smoothstep(.41, .5, max(local.x, local.y));
    color = texture2D(frame, (index + .5) * cell * px).rgb + pearl * (.19 * grid + .07 * jitter);
    alpha = .94 * (1. - smoothstep(.09, .39, wave));
  }
  gl_FragColor = vec4(color, source.a * alpha * fade);
}`;

export function createAnalysisShaders(overlay) {
  const canvas = document.createElement('canvas');
  const buffer = document.createElement('canvas');
  const stage = overlay.parentElement;
  const ctx = buffer.getContext('2d');
  const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false, depth: false });
  if (!gl || !ctx) return null;
  const program = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return null;
  }
  gl.useProgram(program);
  const vertices = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vertices);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW);
  const pos = gl.getAttribLocation(program, 'position');
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos, 2, gl.FLOAT, false, 0, 0);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) {
    gl.texParameteri(gl.TEXTURE_2D, axis, gl.CLAMP_TO_EDGE);
  }
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  const size = gl.getUniformLocation(program, 'size');
  const time = gl.getUniformLocation(program, 'time');
  const mode = gl.getUniformLocation(program, 'mode');
  canvas.className = 'ux-ai-stage__shader';
  overlay.prepend(canvas);
  let id, start, last;
  function tick(now) {
    id = requestAnimationFrame(tick);
    if (now - last < 1000 / 30 - 1) return;
    last = now;
    const w = Math.min(800, stage.clientWidth);
    if (!w) return;
    const h = Math.max(1, Math.round(w * stage.clientHeight / stage.clientWidth));
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = buffer.width = w;
      canvas.height = buffer.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(size, w, h);
    }
    drawCameras(ctx, stage, w, h);
    try {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
    } catch (error) {
      if (error.name !== 'SecurityError') throw error;
      cancelAnimationFrame(id);
      canvas.hidden = true;
      return;
    }
    gl.uniform1f(time, (now - start) / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return {
    show(effect) {
      cancelAnimationFrame(id);
      canvas.dataset.effect = effect;
      gl.uniform1i(mode, { glass: 1, edge: 2, grid: 3 }[effect]);
      start = performance.now();
      last = -Infinity;
      id = requestAnimationFrame(tick);
    },
    destroy() {
      cancelAnimationFrame(id);
      canvas.remove();
      gl.deleteTexture(texture);
      gl.deleteBuffer(vertices);
      gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
