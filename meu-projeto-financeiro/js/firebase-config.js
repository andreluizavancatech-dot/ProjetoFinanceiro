// Importações modulares via CDN
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js";
import {
    getFirestore,
    collection,
    addDoc,
    deleteDoc,
    doc,
    onSnapshot
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const firebaseConfig = {
    apiKey: "AIzaSyBE5Vy43IMeWyHXhujB5aXdiCeDWcxiriw",
    authDomain: "projfinanceira-7669b.firebaseapp.com",
    projectId: "projfinanceira-7669b",
    storageBucket: "projfinanceira-7669b.firebasestorage.app",
    messagingSenderId: "160083942888",
    appId: "1:160083942888:web:f673ceef67ccaf062dd85d"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

export { db, collection, addDoc, deleteDoc, doc, onSnapshot };