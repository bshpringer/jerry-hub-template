import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const serviceAccountStr = process.env.FIREBASE_SERVICE_ACCOUNT;
if (!serviceAccountStr) throw new Error("No service account");

initializeApp({
  credential: cert(JSON.parse(serviceAccountStr))
});

const db = getFirestore();

async function fix() {
  const snapshot = await db.collection('tasks').where('timeBucket', 'in', ['icebox', 'today', 'week', 'month']).get();
  let count = 0;
  for (const doc of snapshot.docs) {
    let newBucket = 'Icebox';
    const old = doc.data().timeBucket;
    if (old === 'today') newBucket = 'Today';
    else if (old === 'week') newBucket = 'This Week';
    else if (old === 'month') newBucket = 'This Month';
    
    await doc.ref.update({ timeBucket: newBucket });
    count++;
  }
  console.log(`Fixed ${count} tasks`);
}

fix();
