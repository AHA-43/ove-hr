import { useEffect, useRef } from "react";
import { View } from "react-native";

/** Plays a Lottie JSON with lottie-web's SVG renderer (no wasm, no CDN, works offline in the PWA). Web only; loaded lazily. */
export function Lottie({ source, size = 120, loop = false }: { source: object; size?: number; loop?: boolean }) {
  const ref = useRef<unknown>(null);
  useEffect(() => {
    let anim: { destroy: () => void } | undefined;
    let dead = false;
    import("lottie-web/build/player/lottie_light")
      .then((mod) => {
        const node = ref.current as unknown as Element | null;
        if (dead || !node) return;
        anim = (mod.default ?? mod).loadAnimation({ container: node, renderer: "svg", loop, autoplay: true, animationData: source });
      })
      .catch(() => {});
    return () => {
      dead = true;
      anim?.destroy();
    };
  }, [source, loop]);
  return <View ref={ref as never} style={{ width: size, height: size }} />;
}
