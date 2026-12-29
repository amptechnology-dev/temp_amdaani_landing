import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getMessaging,
  isSupported,
  register,
  onRegistered,
  onMessage,
  unregister,
} from "firebase/messaging";

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);

export const enableNotifications = async () => {
  if (!window.isSecureContext) {
    throw new Error("Open the app on http://localhost or https");
  }
  if (!(await isSupported())) {
    throw new Error("This browser does not support push notifications");
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error(`Notification permission: ${permission}`);
  }

  await navigator.serviceWorker.register("/firebase-messaging-sw.js");
  const serviceWorkerRegistration = await navigator.serviceWorker.ready;
  const messaging = getMessaging(app);

  return new Promise((resolve, reject) => {
    const unsubscribe = onRegistered(messaging, (fid) => {
      unsubscribe();
      resolve(fid);
    });

    register(messaging, {
      vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY,
      serviceWorkerRegistration,
    }).catch((err) => {
      unsubscribe();
      reject(err);
    });
  });
};

export const listenForMessages = async (callback) => {
  if (!(await isSupported())) return () => {};
  return onMessage(getMessaging(app), callback);
};

export const disableNotifications = async () => {
  if (!(await isSupported())) return;
  await unregister(getMessaging(app));
};
