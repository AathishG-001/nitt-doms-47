import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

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

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
