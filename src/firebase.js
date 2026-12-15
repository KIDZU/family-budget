import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: "AIzaSyDN527yl8D1wI2-Pthzm9j-KagmfV7lNKA",
  authDomain: "family-budget-a787f.firebaseapp.com",
  projectId: "family-budget-a787f",
  storageBucket: "family-budget-a787f.firebasestorage.app",
  messagingSenderId: "15167362343",
  appId: "1:15167362343:web:92ada25de17f68a62c8502"

};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);