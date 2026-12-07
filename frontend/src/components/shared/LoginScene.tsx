/*!
 * WorkNex — Workforce Management, Simplified.
 * Copyright (c) 2026 Anurag Handique. All rights reserved.
 * Proprietary and confidential. Unauthorized copying, rebranding or
 * redistribution of this file is strictly prohibited. See LICENSE.
 */

import * as React from 'react';
import * as THREE from 'three';

/**
 * Interactive particle field for the sign-in brand panel. Thousands of small
 * dashes float in a loose grid; around the cursor they lift away, turn to face
 * outward and light up in the brand gradient, forming a living ring. When the
 * cursor is elsewhere the ring drifts on its own; a click sends out a pulse.
 * Rendered as one GPU point cloud, lazy-loaded so three.js stays out of the
 * main bundle.
 */

const VERTEX = /* glsl */ `
uniform vec2  uMouse;
uniform float uTime;
uniform float uRadius;
uniform float uPulse;
uniform float uIntro;
uniform float uDpr;

attribute float aSeed;

varying float vAngle;
varying float vRing;
varying float vAlpha;
varying vec3  vColor;
varying float vLen;

vec3 palette(float t) {
  // Cyclic brand gradient: indigo -> violet -> pink -> sky -> indigo
  vec3 c0 = vec3(0.388, 0.400, 0.945);
  vec3 c1 = vec3(0.659, 0.333, 0.969);
  vec3 c2 = vec3(0.925, 0.282, 0.600);
  vec3 c3 = vec3(0.220, 0.741, 0.973);
  t = fract(t) * 4.0;
  if (t < 1.0) return mix(c0, c1, t);
  if (t < 2.0) return mix(c1, c2, t - 1.0);
  if (t < 3.0) return mix(c2, c3, t - 2.0);
  return mix(c3, c0, t - 3.0);
}

void main() {
  vec3 p = position;

  // Gentle idle float
  p.x += sin(uTime * 0.6 + aSeed * 6.2831) * 2.5;
  p.y += cos(uTime * 0.5 + aSeed * 12.566) * 2.5;

  vec2 d = p.xy - uMouse;
  float dist = length(d) + 0.0001;
  vec2 dir = d / dist;
  float ang = atan(dir.y, dir.x);

  // Organic, breathing ring radius
  float radius = uRadius * (1.0 + 0.07 * sin(ang * 5.0 + uTime * 1.3) + 0.04 * sin(ang * 9.0 - uTime * 0.9))
               + uPulse * 140.0;

  // Antigravity: points inside the ring are lifted out towards its edge
  float inside = clamp(1.0 - dist / radius, 0.0, 1.0);
  p.xy += dir * inside * radius * 0.55;
  float nd = length(p.xy - uMouse);

  float band = radius * 0.42;
  float ring = exp(-pow((nd - radius) / band, 2.0));

  // Intro: points rise into place
  float intro = smoothstep(0.0, 1.0, uIntro * 1.4 - aSeed * 0.4);
  p.y -= (1.0 - intro) * 60.0;

  vAngle = ang;
  vRing = ring;
  vLen = mix(0.42, 0.95, ring);
  vColor = mix(vec3(0.55, 0.58, 0.78), palette(ang / 6.2831 + uTime * 0.04), smoothstep(0.05, 0.6, ring));
  vAlpha = mix(0.32, 1.0, ring) * intro;

  gl_PointSize = mix(7.0, 15.0, ring) * uDpr;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
varying float vAngle;
varying float vRing;
varying float vAlpha;
varying vec3  vColor;
varying float vLen;

void main() {
  vec2 uv = gl_PointCoord - 0.5;
  uv.y = -uv.y;
  float c = cos(-vAngle), s = sin(-vAngle);
  uv = vec2(uv.x * c - uv.y * s, uv.x * s + uv.y * c);

  // Rounded dash (capsule) pointing away from the cursor
  float w = 0.085;
  float halfLen = 0.5 * vLen;
  vec2 q = vec2(max(abs(uv.x) - (halfLen - w), 0.0), uv.y);
  float sd = length(q) - w;
  float a = smoothstep(0.03, -0.03, sd) * vAlpha;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor, a);
}
`;

export default function LoginScene() {
  const hostRef = React.useRef<HTMLDivElement>(null);
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    } catch {
      return; // No WebGL: the panel's gradient background is the fallback.
    }
    const dpr = Math.min(window.devicePixelRatio, 2);
    renderer.setPixelRatio(dpr);
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    // Orthographic camera in CSS pixels, origin at the panel's centre, y up.
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -10, 10);

    const uniforms = {
      uMouse: { value: new THREE.Vector2(0, 0) },
      uTime: { value: 0 },
      uRadius: { value: 150 },
      uPulse: { value: 0 },
      uIntro: { value: 0 },
      uDpr: { value: dpr },
    };
    const material = new THREE.ShaderMaterial({
      uniforms,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    });

    let geometry = new THREE.BufferGeometry();
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    scene.add(points);

    let width = 1;
    let height = 1;

    const buildField = () => {
      const spacing = 21;
      const cols = Math.ceil(width / spacing) + 2;
      const rows = Math.ceil(height / spacing) + 2;
      const count = cols * rows;
      const pos = new Float32Array(count * 3);
      const seed = new Float32Array(count);
      let i = 0;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          // Loose grid with jitter so it reads as scattered, not tiled
          pos[i * 3] = -width / 2 + (c - 0.5) * spacing + (Math.random() - 0.5) * spacing * 0.9;
          pos[i * 3 + 1] = -height / 2 + (r - 0.5) * spacing + (Math.random() - 0.5) * spacing * 0.9;
          pos[i * 3 + 2] = 0;
          seed[i] = Math.random();
          i++;
        }
      }
      const next = new THREE.BufferGeometry();
      next.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      next.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1));
      points.geometry = next;
      geometry.dispose();
      geometry = next;
    };

    const resize = () => {
      const w = Math.max(1, host.clientWidth);
      const h = Math.max(1, host.clientHeight);
      const changed = Math.abs(w - width) > 40 || Math.abs(h - height) > 40;
      width = w;
      height = h;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      camera.left = -w / 2;
      camera.right = w / 2;
      camera.top = h / 2;
      camera.bottom = -h / 2;
      camera.updateProjectionMatrix();
      uniforms.uRadius.value = Math.max(110, Math.min(w, h) * 0.2);
      if (changed) buildField();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(host);

    // ---- Pointer ------------------------------------------------------------
    const target = new THREE.Vector2();
    let pointerActive = false;
    let lastMove = 0;
    const toLocal = (e: PointerEvent) => {
      const rect = host.getBoundingClientRect();
      return {
        x: e.clientX - rect.left - rect.width / 2,
        y: rect.height / 2 - (e.clientY - rect.top),
        inside: e.clientX >= rect.left && e.clientX <= rect.right && e.clientY >= rect.top && e.clientY <= rect.bottom,
      };
    };
    const onMove = (e: PointerEvent) => {
      const p = toLocal(e);
      pointerActive = p.inside;
      if (p.inside) {
        target.set(p.x, p.y);
        lastMove = performance.now();
      }
    };
    const onDown = (e: PointerEvent) => {
      if (toLocal(e).inside) uniforms.uPulse.value = 1;
    };
    const onLeave = () => (pointerActive = false);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerdown', onDown);
    document.addEventListener('pointerleave', onLeave);

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const clock = new THREE.Clock();
    let raf = 0;
    let first = true;

    const idlePoint = (t: number) =>
      new THREE.Vector2(
        width * 0.2 + Math.cos(t * 0.32) * width * 0.16,
        height * 0.2 + Math.sin(t * 0.47) * height * 0.12,
      );

    // Start the ring at its idle spot so the intro doesn't sweep across.
    uniforms.uMouse.value.copy(idlePoint(0));

    const frame = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      const t = clock.elapsedTime;
      uniforms.uTime.value = reduceMotion ? 0 : t;
      uniforms.uIntro.value = reduceMotion ? 1 : Math.min(1, uniforms.uIntro.value + dt * 0.7);

      const following = pointerActive && performance.now() - lastMove < 4000;
      const goal = following ? target : idlePoint(t);
      uniforms.uMouse.value.lerp(goal, following ? 0.14 : 0.025);
      uniforms.uPulse.value *= 0.94;

      renderer.render(scene, camera);
      if (first) {
        first = false;
        setReady(true);
      }
      if (!reduceMotion) raf = requestAnimationFrame(frame);
    };
    frame();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      document.removeEventListener('pointerleave', onLeave);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return (
    <div
      ref={hostRef}
      aria-hidden
      className="absolute inset-0 transition-opacity duration-700 ease-out"
      style={{ opacity: ready ? 1 : 0 }}
    />
  );
}
