import React, { useEffect, useRef } from 'react';

export interface InteractiveWaterRippleProps {
  /** Path or URL to your background image (e.g. "/hero-bg.png") */
  imageUrl: string;
  /** 0 = full-screen ripple, 0.52 = only ripple bottom water half */
  horizonY?: number;
  /** Wave damping: 0.980 (faster fade) to 0.994 (longer, silkier ripples) */
  damping?: number;
  /** Refraction distortion intensity */
  refraction?: number;
  /** Auto-emit a circular ripple every N ms (set 0 to disable) */
  autoRippleIntervalMs?: number;
  /** Normalized [x, y] origin for auto-ripple (0..1, y=0 bottom, y=1 top) */
  autoRippleOrigin?: [number, number];
  className?: string;
}

const VERTEX_SHADER = `#version 300 es
in vec2 aPosition;
out vec2 vUv;
void main() {
  vUv = aPosition * 0.5 + 0.5;
  gl_Position = vec4(aPosition, 0.0, 1.0);
}
`;

const DROP_FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform sampler2D uWater;
uniform vec2 uCenter;
uniform float uRadius;
uniform float uStrength;
uniform float uAspect;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec4 info = texture(uWater, vUv);
  vec2 diff = vUv - uCenter;
  diff.x *= uAspect;
  float dist = length(diff);
  float drop = max(0.0, 1.0 - dist / uRadius);
  drop = 0.5 - cos(drop * 3.14159265) * 0.5;
  info.r += drop * uStrength;
  fragColor = info;
}
`;

const UPDATE_FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform sampler2D uWater;
uniform vec2 uDelta;
uniform float uDamping;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec4 info = texture(uWater, vUv);
  vec2 dx = vec2(uDelta.x, 0.0);
  vec2 dy = vec2(0.0, uDelta.y);
  float average = (
    texture(uWater, vUv - dx).r +
    texture(uWater, vUv - dy).r +
    texture(uWater, vUv + dx).r +
    texture(uWater, vUv + dy).r
  ) * 0.25;
  info.g += (average - info.r) * 2.0;
  info.g *= uDamping;
  info.r += info.g;
  // Softly dampen edges and clamp peak height so waves stay glassy and never blow out
  float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  float wallFade = smoothstep(0.0, 0.05, edge);
  info.r = clamp(info.r * wallFade, -0.22, 0.22);
  info.g = clamp(info.g * wallFade, -0.14, 0.14);
  fragColor = info;
}
`;

const NORMAL_FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform sampler2D uWater;
uniform vec2 uDelta;
in vec2 vUv;
out vec4 fragColor;
void main() {
  vec4 info = texture(uWater, vUv);
  float dhx = texture(uWater, vec2(vUv.x + uDelta.x, vUv.y)).r - info.r;
  float dhy = texture(uWater, vec2(vUv.x, vUv.y + uDelta.y)).r - info.r;
  // Proper horizontal spacing factor so ripples are clearly readable, glassy, and smooth without blowing out
  vec3 dx = vec3(uDelta.x * 12.0, dhx, 0.0);
  vec3 dy = vec3(0.0, dhy, uDelta.y * 12.0);
  vec3 n = normalize(cross(dy, dx));
  info.ba = n.xz;
  fragColor = info;
}
`;

const RENDER_FRAGMENT_SHADER = `#version 300 es
precision highp float;
uniform sampler2D uWater;
uniform sampler2D uImage;
uniform vec2 uResolution;
uniform vec2 uImageResolution;
uniform float uHorizonY;
uniform float uRefraction;
in vec2 vUv;
out vec4 fragColor;

vec2 getCoverUv(vec2 uv, vec2 res, vec2 imgRes) {
  float screenRatio = res.x / max(res.y, 1.0);
  float imgRatio = imgRes.x / max(imgRes.y, 1.0);
  vec2 scale = vec2(1.0);
  if (screenRatio > imgRatio) {
    scale.y = imgRatio / screenRatio;
  } else {
    scale.x = screenRatio / imgRatio;
  }
  return (uv - 0.5) * scale + 0.5;
}

void main() {
  vec4 info = texture(uWater, vUv);
  // Flip Y for HTML image texture orientation (0 = top of image, 1 = bottom of image)
  vec2 baseUv = getCoverUv(vec2(vUv.x, 1.0 - vUv.y), uResolution, uImageResolution);

  // Restrict ripple & refraction strictly to the WATER region below the horizon line in image UV space
  float mask = 1.0;
  if (uHorizonY > 0.001) {
    mask = smoothstep(uHorizonY - 0.008, uHorizonY + 0.018, baseUv.y);
  }

  vec2 slope = info.ba * mask;
  vec2 offset = slope * uRefraction;
  // Never sample above the horizon line when refracting water pixels near the edge
  float minY = uHorizonY > 0.001 ? max(0.002, uHorizonY + 0.002) : 0.002;
  vec2 refractUv = vec2(
    clamp(baseUv.x + offset.x, 0.002, 0.998),
    clamp(baseUv.y + offset.y, minY, 0.998)
  );
  // Blend cleanly back to unrefracted baseUv right at the horizon
  vec2 finalUv = mix(baseUv, refractUv, mask);

  // Delicate chromatic shimmer across wave crests
  float r = texture(uImage, clamp(finalUv + offset * 0.04, 0.002, 0.998)).r;
  float g = texture(uImage, finalUv).g;
  float b = texture(uImage, clamp(finalUv - offset * 0.04, 0.002, 0.998)).b;
  vec3 color = vec3(r, g, b);

  // Clear glassy specular highlight & gentle water trough shading strictly in water region
  vec3 normal = normalize(vec3(slope.x * 1.9, 1.0, slope.y * 1.9));
  vec3 viewDir = vec3(0.0, 1.0, 0.0);
  vec3 lightDir = normalize(vec3(0.55, 0.72, -0.42));
  vec3 halfDir = normalize(lightDir + viewDir);
  float spec = pow(max(dot(normal, halfDir), 0.0), 52.0);
  float sheen = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.6);
  float crestShade = clamp(dot(slope, lightDir.xz) * 1.5, -0.14, 0.18);

  color += vec3(1.0, 0.99, 0.96) * spec * 0.28 * mask;
  color += vec3(0.84, 0.97, 1.0) * sheen * 0.09 * mask;
  color *= (1.0 + crestShade * 0.14 * mask);

  fragColor = vec4(color, 1.0);
}
`;

function compileShader(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.warn('[InteractiveWaterRipple] Shader compile error:', gl.getShaderInfoLog(shader));
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

function createProgram(gl: WebGL2RenderingContext, vsSrc: string, fsSrc: string): WebGLProgram | null {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  if (!vs || !fs) return null;
  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    console.warn('[InteractiveWaterRipple] Program link error:', gl.getProgramInfoLog(prog));
    gl.deleteProgram(prog);
    return null;
  }
  return prog;
}

function createFallbackSkyCanvas(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = 1600;
  c.height = 900;
  const ctx = c.getContext('2d');
  if (ctx) {
    const bg = ctx.createLinearGradient(0, 0, 0, c.height);
    bg.addColorStop(0, '#9df9ef');
    bg.addColorStop(0.38, '#e3fbf6');
    bg.addColorStop(0.50, '#f7fcfb');
    bg.addColorStop(0.68, '#b9f0f4');
    bg.addColorStop(1, '#68dceb');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, c.width, c.height);

    const pinkLeft = ctx.createRadialGradient(180, 260, 40, 180, 260, 560);
    pinkLeft.addColorStop(0, 'rgba(255, 168, 182, 0.85)');
    pinkLeft.addColorStop(1, 'rgba(255, 168, 182, 0)');
    ctx.fillStyle = pinkLeft;
    ctx.fillRect(0, 0, c.width, c.height);

    const sunRight = ctx.createRadialGradient(1420, 280, 30, 1420, 280, 620);
    sunRight.addColorStop(0, 'rgba(255, 248, 210, 0.92)');
    sunRight.addColorStop(0.45, 'rgba(237, 247, 86, 0.25)');
    sunRight.addColorStop(1, 'rgba(237, 247, 86, 0)');
    ctx.fillStyle = sunRight;
    ctx.fillRect(0, 0, c.width, c.height);
  }
  return c;
}

export const InteractiveWaterRipple: React.FC<InteractiveWaterRippleProps> = ({
  imageUrl,
  horizonY = 0.63,
  damping = 0.982,
  refraction = 0.032,
  autoRippleIntervalMs = 6000,
  autoRippleOrigin = [0.5, 0.22],
  className = '',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
    if (!gl) return;

    // Enable half-float / float render targets cleanly (with RGBA8 fallback if unsupported)
    const extColorFloat = gl.getExtension('EXT_color_buffer_float');
    const extLinearFloat = gl.getExtension('OES_texture_float_linear');
    const internalFormat = extColorFloat ? gl.RGBA16F : gl.RGBA8;
    const texType = extColorFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
    const filter = !extColorFloat || extLinearFloat ? gl.LINEAR : gl.NEAREST;

    const dropProg = createProgram(gl, VERTEX_SHADER, DROP_FRAGMENT_SHADER);
    const updateProg = createProgram(gl, VERTEX_SHADER, UPDATE_FRAGMENT_SHADER);
    const normalProg = createProgram(gl, VERTEX_SHADER, NORMAL_FRAGMENT_SHADER);
    const renderProg = createProgram(gl, VERTEX_SHADER, RENDER_FRAGMENT_SHADER);
    if (!dropProg || !updateProg || !normalProg || !renderProg) return;

    // Fullscreen quad VAO
    const quadVao = gl.createVertexArray();
    gl.bindVertexArray(quadVao);
    const quadBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // Ping-pong heightfield simulation FBOs
    const simSize = 256;
    const createTarget = () => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFormat, simSize, simSize, 0, gl.RGBA, texType, null);
      const fb = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      return { tex, fb };
    };

    let targetA = createTarget();
    let targetB = createTarget();
    const swapTargets = () => {
      const tmp = targetA;
      targetA = targetB;
      targetB = tmp;
    };

    // Background image texture (initialized immediately with pastel fallback so frame 1 is never blank)
    const imgTex = gl.createTexture();
    let imgWidth = 1600;
    let imgHeight = 900;
    const uploadSource = (source: HTMLImageElement | HTMLCanvasElement, w: number, h: number) => {
      imgWidth = w || 1600;
      imgHeight = h || 900;
      gl.bindTexture(gl.TEXTURE_2D, imgTex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    };
    uploadSource(createFallbackSkyCanvas(), 1600, 900);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!disposed) {
        uploadSource(img, img.naturalWidth, img.naturalHeight);
      }
    };
    img.src = imageUrl;

    const uDelta = [1 / simSize, 1 / simSize];

    const dropLocs = {
      uWater: gl.getUniformLocation(dropProg, 'uWater'),
      uCenter: gl.getUniformLocation(dropProg, 'uCenter'),
      uRadius: gl.getUniformLocation(dropProg, 'uRadius'),
      uStrength: gl.getUniformLocation(dropProg, 'uStrength'),
      uAspect: gl.getUniformLocation(dropProg, 'uAspect'),
    };
    const updateLocs = {
      uWater: gl.getUniformLocation(updateProg, 'uWater'),
      uDelta: gl.getUniformLocation(updateProg, 'uDelta'),
      uDamping: gl.getUniformLocation(updateProg, 'uDamping'),
    };
    const normalLocs = {
      uWater: gl.getUniformLocation(normalProg, 'uWater'),
      uDelta: gl.getUniformLocation(normalProg, 'uDelta'),
    };
    const renderLocs = {
      uWater: gl.getUniformLocation(renderProg, 'uWater'),
      uImage: gl.getUniformLocation(renderProg, 'uImage'),
      uResolution: gl.getUniformLocation(renderProg, 'uResolution'),
      uImageResolution: gl.getUniformLocation(renderProg, 'uImageResolution'),
      uHorizonY: gl.getUniformLocation(renderProg, 'uHorizonY'),
      uRefraction: gl.getUniformLocation(renderProg, 'uRefraction'),
    };

    const addDrop = (nx: number, ny: number, radius: number, strength: number) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, targetB.fb);
      gl.viewport(0, 0, simSize, simSize);
      gl.useProgram(dropProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, targetA.tex);
      gl.uniform1i(dropLocs.uWater, 0);
      gl.uniform2f(dropLocs.uCenter, nx, ny);
      gl.uniform1f(dropLocs.uRadius, radius);
      gl.uniform1f(dropLocs.uStrength, strength);
      gl.uniform1f(dropLocs.uAspect, canvas.width / Math.max(canvas.height, 1));
      gl.bindVertexArray(quadVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      swapTargets();
    };

    const stepSimulation = () => {
      // 1) Update wave height & velocity
      gl.bindFramebuffer(gl.FRAMEBUFFER, targetB.fb);
      gl.viewport(0, 0, simSize, simSize);
      gl.useProgram(updateProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, targetA.tex);
      gl.uniform1i(updateLocs.uWater, 0);
      gl.uniform2f(updateLocs.uDelta, uDelta[0], uDelta[1]);
      gl.uniform1f(updateLocs.uDamping, damping);
      gl.bindVertexArray(quadVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      swapTargets();

      // 2) Update surface normals
      gl.bindFramebuffer(gl.FRAMEBUFFER, targetB.fb);
      gl.viewport(0, 0, simSize, simSize);
      gl.useProgram(normalProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, targetA.tex);
      gl.uniform1i(normalLocs.uWater, 0);
      gl.uniform2f(normalLocs.uDelta, uDelta[0], uDelta[1]);
      gl.bindVertexArray(quadVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      swapTargets();
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(window.innerWidth * dpr));
      canvas.height = Math.max(1, Math.floor(window.innerHeight * dpr));
    };
    resize();
    window.addEventListener('resize', resize, { passive: true });

    const isOverWater = (clientX: number, clientY: number) => {
      if (horizonY <= 0.001) return true;
      const nx = clientX / Math.max(window.innerWidth, 1);
      const nyTop = clientY / Math.max(window.innerHeight, 1);
      const screenRatio = canvas.width / Math.max(canvas.height, 1);
      const imgRatio = imgWidth / Math.max(imgHeight, 1);
      const scaleY = screenRatio > imgRatio ? imgRatio / screenRatio : 1;
      const imgUvY = (nyTop - 0.5) * scaleY + 0.5;
      void nx;
      return imgUvY >= horizonY - 0.008;
    };

    let lastDropTime = 0;
    let lastPx = -999;
    let lastPy = -999;
    const onPointerMove = (e: PointerEvent) => {
      if (!isOverWater(e.clientX, e.clientY)) return;
      const now = performance.now();
      if (now - lastDropTime < 28) return;
      const dx = e.clientX - lastPx;
      const dy = e.clientY - lastPy;
      if (dx * dx + dy * dy < 64) return; // Require >= 8px movement for lively yet calm trail
      lastDropTime = now;
      lastPx = e.clientX;
      lastPy = e.clientY;
      const nx = e.clientX / Math.max(window.innerWidth, 1);
      const ny = 1 - e.clientY / Math.max(window.innerHeight, 1);
      addDrop(nx, ny, 0.028, 0.018);
    };
    const onPointerDown = (e: PointerEvent) => {
      if (!isOverWater(e.clientX, e.clientY)) return;
      const nx = e.clientX / Math.max(window.innerWidth, 1);
      const ny = 1 - e.clientY / Math.max(window.innerHeight, 1);
      addDrop(nx, ny, 0.046, 0.072);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerdown', onPointerDown, { passive: true });

    // Only emit automatic welcome/periodic circles when autoRippleIntervalMs > 0
    if (autoRippleIntervalMs > 0) {
      addDrop(autoRippleOrigin[0], autoRippleOrigin[1], 0.044, 0.046);
    }

    let lastAutoRipple = performance.now();
    let rafId = 0;
    let disposed = false;

    const render = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(render);

      if (autoRippleIntervalMs > 0 && now - lastAutoRipple >= autoRippleIntervalMs) {
        lastAutoRipple = now;
        addDrop(autoRippleOrigin[0], autoRippleOrigin[1], 0.042, 0.042);
      }

      stepSimulation();

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(renderProg);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, targetA.tex);
      gl.uniform1i(renderLocs.uWater, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, imgTex);
      gl.uniform1i(renderLocs.uImage, 1);
      gl.uniform2f(renderLocs.uResolution, canvas.width, canvas.height);
      gl.uniform2f(renderLocs.uImageResolution, imgWidth, imgHeight);
      gl.uniform1f(renderLocs.uHorizonY, horizonY);
      gl.uniform1f(renderLocs.uRefraction, refraction);
      gl.bindVertexArray(quadVao);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    };

    rafId = requestAnimationFrame(render);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerdown', onPointerDown);
      gl.deleteTexture(targetA.tex);
      gl.deleteFramebuffer(targetA.fb);
      gl.deleteTexture(targetB.tex);
      gl.deleteFramebuffer(targetB.fb);
      gl.deleteTexture(imgTex);
      gl.deleteBuffer(quadBuf);
      gl.deleteVertexArray(quadVao);
      gl.deleteProgram(dropProg);
      gl.deleteProgram(updateProg);
      gl.deleteProgram(normalProg);
      gl.deleteProgram(renderProg);
    };
  }, [imageUrl, horizonY, damping, refraction, autoRippleIntervalMs, autoRippleOrigin[0], autoRippleOrigin[1]]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`fixed inset-0 w-full h-full z-0 pointer-events-none block ${className}`}
    />
  );
};
