// Import the functions you need from the SDKs you need
import { initializeApp, getApps, getApp } from "firebase/app";
import { getFirestore, enableIndexedDbPersistence } from "firebase/firestore";
import { getAuth } from "firebase/auth";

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
const auth = getAuth(app);

// Enable offline persistence
enableIndexedDbPersistence(db)
  .catch((err) => {
    if (err.code == 'failed-precondition') {
      // Multiple tabs open, persistence can only be enabled
      // in one tab at a time.
      console.warn('Firestore persistence failed: multiple tabs open.');
    } else if (err.code == 'unimplemented') {
      // The current browser does not support all of the
      // features required to enable persistence
      console.warn('Firestore persistence not available in this browser.');
    }
  });


export { app, db, auth };
