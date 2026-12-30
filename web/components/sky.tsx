"use client";

import { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";

import { useIntro } from "@/components/scene";
import { CLOUD, roomFor, skyAt, skyGradient, type Rgb } from "@/lib/sky";
import { applyTheme, readThemeChoice, type Theme } from "@/lib/theme";
import { useTheme } from "@/lib/use-theme";

const VERT = "attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}";

/*
 * Three colours from top to horizon, thin cloud lit from below, and stars at
 * night. The cloud only ever brightens by a few percent, near the horizon,
 * so text on the sky keeps its contrast. A little noise hides banding.
 */
const FRAG = `precision highp float;
uniform vec2 r;uniform vec3 a,b,c;uniform float s,k,d;
float h(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float m(vec2 p){float v=0.,w=.5;for(int i=0;i<5;i++){v+=w*n(p);p=p*2.03+vec2(17.,9.);w*=.5;}return v;}
void main(){
vec2 u=gl_FragCoord.xy/r;float y=1.-u.y;float q=r.x/r.y;
vec3 col=y<.55?mix(a,b,smoothstep(0.,.55,y)):mix(b,c,smoothstep(.55,1.,y));
float cl=m(vec2(u.x*q*1.1+2.,u.y*5.2)+m(vec2(u.x*q*2.,u.y*3.))*1.3);
float band=smoothstep(.15,.6,y)*(1.-smoothstep(.78,1.,y));
col+=c*${CLOUD}*smoothstep(.45,.8,cl)*band;
col-=col*d*smoothstep(.6,.2,cl)*band;
vec2 g=gl_FragCoord.xy/(4.5*k);vec2 id=floor(g);float st=h(id);
float e=length(fract(g)-.5);
float star=step(.9925,st)*smoothstep(.42,.0,e)*(.35+.65*h(id+7.));
col+=star*s*.7*(1.-smoothstep(.15,.6,y))*vec3(.85,.92,1.);
col+=(h(gl_FragCoord.xy)-.5)/200.;
gl_FragColor=vec4(col,1.);}`;

type Painter = {
  paint: (minute: number, theme: Theme) => void;
  /** Reads the size of the sky it is in: once per page, as it costs a layout. */
  measure: () => void;
};

function createPainter(canvas: HTMLCanvasElement): Painter | null {
  const gl = canvas.getContext("webgl", {
    alpha: false,
    antialias: false,
    depth: false,
    preserveDrawingBuffer: true,
    powerPreference: "low-power",
  });
  if (!gl) return null;
  const compile = (type: number, src: string) => {
    const sh = gl.createShader(type)!;
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    return sh;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, compile(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(prog, 0, "p");
  gl.vertexAttribPointer(gl.getAttribLocation(prog, "p"), 2, gl.FLOAT, false, 0, 0);
  const at = (name: string) => gl.getUniformLocation(prog, name);
  const [r, a, b, c, s, k, d] = ["r", "a", "b", "c", "s", "k", "d"].map(
    at,
  ) as WebGLUniformLocation[];
  const rgb = (loc: WebGLUniformLocation, v: Rgb) =>
    gl.uniform3f(loc, v[0] / 255, v[1] / 255, v[2] / 255);
  let painted = "";
  let size = { width: 0, height: 0 };
  return {
    measure() {
      const host = canvas.parentElement;
      if (host) size = { width: host.clientWidth, height: host.clientHeight };
    },
    paint(minute, theme) {
      if (!canvas.parentElement) return;
      // Half resolution is plenty for a sky and keeps phones cool.
      const scale = Math.min(window.devicePixelRatio || 1, 2) * 0.6;
      const w = Math.max(1, Math.round(size.width * scale));
      const h = Math.max(1, Math.round(size.height * scale));
      // Already on the canvas: a new page often has the sky of the last one.
      const wanted = [w, h, scale, minute, theme].join();
      if (wanted === painted) return;
      painted = wanted;
      // Every page's sky has its own height, and resizing the canvas makes the
      // browser wait for the GPU. So it only ever grows; the sky is drawn in
      // its lower left corner and the host cuts off the rest.
      const room = roomFor(canvas, w, h);
      if (canvas.width !== room.width) canvas.width = room.width;
      if (canvas.height !== room.height) canvas.height = room.height;
      canvas.style.width = `${room.width / scale}px`;
      canvas.style.height = `${room.height / scale}px`;
      gl.viewport(0, 0, w, h);
      const sky = skyAt(minute, theme);
      gl.uniform2f(r!, w, h);
      rgb(a!, sky.top);
      rgb(b!, sky.mid);
      rgb(c!, sky.low);
      gl.uniform1f(s!, sky.stars);
      gl.uniform1f(k!, scale);
      // Shade between the clouds: on a bright sky it soon looks like a smudge.
      gl.uniform1f(d!, theme === "light" ? 0.1 : 0.32);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

const SWEEP_MS = 1300;

/** One canvas for the whole app, handed from page to page: no new GPU context per visit. */
let shared: { canvas: HTMLCanvasElement; painter: Painter | null } | undefined;
function sharedSky() {
  if (!shared) {
    const canvas = document.createElement("canvas");
    canvas.className = "absolute bottom-0 left-0 max-w-none";
    shared = { canvas, painter: createPainter(canvas) };
    // The browser may take the GPU back (sleep, many tabs): the CSS gradient
    // underneath shows until the next page load.
    canvas.addEventListener("webglcontextlost", () => {
      canvas.style.visibility = "hidden";
      if (shared) shared.painter = null;
    });
  }
  return shared;
}

/**
 * The sky over the app at this minute (SPEC §9.1). Painted once a minute, so
 * it costs nothing while the app is used. On the first visit of a page load
 * it runs from midnight to now, unless less motion is requested; if the
 * device can't keep up, it jumps to now.
 */
export function Sky({
  minute,
  scene,
  className = "",
}: {
  minute: number;
  /** Whose entrance this is; see useIntro. */
  scene?: "landing";
  className?: string;
}) {
  const host = useRef<HTMLDivElement>(null);
  const intro = useIntro(scene);
  const theme = useTheme();
  const latest = useRef({ minute, theme });
  const sweeping = useRef(false);

  useEffect(() => {
    latest.current = { minute, theme };
    if (!sweeping.current) shared?.painter?.paint(minute, theme);
    // The browser's own bar joins the sky on phones.
    const top = skyAt(minute, theme).top;
    const color = `#${top.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
    document
      .querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
      .forEach((el) => (el.content = color));
  }, [minute, theme]);

  // Before the first paint, so the sky is never missing for a frame.
  useLayoutEffect(() => {
    const el = host.current!;
    const { canvas, painter } = sharedSky();
    el.append(canvas);
    painter?.measure();
    const paintNow = (share = 1) =>
      shared?.painter?.paint(latest.current.minute * share, latest.current.theme);
    paintNow();
    let frame = 0;
    if (painter && intro) {
      sweeping.current = true;
      const t0 = performance.now();
      let last = t0;
      let slow = 0;
      const step = (t: number) => {
        slow = t - last > 40 ? slow + 1 : 0;
        last = t;
        const x = slow > 3 ? 1 : Math.min(1, Math.max(0, (t - t0) / SWEEP_MS));
        paintNow(1 - Math.pow(1 - x, 4));
        if (x < 1) frame = requestAnimationFrame(step);
        else sweeping.current = false;
      };
      frame = requestAnimationFrame(step);
    }
    const resize =
      typeof ResizeObserver === "function"
        ? new ResizeObserver(() => {
            shared?.painter?.measure();
            if (!sweeping.current) paintNow();
          })
        : null;
    resize?.observe(el);
    return () => {
      cancelAnimationFrame(frame);
      sweeping.current = false;
      resize?.disconnect();
      if (canvas.parentNode === el) canvas.remove();
      applyTheme(readThemeChoice()); // gives the browser bar its colour back
    };
    // Set up once; `intro` is fixed for the life of the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      ref={host}
      aria-hidden="true"
      className={`sky-base pointer-events-none overflow-hidden ${className}`}
      style={
        {
          "--sky-light": skyGradient(minute, "light"),
          "--sky-dark": skyGradient(minute, "dark"),
        } as CSSProperties
      }
    />
  );
}
