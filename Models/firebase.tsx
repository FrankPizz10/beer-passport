// Import the functions you need from the SDKs you need
import { FirebaseApp, getApp, getApps, initializeApp } from "firebase/app";
import {
  initializeAuth,
  getReactNativePersistence,
  Auth,
  getAuth,
  connectAuthEmulator,
} from "firebase/auth";
// import { getFirestore } from "firebase/firestore";
import ReactNativeAsyncStorage from "@react-native-async-storage/async-storage";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries
import { config } from "../Constants/env";
import { getAnalytics, isSupported } from "firebase/analytics";

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = config.firebase;

export let app: FirebaseApp | undefined, auth: Auth;

if (!getApps().length) {
  try {
    app = initializeApp(firebaseConfig);
    auth = initializeAuth(app, {
      persistence: getReactNativePersistence(ReactNativeAsyncStorage),
    });

    // Connect to Auth Emulator
    if (config.isDevelopment && config.firebaseEmulatorUrl) {
      connectAuthEmulator(auth, config.firebaseEmulatorUrl);
    }
  } catch (error) {
    console.log("Error initializing app: " + error);
  }
} else {
  app = getApp();
  auth = getAuth(app);
}

// Initalize Firebase Firestore
// export const db = getFirestore(app);

// Initialize Google Analytics
export const analytics = isSupported().then((yes) =>
  yes ? getAnalytics(app) : null,
);
