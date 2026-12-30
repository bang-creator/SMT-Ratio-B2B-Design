import { drawCameras } from './step1-media.js';

const PASS_MS = 1000;
const HOLD_MS = 1200;
const NEGATIVE_MS = 2 * PASS_MS + HOLD_MS;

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
uniform bool restoring;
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
    // Both passes travel left to right. Keep the whole picture inverted between them.
    float d = uv.x - front;
    float original = smoothstep(-.008, .008, d);
    if (restoring) original = 1. - original;
    color = mix(1. - source.rgb, source.rgb, original)
          + vec3(.64,.85,1.) * (1.35 * pulse(d,.003) + .28 * pulse(d,.04));
    alpha = 1.;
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
  const restoring = gl.getUniformLocation(program, 'restoring');
  const front = gl.getUniformLocation(program, 'front');
  const mode = gl.getUniformLocation(program, 'mode');
  canvas.className = 'ux-ai-stage__shader';
  overlay.prepend(canvas);
  const tiles = [...stage.querySelectorAll('[data-cam-tile]')];
  let id, start, last, duration, frameInterval, onScan;
  let frozenClip = null;
  let frozenTime = -1;
  function smooth(a, b, t) {
    const x = Math.min(1, Math.max(0, (t - a) / (b - a)));
    return x * x * (3 - 2 * x);
  }
  function stop() {
    cancelAnimationFrame(id);
    canvas.hidden = true;
    frozenClip = null;
    onScan = null;
  }
  function tick(now) {
    if (now - start >= duration || gl.isContextLost()) {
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
      frozenClip = null;
      canvas.width = buffer.width = w;
      canvas.height = buffer.height = h;
      gl.viewport(0, 0, w, h);
      gl.uniform2f(size, w, h);
    }
    // The shader moves over a held frame. Reuse its texture until the feed changes.
    const clip = onScan && stage.dataset.viewMode === 'single'
      ? stage.querySelector('[data-cam-tile][data-active="true"] video.ux-ai-camera-preview') : null;
    const still = clip?.paused && !clip.seeking && clip.readyState >= 2;
    if (!still || clip !== frozenClip || clip.currentTime !== frozenTime) {
      const { ready } = drawCameras(ctx, stage, w, h, tiles);
      try {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
      } catch (error) {
        if (error.name !== 'SecurityError') throw error;
        onScan?.(1, 1, true);
        stop();
        return;
      }
      frozenClip = still && ready ? clip : null;
      frozenTime = frozenClip?.currentTime;
    }
    const t = Math.max(0, (now - start) / 1000);
    if (onScan) {
      let progress, position;
      if (canvas.dataset.effect === 'flash') {
        progress = smooth(.09, 1.04, t);
        position = .035 + .93 * (progress - smooth(1.04, 1.47, t));
      } else {
        const elapsed = t * 1000;
        const restore = elapsed >= PASS_MS + HOLD_MS;
        const pass = smooth(0, PASS_MS, restore ? elapsed - PASS_MS - HOLD_MS : elapsed);
        position = 1.1 * pass - .05;
        // The HUD continues processing while the scan line is offscreen.
        progress = restore ? .6 + .4 * pass : .4 * pass + .2 * smooth(PASS_MS, PASS_MS + HOLD_MS, elapsed);
        gl.uniform1i(restoring, restore ? 1 : 0);
      }
      gl.uniform1f(front, position);
      onScan(progress, position, false);
    }
    gl.uniform1f(time, t);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  return {
    stop,
    show(effect, update) {
      frozenClip = null;
      onScan = update;
      cancelAnimationFrame(id);
      canvas.dataset.effect = effect;
      canvas.hidden = false;
      duration = { grid: Infinity, flash: 1800, negative: NEGATIVE_MS }[effect];
      frameInterval = 1000 / (effect === 'grid' ? 30 : 60) - 1;
      gl.uniform1i(mode, { flash: 1, negative: 2, grid: 3 }[effect]);
      start = performance.now();
      last = -Infinity;
      id = requestAnimationFrame(tick);
    },
    destroy() {
      stop();
      canvas.remove();
      gl.deleteTexture(texture);
      gl.deleteBuffer(vertices);
      gl.deleteProgram(program);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
