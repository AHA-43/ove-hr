// App-wide motion (web PWA). Components opt in with `dataSet={{ m: "..." }}` → data-m="..." in the DOM:
//   card  – rises in, staggered with its siblings      tile – pops in, staggered
//   press – springy squash on press                    tab  – icon bounce when a tab becomes active
//   ring  – bell wiggle when there is something unread  num – soft count-in for big numbers
// Everything is switched off for people who ask the OS for reduced motion.
import { useEffect, useState } from "react";
import { Platform } from "react-native";

const CSS = `
@keyframes m-rise{from{opacity:0;transform:translateY(14px) scale(.985)}to{opacity:1;transform:none}}
@keyframes m-pop{0%{opacity:0;transform:scale(.6)}60%{opacity:1;transform:scale(1.08)}100%{transform:scale(1)}}
@keyframes m-bounce{0%{transform:scale(.7)}45%{transform:scale(1.15) translateY(-2px)}70%{transform:scale(.95)}100%{transform:scale(1)}}
@keyframes m-ring{0%,60%,100%{transform:rotate(0)}10%,30%{transform:rotate(14deg)}20%,40%{transform:rotate(-12deg)}50%{transform:rotate(6deg)}}
@keyframes m-num{from{opacity:0;transform:translateY(8px);filter:blur(3px)}to{opacity:1;transform:none;filter:none}}
@keyframes m-glow{0%,100%{box-shadow:0 0 0 0 rgba(47,122,82,.45)}50%{box-shadow:0 0 0 7px rgba(47,122,82,0)}}
@keyframes m-steam{0%{opacity:0;transform:translateY(10px) scale(.6)}35%{opacity:1}100%{opacity:0;transform:translateY(-16px) scale(1.1)}}
@keyframes m-brew{0%{transform:translateY(22px)}100%{transform:translateY(0)}}
@keyframes m-fall{0%{transform:translateY(-10vh) rotate(0)}100%{transform:translateY(110vh) rotate(540deg)}}
@keyframes m-sheet{0%{opacity:0;transform:translateY(40px) scale(.9)}60%{transform:translateY(-4px) scale(1.02)}100%{opacity:1;transform:none}}
@keyframes m-bar{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes m-expand{from{opacity:0;transform:translateY(-8px);clip-path:inset(0 0 100% 0)}to{opacity:1;transform:none;clip-path:inset(0 0 0 0)}}
@keyframes m-draw{from{stroke-dasharray:190;stroke-dashoffset:190}to{stroke-dasharray:190;stroke-dashoffset:0}}
@keyframes m-tick{0%,35%{stroke-dasharray:60;stroke-dashoffset:60}100%{stroke-dasharray:60;stroke-dashoffset:0}}
@keyframes m-count{0%{transform:translateY(10px);opacity:0}100%{transform:none;opacity:1}}
[data-m~=expand]{animation:m-expand .32s cubic-bezier(.2,.8,.2,1) both}
[data-m~=draw]{animation:m-draw .55s ease-out both}
[data-m~=tick]{animation:m-tick .7s ease-out both}
[data-m~=count]{animation:m-count .45s cubic-bezier(.2,.8,.2,1) both}
/* Every tappable thing gets the same soft press, even where the component did not opt in. */
[role=button]:not([data-m~=press]),[role=link],[role=radio],[role=tab]{transition:transform .16s cubic-bezier(.3,1.5,.5,1),opacity .15s,background-color .2s;-webkit-tap-highlight-color:transparent}
[role=button]:not([data-m~=press]):not([aria-disabled=true]):active,[role=link]:active,[role=radio]:active{transform:scale(.965);opacity:.88}
[data-m~=bar]{animation:m-bar .6s cubic-bezier(.6,0,.2,1) .15s both;transform-origin:right}
[dir=ltr] [data-m~=bar]{transform-origin:left}
[data-m~=steam]{animation:m-steam 2.2s ease-out infinite both}
[data-m~=brew]{animation:m-brew 1s ease-in-out infinite alternate}
[data-m~=fall]{animation:m-fall linear both}
[data-m~=sheet]{animation:m-sheet .55s cubic-bezier(.2,.8,.2,1) both}
[data-m~=card]{animation:m-rise .5s cubic-bezier(.2,.8,.2,1) both}
[data-m~=tile]{animation:m-pop .5s cubic-bezier(.2,.8,.2,1) both}
${Array.from({ length: 12 }, (_, i) => `[data-m~=card]:nth-child(${i + 2}),[data-m~=tile]:nth-child(${i + 2}){animation-delay:${(i + 1) * 55}ms}`).join("\n")}
[data-m~=press]{transition:transform .18s cubic-bezier(.3,1.6,.5,1),opacity .15s;cursor:pointer;-webkit-tap-highlight-color:transparent}
[data-m~=press]:active{transform:scale(.955)!important;opacity:.9}
[data-m~=tab]{animation:m-bounce .45s cubic-bezier(.3,1.4,.5,1)}
[data-m~=ring]{animation:m-ring 1.6s ease-in-out 1s 2;transform-origin:50% 10%}
[data-m~=num]{animation:m-num .6s cubic-bezier(.2,.8,.2,1) both}
[data-m~=glow]{animation:m-glow 2s ease-in-out infinite}
/* ---- polish layer: shared easing, screen/overlay transitions, form + list micro-interactions ---- */
:root{--m-out:cubic-bezier(.2,.8,.2,1);--m-spring:cubic-bezier(.3,1.5,.5,1)}
html{scroll-behavior:smooth}
@keyframes m-page{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
@keyframes m-fade{from{opacity:0}to{opacity:1}}
@keyframes m-dlg{0%{opacity:0;transform:scale(.88) translateY(8px)}70%{opacity:1;transform:scale(1.015)}100%{opacity:1;transform:none}}
@keyframes m-shake{0%,100%{transform:translateX(0)}20%{transform:translateX(-6px)}40%{transform:translateX(5px)}60%{transform:translateX(-3px)}80%{transform:translateX(2px)}}
@keyframes m-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
@keyframes m-check{0%{transform:scale(.92)}50%{transform:scale(1.04)}100%{transform:scale(1)}}
@keyframes m-slide{from{opacity:0;transform:translateX(14px)}to{opacity:1;transform:none}}
[dir=rtl] [data-m~=slide]{animation-name:m-slide-rtl}
@keyframes m-slide-rtl{from{opacity:0;transform:translateX(-14px)}to{opacity:1;transform:none}}
[data-m~=page]{animation:m-page .38s var(--m-out) both}
[data-m~=fade]{animation:m-fade .25s ease-out both}
[data-m~=dlg]{animation:m-dlg .38s var(--m-out) both}
[data-m~=slide]{animation:m-slide .35s var(--m-out) both}
[data-m~=bone]{background-image:linear-gradient(100deg,transparent 30%,rgba(255,255,255,.65) 50%,transparent 70%)!important;background-size:200% 100%;animation:m-shimmer 1.4s linear infinite}
input,textarea,select{transition:border-color .2s ease,box-shadow .25s ease,background-color .2s ease}
input:focus,textarea:focus{box-shadow:0 0 0 4px rgba(47,122,82,.14);outline:none}
[aria-invalid=true]{animation:m-shake .4s ease-in-out}
[aria-checked=true],[aria-selected=true]{animation:m-check .3s var(--m-spring)}
@media (hover:hover) and (pointer:fine){
[data-m~=card]:not([data-m~=still]){transition:transform .22s var(--m-out),box-shadow .22s ease}
[role=button]:not([aria-disabled=true]):hover,[role=link]:hover{filter:brightness(1.03)}
[data-m~=lift]:hover{transform:translateY(-2px);box-shadow:0 8px 20px rgba(0,0,0,.08)}
}
@supports (animation-timeline: view()){
[data-m~=card]:not([data-m~=still]){animation:m-rise linear both!important;animation-timeline:view();animation-range:entry 0% entry 45%;animation-delay:0ms!important}
}
${Array.from({ length: 8 }, (_, i) => `[data-m~=slide]:nth-child(${i + 2}){animation-delay:${(i + 1) * 40}ms}`).join("\n")}
@keyframes m-pulse-once{0%{transform:scale(1)}40%{transform:scale(1.06)}100%{transform:scale(1)}}
[data-m~=pulse]{animation:m-pulse-once .5s var(--m-spring)}
@keyframes m-float{0%,100%{transform:translate(0,0) scale(1)}33%{transform:translate(14px,-18px) scale(1.06)}66%{transform:translate(-12px,10px) scale(.96)}}
@keyframes m-word{from{opacity:0;transform:translateY(14px);filter:blur(6px)}to{opacity:1;transform:none;filter:none}}
@keyframes m-sheen{0%{background-position:-120% 0}100%{background-position:220% 0}}
[data-m~=float]{animation:m-float 11s ease-in-out infinite}
[data-m~=float2]{animation:m-float 15s ease-in-out -5s infinite reverse}
[data-m~=word]{display:inline-block;animation:m-word .6s var(--m-out) both}
[data-m~=fab]{animation:m-pop .55s var(--m-spring) .4s both}
[data-m~=press]:active{box-shadow:0 0 0 6px rgba(47,122,82,.16)}
::selection{background:rgba(47,122,82,.22)}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}*,[data-m]{animation:none!important;transition:none!important}}
`;

let done = false;
/** Counts a number up to `value` (ease-out). Returns the value to show; jumps straight there if motion is reduced. */
export function useCountUp(value: number, ms = 800): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    const reduce = Platform.OS === "web" && typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce || Platform.OS !== "web" || !isFinite(value)) {
      setV(value);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      setV(value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value, ms]);
  return v;
}

export function installMotion() {
  if (done || Platform.OS !== "web" || typeof document === "undefined") return;
  done = true;
  const el = document.createElement("style");
  el.id = "ove-motion";
  el.textContent = CSS;
  document.head.appendChild(el);
}

/** Tiny tap feedback on Android phones (iOS Safari ignores it). */
export function haptic(ms = 8) {
  try {
    if (Platform.OS === "web" && typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(ms);
  } catch {
    /* not supported */
  }
}

/** Distinct feel for outcomes: success = two soft taps rising, error = one long buzz. */
export function hapticOk() {
  try {
    if (Platform.OS === "web" && typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate([12, 40, 22]);
  } catch {
    /* not supported */
  }
}
export function hapticErr() {
  try {
    if (Platform.OS === "web" && typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate([90, 50, 90]);
  } catch {
    /* not supported */
  }
}

let ac: AudioContext | null = null;
function tone(freq: number, at: number, dur: number, vol = 0.22, type: OscillatorType = "sine") {
  if (!ac) return;
  const o = ac.createOscillator();
  const g = ac.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(0.0001, ac.currentTime + at);
  g.gain.exponentialRampToValueAtTime(vol, ac.currentTime + at + 0.02);
  g.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + at + dur);
  o.connect(g).connect(ac.destination);
  o.start(ac.currentTime + at);
  o.stop(ac.currentTime + at + dur + 0.05);
}
/** Sound + vibration for a punch result. "in": rising chime, "out": falling chime, "break": soft double tap, "error": low buzz.
 *  Sound plays after a tap (browsers require it); vibration works on Android only, iOS ignores it. */
export function punchFeedback(kind: "in" | "out" | "break" | "error") {
  try {
    if (Platform.OS !== "web") return;
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate(kind === "error" ? [120, 60, 120] : kind === "break" ? [40, 40, 40] : [70, 50, 70, 50, 140]);
    const AC = (globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ac ??= new AC();
    void ac.resume();
    if (kind === "in") [523, 659, 784].forEach((f, i) => tone(f, i * 0.12, 0.28));
    else if (kind === "out") [784, 659, 523].forEach((f, i) => tone(f, i * 0.12, 0.28));
    else if (kind === "break") [660, 660].forEach((f, i) => tone(f, i * 0.16, 0.14));
    else [196, 150].forEach((f, i) => tone(f, i * 0.16, 0.22, 0.2, "square"));
  } catch {
    /* sound or vibration not available: the on-screen message is still shown */
  }
}

/** `dataSet` helper so call sites stay short: {...m("card press")} */
export const m = (v: string) => ({ dataSet: { m: v } }) as object;
