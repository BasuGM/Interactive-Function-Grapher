"use client";

import { ChartNoAxesCombined, Check, ChevronDown, Monitor, Moon, Sun } from "lucide-react";
import { useEffect } from "react";
import { useWorkspace, type Theme } from "@/lib/workspace";
import { EquationPanel } from "./equation-panel";
import { GraphPanel } from "./graph-panel";
import { Button } from "./ui/button";
import { Menu, MenuContent, MenuIndicator, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "./ui/menu";

const themes = [
  { value: "system", label: "System", Icon: Monitor },
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
] as const;

function ThemeSelector() {
  const theme = useWorkspace((state) => state.theme);
  const setTheme = useWorkspace((state) => state.setTheme);
  const { Icon, label } = themes.find((option) => option.value === theme) ?? themes[0];

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "system") root.removeAttribute("data-theme");
    else root.dataset.theme = theme;
  }, [theme]);

  return (
    <Menu>
      <MenuTrigger asChild>
        <Button className="theme-trigger" aria-label={`Theme, ${label}`}><Icon /><span>{label}</span><ChevronDown className="menu-chevron" /></Button>
      </MenuTrigger>
      <MenuContent align="end" aria-label="Theme">
        <MenuRadioGroup value={theme} onValueChange={(value) => setTheme(value as Theme)}>
          {themes.map(({ value, label: optionLabel, Icon: OptionIcon }) => (
            <MenuRadioItem key={value} value={value}><OptionIcon size={16} /> {optionLabel} <MenuIndicator className="menu-indicator"><Check size={15} /></MenuIndicator></MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}

export function GraphLab() {
  useEffect(() => {
    void useWorkspace.persist.rehydrate();
  }, []);

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand"><span className="brand-mark"><ChartNoAxesCombined size={21} /></span><span>GraphLab</span></div>
        <ThemeSelector />
      </header>
      <main className="workspace">
        <GraphPanel />
        <EquationPanel />
      </main>
    </div>
  );
}
