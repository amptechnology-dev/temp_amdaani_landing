"use client";

import { useEffect, useRef, useState } from "react";
import { Bell, CheckCheck, Trash2, X } from "lucide-react";
import { formatDistanceToNow } from "date-fns";

export default function NotificationMenu({
  theme, notifications, unreadCount, permission, enable, refresh, markRead, markAllRead, remove, removeAll,
}) {
  const [open, setOpen] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    const close = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const toggle = () => {
    if (!open) refresh();
    setConfirming(false);
    setOpen(!open);
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={toggle} aria-label="Notifications"
        className={`relative p-2 rounded-lg border ${theme.outline} ${theme.buttonTertiary} cursor-pointer`}>
        <Bell size={18} className={theme.text} />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className={`absolute right-0 mt-2 w-[min(23rem,calc(100vw-2rem))] overflow-hidden rounded-xl border shadow-xl z-50 ${theme.card} ${theme.outline}`}>
          <div className={`flex items-center justify-between px-4 py-3 border-b ${theme.outline}`}>
            <h3 className={`text-[14px] font-semibold ${theme.text}`}>Notifications</h3>
            {unreadCount > 0 && (
              <button onClick={markAllRead} className="flex items-center gap-1 text-[12px] font-medium text-blue-600 cursor-pointer">
                <CheckCheck size={14} /> Mark all read
              </button>
            )}
          </div>

          {notifications.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <Bell size={24} className="mx-auto mb-2 text-slate-300" />
              <p className={`text-[13px] ${theme.textSecondary}`}>You are all caught up</p>
            </div>
          ) : (
            <div className="max-h-96 overflow-y-auto">
              {notifications.map((n) => (
                <div key={n._id} className={`group flex items-start gap-2 px-4 py-3 border-b ${theme.outline} ${n.read ? "" : "bg-blue-500/5"}`}>
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.read ? "bg-transparent" : "bg-blue-600"}`} />
                  <button onClick={() => !n.read && markRead(n._id)} className="flex-1 min-w-0 text-left cursor-pointer">
                    <p className={`text-[13px] ${n.read ? "font-medium" : "font-semibold"} ${theme.text}`}>{n.title}</p>
                    <p className={`mt-0.5 text-[12px] leading-snug ${theme.textSecondary}`}>{n.body}</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                    </p>
                  </button>
                  <button onClick={() => remove(n._id)} aria-label="Delete notification"
                    className="p-1 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-500/10 sm:opacity-0 sm:group-hover:opacity-100 focus:opacity-100 cursor-pointer">
                    <X size={14} />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between px-4 py-2.5">
            {permission !== "granted" ? (
              <button onClick={enable} className="text-[12px] font-medium text-blue-600 cursor-pointer">
                Enable notifications
              </button>
            ) : <span />}
            {notifications.length > 0 && (
              <button onClick={() => { if (confirming) removeAll(); setConfirming(!confirming); }}
                className="flex items-center gap-1 text-[12px] font-medium text-red-600 cursor-pointer">
                <Trash2 size={13} /> {confirming ? "Click again to confirm" : "Delete all"}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}