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
uniform float front;
uniform int mode;

float pulse(float d, float width) {
  return exp(-d * d / (width * width));
}

void main() {
  vec4 source = texture2D(frame, uv);
  vec3 color;
  float alpha;
  float fade = smoothstep(0., .12, time);
  if (mode == 1) {
    // The initial ignition settles into a flat white core with a blue penumbra.
    float bounce = smoothstep(1.04, 1.47, time);
    float y = front;
    float flash = pulse(time - .125, .052) + pulse(time - 1.06, .079);
    float d = uv.y - y;
    float luma = dot(source.rgb, vec3(.2126, .7152, .0722));
    float transmission = smoothstep(.065, .47, luma);
    float core = 1. - smoothstep(.022, .035, abs(d) / (1. + flash));
    float wake = pulse(d, .19) * smoothstep(-.02,.04, d * (2. * bounce - 1.));
    vec3 light = vec3(.22,.38,1.) * pulse(d,.066)
               + vec3(.34,.44,.74) * (pulse(d,.115) + .42 * wake)
               + vec3(1.18) * core;
    color = vec3(.012,.022,.046) + source.rgb * (.12 + .24 * wake)
          + light * (.04 + transmission) + vec3(.53,.67,1.) * flash * pulse(d,.38);
    float restore = smoothstep(1.05,1.47,time) * smoothstep(-.06,.09,d);
    alpha = (1. - restore) * (1. - smoothstep(1.46,1.73,time));
  } else if (mode == 2) {
    // A vertical leading edge inverts the picture. The trailing edge restores it.
    float lead = front;
    float tail = mix(-.05, 1.05, smoothstep(.55, 1.72, time));
    float x = uv.x;
    float strip = smoothstep(tail-.012,tail+.012,x) * (1. - smoothstep(lead-.008,lead+.008,x));
    float rim = pulse(x-lead,.003) + .62 * pulse(x-tail,.002);
    vec3 negative = 1. - source.rgb;
    color = mix(source.rgb, negative, strip)
          + vec3(.64,.85,1.) * (1.35 * rim + .28 * pulse(x-lead,.04));
    alpha = 1. - smoothstep(1.70,1.78,time);
  } else {
    vec2 px = 1. / size;
    vec3 pearl = vec3(1., .93, .78);
    float phase = fract(time / 2.65);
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
  const front = gl.getUniformLocation(program, 'front');
  const mode = gl.getUniformLocation(program, 'mode');
  canvas.className = 'ux-ai-stage__shader';
  overlay.prepend(canvas);
  let id, start, last, duration, frameInterval, onScan;
  function smooth(a, b, t) {
    const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
    return x * x * (3 - 2 * x);
  }
  function stop() {
    cancelAnimationFrame(id);
    canvas.hidden = true;
    onScan = null;
  }
  function tick(now) {
    if (now - start >= duration) {
      onScan?.(1, 1, true);
      stop();
      return;
    }
    id = requestAnimationFrame(tick);
    if (now - last < frameInterval) return;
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
      onScan?.(1, 1, true);
      stop();
      return;
    }
    const t = Math.max(0, (now - start) / 1000);
    if (onScan) {
      const flash = canvas.dataset.effect === 'flash';
      const progress = flash ? smooth(.09, 1.04, t) : smooth(.03, 1.08, t);
      const position = flash ? .035 + .93 * (progress - smooth(1.04, 1.47, t)) : 1.1 * progress - .05;
      gl.uniform1f(front, position);
      onScan(progress, position, false);
    }
    gl.uniform1f(time, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return {
    stop,
    show(effect, update) {
      onScan = update;
      cancelAnimationFrame(id);
      canvas.dataset.effect = effect;
      canvas.hidden = false;
      duration = effect === 'grid' ? Infinity : 1800;
      frameInterval = 1000 / (effect === 'grid' ? 30 : 60) - 1;
      gl.uniform1i(mode, { flash: 1, negative: 2, grid: 3 }[effect]);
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
