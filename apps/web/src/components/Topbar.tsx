import { FileDown, Menu, Monitor, Moon, Sun } from "lucide-react";

import type { Dataset } from "../api/client";
import type { ModelController } from "../hooks/useModelStatus";
import type { Theme } from "../hooks/useTheme";
import ModelStatusPill from "./model/ModelStatusPill";
import { Button, IconButton } from "./ui";

interface TopbarProps {
  title: string;
  dataset: Dataset | null;
  model: ModelController;
  onOpenModel: () => void;
  onMenu: () => void;
  onReport: () => void;
  reporting: boolean;
  theme: Theme;
  onTheme: () => void;
}

const themeIcon = {
  light: <Sun className="size-4" />,
  dark: <Moon className="size-4" />,
  system: <Monitor className="size-4" />,
};

export default function Topbar({ title, dataset, model, onOpenModel, onMenu, onReport, reporting, theme, onTheme }: TopbarProps) {
  return (
    <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-bg/80 px-4 backdrop-blur-xl sm:px-6">
      <IconButton label="Open menu" className="-ml-2 lg:hidden" onClick={onMenu}>
        <Menu className="size-4" />
      </IconButton>

      <div className="flex min-w-0 items-center gap-2 text-sm">
        {dataset && (
          <>
            <span className="hidden max-w-56 truncate text-muted md:inline">{dataset.filename}</span>
            <span className="hidden text-subtle md:inline">/</span>
          </>
        )}
        <span className="truncate font-medium">{title}</span>
      </div>

      <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
        <ModelStatusPill controller={model} onOpen={onOpenModel} />
        {dataset && (
          <Button size="sm" className="hidden sm:inline-flex" loading={reporting} icon={<FileDown className="size-3.5" />} onClick={onReport}>
            Report
          </Button>
        )}
        <IconButton label={`Theme: ${theme}`} onClick={onTheme}>
          {themeIcon[theme]}
        </IconButton>
      </div>
    </header>
  );
}
