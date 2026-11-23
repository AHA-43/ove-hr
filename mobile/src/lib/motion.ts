// App-wide motion (web PWA). Components opt in with `dataSet={{ m: "..." }}` → data-m="..." in the DOM:
//   card  – rises in, staggered with its siblings      tile – pops in, staggered
//   press – springy squash on press                    tab  – icon bounce when a tab becomes active
//   ring  – bell wiggle when there is something unread  num – soft count-in for big numbers
// Everything is switched off for people who ask the OS for reduced motion.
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
@media (prefers-reduced-motion:reduce){[data-m]{animation:none!important;transition:none!important}}
`;

let done = false;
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

/** `dataSet` helper so call sites stay short: {...m("card press")} */
export const m = (v: string) => ({ dataSet: { m: v } }) as object;
