// Google 登入（Firebase Authentication）與雲端存檔（Cloud Firestore）。安全規則在 firestore.rules
const CDN = 'https://www.gstatic.com/firebasejs/12.19.0/';
export async function make(cfg) {
  const [A, U, F] = await Promise.all(['app', 'auth', 'firestore-lite'].map((n) => import(/* @vite-ignore */ `${CDN}firebase-${n}.js`))); const app = A.initializeApp(cfg), auth = U.getAuth(app), db = F.getFirestore(app); auth.languageCode = 'zh-TW';
  const pick = (u) => ({ uid: u.uid, name: u.displayName || u.email || 'Google 帳號', photo: u.photoURL || '', email: u.email || '' });
  return {
    current: () => new Promise((r) => { const un = U.onAuthStateChanged(auth, (u) => { un(); r(u ? pick(u) : null); }, () => { un(); r(null); }); }),
    signIn: async () => { const p = new U.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return pick((await U.signInWithPopup(auth, p)).user); },
    signOut: () => U.signOut(auth),
    // 意見回饋：登入的玩家只能送出，讀取與刪除只有管理員可以（由 firestore.rules 把關）
    fbSend: (text) => { const u = auth.currentUser; if (!u) throw new Error('請先登入'); return F.addDoc(F.collection(db, 'feedback'), { uid: u.uid, name: (u.displayName || '').slice(0, 80), email: u.email || '', text, at: F.serverTimestamp() }); },
    fbList: async (after, n = 30) => { const s = await F.getDocs(F.query(F.collection(db, 'feedback'), F.orderBy('at', 'desc'), ...(after ? [F.startAfter(after)] : []), F.limit(n))); return { rows: s.docs.map((d) => { const x = d.data(); return { id: d.id, name: x.name, email: x.email, text: x.text, at: x.at?.toMillis?.() || 0 }; }), last: s.docs.at(-1) || null, more: s.docs.length === n }; },
    fbDel: (id) => F.deleteDoc(F.doc(db, 'feedback', id)),
    // 每日挑戰排行榜：只能新增自己的一筆，不能修改（由 firestore.rules 把關）
    boardPut: (day, o) => { const u = auth.currentUser; if (!u) throw new Error('登入後才能參加排名'); return F.setDoc(F.doc(db, 'board', day, 'e', u.uid), { n: String(o.n).slice(0, 12), s: Math.round(o.s), at: F.serverTimestamp() }); },
    boardTop: async (day, n = 50) => { const s = await F.getDocs(F.query(F.collection(db, 'board', day, 'e'), F.orderBy('s', 'desc'), F.limit(n))); return s.docs.map((d) => { const x = d.data(); return { id: d.id, n: x.n, s: x.s }; }); },
    // 帳號名單：登入時記一筆，只有管理員能列出
    accReg: async () => { const u = auth.currentUser; if (!u) return; const r = F.doc(db, 'accounts', u.uid), o = { name: (u.displayName || '').slice(0, 80), email: u.email || '', seen: F.serverTimestamp() }; if ((await F.getDoc(r)).exists()) await F.updateDoc(r, o); else await F.setDoc(r, { ...o, at: F.serverTimestamp() }); },
    accDel: () => F.deleteDoc(F.doc(db, 'accounts', auth.currentUser.uid)),
    accCount: async () => (await F.getCount(F.collection(db, 'accounts'))).data().count,
    accList: async (after, n = 50) => { const s = await F.getDocs(F.query(F.collection(db, 'accounts'), F.orderBy('at', 'desc'), ...(after ? [F.startAfter(after)] : []), F.limit(n))); return { rows: s.docs.map((d) => { const x = d.data(); return { id: d.id, name: x.name, email: x.email, at: x.at?.toMillis?.() || 0, seen: x.seen?.toMillis?.() || 0 }; }), last: s.docs.at(-1) || null, more: s.docs.length === n }; },
    driver: (uid) => { const D = (k) => F.doc(db, 'users', uid, 'd', k); return { uid, CH: 700000, get: async (k) => { const s = await F.getDoc(D(k)); return s.exists() ? s.data() : null; }, put: (k, o) => F.setDoc(D(k), o), del: (k) => F.deleteDoc(D(k)) }; },
  };
}
