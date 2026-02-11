import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-app.js';
import { getFirestore } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-firestore.js';
import { getStorage } from 'https://www.gstatic.com/firebasejs/10.7.1/firebase-storage.js';

const firebaseConfig = {
  apiKey: "AIzaSyCARw4qprSQOruFX-z6YXhCKjwoat6gp9U",
  authDomain: "rotaadoisweb.firebaseapp.com",
  projectId: "rotaadoisweb",
  storageBucket: "rotaadoisweb.firebasestorage.app",
  messagingSenderId: "248793739103",
  appId: "1:248793739103:web:b7ffd1770e4a8b74c450ea"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const storage = getStorage(app);

export { db, storage };