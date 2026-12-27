// Google 登入（Firebase Authentication）與雲端存檔（Cloud Firestore）。安全規則在 firestore.rules
const CDN = 'https://www.gstatic.com/firebasejs/12.19.0/';
export async function make(cfg) {
  const [A, U, F] = await Promise.all(['app', 'auth', 'firestore-lite'].map((n) => import(/* @vite-ignore */ `${CDN}firebase-${n}.js`))); const app = A.initializeApp(cfg), auth = U.getAuth(app), db = F.getFirestore(app); auth.languageCode = 'zh-TW';
  const pick = (u) => ({ uid: u.uid, name: u.displayName || u.email || 'Google 帳號', photo: u.photoURL || '', email: u.email || '' });
  return {
    current: () => new Promise((r) => { const un = U.onAuthStateChanged(auth, (u) => { un(); r(u ? pick(u) : null); }, () => { un(); r(null); }); }),
    signIn: async () => { const p = new U.GoogleAuthProvider(); p.setCustomParameters({ prompt: 'select_account' }); return pick((await U.signInWithPopup(auth, p)).user); },
    signOut: () => U.signOut(auth),
    driver: (uid) => { const D = (k) => F.doc(db, 'users', uid, 'd', k); return { uid, CH: 700000, get: async (k) => { const s = await F.getDoc(D(k)); return s.exists() ? s.data() : null; }, put: (k, o) => F.setDoc(D(k), o), del: (k) => F.deleteDoc(D(k)) }; },
  };
}
