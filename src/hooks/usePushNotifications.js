"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { toast } from "sonner";
import api from "../../utils/api";
import {
  enableNotifications,
  listenForMessages,
  disableNotifications,
} from "../lib/firebase";

export function usePushNotifications(storeId) {
  const [notifications, setNotifications] = useState([]);
  const [permission, setPermission] = useState("default");
  const [unreadCount, setUnreadCount] = useState(0);
  const fidRef = useRef(null);

  const refresh = useCallback(async () => {
    try {
      const res = await api.get("/notifications");
      const data = res.data?.data ?? res.data;
      setNotifications(data?.items || []);
      setUnreadCount(data?.unreadCount || 0);
    } catch (err) {
      console.error(err.message);
    }
  }, []);

  const enable = useCallback(async () => {
    try {
      const fid = await enableNotifications();
      await api.post("/devices", { fid });
      fidRef.current = fid;
    } catch (err) {
      console.error(err.message);
    } finally {
      if ("Notification" in window) setPermission(Notification.permission);
    }
  }, []);

  // load the list on every page load and store switch
  useEffect(() => {
    setNotifications([]);
    setUnreadCount(0);
    if (storeId) refresh();
  }, [storeId, refresh]);

  // register again on every load and store switch, without showing a prompt
  useEffect(() => {
    if (!("Notification" in window)) return;
    setPermission(Notification.permission);
    if (storeId && Notification.permission === "granted") enable();
  }, [storeId, enable]);

  useEffect(() => {
    let active = true;
    let unsubscribe;

    listenForMessages(({ notification }) => {
      toast(notification?.title, { description: notification?.body });
      refresh();
    }).then((fn) => {
      if (active) unsubscribe = fn;
      else fn();
    });

    return () => {
      active = false;
      unsubscribe?.();
    };
  }, [refresh]);

  const disable = async () => {
    try {
      if (!fidRef.current) return;
      await api.delete(`/devices/${fidRef.current}`);
      await disableNotifications();
      fidRef.current = null;
    } catch (err) {
      console.error(err.message);
    }
  };

  const act = async (request) => {
    try {
      await request();
    } catch {
      toast.error("Something went wrong");
    }
    await refresh();
  };

  const markRead = (id) => act(() => api.patch(`/notifications/${id}/read`));
  const markAllRead = () => act(() => api.patch("/notifications/read-all"));
  const remove = (id) => act(() => api.delete(`/notifications/${id}`));
  const removeAll = () => act(() => api.delete("/notifications"));

  return {
    notifications,
    unreadCount,
    permission,
    enable,
    disable,
    refresh,
    markRead,
    markAllRead,
    remove,
    removeAll,
  };
}
