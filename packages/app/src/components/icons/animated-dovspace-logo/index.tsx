import { useEffect, useMemo } from "react";
import { View } from "react-native";
import MaskedView from "@react-native-masked-view/masked-view";
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import Svg, { Defs, LinearGradient, Rect, Stop } from "react-native-svg";
import { StyleSheet, withUnistyles } from "react-native-unistyles";
import { DovspaceLogo } from "@/components/icons/dovspace-logo";
import { LOGO_SIZE, SHIMMER_DURATION_MS, SHIMMER_PEAK_WIDTH } from "./constants";

function LogoShimmer({ color }: { color: string }) {
  const shimmerTranslateX = useSharedValue(-SHIMMER_PEAK_WIDTH);

  useEffect(() => {
    shimmerTranslateX.value = -SHIMMER_PEAK_WIDTH;
    shimmerTranslateX.value = withRepeat(
      withTiming(LOGO_SIZE + SHIMMER_PEAK_WIDTH, {
        duration: SHIMMER_DURATION_MS,
        easing: Easing.linear,
      }),
      -1,
      false,
    );
    return () => {
      cancelAnimation(shimmerTranslateX);
    };
  }, [shimmerTranslateX]);

  const peakStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: shimmerTranslateX.value }],
  }));
  const maskElement = useMemo(
    () => (
      <View style={styles.track}>
        <DovspaceLogo size={LOGO_SIZE} color="#000000" variant="glyph" />
      </View>
    ),
    [],
  );

  return (
    <MaskedView style={styles.track} maskElement={maskElement}>
      <View style={styles.track}>
        <DovspaceLogo size={LOGO_SIZE} color={color} variant="glyph" />
        <Animated.View style={[styles.peak, peakStyle]}>
          <Svg width="100%" height="100%" preserveAspectRatio="none">
            <Defs>
              <LinearGradient id="splashShimmer" x1="0" y1="0" x2="1" y2="0">
                <Stop offset="0" stopColor="#FFFFFF" stopOpacity="0" />
                <Stop offset="0.5" stopColor="#FFFFFF" stopOpacity="0.4" />
                <Stop offset="1" stopColor="#FFFFFF" stopOpacity="0" />
              </LinearGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#splashShimmer)" />
          </Svg>
        </Animated.View>
      </View>
    </MaskedView>
  );
}

export const AnimatedDovspaceLogo = withUnistyles(LogoShimmer, (theme) => ({
  color: theme.colors.foreground,
}));

const styles = StyleSheet.create({
  track: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    overflow: "hidden",
  },
  peak: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: SHIMMER_PEAK_WIDTH,
  },
});
