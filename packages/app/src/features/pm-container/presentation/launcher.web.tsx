import { useStableEvent } from "@/hooks/use-stable-event";
import { lazy, Suspense, useMemo, useState, type CSSProperties } from "react";
import { useTranslation } from "react-i18next";
import { View } from "react-native";
import { StyleSheet } from "react-native-unistyles";
import { PanelsTopLeft } from "lucide-react-native";
import { Button } from "@/components/ui/button";
import { parseTarget } from "./catalog";

const Stage = lazy(async () => ({ default: (await import("./stage.web")).ProjectStage }));
interface Props {
  path: string;
  frameDocument: Document;
  navigate: (path: string) => void;
}
export function PresentationLauncher({ path, frameDocument, navigate }: Props) {
  const { i18n } = useTranslation();
  const [opened, setOpened] = useState<string | null>(null);
  const target = parseTarget(path);
  const showStage = useStableEvent(() => setOpened(path));
  const closeStage = useStableEvent(() => setOpened(null));
  const openSource = useStableEvent((source: string) => {
    setOpened(null);
    navigate(source);
  });
  const root = frameDocument.documentElement;
  const font = root.style.getPropertyValue("--font-sans");
  const style = useMemo(() => ({ "--ds-font": font }) as CSSProperties, [font]);
  if (!target) return null;
  const label = i18n.language === "zh-CN" ? "展示空间" : "Present";
  return (
    <View style={styles.launcher}>
      <Button
        size="sm"
        variant="secondary"
        leftIcon={PanelsTopLeft}
        accessibilityLabel={label}
        testID="pm-present"
        onPress={showStage}
      >
        {label}
      </Button>
      {opened === path && (
        <Suspense fallback={null}>
          <Stage
            target={target}
            scheme={root.style.colorScheme}
            style={style}
            onExit={closeStage}
            onOpen={openSource}
          />
        </Suspense>
      )}
    </View>
  );
}
const styles = StyleSheet.create((theme) => ({
  launcher: { position: "absolute", right: theme.spacing[4], bottom: theme.spacing[4] },
}));
