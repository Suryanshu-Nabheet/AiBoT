/**
 * AiBoT - AI-Powered Platform
 * Copyright (c) 2026 Suryanshu Nabheet
 * Licensed under MIT with Additional Commercial Terms
 * See LICENSE file for details
 */

"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { cn } from "@/lib/utils";

export type VoiceOrbState = "idle" | "listening" | "thinking" | "speaking";

interface VoicePoweredOrbProps {
  state: VoiceOrbState;
  /** Mutable audio amplitude ref (0–1) read at 60fps without React re-renders. */
  audioLevelRef?: MutableRefObject<number>;
  isDark?: boolean;
  onClick?: () => void;
  ariaLabel?: string;
  className?: string;
}

const VERTEX_SHADER = `
  attribute vec2 aPosition;
  varying vec2 vUv;
  void main() {
    vUv = aPosition * 0.5 + 0.5;
    gl_Position = vec4(aPosition, 0.0, 1.0);
  }
`;

// Fluid iridescent GLSL orb inspired by voice-powered WebGL shader orbs.
const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform float uRot;
  uniform float uEnergy;
  uniform float uLightMode;
  uniform vec3 uColorA;
  uniform vec3 uColorB;
  uniform vec3 uColorC;

  // Compact 3D simplex noise (Ashima Arts)
  vec3 hash33(vec3 p3) {
    p3 = fract(p3 * vec3(0.1031, 0.11369, 0.13787));
    p3 += dot(p3, p3.yxz + 19.19);
    return -1.0 + 2.0 * fract(vec3(
      p3.x + p3.y,
      p3.x + p3.z,
      p3.y + p3.z
    ) * p3.zyx);
  }

  float snoise3(vec3 p) {
    const float K1 = 0.333333333;
    const float K2 = 0.166666667;
    vec3 i = floor(p + (p.x + p.y + p.z) * K1);
    vec3 d0 = p - (i - (i.x + i.y + i.z) * K2);
    vec3 e = step(vec3(0.0), d0 - d0.yzx);
    vec3 i1 = e * (1.0 - e.zxy);
    vec3 i2 = 1.0 - e.zxy * (1.0 - e);
    vec3 d1 = d0 - (i1 - K2);
    vec3 d2 = d0 - (i2 - K1);
    vec3 d3 = d0 - 0.5;
    vec4 h = max(0.6 - vec4(dot(d0, d0), dot(d1, d1), dot(d2, d2), dot(d3, d3)), 0.0);
    vec4 n = h * h * h * h * vec4(
      dot(d0, hash33(i)),
      dot(d1, hash33(i + i1)),
      dot(d2, hash33(i + i2)),
      dot(d3, hash33(i + 1.0))
    );
    return dot(vec4(31.316), n);
  }

  float light1(float intensity, float attenuation, float dist) {
    return intensity / (1.0 + dist * attenuation);
  }

  float light2(float intensity, float attenuation, float dist) {
    return intensity / (1.0 + dist * dist * attenuation);
  }

  void main() {
    vec2 centered = (vUv - 0.5) * 2.0;

    // Gentle rotation driven by accumulated velocity
    float s = sin(uRot);
    float c = cos(uRot);
    vec2 uv = vec2(c * centered.x - s * centered.y, s * centered.x + c * centered.y);

    float r = length(uv);
    float invR = r > 0.0001 ? 1.0 / r : 0.0;
    float ang = atan(uv.y, uv.x);

    // Organic voice-reactive surface warping
    float n1 = snoise3(vec3(uv * 1.15, uTime * 0.42));
    float n2 = snoise3(vec3(uv * 2.1 - n1 * 0.35, uTime * 0.55 + 4.2));
    float ripple = sin(ang * 3.0 + uTime * 1.6) * 0.018 * uEnergy;
    float warped = r + (n1 * 0.055 + n2 * 0.028) * (0.45 + uEnergy * 0.95) + ripple;

    // Iridescent inner ring radius reacts smoothly to voice energy
    float innerRadius = 0.56 - uEnergy * 0.04;
    float r0 = mix(innerRadius, 1.0, 0.42);
    float d0 = distance(uv, (r0 * invR) * uv);
    float v0 = light1(1.0 + uEnergy * 0.25, 10.5 - uEnergy * 2.2, d0);
    v0 *= smoothstep(r0 * 1.08, r0, warped);

    // Flowing angular gradient across three harmonious hues
    float cl = cos(ang + uTime * 1.3 + n1 * 1.1) * 0.5 + 0.5;
    float cl2 = sin(ang * 2.0 - uTime * 0.9 + n2 * 0.8) * 0.5 + 0.5;
    vec3 col = mix(uColorA, uColorB, cl);
    col = mix(col, uColorC, cl2 * 0.55);

    // Orbiting specular highlight inside the shell
    float a = uTime * -0.95;
    vec2 pos = vec2(cos(a), sin(a)) * (r0 * 0.92);
    float d = distance(uv, pos);
    float v1 = light2(1.45 + uEnergy * 0.65, 5.2, d);
    v1 *= light1(1.0, 42.0, d0);

    // Crisp outer rim + silky translucent interior fill
    float outerMask = smoothstep(0.98, 0.82, warped);
    float innerFill = smoothstep(0.86, 0.0, warped);
    float rim = smoothstep(0.64, 0.78, warped) * smoothstep(0.96, 0.76, warped);

    // Second soft fluid swirl inside the core (ChatGPT-inspired atmospheric depth)
    float coreSwirl = snoise3(vec3(uv * 1.65 + vec2(0.0, -uTime * 0.25), uTime * 0.35 + 9.0));
    vec3 coreColor = mix(uColorC, uColorA, smoothstep(-0.6, 0.7, coreSwirl));
    vec3 shellGlow = col * (v0 * 1.15 + rim * (0.65 + uEnergy * 0.45)) + vec3(1.0) * v1 * 0.42;

    // Combine shell, soft atmospheric core, and outer aura
    float aura = smoothstep(1.0, 0.52, r) * (0.22 + uEnergy * 0.14);
    vec3 darkFinal = coreColor * innerFill * (0.38 + uEnergy * 0.26)
                   + shellGlow * outerMask
                   + mix(uColorA, uColorB, 0.5) * aura * 0.45;
    float darkAlpha = clamp(
      innerFill * 0.68 + v0 * 0.95 + rim * 0.8 + v1 * 0.5 + aura * 0.55,
      0.0,
      1.0
    );

    // Light mode: pearlescent, rich pastel-to-saturated glass sphere
    vec3 lightCore = mix(vec3(0.96, 0.97, 1.0), coreColor, 0.42 + uEnergy * 0.22);
    vec3 lightShell = mix(col, mix(uColorA, uColorB, 0.5), 0.25) * (0.78 + v1 * 0.35);
    vec3 lightFinal = mix(lightCore, lightShell, clamp(v0 * 0.85 + rim * 0.72 + (1.0 - innerFill) * 0.35, 0.0, 1.0));
    float lightAlpha = clamp(
      smoothstep(0.99, 0.72, warped) * (0.86 + uEnergy * 0.1) + aura * 0.35,
      0.0,
      1.0
    );

    vec3 rgb = mix(darkFinal, lightFinal, uLightMode);
    float alpha = mix(darkAlpha, lightAlpha, uLightMode);

    // Edge vignette so quad borders are never visible
    alpha *= smoothstep(1.0, 0.86, r);
    gl_FragColor = vec4(rgb * alpha, alpha);
  }
`;

function compileShader(
  gl: WebGLRenderingContext,
  type: number,
  source: string,
): WebGLShader | null {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

const STATE_PALETTES: Record<
  VoiceOrbState,
  {
    a: [number, number, number];
    b: [number, number, number];
    c: [number, number, number];
    speed: number;
    baseEnergy: number;
    scale: number;
  }
> = {
  idle: {
    a: [0.38, 0.46, 0.96],
    b: [0.22, 0.74, 0.98],
    c: [0.56, 0.36, 0.96],
    speed: 0.24,
    baseEnergy: 0.1,
    scale: 1.0,
  },
  listening: {
    a: [0.16, 0.68, 1.0],
    b: [0.06, 0.86, 0.92],
    c: [0.46, 0.42, 1.0],
    speed: 0.55,
    baseEnergy: 0.32,
    scale: 1.04,
  },
  thinking: {
    a: [0.58, 0.32, 0.98],
    b: [0.82, 0.34, 0.94],
    c: [0.32, 0.54, 1.0],
    speed: 1.25,
    baseEnergy: 0.48,
    scale: 0.98,
  },
  speaking: {
    a: [0.22, 0.56, 1.0],
    b: [0.16, 0.88, 0.96],
    c: [0.62, 0.38, 0.98],
    speed: 0.78,
    baseEnergy: 0.42,
    scale: 1.05,
  },
};

export function VoicePoweredOrb({
  state,
  audioLevelRef,
  isDark = true,
  onClick,
  ariaLabel = "Voice orb",
  className,
}: VoicePoweredOrbProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef<VoiceOrbState>(state);
  const isDarkRef = useRef<boolean>(isDark);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    isDarkRef.current = isDark;
  }, [isDark]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      powerPreference: "high-performance",
    });

    if (!gl) {
      setWebglFailed(true);
      return;
    }

    const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SHADER);
    const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER);
    if (!vs || !fs) {
      setWebglFailed(true);
      return;
    }

    const program = gl.createProgram();
    if (!program) {
      setWebglFailed(true);
      return;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      setWebglFailed(true);
      return;
    }

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW,
    );

    const aPosition = gl.getAttribLocation(program, "aPosition");
    gl.enableVertexAttribArray(aPosition);
    gl.vertexAttribPointer(aPosition, 2, gl.FLOAT, false, 0, 0);

    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const uniforms = {
      uTime: gl.getUniformLocation(program, "uTime"),
      uRot: gl.getUniformLocation(program, "uRot"),
      uEnergy: gl.getUniformLocation(program, "uEnergy"),
      uLightMode: gl.getUniformLocation(program, "uLightMode"),
      uColorA: gl.getUniformLocation(program, "uColorA"),
      uColorB: gl.getUniformLocation(program, "uColorB"),
      uColorC: gl.getUniformLocation(program, "uColorC"),
    };

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const size = Math.max(1, Math.round(Math.min(rect.width, rect.height)));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let rafId = 0;
    let lastTs = performance.now();
    let elapsed = 0;
    let rot = 0;
    let energy = STATE_PALETTES[stateRef.current].baseEnergy;
    let scale = STATE_PALETTES[stateRef.current].scale;
    let lightMode = isDarkRef.current ? 0 : 1;
    const colorA = [...STATE_PALETTES[stateRef.current].a] as [
      number,
      number,
      number,
    ];
    const colorB = [...STATE_PALETTES[stateRef.current].b] as [
      number,
      number,
      number,
    ];
    const colorC = [...STATE_PALETTES[stateRef.current].c] as [
      number,
      number,
      number,
    ];

    const lerp = (from: number, to: number, t: number) =>
      from + (to - from) * t;

    const frame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;

      const currentState = stateRef.current;
      const target = STATE_PALETTES[currentState];
      const liveLevel = Math.max(0, Math.min(1, audioLevelRef?.current ?? 0));

      let targetEnergy = target.baseEnergy;
      if (currentState === "listening") {
        targetEnergy = Math.min(1, target.baseEnergy + liveLevel * 0.85);
      } else if (currentState === "speaking") {
        // Smooth natural voice cadence oscillation
        const cadence =
          0.5 +
          0.32 * Math.sin(elapsed * 6.5) +
          0.18 * Math.sin(elapsed * 11.2 + 1.1);
        targetEnergy = Math.min(1, 0.25 + cadence * 0.58);
      } else if (currentState === "thinking") {
        targetEnergy = 0.42 + 0.14 * Math.sin(elapsed * 3.1);
      }

      const smooth = 1 - Math.exp(-dt * 5.5);
      const fastSmooth = 1 - Math.exp(-dt * 12);

      energy = lerp(energy, targetEnergy, fastSmooth);
      const targetScale =
        target.scale +
        (currentState === "listening" ? liveLevel * 0.1 : 0) +
        (currentState === "speaking" ? energy * 0.065 : 0);
      scale = lerp(scale, targetScale, fastSmooth);
      lightMode = lerp(lightMode, isDarkRef.current ? 0 : 1, smooth);

      for (let i = 0; i < 3; i += 1) {
        colorA[i] = lerp(colorA[i], target.a[i], smooth);
        colorB[i] = lerp(colorB[i], target.b[i], smooth);
        colorC[i] = lerp(colorC[i], target.c[i], smooth);
      }

      if (!prefersReducedMotion) {
        elapsed += dt * (0.85 + energy * 0.75);
        rot += dt * (target.speed + energy * 0.65);
      }

      canvas.style.transform = `scale(${scale.toFixed(4)})`;

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uniforms.uTime, elapsed);
      gl.uniform1f(uniforms.uRot, rot);
      gl.uniform1f(uniforms.uEnergy, energy);
      gl.uniform1f(uniforms.uLightMode, lightMode);
      gl.uniform3fv(uniforms.uColorA, colorA);
      gl.uniform3fv(uniforms.uColorB, colorB);
      gl.uniform3fv(uniforms.uColorC, colorC);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      observer.disconnect();
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
      gl.deleteShader(vs);
      gl.deleteShader(fs);
    };
  }, [audioLevelRef]);

  const glowClass =
    state === "listening"
      ? "bg-cyan-500/25 dark:bg-cyan-400/25"
      : state === "thinking"
        ? "bg-violet-500/25 dark:bg-violet-400/25"
        : state === "speaking"
          ? "bg-blue-500/25 dark:bg-blue-400/25"
          : "bg-indigo-500/15 dark:bg-indigo-400/18";

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={cn(
        "group relative flex aspect-square cursor-pointer items-center justify-center rounded-full bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-4 focus-visible:ring-offset-background",
        className,
      )}
    >
      {/* Soft ambient halo behind the orb */}
      <span
        aria-hidden
        className={cn(
          "pointer-events-none absolute inset-[8%] rounded-full blur-3xl transition-colors duration-700",
          glowClass,
          state !== "idle" && "scale-110",
        )}
      />

      {webglFailed ? (
        <span
          aria-hidden
          className={cn(
            "relative size-[82%] rounded-full shadow-2xl transition-transform duration-500",
            "bg-[radial-gradient(circle_at_30%_30%,#67e8f9_0%,#6366f1_42%,#7c3aed_78%,#1e1b4b_100%)]",
            "dark:bg-[radial-gradient(circle_at_30%_30%,#38bdf8_0%,#6366f1_45%,#9333ea_80%,#09090b_100%)]",
            state !== "idle" && "animate-pulse scale-105",
          )}
        />
      ) : (
        <div
          ref={containerRef}
          className="relative flex size-full items-center justify-center"
        >
          <canvas
            ref={canvasRef}
            className="size-full will-change-transform transition-opacity duration-500"
          />
        </div>
      )}
    </button>
  );
}
