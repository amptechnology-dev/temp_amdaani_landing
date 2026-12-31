"use client";

import { useEffect, useState } from "react";
import Topbar from "../../../components/dashboard/TopBar";
import { useTheme } from "../../../context/ThemeContext";
import { themeConfig } from "../../../utils/ThemeConfig";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";

const widthKey = "amdaani.dashboard.sidebarWidth";
const clampWidth = (width) => Math.max(152, Math.min(360, width));

export default function DashboardLayout({ children }) {
  const [width, setWidth] = useState(184);
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(widthKey));
      if (saved > 0 && Number.isFinite(saved)) setWidth(clampWidth(saved));
    } catch { /* Storage may be disabled. */ }
  }, []);

  function resize(next, save = false) {
    const value = clampWidth(next);
    setWidth(value);
    if (save) {
      try { localStorage.setItem(widthKey, String(value)); } catch { /* Session only. */ }
    }
  }
  const { theme } = useTheme();
  const currentTheme = themeConfig[theme];

  return (
    <SidebarProvider
      style={{ "--sidebar-width": `${width}px` }}
      className={dragging ? "select-none cursor-col-resize [&_[data-slot=sidebar-gap]]:transition-none [&_[data-slot=sidebar-container]]:transition-none" : ""}
    >
      <div className={`min-h-screen flex w-full ${currentTheme.background}`}>
        {/* LEFT SIDEBAR */}
        <AppSidebar width={width} resize={resize} setDragging={setDragging} />

        {/* RIGHT CONTENT AREA - Takes full remaining width */}
        <SidebarInset className="min-w-0 w-full">
          <div className="flex flex-col w-full h-screen">
            {/* TOP BAR */}
            <Topbar theme={currentTheme} />

            {/* PAGE CONTENT */}
            <main className="flex-1 w-full overflow-y-auto p-4">
              {children}
            </main>
          </div>
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}
