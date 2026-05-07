import { NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import * as admin from 'firebase-admin';
import { CONFIG } from '@/config';

export async function POST(request: Request) {
  try {
    const authHeader = request.headers.get('authorization');
    const expectedKey = process.env.INGEST_API_KEY;

    if (!expectedKey || authHeader !== `Bearer ${expectedKey}`) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    let { title, notes } = body;

    if (!title) {
      return NextResponse.json({ error: 'Title is required' }, { status: 400 });
    }

    // Strip out common prefixes from Gemini / Apps script
    title = title.replace(/^(@google docs )?(JH|Hub Task):\s*/i, '').trim();

    // Determine bucket from title or notes if tagged, else default to This Month
    let bucket = 'This Month';
    const lowerBody = (notes || '').toLowerCase();
    if (lowerBody.includes('#bucket:today')) bucket = 'Today';
    else if (lowerBody.includes('#bucket:week')) bucket = 'This Week';
    else if (lowerBody.includes('#bucket:month')) bucket = 'This Month';

    // Parse owner
    let owner = 'Unassigned';
    for (const member of CONFIG.members) {
      if (lowerBody.includes(`#owner:${member.name.toLowerCase()}`)) {
        owner = member.name;
        break;
      }
    }

    const adminDb = getAdminDb();
    let projectId = null;

    // Parse project
    const projectMatch = (notes || '').match(/#project:\s*([a-zA-Z0-9 -_]+)/i);
    if (projectMatch && projectMatch[1]) {
      const projectName = projectMatch[1].trim();
      const projectsSnapshot = await adminDb.collection('projects')
        .where('name', '==', projectName)
        .limit(1)
        .get();
      
      if (!projectsSnapshot.empty) {
        projectId = projectsSnapshot.docs[0].id;
      } else {
        const newProjectRef = adminDb.collection('projects').doc();
        await newProjectRef.set({
          name: projectName,
          focus: "Uncategorized",
          createdAt: admin.firestore.Timestamp.now()
        });
        projectId = newProjectRef.id;
      }
    }

    const taskRef = adminDb.collection('tasks').doc();
    await taskRef.set({
      title: title,
      notes: notes || '',
      status: 'To-Do',
      timeBucket: bucket,
      createdAt: admin.firestore.Timestamp.now(),
      owner: owner,
      projectId: projectId
    });

    return NextResponse.json({ success: true, taskId: taskRef.id }, { status: 201 });
  } catch (error) {
    console.error('Error ingesting task:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
