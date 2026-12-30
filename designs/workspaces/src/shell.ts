import { createContext } from "react";
import routes from "./routes.json";

export type Theme = "system" | "light" | "dark";
export type Route = (typeof routes)[number];
export const categories = [...new Set(routes.map((route) => route.category))];
export const Shell = createContext<{
  slug: string;
  route: Route | undefined;
  theme: Theme;
  changeTheme: (theme: Theme) => void;
  toggleNav: () => void;
  collapsed: boolean;
  openSearch: () => void;
}>({
  slug: "",
  route: undefined,
  theme: "system",
  changeTheme: () => {},
  toggleNav: () => {},
  collapsed: false,
  openSearch: () => {},
});
