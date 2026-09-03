/**
 * app/api/leads/route.js
 * ------------------------------------------------------------
 * Leads aur reminders ka storage.
 *
 * DO MODE hain:
 *
 *  A) Memory mode (default, Rs 0, kuch setup nahi)
 *     Leads server ki RAM me rehte hain. Turant chalta hai.
 *     DIKKAT: Vercel ka serverless function thodi der baad so jaata hai,
 *     tab data udd jaata hai. Isliye UI me "Export CSV" button diya hai —
 *     demo/testing ke liye bilkul theek, par important leads export kar lo.
 *
 *  B) Firestore mode (permanent, phir bhi free tier me)
 *     .env me FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY daalo
 *     aur `npm install firebase-admin` chalao. Data permanent ho jaayega.
 *     Aapke Lead Engine project ka wahi Firebase reuse kar sakte ho.
 */

// ---- Memory store (module scope me rehta hai jab tak function zinda hai) ----
const mem = {
  leads: [],
  reminders: [],
};

function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function firebaseConfigured() {
  return Boolean(
    process.env.FIREBASE_PROJECT_ID && process.env.FIREBASE_CLIENT_EMAIL && process.env.FIREBASE_PRIVATE_KEY
  );
}

/**
 * Firestore lazily connect karo.
 * Agar firebase-admin install nahi hai ya credentials galat hain,
 * to null return karke chupchaap memory mode pe chale jao —
 * app crash nahi hona chahiye.
 */
let dbPromise = null;
async function getDb() {
  if (!firebaseConfigured()) return null;
  if (dbPromise) return dbPromise;

  dbPromise = (async () => {
    try {
      const admin = await import('firebase-admin');
      const app = admin.default || admin;

      if (!app.apps || app.apps.length === 0) {
        app.initializeApp({
          credential: app.credential.cert({
            projectId: process.env.FIREBASE_PROJECT_ID,
            clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
            // Vercel env var me newline "\n" literal string ban jaata hai.
            // Yahi #1 deploy gotcha hai — isko real newline banana padta hai.
            privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
          }),
        });
      }
      return app.firestore();
    } catch (err) {
      console.warn('[leads] Firestore unavailable, memory mode chal raha hai:', err.message);
      return null;
    }
  })();

  return dbPromise;
}

// ------------------------------- GET -------------------------------
export async function GET() {
  const db = await getDb();

  if (!db) {
    return Response.json({
      storage: firebaseConfigured() ? 'memory (Firestore connect nahi hua)' : 'memory',
      persistent: false,
      leads: [...mem.leads].sort((a, b) => (b.created_at || '').localeCompare(a.created_at || '')),
      reminders: [...mem.reminders].sort((a, b) => (a.due_at || '').localeCompare(b.due_at || '')),
    });
  }

  try {
    // Composite index se bachne ke liye sab fetch karke JS me sort karte hain
    const [leadSnap, remSnap] = await Promise.all([
      db.collection('voice_leads').get(),
      db.collection('voice_reminders').get(),
    ]);

    const leads = leadSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (b.created_at || '').localeCompare(a.created_at || ''));
    const reminders = remSnap.docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .sort((a, b) => (a.due_at || '').localeCompare(b.due_at || ''));

    return Response.json({ storage: 'firestore', persistent: true, leads, reminders });
  } catch (err) {
    return Response.json({ error: `Firestore read fail: ${err.message}` }, { status: 500 });
  }
}

// ------------------------------- POST ------------------------------
export async function POST(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const { lead, transcript, businessId, langKey, mode, durationSec } = body;

  // ---- Case 1: sirf ek reminder banana hai (dashboard ka manual form) ----
  if (!lead && body.reminder && typeof body.reminder === 'object') {
    const r = body.reminder;
    if (!r.title || !r.due_at) {
      return Response.json({ error: 'Reminder me "title" aur "due_at" chahiye.' }, { status: 400 });
    }
    const dueDate = new Date(r.due_at);
    if (isNaN(dueDate.getTime())) {
      return Response.json({ error: 'due_at valid date nahi hai.' }, { status: 400 });
    }
    const reminderOnly = {
      id: newId(),
      created_at: new Date().toISOString(),
      lead_id: r.lead_id || null,
      due_at: dueDate.toISOString(),
      title: String(r.title).slice(0, 200),
      note: r.note ? String(r.note).slice(0, 500) : '',
      phone: r.phone || null,
      business_id: r.business_id || businessId || null,
      language: r.language || langKey || null,
      done: false,
      manual: true,
    };

    const dbR = await getDb();
    if (!dbR) {
      mem.reminders.push(reminderOnly);
      return Response.json({ ok: true, storage: 'memory', persistent: false, reminder: reminderOnly });
    }
    try {
      await dbR.collection('voice_reminders').doc(reminderOnly.id).set(reminderOnly);
      return Response.json({ ok: true, storage: 'firestore', persistent: true, reminder: reminderOnly });
    } catch (err) {
      mem.reminders.push(reminderOnly);
      return Response.json({ ok: true, storage: 'memory (Firestore write fail)', persistent: false, warning: err.message, reminder: reminderOnly });
    }
  }

  // ---- Case 2: call khatam hone pe poora lead ----
  if (!lead || typeof lead !== 'object') {
    return Response.json({ error: '"lead" object chahiye.' }, { status: 400 });
  }

  const now = new Date().toISOString();
  const record = {
    id: newId(),
    created_at: now,
    business_id: businessId || null,
    language: lead.language || langKey || null,
    call_mode: mode || null,
    duration_sec: typeof durationSec === 'number' ? durationSec : null,

    name: lead.name || null,
    phone: lead.phone || null,
    email: lead.email || null,
    business_name: lead.business_name || null,
    need: lead.need || null,
    budget: lead.budget || null,
    interest: lead.interest || 'cold',
    next_step: lead.next_step || null,
    objections: Array.isArray(lead.objections) ? lead.objections : [],
    summary: lead.summary || null,
    handoff_to_human: Boolean(lead.handoff_to_human),
    status: lead.interest === 'do_not_call' ? 'do_not_call' : 'new',
    transcript: Array.isArray(transcript) ? transcript : [],
  };

  // follow_up_at ho to saath me ek reminder bhi bana do
  let reminder = null;
  if (lead.follow_up_at) {
    const due = new Date(lead.follow_up_at);
    if (!isNaN(due.getTime())) {
      reminder = {
        id: newId(),
        created_at: now,
        lead_id: record.id,
        due_at: due.toISOString(),
        title: `Follow up: ${record.name || record.phone || 'lead'}`,
        note: record.next_step || record.summary || '',
        phone: record.phone || null,
        business_id: businessId || null,
        language: record.language || null,
        done: false,
      };
    }
  }

  const db = await getDb();

  if (!db) {
    mem.leads.push(record);
    if (reminder) mem.reminders.push(reminder);
    return Response.json({ ok: true, storage: 'memory', persistent: false, lead: record, reminder });
  }

  try {
    await db.collection('voice_leads').doc(record.id).set(record);
    if (reminder) await db.collection('voice_reminders').doc(reminder.id).set(reminder);
    return Response.json({ ok: true, storage: 'firestore', persistent: true, lead: record, reminder });
  } catch (err) {
    // Firestore fail hua to lead khoni nahi chahiye — memory me daal do
    mem.leads.push(record);
    if (reminder) mem.reminders.push(reminder);
    return Response.json({
      ok: true,
      storage: 'memory (Firestore write fail)',
      persistent: false,
      warning: err.message,
      lead: record,
      reminder,
    });
  }
}

// ------------------------------ PATCH ------------------------------
// Lead ka status badalna, ya reminder ko "done" mark karna
export async function PATCH(req) {
  let body;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON.' }, { status: 400 });
  }

  const { kind, id, patch } = body;
  if (!id || !patch || typeof patch !== 'object') {
    return Response.json({ error: '"id" aur "patch" chahiye.' }, { status: 400 });
  }
  if (kind !== 'lead' && kind !== 'reminder') {
    return Response.json({ error: '"kind" ya "lead" hoga ya "reminder".' }, { status: 400 });
  }

  const collection = kind === 'lead' ? 'voice_leads' : 'voice_reminders';
  const bucket = kind === 'lead' ? mem.leads : mem.reminders;
  const db = await getDb();

  if (!db) {
    const item = bucket.find((x) => x.id === id);
    if (!item) return Response.json({ error: 'Nahi mila.' }, { status: 404 });
    Object.assign(item, patch, { updated_at: new Date().toISOString() });
    return Response.json({ ok: true, item });
  }

  try {
    await db.collection(collection).doc(id).set({ ...patch, updated_at: new Date().toISOString() }, { merge: true });
    const doc = await db.collection(collection).doc(id).get();
    return Response.json({ ok: true, item: { id: doc.id, ...doc.data() } });
  } catch (err) {
    return Response.json({ error: `Update fail: ${err.message}` }, { status: 500 });
  }
}

// ------------------------------ DELETE -----------------------------
export async function DELETE(req) {
  const url = new URL(req.url);
  const id = url.searchParams.get('id');
  const kind = url.searchParams.get('kind') || 'lead';
  if (!id) return Response.json({ error: '"id" chahiye.' }, { status: 400 });

  const collection = kind === 'lead' ? 'voice_leads' : 'voice_reminders';
  const db = await getDb();

  if (!db) {
    const bucket = kind === 'lead' ? mem.leads : mem.reminders;
    const i = bucket.findIndex((x) => x.id === id);
    if (i >= 0) bucket.splice(i, 1);
    return Response.json({ ok: true });
  }

  try {
    await db.collection(collection).doc(id).delete();
    return Response.json({ ok: true });
  } catch (err) {
    return Response.json({ error: `Delete fail: ${err.message}` }, { status: 500 });
  }
}
