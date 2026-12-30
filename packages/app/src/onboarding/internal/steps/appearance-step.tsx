import { ThemePicker } from "@/appearance/theme-picker";
import { WelcomeAccount } from "@/features/account/account-section";

export function AppearanceStep() {
  return (
    <>
      <WelcomeAccount />
      <ThemePicker />
    </>
  );
}
