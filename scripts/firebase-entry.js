// Only the Firebase pieces AUR Desk uses. Bundled into vendor/firebase.js by scripts/build-firebase.mjs.
export { initializeApp } from 'firebase/app';
export {
  initializeAuth, indexedDBLocalPersistence, browserPopupRedirectResolver,
  GoogleAuthProvider, signInWithCredential, signInWithPopup, signOut, onAuthStateChanged,
} from 'firebase/auth';
export {
  initializeFirestore, persistentLocalCache, persistentSingleTabManager,
  collection, doc, setDoc, getDocs, onSnapshot, writeBatch,
} from 'firebase/firestore';
