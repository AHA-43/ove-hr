// Pull-to-refresh for the web app: pulling down at the top fills an OVE cup with coffee;
// once full, letting go refreshes and the cup keeps brewing until the data is back.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Platform, View, type ScrollViewInstance } from "react-native";
import { FillCup } from "@/components/CupArt";
import { haptic } from "@/lib/motion";

const FULL = 90; // px of pull for a full cup

export function usePullCup(onRefresh: (() => void) | undefined, refreshing: boolean | undefined) {
  const ref = useRef<ScrollViewInstance>(null);
  const [pull, setPull] = useState(0);
  const cb = useRef(onRefresh);
  cb.current = onRefresh;

  useEffect(() => {
    if (Platform.OS !== "web" || !onRefresh) return;
    const sv = ref.current as unknown as { getScrollableNode?: () => HTMLElement } | null;
    const node = sv?.getScrollableNode?.() ?? (sv as unknown as HTMLElement | null);
    if (!node || !("addEventListener" in node)) return;
    let y0: number | null = null;
    let last = 0;
    let buzzed = false;
    const start = (e: TouchEvent) => {
      y0 = node.scrollTop <= 0 ? e.touches[0].clientY : null;
      buzzed = false;
    };
    const move = (e: TouchEvent) => {
      if (y0 === null) return;
      const dy = e.touches[0].clientY - y0;
      if (dy <= 0) return setPull((last = 0));
      if (e.cancelable && dy > 6) e.preventDefault();
      last = Math.min(dy / FULL, 1.25);
      if (last >= 1 && !buzzed) {
        buzzed = true;
        haptic(15);
      }
      setPull(last);
    };
    const end = () => {
      if (y0 !== null && last >= 1) cb.current?.();
      y0 = null;
      setPull((last = 0));
    };
    node.addEventListener("touchstart", start, { passive: true });
    node.addEventListener("touchmove", move, { passive: false });
    node.addEventListener("touchend", end);
    node.addEventListener("touchcancel", end);
    return () => {
      node.removeEventListener("touchstart", start);
      node.removeEventListener("touchmove", move);
      node.removeEventListener("touchend", end);
      node.removeEventListener("touchcancel", end);
    };
  }, [!!onRefresh]); // eslint-disable-line react-hooks/exhaustive-deps

  const height = refreshing ? 64 : pull * 64;
  const indicator: ReactNode =
    Platform.OS === "web" && (height > 0 || refreshing) ? (
      <View
        style={[
          { height, alignItems: "center", justifyContent: "flex-end", overflow: "hidden" },
          pull === 0 ? ({ transitionProperty: "height", transitionDuration: "250ms" } as object) : null,
        ]}
      >
        <View style={{ paddingBottom: 10, transform: [{ scale: 0.7 + Math.min(pull, 1) * 0.3 }, { rotate: `${(Math.min(pull, 1) - 1) * 20}deg` }] }}>
          <FillCup level={refreshing ? 1 : pull} brewing={!!refreshing} />
        </View>
      </View>
    ) : null;
  return { ref, indicator };
}
