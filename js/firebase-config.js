// Your Firebase project (Firebase console → Project settings → Your apps → Web app).
// These values are not secret: the Firestore security rules decide who can read the data.
export const FIREBASE_CONFIG = {
  apiKey: 'AIzaSyCSU4P1mTf2KGg0EyJnUKb9EaEiCs8JJiU',
  authDomain: 'aur-desk.firebaseapp.com',
  projectId: 'aur-desk',
  storageBucket: 'aur-desk.firebasestorage.app',
  messagingSenderId: '586094030907',
  appId: '1:586094030907:web:d9e97190152a194ed1ec1e',
};
// Google sign-in "Web client ID" of the aur-desk project (Firebase → Authentication → Google →
// Web SDK configuration). Not secret: Google shows it to anyone who opens the sign-in page.
export const GOOGLE_WEB_CLIENT_ID = '586094030907-vd3bq1ovcl9vo0ki95kr7ufhl95m931a.apps.googleusercontent.com';
// the only Google account allowed to sign in (must match the Firestore rules)
export const CLOUD_EMAIL = 'withaurventure@gmail.com';
