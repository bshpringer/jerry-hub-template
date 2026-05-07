import * as admin from 'firebase-admin';

if (!admin.apps.length) {
  try {
    const serviceAccountStr = process.env.FIREBASE_SERVICE_ACCOUNT;
    if (serviceAccountStr) {
      const serviceAccount = JSON.parse(serviceAccountStr);
      admin.initializeApp({
        credential: admin.credential.cert(serviceAccount)
      });
    } else {
      console.warn("FIREBASE_SERVICE_ACCOUNT environment variable not found.");
    }
  } catch (error) {
    console.error("Firebase admin initialization error", error);
  }
}
export const getAdminDb = () => {
  if (!admin.apps.length) {
    throw new Error('Firebase admin not initialized');
  }
  return admin.firestore();
};
