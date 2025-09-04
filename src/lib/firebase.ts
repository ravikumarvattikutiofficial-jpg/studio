// Import the functions you need from the SDKs you need
import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";

// Your web app's Firebase configuration
// IMPORTANT: This is a public configuration and is safe to expose.
// Security is handled by Firestore Security Rules.
const firebaseConfig = {
  apiKey: "AIzaSyA7JLzW0xFKF_SSr6Zv66Wp5KJrKgmmiv0",
  authDomain: "umr-prescription-app.firebaseapp.com",
  projectId: "umr-prescription-app",
  storageBucket: "umr-prescription-app.appspot.com",
  messagingSenderId: "409129434121",
  appId: "1:409129434121:web:ded3da23c7c25b2a01347a"
};

// Initialize Firebase
const app = !getApps().length ? initializeApp(firebaseConfig) : getApp();
const db = getFirestore(app);

export { app, db };
