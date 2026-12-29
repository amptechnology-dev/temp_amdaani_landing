"use client";

import { useState, useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  Sun,
  Moon,
  User,
  ChevronDown,
  LogOut,
  Settings,
  History,
  ArrowLeftRight,
} from "lucide-react";
import { useTheme } from "../../context/ThemeContext";
import { useAuth } from "../../context/AuthContext";
import { SidebarTrigger } from "@/components/ui/sidebar";
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb";
import { getPageInfo } from "../../src/lib/navigation";
import {
  SwitchStoreDialog,
  CreateStoreDialog,
} from "../../src/components/StoreDialogs";
import { usePushNotifications } from "../../src/hooks/usePushNotifications";
import NotificationMenu from "./NotificationMenu";

export default function Topbar({ theme, pageTitle }) {
  const { theme: currentTheme, toggleTheme } = useTheme();
  const { user, logout, isStaff } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  // Resolve title/parent from the current route. The pageTitle prop takes priority.
  const { title: derivedTitle, parent } = getPageInfo(pathname);
  const activeTitle = pageTitle || derivedTitle;

  const [showUserMenu, setShowUserMenu] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Store dialogs
  const [switchOpen, setSwitchOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  const userMenuRef = useRef(null);
  const push = usePushNotifications(user?.store?._id || user?.store);

  useEffect(() => {
    function handleClickOutside(e) {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setShowUserMenu(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleProfileClick = () => {
    setShowUserMenu(false);
    router.push("/dashboard/profile");
  };

  const handleSwitchStoreClick = () => {
    setShowUserMenu(false);
    setSwitchOpen(true);
  };

  const handleLogout = async () => {
    if (loggingOut) return;
    setShowUserMenu(false);
    setLoggingOut(true);
    try {
      await push.disable();
      await logout();
    } finally {
      setLoggingOut(false);
    }
  };

  const menuItemClass = `w-[calc(100%-8px)] flex items-center gap-2.5 text-left px-3.5 py-2 rounded-lg mx-1 hover:${theme.surfaceVariant} ${theme.text} text-[13px] font-medium transition-colors cursor-pointer`;

  return (
    <>
      <header
        className={`sticky top-0 z-40 ${theme.surface} border-b ${theme.outline}`}
      >
        <div className="px-5 md:px-7 h-16 flex items-center justify-between gap-4">
          {/* Left: sidebar trigger + breadcrumb / page title */}
          <div className="flex items-center gap-3 min-w-0">
            <SidebarTrigger
              className={`${theme.buttonTertiary} p-2 rounded-lg border ${theme.outline} shrink-0 cursor-pointer`}
            />

            <div className="hidden md:block h-6 w-px bg-slate-200 mx-1" />

            <div className="hidden md:flex flex-col justify-center min-w-0">
              <Breadcrumb>
                <BreadcrumbList>
                  <BreadcrumbItem>
                    <BreadcrumbLink
                      href="/dashboard"
                      className={`text-[12px] font-medium ${theme.textSecondary} hover:${theme.text} transition-colors cursor-pointer`}
                    >
                      Dashboard
                    </BreadcrumbLink>
                  </BreadcrumbItem>

                  {parent && (
                    <>
                      <BreadcrumbSeparator />
                      <BreadcrumbItem>
                        <span
                          className={`text-[12px] font-medium ${theme.textSecondary}`}
                        >
                          {parent}
                        </span>
                      </BreadcrumbItem>
                    </>
                  )}

                  <BreadcrumbSeparator />
                  <BreadcrumbItem>
                    <span
                      className={`text-[12px] font-medium ${theme.textSecondary}`}
                    >
                      {activeTitle}
                    </span>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
              <h1
                className={`text-[15px] font-bold ${theme.text} leading-tight truncate mt-0.5`}
              >
                {activeTitle}
              </h1>
            </div>

            {/* Mobile page title */}
            <h1
              className={`md:hidden text-[15px] font-bold ${theme.text} truncate`}
            >
              {activeTitle}
            </h1>
          </div>

          {/* Right: controls */}
          <div className="flex items-center gap-1.5 shrink-0">
            {/* Theme toggle */}
            <button
              onClick={toggleTheme}
              className={`p-2 rounded-lg border ${theme.outline} ${theme.buttonTertiary} transition-colors cursor-pointer`}
              aria-label={`Switch to ${currentTheme === "light" ? "dark" : "light"} mode`}
            >
              {currentTheme === "light" ? (
                <Moon size={18} className={theme.text} />
              ) : (
                <Sun size={18} className={theme.text} />
              )}
            </button>

            {/* Notifications */}
            <NotificationMenu theme={theme} {...push} />

            {/* Settings */}
            <button
              onClick={() => router.push("/dashboard/settings")}
              className={`p-2 rounded-lg border ${theme.outline} ${theme.buttonTertiary} transition-colors cursor-pointer hidden sm:flex items-center justify-center`}
              aria-label="Settings"
            >
              <Settings size={18} className={theme.text} />
            </button>

            <div className="w-px h-6 bg-slate-200 mx-1 hidden sm:block" />

            {/* User menu */}
            <div className="relative" ref={userMenuRef}>
              <button
                onClick={() => setShowUserMenu((v) => !v)}
                className={`flex items-center gap-2 pl-1.5 pr-2.5 py-1.5 rounded-lg border ${theme.outline} ${theme.buttonTertiary} transition-colors cursor-pointer`}
                aria-label="User menu"
              >
                <div className="w-7 h-7 rounded-full bg-gradient-to-br from-blue-600 to-blue-700 flex items-center justify-center shrink-0 ring-1 ring-blue-700/10">
                  <User size={15} className="text-white" strokeWidth={2.25} />
                </div>
                <span
                  className={`hidden md:inline ${theme.text} font-semibold text-[13px]`}
                >
                  {user?.name || "User"}
                </span>
                <ChevronDown
                  size={14}
                  className={`${theme.textSecondary} transition-transform ${showUserMenu ? "rotate-180" : ""}`}
                />
              </button>

              {showUserMenu && (
                <div
                  className={`absolute right-0 mt-2 w-52 ${theme.card} rounded-xl shadow-xl border ${theme.outline} py-1.5 z-50`}
                >
                  <div className={`px-3.5 py-2 border-b ${theme.outline} mb-1`}>
                    <p
                      className={`${theme.text} font-semibold text-[13px] truncate`}
                    >
                      {user?.name || "User"}
                    </p>
                    <p
                      className={`${theme.textSecondary} text-[11.5px] truncate`}
                    >
                      {user?.email || ""}
                    </p>
                  </div>

                  <button
                    onClick={handleProfileClick}
                    className={menuItemClass}
                  >
                    <User size={15} className={theme.textSecondary} />
                    Profile
                  </button>

                  {/* Login activities are hidden for staff */}
                  {!isStaff && (
                    <button
                      onClick={() => {
                        setShowUserMenu(false);
                        router.push("/dashboard/user-activity");
                      }}
                      className={menuItemClass}
                    >
                      <History size={15} className={theme.textSecondary} />
                      Login Activities
                    </button>
                  )}

                  <button
                    onClick={handleSwitchStoreClick}
                    className={menuItemClass}
                  >
                    <ArrowLeftRight size={15} className={theme.textSecondary} />
                    Switch Store
                  </button>

                  <div
                    className={`h-px ${theme.outline} bg-current opacity-30 mx-1 my-1`}
                  />
                  <button
                    onClick={handleLogout}
                    disabled={loggingOut}
                    className="w-[calc(100%-8px)] flex items-center gap-2.5 text-left px-3.5 py-2 rounded-lg mx-1 hover:bg-red-50 text-red-600 text-[13px] font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <LogOut size={15} />
                    {loggingOut ? "Logging out..." : "Logout"}
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Dialogs are siblings of the header */}
      <SwitchStoreDialog
        open={switchOpen}
        onClose={() => setSwitchOpen(false)}
        onAddStore={() => setCreateOpen(true)}
      />
      <CreateStoreDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={() => setSwitchOpen(true)}
      />
    </>
  );
}
