import { initializeApp } from 'firebase/app';
import { getFirestore, doc, setDoc, getDoc, onSnapshot } from 'firebase/firestore';

// Configuration loaded from firebase-applet-config.json
const firebaseConfig = {
  projectId: "gen-lang-client-0748145247",
  appId: "1:846203153815:web:90c05899425967522168d2",
  apiKey: "AIzaSyBXb6DbSKijG3F46I0UO8HkofOEu8vacv0",
  authDomain: "gen-lang-client-0748145247.firebaseapp.com",
  storageBucket: "gen-lang-client-0748145247.firebasestorage.app",
  messagingSenderId: "846203153815"
};

// Initialize Firebase App
const app = initializeApp(firebaseConfig);

// Initialize Firestore with the custom database ID provided in the config
export const db = getFirestore(app, "ai-studio-portfoliosharing-2007031a-8a56-4148-baaf-46dd2c838969");

// Helper to get the main portfolio document reference
export const getPortfolioDocRef = () => doc(db, 'portfolios', 'main');
