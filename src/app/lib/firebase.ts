import { initializeApp, getApps, getApp } from "firebase/app";
import {
  getAuth,
  browserLocalPersistence,
  browserSessionPersistence,
  setPersistence,
} from "firebase/auth";
import {
  getFirestore,
  initializeFirestore,
} from "firebase/firestore";
import { getStorage } from "firebase/storage";



// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyC_ezlTGQ1cHcZfHV9jOI9hjSLtk9QSS9w",
  authDomain: "nitt-doms-batch-47.firebaseapp.com",
  projectId: "nitt-doms-batch-47",
  storageBucket: "nitt-doms-batch-47.firebasestorage.app",
  messagingSenderId: "1069929292237",
  appId: "1:1069929292237:web:250b41be6293d0ff016484",
  measurementId: "G-36T25CGMH9",
};

// ✅ Initialize app safely
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();

// 🔐 Authentication persistence setup
const auth = getAuth(app);

(async () => {
  try {
    // Session vs local storage decision
    const persistence =
      typeof window !== "undefined" && window.localStorage
        ? browserLocalPersistence
        : browserSessionPersistence;

    await setPersistence(auth, persistence);
    console.log("✅ Auth persistence configured:", persistence);
  } catch (err) {
    console.error("❌ Failed to set auth persistence:", err);
  }
})();

// ⚡ Firestore Initialization (compatible with Firebase 9.x)
let db;
try {
  db = initializeFirestore(app, {}); // 👈 required empty settings for v9.x
  console.log("✅ Firestore initialized with settings");
} catch (e) {
  console.warn("⚠️ initializeFirestore failed, using getFirestore fallback");
  db = getFirestore(app);
}

// ☁️ Cloud Storage
const storage = getStorage(app);

export { app, auth, db, storage };
