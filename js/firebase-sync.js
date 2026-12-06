import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-app.js";
import { getAuth, signInWithPopup, GoogleAuthProvider, signInAnonymously, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-auth.js";
import { getFirestore, doc, setDoc, getDoc } from "https://www.gstatic.com/firebasejs/11.0.1/firebase-firestore.js";

try {
  let db = null;
  let auth = null;
  let currentUser = null;

  window.__cloudHook = async (latestState) => {
    if (db && currentUser) {
      await setDoc(doc(db, 'users', currentUser.uid, 'appData', 'mainState'), latestState);
    }
  };

  window.__googleLogin = async () => {
    if (!auth) return alert('Primero guarda tu firebaseConfig.');
    await signInWithPopup(auth, new GoogleAuthProvider());
  };

  window.__initFirebase = (cfg) => {
    const app = initializeApp(cfg);
    auth = getAuth(app);
    db = getFirestore(app);

    onAuthStateChanged(auth, async (user) => {
      if (user) {
        currentUser = user;
        const dot = document.getElementById('cloud-status-dot');
        const txt = document.getElementById('cloud-status-text');
        if (dot) dot.className = 'w-2 h-2 rounded-full bg-emerald-500 shrink-0';
        if (txt) txt.textContent = `Nube: ${user.email || 'Activa'}`;

        const snap = await getDoc(doc(db, 'users', user.uid, 'appData', 'mainState'));
        if (snap.exists() && window.AppModules && window.AppModules.store) {
          window.AppModules.store.replaceState(snap.data());
        } else if (window.AppModules && window.AppModules.store) {
          await window.__cloudHook(window.AppModules.store.getState());
        }
      } else {
        signInAnonymously(auth).catch(() => {});
      }
    });
  };

  const savedFb = localStorage.getItem('smartfinanzas_fb_cfg');
  if (savedFb) {
    const input = document.getElementById('firebase-config-input');
    if (input) input.value = savedFb;
    window.__initFirebase(JSON.parse(savedFb));
  }
} catch (_) {}
