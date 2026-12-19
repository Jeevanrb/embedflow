import React, { useEffect, useRef } from 'react';

interface LavenderSmokeCanvasProps {
  variant?: 'hero' | 'dashboard';
  className?: string;
}

const TRAIL_COUNT = 10;

const VERT_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FRAG_SRC = `
precision highp float;

varying vec2 v_uv;

uniform vec2 u_res;
uniform float u_time;
uniform float u_intensity;
uniform vec4 u_trail[${TRAIL_COUNT}]; // x, y (uv), vx, vy
uniform float u_trailAge[${TRAIL_COUNT}]; // 1.0 = fresh, 0.0 = faded

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.52;
  mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = rot * p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 aspect = vec2(u_res.x / max(u_res.y, 1.0), 1.0);
  vec2 p = (v_uv - 0.5) * aspect;

  // Compute smooth pointer-cut displacement & curl wake across recent pointer trail
  vec2 cutOffset = vec2(0.0);
  float wakeGlow = 0.0;
  float cutParting = 0.0;

  for (int i = 0; i < ${TRAIL_COUNT}; i++) {
    float age = u_trailAge[i];
    if (age > 0.005) {
      vec2 mPos = (u_trail[i].xy - 0.5) * aspect;
      vec2 vel = u_trail[i].zw * aspect;
      float speed = length(vel);
      vec2 dir = speed > 0.0005 ? vel / speed : vec2(0.7071, 0.7071);
      vec2 perp = vec2(-dir.y, dir.x);

      vec2 diff = p - mPos;
      float along = dot(diff, dir);
      float across = dot(diff, perp);

      // Elongated teardrop cut along the pointer's path
      float d2 = (along * along) * 18.0 + (across * across) * 42.0;
      float influence = exp(-d2) * age;

      // Smoothly part smoke sideways & drag wisps across the pointer
      float sideSign = across >= 0.0 ? 1.0 : -1.0;
      float cutStrength = min(1.8, 0.35 + speed * 9.0);
      cutOffset += perp * sideSign * influence * 0.24 * cutStrength;
      cutOffset += dir * influence * 0.14 * min(1.4, speed * 7.0);

      // Subtle crisp rim where the smoke slices open
      float edgeBand = exp(-abs(abs(across) - 0.065) * 42.0) * exp(-along * along * 14.0) * age;
      wakeGlow += edgeBand * min(1.0, 0.35 + speed * 6.0);
      cutParting += influence * min(1.0, 0.25 + speed * 4.5);
    }
  }

  vec2 flowUv = p * 2.15 + cutOffset;

  // Two-stage domain-warped fBm for lush billowing lavender watercolor smoke
  float t = u_time * 0.14;
  vec2 q = vec2(
    fbm(flowUv + vec2(0.0, 0.0) + t * vec2(0.45, 0.28)),
    fbm(flowUv + vec2(5.2, 1.3) + t * vec2(-0.32, 0.41))
  );

  vec2 r = vec2(
    fbm(flowUv + 2.35 * q + vec2(1.7, 9.2) + t * vec2(0.28, -0.22)),
    fbm(flowUv + 2.35 * q + vec2(8.3, 2.8) + t * vec2(-0.24, 0.31))
  );

  float smoke = fbm(flowUv + 2.1 * r);
  // Crisp billowing cloud edges + soft misty gradients
  float wisp = smoothstep(0.20, 0.84, smoke);
  float cloud = smoothstep(0.38, 0.90, smoke * 0.72 + length(r) * 0.36);

  // Lavender-to-pearlescent-white palette matching the reference
  vec3 deepLavender = vec3(0.675, 0.549, 0.957);   // #ac8cf4
  vec3 softLavender = vec3(0.816, 0.733, 0.988);   // #d0bbfc
  vec3 paleLilac    = vec3(0.922, 0.882, 0.996);   // #ebe1fe
  vec3 pearlWhite   = vec3(0.992, 0.988, 1.000);   // #fdfcff

  vec3 col = mix(deepLavender, softLavender, smoothstep(0.15, 0.55, wisp));
  col = mix(col, paleLilac, smoothstep(0.42, 0.80, cloud));
  col = mix(col, pearlWhite, smoothstep(0.64, 0.96, cloud + wakeGlow * 0.35));

  // Parted cut reveals bright pearlescent air underneath, creating a clean slice
  col = mix(col, pearlWhite, clamp(cutParting * 0.55 + wakeGlow * 0.45, 0.0, 0.78));

  // Subtle crystalline dust flecks in lighter smoke regions
  float grain = hash(floor(v_uv * u_res * 0.42) + floor(u_time * 2.0) * 0.01);
  float sparkle = step(0.9965, grain) * smoothstep(0.48, 0.9, cloud) * 0.32;
  col = min(vec3(1.0), col + sparkle);

  // Dashboard variant keeps contrast airy and legible around cards
  col = mix(pearlWhite, col, u_intensity);

  gl_FragColor = vec4(col, 1.0);
}
`;

export function LavenderSmokeCanvas({ variant = 'dashboard', className = '' }: LavenderSmokeCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance',
    });
    if (!gl) return;

    const compile = (type: number, source: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, source);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
    if (!vs || !fs) return;

    const prog = gl.createProgram();
    if (!prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const aPos = gl.getAttribLocation(prog, 'a_pos');
    const uRes = gl.getUniformLocation(prog, 'u_res');
    const uTime = gl.getUniformLocation(prog, 'u_time');
    const uIntensity = gl.getUniformLocation(prog, 'u_intensity');
    const uTrail = gl.getUniformLocation(prog, 'u_trail');
    const uTrailAge = gl.getUniformLocation(prog, 'u_trailAge');

    const trailData = new Float32Array(TRAIL_COUNT * 4);
    const trailAges = new Float32Array(TRAIL_COUNT);
    let head = 0;
    let lastX = 0.5;
    let lastY = 0.5;
    let hasPointer = false;

    const pushPoint = (nx: number, ny: number) => {
      const vx = hasPointer ? nx - lastX : 0;
      const vy = hasPointer ? ny - lastY : 0;
      lastX = nx;
      lastY = ny;
      hasPointer = true;

      const idx = head * 4;
      trailData[idx] = nx;
      trailData[idx + 1] = ny;
      trailData[idx + 2] = vx;
      trailData[idx + 3] = vy;
      trailAges[head] = 1.0;
      head = (head + 1) % TRAIL_COUNT;
    };

    const onPointerMove = (e: PointerEvent) => {
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      const nx = e.clientX / w;
      const ny = 1.0 - e.clientY / h;
      pushPoint(nx, ny);
    };

    const onTouchMove = (e: TouchEvent) => {
      const t = e.touches[0];
      if (!t) return;
      const w = window.innerWidth || 1;
      const h = window.innerHeight || 1;
      pushPoint(t.clientX / w, 1.0 - t.clientY / h);
    };

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.floor(window.innerWidth * dpr));
      const h = Math.max(1, Math.floor(window.innerHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
    };

    resize();
    window.addEventListener('resize', resize, { passive: true });

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    const start = performance.now();
    let prevTime = start;

    const render = (now: number) => {
      const dt = Math.min(0.05, (now - prevTime) / 1000);
      prevTime = now;
      const elapsed = prefersReduced ? 0.5 : (now - start) / 1000;

      for (let i = 0; i < TRAIL_COUNT; i++) {
        if (trailAges[i] > 0) {
          trailAges[i] = Math.max(0, trailAges[i] - dt * 0.95);
        }
      }

      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform1f(uTime, elapsed);
      gl.uniform1f(uIntensity, variant === 'hero' ? 0.96 : 0.72);
      gl.uniform4fv(uTrail, trailData);
      gl.uniform1fv(uTrailAge, trailAges);

      gl.drawArrays(gl.TRIANGLES, 0, 6);

      if (!prefersReduced) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('resize', resize);
      gl.deleteBuffer(buf);
      gl.deleteProgram(prog);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [variant]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none fixed inset-0 w-full h-full z-0 ${className}`}
      style={{
        background:
          'radial-gradient(ellipse at 25% 20%, #d8c7ff 0%, #ede4ff 45%, #f9f7ff 100%)',
      }}
    />
  );
}
