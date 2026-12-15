import {
  initializeApp,
} from "firebase/app";

import {
  connectAuthEmulator,
  getAuth,
  GoogleAuthProvider,
} from "firebase/auth";

const firebaseConfig = {
  apiKey:
    import.meta.env
      .VITE_FIREBASE_API_KEY,

  authDomain:
    import.meta.env
      .VITE_FIREBASE_AUTH_DOMAIN,

  projectId:
    import.meta.env
      .VITE_FIREBASE_PROJECT_ID,

  storageBucket:
    import.meta.env
      .VITE_FIREBASE_STORAGE_BUCKET,

  messagingSenderId:
    import.meta.env
      .VITE_FIREBASE_MESSAGING_SENDER_ID,

  appId:
    import.meta.env
      .VITE_FIREBASE_APP_ID,
};

export const auth = firebaseConfig.apiKey && firebaseConfig.projectId ? getAuth(initializeApp(firebaseConfig)) : null;
const emulatorUrl = import.meta.env.DEV && import.meta.env.VITE_FIREBASE_AUTH_EMULATOR_URL;
if (auth && emulatorUrl) connectAuthEmulator(auth, emulatorUrl);
export const googleProvider = new GoogleAuthProvider();
