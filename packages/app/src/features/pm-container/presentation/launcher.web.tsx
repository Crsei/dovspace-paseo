import { useStableEvent } from "@/hooks/use-stable-event";
import { lazy, Suspense, useLayoutEffect, useMemo, useState, type CSSProperties } from "react";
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
  const [opened, setOpened] = useState<ReturnType<typeof parseTarget>>(null);
  const target = parseTarget(path);
  const showStage = useStableEvent(() => setOpened(target));
  const presentScope = useStableEvent((event: Event) => {
    const tasks: unknown = (event as CustomEvent).detail?.tasks;
    if (
      target &&
      Array.isArray(tasks) &&
      tasks.length &&
      tasks.every((id) => typeof id === "string")
    ) {
      setOpened({ ...target, taskScope: tasks, query: "" });
    }
  });
  const closeStage = useStableEvent(() => setOpened(null));
  const openSource = useStableEvent((source: string) => {
    setOpened(null);
    navigate(source);
  });
  const root = frameDocument.documentElement;
  const font = root.style.getPropertyValue("--font-sans");
  const style = useMemo(() => ({ "--ds-font": font }) as CSSProperties, [font]);
  const integrated =
    !!target &&
    /[?&]view=(?:pending|all|recent|story)(?:&|$)/.test(path) &&
    !/[?&](?:classic|tools)=1(?:&|$)/.test(path) &&
    path.includes("/workbench?");
  useLayoutEffect(() => {
    if (!integrated) return;
    root.dataset.pmPresentation = "true";
    frameDocument.addEventListener("pm:present", presentScope);
    return () => {
      delete root.dataset.pmPresentation;
      frameDocument.removeEventListener("pm:present", presentScope);
    };
  }, [frameDocument, integrated, root, presentScope]);
  if (!target) return null;
  const label = i18n.language === "zh-CN" ? "展示空间" : "Present";
  return (
    <View style={styles.launcher}>
      {!integrated && (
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
      )}
      {opened && (
        <Suspense fallback={null}>
          <Stage
            target={opened}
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
