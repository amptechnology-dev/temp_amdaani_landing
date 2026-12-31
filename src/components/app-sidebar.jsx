"use client";

import * as React from "react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { ChevronRight, Crown } from "lucide-react";
import {
  Sidebar, SidebarContent, SidebarHeader, SidebarMenu, SidebarMenuButton,
  SidebarMenuItem, SidebarMenuSub, SidebarMenuSubButton, SidebarMenuSubItem,
  SidebarRail, SidebarGroup, SidebarGroupLabel, useSidebar,
} from "@/components/ui/sidebar";
import { useAuth } from "../../context/AuthContext";
import { sections, isItemVisible, isPathActive } from "../lib/navigation";

const PremiumBadge = () => (
  <Crown className="ml-auto !w-3.5 !h-3.5 text-amber-500 group-data-[collapsible=icon]:hidden" fill="currentColor" />
);

export function AppSidebar({ width, resize, setDragging, ...props }) {
  const dragOffset = React.useRef(null);
  const pathname = usePathname();
  const router = useRouter();
  const { state, setOpen, isMobile } = useSidebar();
  const { isStockEnabled, isPurchaseOrderEnabled, isStaff, hasFeature, guardFeature, storeSettings } = useAuth();

  const flags = {
    isStockEnabled, isPurchaseOrderEnabled, isStaff,
    isBatchEnabled: Boolean(storeSettings?.batchTracking || storeSettings?.batchNumberTracking),
  };
  const isLocked = (i) => Boolean(i.feature && !hasFeature(i.feature));
  const canSee = (i) => {
    if (isStaff && (i.hideForStaff || /staff|login[-_\s]?activit/i.test(`${i.url} ${i.title}`))) return false;
    return isLocked(i) || isItemVisible(i, flags);
  };

  const activeGroup = sections
    .flatMap((s) => s.items)
    .find((i) => i.children?.some((c) => isPathActive(pathname, c.url)))?.title;
  const [openGroup, setOpenGroup] = React.useState(activeGroup);
  React.useEffect(() => {
    if (activeGroup) setOpenGroup(activeGroup);
  }, [activeGroup]);

  const go = (item) => {
    if (item.feature && !guardFeature(item.feature)) return;
    router.push(item.url);
  };

  const toggle = (item) => {
    if (item.feature && !guardFeature(item.feature)) return;
    if (state === "collapsed") {
      setOpen(true);
      setOpenGroup(item.title);
    } else setOpenGroup((g) => (g === item.title ? null : item.title));
  };

  return (
    <Sidebar collapsible="icon" {...props} className="border-r border-slate-200 bg-white">
      <SidebarHeader className="border-b border-slate-200 px-3 py-3 md:px-2">
        <div className="flex items-center gap-2.5 group-data-[collapsible=icon]:justify-center">
          <div className="relative w-9 h-9 shrink-0 rounded-xl ring-1 ring-slate-200 overflow-hidden">
            <Image src="/images/Tapplogo.png" alt="AMDAANI logo" fill sizes="36px" className="object-contain p-1" priority />
          </div>
          <span className="font-black text-lg md:text-base text-slate-900 group-data-[collapsible=icon]:hidden">AMDAANI</span>
        </div>
      </SidebarHeader>

      <SidebarContent className="px-2 md:px-1 py-2 gap-0">
        {sections.map((section) => (
          <SidebarGroup key={section.label} className="p-0 py-1">
            <SidebarGroupLabel className="h-6 text-[10px] font-bold uppercase tracking-wider text-slate-400">
              {section.label}
            </SidebarGroupLabel>
            <SidebarMenu className="gap-0.5">
              {section.items.filter(canSee).map((item) => {
                const children = item.children?.filter(canSee);
                if (children && !children.length) return null;
                const locked = isLocked(item);
                const active = !locked && (children ? activeGroup === item.title : isPathActive(pathname, item.url));
                const open = Boolean(children) && !locked && openGroup === item.title;

                return (
                  <SidebarMenuItem key={item.title}>
                    <SidebarMenuButton
                      tooltip={item.title}
                      onClick={() => (children ? toggle(item) : go(item))}
                      className={`h-9 rounded-lg text-[13px] md:text-xs md:gap-1 md:px-1 font-semibold cursor-pointer ${
                        active
                          ? "bg-blue-600 text-white hover:bg-blue-600 hover:text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <item.icon />
                      <span>{item.title}</span>
                      {locked ? (
                        <PremiumBadge />
                      ) : (
                        children && (
                          <ChevronRight className={`ml-auto transition-transform group-data-[collapsible=icon]:hidden ${open ? "rotate-90" : ""}`} />
                        )
                      )}
                    </SidebarMenuButton>

                    {open && (
                      <SidebarMenuSub className="mr-0 pr-0 gap-0.5 md:ml-2 md:pl-1">
                        {children.map((child) => (
                          <SidebarMenuSubItem key={child.url}>
                            <SidebarMenuSubButton
                              onClick={() => go(child)}
                              className={`h-8 cursor-pointer text-[12.5px] font-medium ${
                                isPathActive(pathname, child.url) && !isLocked(child)
                                  ? "bg-blue-50 text-blue-700"
                                  : "text-slate-600"
                              }`}
                            >
                              <span>{child.title}</span>
                              {isLocked(child) && <PremiumBadge />}
                            </SidebarMenuSubButton>
                          </SidebarMenuSubItem>
                        ))}
                      </SidebarMenuSub>
                    )}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      {isMobile || state === "collapsed" || !resize ? <SidebarRail /> : (
        <div
          role="separator"
          aria-label="Resize sidebar"
          aria-orientation="vertical"
          aria-valuemin={152}
          aria-valuemax={360}
          aria-valuenow={width}
          tabIndex={0}
          title="Drag to resize sidebar. Double-click to reset."
          className="absolute inset-y-0 -right-1.5 z-20 flex w-3 touch-none cursor-col-resize items-center justify-center focus-visible:outline-blue-600 hover:bg-blue-500/10 active:bg-blue-500/20"
          onPointerDown={(e) => {
            if (e.button !== 0 || !e.isPrimary) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            dragOffset.current = e.clientX - width;
            setDragging(true);
          }}
          onPointerMove={(e) => {
            if (dragOffset.current !== null && e.currentTarget.hasPointerCapture(e.pointerId))
              resize(e.clientX - dragOffset.current);
          }}
          onLostPointerCapture={() => {
            dragOffset.current = null;
            setDragging(false);
            resize(width, true);
          }}
          onDoubleClick={() => resize(184, true)}
          onKeyDown={(e) => {
            if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
            e.preventDefault();
            resize(width + (e.key === "ArrowRight" ? 8 : -8), true);
          }}
        >
          <span className="h-10 w-1 rounded-full bg-blue-400" />
        </div>
      )}
    </Sidebar>
  );
}
