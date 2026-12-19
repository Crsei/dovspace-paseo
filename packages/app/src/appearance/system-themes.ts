import type { PluginThemeOption } from "@/plugins/themes";
import { THEME_OPTIONS, type ThemeName } from "@/styles/theme";

export type Scheme = "light" | "dark";

export function themeForScheme(
  scheme: Scheme,
  choice: string | null,
  plugins: readonly PluginThemeOption[],
): ThemeName | PluginThemeOption {
  if (!choice) return scheme;
  const builtIn = THEME_OPTIONS.find(
    (option) => option.name === choice && "theme" in option && option.theme.colorScheme === scheme,
  );
  if (builtIn && "theme" in builtIn) return builtIn.name;
  return (
    plugins.find((option) => option.id === choice && option.theme.colorScheme === scheme) ?? scheme
  );
}
