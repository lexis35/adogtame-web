import { initializeApp } from "firebase/app";
import { getFirestore } from "firebase/firestore";
import { getAuth } from "firebase/auth";

const firebaseConfig = {
    apiKey: "AIzaSyAHtyZGX2GgpE-30uEhqLo-je4us9d2S4s",
    authDomain: "adogtame-fec57.firebaseapp.com",
    projectId: "adogtame-fec57",
    storageBucket: "adogtame-fec57.firebasestorage.app",
    messagingSenderId: "660622198246",
    appId: "1:660622198246:web:82a8b4e87d366a367b4227"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);