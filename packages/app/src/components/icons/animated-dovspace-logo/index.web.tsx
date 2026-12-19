import { useEffect, useMemo } from "react";
import { View } from "react-native";
import { withUnistyles } from "react-native-unistyles";
import { dovspaceGlyphMaskDataUri } from "@/components/icons/dovspace-logo";
import { isWeb } from "@/constants/platform";
import { LOGO_SIZE, SHIMMER_DURATION_MS, SHIMMER_PEAK_WIDTH } from "./constants";

const KEYFRAME_ID = "paseo-splash-shimmer-keyframes";
const ANIMATION_NAME = "paseo-splash-shimmer";
const MASK_IMAGE = dovspaceGlyphMaskDataUri(LOGO_SIZE);
let keyframesRegistered = false;

function ensureShimmerKeyframes() {
  if (!isWeb || keyframesRegistered) return;
  if (!document.getElementById(KEYFRAME_ID)) {
    const style = document.createElement("style");
    style.id = KEYFRAME_ID;
    style.textContent = `
      @keyframes ${ANIMATION_NAME} {
        0% { background-position: -${LOGO_SIZE + SHIMMER_PEAK_WIDTH}px 0; }
        100% { background-position: ${LOGO_SIZE + SHIMMER_PEAK_WIDTH}px 0; }
      }
    `;
    document.head.appendChild(style);
  }
  keyframesRegistered = true;
}

function LogoShimmer({ color }: { color: string }) {
  useEffect(() => {
    ensureShimmerKeyframes();
  }, []);

  const shimmerStyle = useMemo(
    () => ({
      width: LOGO_SIZE,
      height: LOGO_SIZE,
      WebkitMaskImage: MASK_IMAGE,
      WebkitMaskSize: "contain",
      WebkitMaskRepeat: "no-repeat",
      WebkitMaskPosition: "center",
      background: `linear-gradient(90deg, ${color} 0%, ${color}88 40%, ${color}FF 50%, ${color}88 60%, ${color} 100%)`,
      backgroundSize: `${LOGO_SIZE + SHIMMER_PEAK_WIDTH * 2}px ${LOGO_SIZE}px`,
      animationName: ANIMATION_NAME,
      animationDuration: `${SHIMMER_DURATION_MS}ms`,
      animationTimingFunction: "linear",
      animationIterationCount: "infinite",
    }),
    [color],
  );

  return <View style={shimmerStyle as never} />;
}

export const AnimatedDovspaceLogo = withUnistyles(LogoShimmer, (theme) => ({
  color: theme.colors.foreground,
}));
