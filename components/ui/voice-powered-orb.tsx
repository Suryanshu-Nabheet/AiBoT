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

// Full-volume liquid-cloud sphere inspired by ChatGPT Voice Mode:
// soft billowing cerulean/cobalt/white clouds swirling inside a smooth 3D marble.
const FRAGMENT_SHADER = `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform float uEnergy;
  uniform float uLightMode;
  uniform vec3 uDeep;
  uniform vec3 uMid;
  uniform vec3 uCloud;
  uniform vec3 uHighlight;

  // Hash + smooth 3D value noise for silky painterly cloud folds (no harsh rings)
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + vec3(0.1, 0.2, 0.3));
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);

    return mix(
      mix(
        mix(hash(i + vec3(0, 0, 0)), hash(i + vec3(1, 0, 0)), f.x),
        mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x),
        f.y
      ),
      mix(
        mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x),
        mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x),
        f.y
      ),
      f.z
    );
  }

  float fbm(vec3 p) {
    float v = 0.0;
    float a = 0.5;
    vec3 shift = vec3(100.0);
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.02 + shift;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 p = (vUv - 0.5) * 2.0;
    float radius = 0.86;
    float r = length(p);

    // Subtle soft ambient glow outside the solid sphere
    float halo = exp(-max(r - radius, 0.0) * 6.5) * (0.28 + uEnergy * 0.16);
    float haloDark = halo * (1.0 - uLightMode * 0.65);

    // Soft anti-aliased sphere mask for a silky, weightless silhouette
    float sphereMask = 1.0 - smoothstep(radius - 0.026, radius + 0.012, r);
    if (sphereMask <= 0.001 && haloDark <= 0.002) {
      gl_FragColor = vec4(0.0);
      return;
    }

    // Reconstruct true 3D sphere surface normal for volumetric lighting & wrapping
    vec2 sp = p / radius;
    float sr2 = dot(sp, sp);
    float sz = sqrt(max(0.0, 1.0 - sr2));
    vec3 normal = normalize(vec3(sp, sz));

    // Domain-warped billowing cloud flow on the sphere surface
    float t = uTime;
    vec3 pos = normal * 1.45;
    vec3 warp1 = vec3(
      fbm(pos + vec3(t * 0.22, -t * 0.14, t * 0.1)),
      fbm(pos + vec3(-t * 0.16, t * 0.2, 4.3)),
      fbm(pos + vec3(t * 0.12, t * 0.18, -t * 0.15 + 8.1))
    );
    float cloudA = fbm(pos * 1.15 + warp1 * (1.15 + uEnergy * 0.45) + vec3(0.0, -t * 0.18, t * 0.08));
    float cloudB = fbm(pos * 1.85 - warp1 * 0.9 + vec3(t * 0.14, t * 0.1, 2.7));

    float billow = smoothstep(0.22, 0.78, cloudA);
    float wisps = smoothstep(0.36, 0.88, cloudB);

    // Blend sky base -> vibrant cerulean mid -> soft white cloud wisps
    vec3 col = mix(uDeep, uMid, billow);
    col = mix(col, uCloud, wisps * (0.68 + uEnergy * 0.16));

    // Airy, weightless volumetric lighting (no dark planet rim)
    vec3 lightDir = normalize(vec3(-0.28, 0.46, 0.84));
    float diffuse = clamp(dot(normal, lightDir), 0.0, 1.0);
    col *= mix(0.89, 1.05, diffuse);

    // Soft bright inner rim luminance for the signature frosted sky-orb edge
    float fresnel = pow(1.0 - sz, 2.2);
    col = mix(col, uHighlight, fresnel * (0.58 + uEnergy * 0.12));

    // Delicate glossy highlight near upper center-left
    float spec = pow(clamp(dot(normal, normalize(vec3(-0.24, 0.52, 0.82))), 0.0, 1.0), 8.0);
    col += vec3(1.0) * spec * (0.24 + uEnergy * 0.08);

    // Gentle bottom internal bounce
    float bottomBounce = smoothstep(0.4, -0.9, sp.y) * smoothstep(1.0, 0.2, sr2);
    col += uHighlight * bottomBounce * 0.18;

    vec3 haloColor = mix(uMid, uHighlight, 0.55);
    float outerFade = smoothstep(1.0, 0.84, r);
    float haloAlpha = haloDark * (1.0 - sphereMask) * outerFade;
    vec3 premulRgb = col * sphereMask + haloColor * haloAlpha;
    float finalAlpha = clamp(sphereMask + haloAlpha, 0.0, 1.0);

    // Output already premultiplied (blendFunc ONE, ONE_MINUS_SRC_ALPHA) to avoid dark edge fringes.
    gl_FragColor = vec4(premulRgb, finalAlpha);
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
    deep: [number, number, number];
    mid: [number, number, number];
    cloud: [number, number, number];
    highlight: [number, number, number];
    speed: number;
    baseEnergy: number;
    scale: number;
  }
> = {
  // Iconic ChatGPT-inspired sky & cloud palette
  idle: {
    deep: [0.22, 0.56, 0.94],
    mid: [0.46, 0.78, 0.99],
    cloud: [0.95, 0.98, 1.0],
    highlight: [0.84, 0.94, 1.0],
    speed: 0.42,
    baseEnergy: 0.08,
    scale: 1.0,
  },
  listening: {
    deep: [0.1, 0.52, 0.95],
    mid: [0.3, 0.8, 1.0],
    cloud: [0.97, 0.99, 1.0],
    highlight: [0.76, 0.95, 1.0],
    speed: 0.95,
    baseEnergy: 0.3,
    scale: 1.03,
  },
  thinking: {
    deep: [0.18, 0.42, 0.88],
    mid: [0.44, 0.68, 0.98],
    cloud: [0.9, 0.95, 1.0],
    highlight: [0.74, 0.87, 1.0],
    speed: 1.45,
    baseEnergy: 0.45,
    scale: 0.97,
  },
  speaking: {
    deep: [0.12, 0.54, 0.96],
    mid: [0.38, 0.82, 1.0],
    cloud: [0.98, 0.99, 1.0],
    highlight: [0.84, 0.96, 1.0],
    speed: 1.15,
    baseEnergy: 0.38,
    scale: 1.04,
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
      uEnergy: gl.getUniformLocation(program, "uEnergy"),
      uLightMode: gl.getUniformLocation(program, "uLightMode"),
      uDeep: gl.getUniformLocation(program, "uDeep"),
      uMid: gl.getUniformLocation(program, "uMid"),
      uCloud: gl.getUniformLocation(program, "uCloud"),
      uHighlight: gl.getUniformLocation(program, "uHighlight"),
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
    let energy = STATE_PALETTES[stateRef.current].baseEnergy;
    let scale = STATE_PALETTES[stateRef.current].scale;
    let lightMode = isDarkRef.current ? 0 : 1;
    const deep = [...STATE_PALETTES[stateRef.current].deep] as [
      number,
      number,
      number,
    ];
    const mid = [...STATE_PALETTES[stateRef.current].mid] as [
      number,
      number,
      number,
    ];
    const cloud = [...STATE_PALETTES[stateRef.current].cloud] as [
      number,
      number,
      number,
    ];
    const highlight = [...STATE_PALETTES[stateRef.current].highlight] as [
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
        targetEnergy = Math.min(1, target.baseEnergy + liveLevel * 0.72);
      } else if (currentState === "speaking") {
        const cadence =
          0.5 +
          0.3 * Math.sin(elapsed * 5.2) +
          0.2 * Math.sin(elapsed * 9.1 + 0.9);
        targetEnergy = Math.min(1, 0.2 + cadence * 0.52);
      } else if (currentState === "thinking") {
        targetEnergy = 0.38 + 0.12 * Math.sin(elapsed * 2.8);
      }

      const smooth = 1 - Math.exp(-dt * 4.5);
      const fastSmooth = 1 - Math.exp(-dt * 10);

      energy = lerp(energy, targetEnergy, fastSmooth);
      const targetScale =
        target.scale +
        (currentState === "listening" ? liveLevel * 0.085 : 0) +
        (currentState === "speaking" ? energy * 0.055 : 0);
      scale = lerp(scale, targetScale, fastSmooth);
      lightMode = lerp(lightMode, isDarkRef.current ? 0 : 1, smooth);

      for (let i = 0; i < 3; i += 1) {
        deep[i] = lerp(deep[i], target.deep[i], smooth);
        mid[i] = lerp(mid[i], target.mid[i], smooth);
        cloud[i] = lerp(cloud[i], target.cloud[i], smooth);
        highlight[i] = lerp(highlight[i], target.highlight[i], smooth);
      }

      if (!prefersReducedMotion) {
        elapsed += dt * (target.speed + energy * 0.55);
      }

      canvas.style.transform = `scale(${scale.toFixed(4)})`;

      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(uniforms.uTime, elapsed);
      gl.uniform1f(uniforms.uEnergy, energy);
      gl.uniform1f(uniforms.uLightMode, lightMode);
      gl.uniform3fv(uniforms.uDeep, deep);
      gl.uniform3fv(uniforms.uMid, mid);
      gl.uniform3fv(uniforms.uCloud, cloud);
      gl.uniform3fv(uniforms.uHighlight, highlight);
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

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className={cn(
        "group relative flex aspect-square cursor-pointer items-center justify-center rounded-full bg-transparent outline-none focus-visible:ring-2 focus-visible:ring-sky-500/50 focus-visible:ring-offset-4 focus-visible:ring-offset-background",
        className,
      )}
    >
      {/* Subtle grounded shadow in light mode */}
      <span
        aria-hidden
        className="pointer-events-none absolute bottom-[6%] h-[10%] w-[58%] rounded-full bg-sky-500/15 blur-2xl dark:opacity-0"
      />

      {webglFailed ? (
        <span
          aria-hidden
          className={cn(
            "relative size-[86%] rounded-full shadow-[0_18px_50px_-14px_rgba(56,189,248,0.45)] transition-transform duration-500",
            "bg-[radial-gradient(circle_at_35%_28%,#f0f9ff_0%,#93c5fd_28%,#38bdf8_58%,#2563eb_100%)]",
            state !== "idle" && "animate-pulse scale-105",
          )}
        />
      ) : (
        <div
          ref={containerRef}
          className="relative flex size-full items-center justify-center"
        >
          <canvas ref={canvasRef} className="size-full will-change-transform" />
        </div>
      )}
    </button>
  );
}
