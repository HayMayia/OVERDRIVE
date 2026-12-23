// OVERDRIVE settings. This is the only file you need to edit.
// Step-by-step instructions are in SETUP.md.

window.OVERDRIVE_CONFIG = {
  // Paste the seven values from Firebase here:
  // Firebase Console > Project settings > General > Your apps > Web app.
  // These values are safe to publish. database.rules.json is what protects your data.
  firebase: {
    apiKey: "YOUR_API_KEY",
    authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
    databaseURL: "https://YOUR_PROJECT_ID-default-rtdb.asia-southeast1.firebasedatabase.app",
    projectId: "YOUR_PROJECT_ID",
    storageBucket: "YOUR_PROJECT_ID.firebasestorage.app",
    messagingSenderId: "YOUR_SENDER_ID",
    appId: "YOUR_APP_ID"
  },

  // Show "Continue with Google" on the admin sign-in.
  // Turn this on only after enabling Google in Firebase Authentication.
  googleSignIn: false,

  eventDay: "2026-12-25",
  currency: "₹"
};
