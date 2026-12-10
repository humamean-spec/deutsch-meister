// @ts-nocheck
import React, { useState, useEffect, useRef } from 'react';
import {
  Volume2, VolumeX, ArrowRight, CheckCircle2, XCircle, Trophy, RefreshCw,
  Home, BookOpen, Hash, Users, Grid, Move, Star, Layers, Brain,
  MessageSquare, Clock, Timer, MapPin, PenTool, UserCheck, Save,
  AlertTriangle, Bot, Send, Sparkles, Loader2, Award, RotateCcw,
  Edit3, Check, X, PlayCircle, Gamepad2, Swords, Cloud
} from 'lucide-react';

// --- FIREBASE IMPORTS (Untuk mode Preview / Opsional) ---
import { initializeApp } from 'firebase/app';
import { getAuth, signInAnonymously, onAuthStateChanged, signInWithCustomToken } from 'firebase/auth';
import { getFirestore, doc, setDoc, getDoc, deleteDoc, collection, getDocs } from 'firebase/firestore';

// --- DETEKSI LINGKUNGAN (PREVIEW vs CLOUDFLARE PAGES) ---
let app = null;
let auth = null;
let db = null;
const appId = typeof __app_id !== 'undefined' ? __app_id : 'deutsch-meister';
const isPreviewEnv = typeof __firebase_config !== 'undefined' && Boolean(__firebase_config);

// Jalur API Cloudflare Pages Functions (default: '/api', bisa diubah lewat window.__CF_API_BASE__)
const CF_API_BASE =
  (typeof window !== 'undefined' && window.__CF_API_BASE__) || '/api';

try {
  if (isPreviewEnv) {
    const firebaseConfig = JSON.parse(__firebase_config);
    app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);
  }
} catch (e) {
  console.error('Firebase initialization error:', e);
}

// --- CLIENT ID STABIL UNTUK CLOUDFLARE KV & LOCALSTORAGE ---
const getOrCreateClientId = () => {
  try {
    const key = 'dm_student_uid';
    let uid = window.localStorage.getItem(key);
    if (!uid) {
      uid = 'stu_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      window.localStorage.setItem(key, uid);
    }
    return uid;
  } catch (e) {
    return 'stu_guest';
  }
};

// --- ADAPTER PENYIMPANAN TERPADU (FIREBASE / CLOUDFLARE KV / LOCALSTORAGE) ---
const localStore = {
  getProfile: () => {
    try {
      const raw = window.localStorage.getItem('dm_profile');
      return raw ? JSON.parse(raw) : null;
    } catch { return null; }
  },
  setProfile: (data) => {
    try { window.localStorage.setItem('dm_profile', JSON.stringify(data)); } catch {}
  },
  getAllProgress: () => {
    try {
      const raw = window.localStorage.getItem('dm_progress_map');
      return raw ? JSON.parse(raw) : {};
    } catch { return {}; }
  },
  setProgress: (gameId, data) => {
    try {
      const map = localStore.getAllProgress();
      map[gameId] = data;
      window.localStorage.setItem('dm_progress_map', JSON.stringify(map));
    } catch {}
  },
  deleteProgress: (gameId) => {
    try {
      const map = localStore.getAllProgress();
      delete map[gameId];
      window.localStorage.setItem('dm_progress_map', JSON.stringify(map));
    } catch {}
  }
};

const storageService = {
  async loadProfile(user) {
    // 1. Mode Preview (Firebase)
    if (isPreviewEnv && user && db) {
      try {
        const docRef = doc(db, 'artifacts', appId, 'users', user.uid, 'profile', 'data');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) return docSnap.data();
      } catch (e) {
        console.error('Firebase loadProfile error:', e);
      }
      return null;
    }

    // 2. Mode Cloudflare Pages Functions + KV
    const uid = getOrCreateClientId();
    try {
      const res = await fetch(`${CF_API_BASE}/progress?userId=${encodeURIComponent(uid)}&type=profile`);
      if (res.ok) {
        const json = await res.json();
        if (json?.data?.name) {
          localStore.setProfile(json.data);
          return json.data;
        }
      }
    } catch (e) {
      // Fallback ke localStorage jika API Cloudflare belum aktif
    }
    return localStore.getProfile();
  },

  async saveProfile(user, name) {
    const payload = { name, updatedAt: Date.now() };
    localStore.setProfile(payload);

    if (isPreviewEnv && user && db) {
      try {
        await setDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'profile', 'data'), payload);
      } catch (e) {
        console.error('Firebase saveProfile error:', e);
      }
      return { mode: 'firebase' };
    }

    const uid = getOrCreateClientId();
    try {
      const res = await fetch(`${CF_API_BASE}/progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: uid, type: 'profile', data: payload })
      });
      if (res.ok) return { mode: 'cloudflare' };
    } catch (e) {}
    return { mode: 'local' };
  },

  async listSavedGameIds(user) {
    if (isPreviewEnv && user && db) {
      try {
        const snap = await getDocs(collection(db, 'artifacts', appId, 'users', user.uid, 'gameProgress'));
        return snap.docs.map((d) => d.id);
      } catch (e) {
        return [];
      }
    }

    const uid = getOrCreateClientId();
    try {
      const res = await fetch(`${CF_API_BASE}/progress?userId=${encodeURIComponent(uid)}&type=list`);
      if (res.ok) {
        const json = await res.json();
        if (Array.isArray(json?.gameIds)) return json.gameIds;
      }
    } catch (e) {}
    return Object.keys(localStore.getAllProgress());
  },

  async getGameProgress(user, gameId) {
    if (isPreviewEnv && user && db) {
      try {
        const docRef = doc(db, 'artifacts', appId, 'users', user.uid, 'gameProgress', gameId);
        const docSnap = await getDoc(docRef);
        return docSnap.exists() ? docSnap.data() : null;
      } catch (e) {
        return null;
      }
    }

    const uid = getOrCreateClientId();
    try {
      const res = await fetch(
        `${CF_API_BASE}/progress?userId=${encodeURIComponent(uid)}&type=game&gameId=${encodeURIComponent(gameId)}`
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.data) return json.data;
      }
    } catch (e) {}

    const map = localStore.getAllProgress();
    return map[gameId] || null;
  },

  async saveGameProgress(user, gameId, gameData) {
    const payload = { ...gameData, savedAt: Date.now() };
    localStore.setProgress(gameId, payload);

    if (isPreviewEnv && user && db) {
      await setDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'gameProgress', gameId), payload);
      return { mode: 'firebase' };
    }

    const uid = getOrCreateClientId();
    try {
      const res = await fetch(`${CF_API_BASE}/progress`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId: uid, type: 'game', gameId, data: payload })
      });
      if (res.ok) return { mode: 'cloudflare' };
    } catch (e) {}
    return { mode: 'local' };
  },

  async deleteGameProgress(user, gameId) {
    localStore.deleteProgress(gameId);

    if (isPreviewEnv && user && db) {
      try {
        await deleteDoc(doc(db, 'artifacts', appId, 'users', user.uid, 'gameProgress', gameId));
      } catch (e) {}
      return;
    }

    const uid = getOrCreateClientId();
    try {
      await fetch(
        `${CF_API_BASE}/progress?userId=${encodeURIComponent(uid)}&gameId=${encodeURIComponent(gameId)}`,
        { method: 'DELETE' }
      );
    } catch (e) {}
  }
};

// --- GEMINI API SETUP (Otomatis via Cloudflare Function '/api/chat' saat di-publish) ---
const apiKey = ""; // Disediakan otomatis saat Preview; di Cloudflare gunakan /api/chat

const callGemini = async (history, userName) => {
  // Jika berjalan di Cloudflare Pages (bukan Preview), kirim melalui jalur aman /api/chat
  if (!isPreviewEnv) {
    try {
      const res = await fetch(`${CF_API_BASE}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          history: history.slice(-8),
          userName: userName || 'Freund'
        })
      });
      if (res.ok) {
        const data = await res.json();
        return data.reply || 'Entschuldigung, saya belum menangkap maksudmu. Bisa diulangi lagi?';
      }
      throw new Error(`CF Chat HTTP ${res.status}`);
    } catch (error) {
      return 'Koneksi ke Herr Humam melalui Cloudflare belum aktif. Pastikan GEMINI_API_KEY sudah diatur di Cloudflare Pages ya! 🇩🇪';
    }
  }

  // Mode Preview langsung ke Gemini API
  const apiUrl = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3-flash-preview:generateContent?key=${apiKey}`;

  const systemInstruction = {
    parts: [{
      text: `You are "Herr Humam", a warm, patient, and encouraging German language tutor for A1 beginner students.
The student's name is "${userName || 'Freund'}".

RULES:
1. Respond primarily in simple, natural German suitable for A1 beginners.
2. If the student makes a grammar or spelling mistake in German, gently correct it in a short friendly note (in Indonesian or simple German), e.g., "(Koreksi kecil: kita pakai 'Ich bin', bukan 'Ich ist' 😊)".
3. If the student asks a question in Indonesian, answer clearly and briefly in Indonesian, then invite them to try a simple sentence in German.
4. Keep every response concise (2–4 short sentences max) so it feels like a fun chat.
5. Use occasional friendly emojis 🇩🇪✨.
6. Stay in character as Herr Humam.`
    }]
  };

  const contents = history.slice(-8).map((msg) => ({
    role: msg.role === 'user' ? 'user' : 'model',
    parts: [{ text: msg.text }]
  }));

  const payload = {
    contents,
    systemInstruction,
    generationConfig: {
      temperature: 0.7,
      maxOutputTokens: 220,
    }
  };

  const delays = [1000, 2000, 4000];
  for (let attempt = 0; attempt <= delays.length; attempt++) {
    try {
      const response = await fetch(apiUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      if (!response.ok) {
        if (attempt < delays.length) {
          await new Promise((r) => setTimeout(r, delays[attempt]));
          continue;
        }
        throw new Error(`HTTP ${response.status}`);
      }

      const result = await response.json();
      const text = result?.candidates?.[0]?.content?.parts?.[0]?.text;
      return text || 'Entschuldigung, saya belum menangkap maksudmu. Bisa diulangi lagi?';
    } catch (error) {
      if (attempt < delays.length) {
        await new Promise((r) => setTimeout(r, delays[attempt]));
      } else {
        return 'Maaf, koneksi ke Herr Humam sedang terganggu. Coba kirim pesan lagi sebentar ya! 🇩🇪';
      }
    }
  }
};

// --- 1. CENTRALIZED CONTENT (DATABASE SOAL BAWAAN) ---
const defaultContent = {
  articles: [
    { word: 'Tisch', article: 'Der', meaning: 'Meja' },
    { word: 'Apfel', article: 'Der', meaning: 'Apel' },
    { word: 'Ball', article: 'Der', meaning: 'Bola' },
    { word: 'Hund', article: 'Der', meaning: 'Anjing' },
    { word: 'Stuhl', article: 'Der', meaning: 'Kursi' },
    { word: 'Lehrer', article: 'Der', meaning: 'Guru (Lk)' },
    { word: 'Schüler', article: 'Der', meaning: 'Siswa (Lk)' },
    { word: 'Bleistift', article: 'Der', meaning: 'Pensil' },
    { word: 'Computer', article: 'Der', meaning: 'Komputer' },
    { word: 'Vater', article: 'Der', meaning: 'Ayah' },
    { word: 'Sonne', article: 'Die', meaning: 'Matahari' },
    { word: 'Katze', article: 'Die', meaning: 'Kucing' },
    { word: 'Lampe', article: 'Die', meaning: 'Lampu' },
    { word: 'Frau', article: 'Die', meaning: 'Wanita / Ibu' },
    { word: 'Lehrerin', article: 'Die', meaning: 'Guru (Pr)' },
    { word: 'Tasche', article: 'Die', meaning: 'Tas' },
    { word: 'Tafel', article: 'Die', meaning: 'Papan Tulis' },
    { word: 'Tür', article: 'Die', meaning: 'Pintu' },
    { word: 'Mutter', article: 'Die', meaning: 'Ibu' },
    { word: 'Banane', article: 'Die', meaning: 'Pisang' },
    { word: 'Buch', article: 'Das', meaning: 'Buku' },
    { word: 'Auto', article: 'Das', meaning: 'Mobil' },
    { word: 'Haus', article: 'Das', meaning: 'Rumah' },
    { word: 'Fenster', article: 'Das', meaning: 'Jendela' },
    { word: 'Kind', article: 'Das', meaning: 'Anak' },
    { word: 'Mädchen', article: 'Das', meaning: 'Anak Perempuan' },
    { word: 'Heft', article: 'Das', meaning: 'Buku Tulis' },
    { word: 'Lineal', article: 'Das', meaning: 'Penggaris' },
    { word: 'Handy', article: 'Das', meaning: 'HP' },
    { word: 'Wasser', article: 'Das', meaning: 'Air' }
  ],
  numbers: [
    { digit: '0', german: 'null' }, { digit: '1', german: 'eins' }, { digit: '2', german: 'zwei' },
    { digit: '3', german: 'drei' }, { digit: '4', german: 'vier' }, { digit: '5', german: 'fünf' },
    { digit: '6', german: 'sechs' }, { digit: '7', german: 'sieben' }, { digit: '8', german: 'acht' },
    { digit: '9', german: 'neun' }, { digit: '10', german: 'zehn' },
    { digit: '11', german: 'elf' }, { digit: '12', german: 'zwölf' }, { digit: '13', german: 'dreizehn' },
    { digit: '14', german: 'vierzehn' }, { digit: '15', german: 'fünfzehn' }, { digit: '16', german: 'sechzehn' },
    { digit: '17', german: 'siebzehn' }, { digit: '18', german: 'achtzehn' }, { digit: '19', german: 'neunzehn' },
    { digit: '20', german: 'zwanzig' }, { digit: '30', german: 'dreißig' }, { digit: '40', german: 'vierzig' },
    { digit: '50', german: 'fünfzig' }, { digit: '60', german: 'sechzig' }, { digit: '70', german: 'siebzig' },
    { digit: '80', german: 'achtzig' }, { digit: '90', german: 'neunzig' }, { digit: '100', german: 'hundert' },
    { digit: '21', german: 'einundzwanzig' }, { digit: '25', german: 'fünfundzwanzig' },
    { digit: '33', german: 'dreiunddreißig' }, { digit: '42', german: 'zweiundvierzig' },
    { digit: '55', german: 'fünfundfünfzig' }, { digit: '68', german: 'achtundsechzig' },
    { digit: '76', german: 'sechsundsiebzig' }, { digit: '99', german: 'neunundneunzig' }
  ],
  sentences: [
    { id: 1, text: 'Ich komme aus Indonesien', meaning: 'Saya berasal dari Indonesia', parts: ['aus', 'Ich', 'Indonesien', 'komme'] },
    { id: 2, text: 'Wie heißt du', meaning: 'Siapa namamu?', parts: ['du', 'heißt', 'Wie'] },
    { id: 3, text: 'Das ist meine Mutter', meaning: 'Ini adalah ibuku', parts: ['Mutter', 'Das', 'meine', 'ist'] },
    { id: 4, text: 'Ich wohne in Jakarta', meaning: 'Saya tinggal di Jakarta', parts: ['wohne', 'in', 'Ich', 'Jakarta'] },
    { id: 5, text: 'Guten Morgen Herr Müller', meaning: 'Selamat pagi Pak Müller', parts: ['Herr', 'Morgen', 'Guten', 'Müller'] },
    { id: 6, text: 'Ich bin zwanzig Jahre alt', meaning: 'Saya berumur 20 tahun', parts: ['alt', 'Ich', 'Jahre', 'bin', 'zwanzig'] },
    { id: 7, text: 'Mein Hobby ist Fußball', meaning: 'Hobi saya sepak bola', parts: ['ist', 'Hobby', 'Fußball', 'Mein'] },
    { id: 8, text: 'Ich lerne Deutsch', meaning: 'Saya belajar bahasa Jerman', parts: ['Deutsch', 'lerne', 'Ich'] },
    { id: 9, text: 'Ich bin Schüler', meaning: 'Saya seorang siswa', parts: ['Schüler', 'bin', 'Ich'] },
    { id: 10, text: 'Das ist mein Freund', meaning: 'Ini adalah teman (lk) saya', parts: ['ist', 'Freund', 'mein', 'Das'] },
    { id: 11, text: 'Er kommt aus Deutschland', meaning: 'Dia berasal dari Jerman', parts: ['aus', 'Er', 'Deutschland', 'kommt'] },
    { id: 12, text: 'Sie wohnt in Berlin', meaning: 'Dia tinggal di Berlin', parts: ['wohnt', 'Sie', 'Berlin', 'in'] },
    { id: 13, text: 'Wer ist das', meaning: 'Siapa itu?', parts: ['das', 'Wer', 'ist'] },
    { id: 14, text: 'Das sind meine Eltern', meaning: 'Ini adalah orang tua saya', parts: ['sind', 'meine', 'Eltern', 'Das'] },
    { id: 15, text: 'Wir sind Studenten', meaning: 'Kami adalah mahasiswa', parts: ['Studenten', 'sind', 'Wir'] }
  ],
  memory: [
    { de: 'Hallo', id: 'Halo' }, { de: 'Guten Morgen', id: 'Selamat Pagi' },
    { de: 'Guten Tag', id: 'Selamat Siang' }, { de: 'Guten Abend', id: 'Selamat Sore/Malam' },
    { de: 'Grüß Gott', id: 'Salam (Jerman Selatan)' }, { de: 'Servus', id: 'Halo/Dah (Non-formal)' },
    { de: 'Moin', id: 'Halo (Jerman Utara)' }, { de: 'Tschüss', id: 'Dah! (Selamat tinggal)' },
    { de: 'Auf Wiedersehen', id: 'Sampai jumpa (Formal)' }, { de: 'Bis bald', id: 'Sampai jumpa segera' },
    { de: 'Bis später', id: 'Sampai nanti' }, { de: 'Bis morgen', id: 'Sampai besok' },
    { de: 'Gute Nacht', id: 'Selamat tidur' }, { de: "Mach's gut", id: 'Jaga diri baik-baik' },
    { de: "Wie geht's?", id: 'Apa kabar?' }, { de: 'Danke, gut', id: 'Baik, terima kasih' },
    { de: 'Willkommen', id: 'Selamat datang' }, { de: 'Viel Glück', id: 'Semoga berhasil' }
  ],
  kennenlernen: [
    { question: 'Nama saya Budi', options: ['Ich heiße Budi', 'Du heißt Budi', 'Er heißt Budi'], correct: 'Ich heiße Budi' },
    { question: 'Saya berasal dari Indonesia', options: ['Ich komme aus Indonesien', 'Ich wohne aus Indonesien', 'Ich bin Indonesien'], correct: 'Ich komme aus Indonesien' },
    { question: "Apa arti: 'Wie geht es dir?'", options: ['Apa kabar?', 'Siapa namamu?', 'Dari mana asalmu?'], correct: 'Apa kabar?' },
    { question: "Bahasa Jerman: 'Selamat Pagi'", options: ['Guten Morgen', 'Gute Nacht', 'Guten Tag'], correct: 'Guten Morgen' },
    { question: 'Dia (Laki-laki) tinggal di Bali', options: ['Er wohnt in Bali', 'Sie wohnt in Bali', 'Es wohnt in Bali'], correct: 'Er wohnt in Bali' },
    { question: 'Cara menanyakan nama secara FORMAL (Sopan):', options: ['Wie heißen Sie?', 'Wie heißt du?', 'Wer bist du?'], correct: 'Wie heißen Sie?' },
    { question: 'Terima kasih banyak!', options: ['Vielen Dank!', 'Bitte schön!', 'Entschuldigung!'], correct: 'Vielen Dank!' },
    { question: "Jawaban untuk: 'Woher kommst du?'", options: ['Ich komme aus...', 'Ich heiße...', 'Ich bin...'], correct: 'Ich komme aus...' },
    { question: 'Selamat tidur', options: ['Gute Nacht', 'Guten Abend', 'Schlaf gut'], correct: 'Gute Nacht' },
    { question: 'Berapa umurmu?', options: ['Wie alt bist du?', 'Wie geht es dir?', 'Wo wohnst du?'], correct: 'Wie alt bist du?' },
    { question: "Benar atau Salah: 'Du' digunakan untuk berbicara dengan guru atau orang asing.", options: ['Benar (Richtig)', 'Salah (Falsch)'], correct: 'Salah (Falsch)' },
    { question: "Benar atau Salah: 'Auf Wiedersehen' adalah salam perpisahan yang sopan/formal.", options: ['Benar (Richtig)', 'Salah (Falsch)'], correct: 'Benar (Richtig)' },
    { question: "Benar atau Salah: 'Guten Abend' diucapkan pada jam 10 pagi.", options: ['Benar (Richtig)', 'Salah (Falsch)'], correct: 'Salah (Falsch)' },
    { question: "Benar atau Salah: 'Entschuldigung' berarti 'Maaf' atau 'Permisi'.", options: ['Benar (Richtig)', 'Salah (Falsch)'], correct: 'Benar (Richtig)' },
    { question: "Benar atau Salah: 'Ich bin' bisa digunakan untuk menyebutkan nama (Contoh: Ich bin Sarah).", options: ['Benar (Richtig)', 'Salah (Falsch)'], correct: 'Benar (Richtig)' },
    { question: "Konsep: Orang Jerman menggunakan 'Sie' (Anda) untuk situasi resmi.", options: ['Benar (Richtig)', 'Salah (Falsch)'], correct: 'Benar (Richtig)' },
    { question: "Grammar: Kalimat 'Ich wohnst in Berlin' sudah benar.", options: ['Benar (Richtig)', 'Salah (Falsch)'], correct: 'Salah (Falsch)' },
    { question: "Apa bahasa Jermannya 'Siapa itu?'", options: ['Wer ist das?', 'Was ist das?', 'Wo ist das?'], correct: 'Wer ist das?' },
    { question: "Benar atau Salah: 'Bis später' artinya 'Sampai jumpa nanti'.", options: ['Benar (Richtig)', 'Salah (Falsch)'], correct: 'Benar (Richtig)' },
    { question: 'Lengkapi kalimat: Das _____ Herr Schmidt.', options: ['ist', 'bist', 'bin'], correct: 'ist' }
  ],
  konjugation: [
    { question: 'Ich ______ Budi. (heißen)', options: ['heiße', 'heißt', 'heißen'], correct: 'heiße' },
    { question: 'Du ______ aus Bali. (kommen)', options: ['kommst', 'komme', 'kommt'], correct: 'kommst' },
    { question: 'Er ______ in Jakarta. (wohnen)', options: ['wohnt', 'wohnst', 'wohne'], correct: 'wohnt' },
    { question: 'Wir ______ Deutsch. (lernen)', options: ['lernen', 'lerne', 'lernt'], correct: 'lernen' },
    { question: 'Das ______ meine Mutter. (sein)', options: ['ist', 'bist', 'sind'], correct: 'ist' },
    { question: 'Ihr ______ Fußball. (spielen)', options: ['spielt', 'spiele', 'spielen'], correct: 'spielt' },
    { question: 'Ich ______ Schüler. (sein)', options: ['bin', 'bist', 'ist'], correct: 'bin' },
    { question: 'Sie (Dia Pr) ______ Musik. (hören)', options: ['hört', 'hörst', 'höre'], correct: 'hört' },
    { question: 'Woher ______ Sie? (kommen - Formal)', options: ['kommen', 'kommst', 'kommt'], correct: 'kommen' },
    { question: 'Wer ______ du? (sein)', options: ['bist', 'ist', 'bin'], correct: 'bist' }
  ],
  pronomen: [
    { question: 'Das ist Budi. ______ kommt aus Medan. (Dia Lk)', options: ['Er', 'Sie', 'Es'], correct: 'Er' },
    { question: 'Das ist Sarah. ______ wohnt in Bandung. (Dia Pr)', options: ['Sie', 'Er', 'Es'], correct: 'Sie' },
    { question: 'Ich heiße Anton. Das ist ______ Vater. (Ayah saya)', options: ['mein', 'meine', 'dein'], correct: 'mein' },
    { question: 'Ist das ______ Buch? (Buku kamu)', options: ['dein', 'mein', 'sein'], correct: 'dein' },
    { question: 'Das ist Herr Müller. ______ ist Lehrer. (Dia Lk)', options: ['Er', 'Sie', 'Es'], correct: 'Er' },
    { question: 'Das ist Frau Weber. ______ ist nett. (Dia Pr)', options: ['Sie', 'Er', 'Es'], correct: 'Sie' },
    { question: 'Das ist ein Kind. ______ spielt. (Dia Netral)', options: ['Es', 'Er', 'Sie'], correct: 'Es' },
    { question: 'Das sind Anna und Budi. ______ sind Freunde. (Mereka)', options: ['Sie', 'Wir', 'Ihr'], correct: 'Sie' },
    { question: 'Ich bin Budi und das ist ______ Mutter. (Ibu saya)', options: ['meine', 'mein', 'deine'], correct: 'meine' },
    { question: 'Wer ist das? Das ist ______ Bruder. (Saudara lk saya)', options: ['mein', 'meine', 'dein'], correct: 'mein' }
  ]
};

// --- DATA KHUSUS SCHULSACHEN BRAWL (2. TREFFEN: DIE SCHULE) ---
const BRAWL_VOCAB_BY_ARENA = {
  schule: [
    { word: 'Rucksack', art: 'der', indef: 'ein', neg: 'kein', icon: '🎒', adj: 'schwarz' },
    { word: 'Bleistift', art: 'der', indef: 'ein', neg: 'kein', icon: '✏️', adj: 'klein' },
    { word: 'Stuhl', art: 'der', indef: 'ein', neg: 'kein', icon: '🪑', adj: 'braun' },
    { word: 'Tisch', art: 'der', indef: 'ein', neg: 'kein', icon: '🪵', adj: 'groß' },
    { word: 'Schwamm', art: 'der', indef: 'ein', neg: 'kein', icon: '🧽', adj: 'bunt' },
    { word: 'Radiergummi', art: 'der', indef: 'ein', neg: 'kein', icon: '🧼', adj: 'klein' },
    { word: 'Zirkel', art: 'der', indef: 'ein', neg: 'kein', icon: '📐', adj: 'auf dem Tisch' },
    { word: 'Spitzer', art: 'der', indef: 'ein', neg: 'kein', icon: '⚙️', adj: 'klein' },
    { word: 'Kuli', art: 'der', indef: 'ein', neg: 'kein', icon: '🖊️', adj: 'billig' },
    { word: 'Globus', art: 'der', indef: 'ein', neg: 'kein', icon: '🌍', adj: 'in der Klasse' },
    { word: 'Tafel', art: 'die', indef: 'eine', neg: 'keine', icon: '⬛', adj: 'lang' },
    { word: 'Kreide', art: 'die', indef: 'eine', neg: 'keine', icon: '🖍️', adj: 'weiß' },
    { word: 'Schultasche', art: 'die', indef: 'eine', neg: 'keine', icon: '👜', adj: 'schwarz' },
    { word: 'Schere', art: 'die', indef: 'eine', neg: 'keine', icon: '✂️', adj: 'klein' },
    { word: 'Landkarte', art: 'die', indef: 'eine', neg: 'keine', icon: '🗺️', adj: 'in der Klasse' },
    { word: 'Heft', art: 'das', indef: 'ein', neg: 'kein', icon: '📓', adj: 'billig' },
    { word: 'Buch', art: 'das', indef: 'ein', neg: 'kein', icon: '📖', adj: 'interessant' },
    { word: 'Mäppchen', art: 'das', indef: 'ein', neg: 'kein', icon: '👝', adj: 'bunt' },
    { word: 'Lineal', art: 'das', indef: 'ein', neg: 'kein', icon: '📏', adj: 'lang' },
    { word: 'Wörterbuch', art: 'das', indef: 'ein', neg: 'kein', icon: '📘', adj: 'interessant' }
  ],
  kantine: [
    { word: 'Apfel', art: 'der', indef: 'ein', neg: 'kein', icon: '🍎', adj: 'rot' },
    { word: 'Saft', art: 'der', indef: 'ein', neg: 'kein', icon: '🧃', adj: 'kalt' },
    { word: 'Teller', art: 'der', indef: 'ein', neg: 'kein', icon: '🍽️', adj: 'weiß' },
    { word: 'Löffel', art: 'der', indef: 'ein', neg: 'kein', icon: '🥄', adj: 'klein' },
    { word: 'Kuchen', art: 'der', indef: 'ein', neg: 'kein', icon: '🍰', adj: 'lecker' },
    { word: 'Becher', art: 'der', indef: 'ein', neg: 'kein', icon: '🥤', adj: 'bunt' },
    { word: 'Milch', art: 'die', indef: 'eine', neg: 'keine', icon: '🥛', adj: 'frisch' },
    { word: 'Banane', art: 'die', indef: 'eine', neg: 'keine', icon: '🍌', adj: 'gelb' },
    { word: 'Tasse', art: 'die', indef: 'eine', neg: 'keine', icon: '☕', adj: 'warm' },
    { word: 'Flasche', art: 'die', indef: 'eine', neg: 'keine', icon: '🍼', adj: 'groß' },
    { word: 'Gabel', art: 'die', indef: 'eine', neg: 'keine', icon: '🍴', adj: 'klein' },
    { word: 'Brot', art: 'das', indef: 'ein', neg: 'kein', icon: '🍞', adj: 'frisch' },
    { word: 'Wasser', art: 'das', indef: 'ein', neg: 'kein', icon: '💧', adj: 'kalt' },
    { word: 'Eis', art: 'das', indef: 'ein', neg: 'kein', icon: '🍦', adj: 'süß' },
    { word: 'Brötchen', art: 'das', indef: 'ein', neg: 'kein', icon: '🥐', adj: 'lecker' },
    { word: 'Obst', art: 'das', indef: 'ein', neg: 'kein', icon: '🍇', adj: 'gesund' }
  ],
  lehrer: [
    { word: 'Computer', art: 'der', indef: 'ein', neg: 'kein', icon: '🖥️', adj: 'teuer' },
    { word: 'Lehrer', art: 'der', indef: 'ein', neg: 'kein', icon: '👨‍🏫', adj: 'klug' },
    { word: 'Schrank', art: 'der', indef: 'ein', neg: 'kein', icon: '🗄️', adj: 'teuer' },
    { word: 'Projektor', art: 'der', indef: 'ein', neg: 'kein', icon: '📽️', adj: 'teuer' },
    { word: 'Stundenplan', art: 'der', indef: 'ein', neg: 'kein', icon: '📅', adj: 'an der Wand' },
    { word: 'Kaffee', art: 'der', indef: 'ein', neg: 'kein', icon: '☕', adj: 'heiß' },
    { word: 'Ordner', art: 'der', indef: 'ein', neg: 'kein', icon: '📁', adj: 'schwer' },
    { word: 'Lehrerin', art: 'die', indef: 'eine', neg: 'keine', icon: '👩‍🏫', adj: 'klug' },
    { word: 'Brille', art: 'die', indef: 'eine', neg: 'keine', icon: '👓', adj: 'schön' },
    { word: 'Lampe', art: 'die', indef: 'eine', neg: 'keine', icon: '💡', adj: 'weiß' },
    { word: 'Klimaanlage', art: 'die', indef: 'eine', neg: 'keine', icon: '❄️', adj: 'teuer' },
    { word: 'Vase', art: 'die', indef: 'eine', neg: 'keine', icon: '🏺', adj: 'schön' },
    { word: 'Uhr', art: 'die', indef: 'eine', neg: 'keine', icon: '🕒', adj: 'rund' },
    { word: 'Regal', art: 'das', indef: 'ein', neg: 'kein', icon: '📚', adj: 'braun' },
    { word: 'Papier', art: 'das', indef: 'ein', neg: 'kein', icon: '📃', adj: 'weiß' },
    { word: 'Fenster', art: 'das', indef: 'ein', neg: 'kein', icon: '🪟', adj: 'groß' }
  ]
};

const BRAWL_HABEN_QUESTIONS = [
  { q: 'Ich ___ eine Landkarte.', ans: 'habe', opts: ['habe', 'hast', 'hat', 'haben'], icon: '🗺️' },
  { q: 'Du ___ einen Bleistift.', ans: 'hast', opts: ['habe', 'hast', 'hat', 'habt'], icon: '✏️' },
  { q: 'Toni (Er) ___ ein Buch.', ans: 'hat', opts: ['habe', 'hast', 'hat', 'haben'], icon: '📖' },
  { q: 'Karin (Sie) ___ eine Schere.', ans: 'hat', opts: ['hast', 'hat', 'habt', 'haben'], icon: '✂️' },
  { q: 'Wir ___ Glück, das Wetter ist schön.', ans: 'haben', opts: ['habe', 'hat', 'habt', 'haben'], icon: '☀️' },
  { q: '___ ihr heute Deutschunterricht?', ans: 'Habt', opts: ['Habe', 'Hast', 'Hat', 'Habt'], icon: '🏫' },
  { q: 'Herr Agus, ___ Sie eine Brille?', ans: 'haben', opts: ['habe', 'hast', 'hat', 'haben'], icon: '👓' },
  { q: 'Santi ___ ein Problem. ___ sie Heimweh?', ans: 'hat / Hat', opts: ['hat / Hat', 'hast / Hast', 'haben / Haben', 'habt / Habt'], icon: '🎒' }
];

const BRAWL_A1_THEMES = [
  { key: 'alle', label: '🌟 Semua Tema A1', short: 'Semua A1' },
  { key: 'schule', label: '🎒 Die Schule (Artikel & haben)', short: 'Die Schule' },
  { key: 'kennenlernen', label: '👋 Kennenlernen & W-Fragen', short: 'Kennenlernen' },
  { key: 'alltag', label: '🕒 Alltag, Zeit & Zahlen', short: 'Alltag & Zeit' },
  { key: 'familie', label: '⚽ Familie, Hobbys & Essen', short: 'Familie & Essen' }
];

const BRAWL_A1_QUIZ_BANK = {
  kennenlernen: [
    { q: 'Wie ___ du? — Ich heiße Lukas.', ans: 'heißt', opts: ['heiße', 'heißt', 'heißen', 'heiß'], icon: '👋', tip: 'Konjugasi "heißen": ich heiße, du heißt, er/sie heißt.', spoken: 'Wie heißt du? Ich heiße Lukas.' },
    { q: '___ kommst du? — Ich komme aus Indonesien.', ans: 'Woher', opts: ['Woher', 'Wo', 'Wohin', 'Wer'], icon: '🌍', tip: '"Woher" menanyakan asal (dari mana), dijawab dengan "aus".', spoken: 'Woher kommst du? Ich komme aus Indonesien.' },
    { q: '___ wohnst du? — Ich wohne in Yogyakarta.', ans: 'Wo', opts: ['Wo', 'Woher', 'Wie', 'Was'], icon: '🏠', tip: '"Wo" menanyakan lokasi (di mana), dijawab dengan "in".', spoken: 'Wo wohnst du? Ich wohne in Yogyakarta.' },
    { q: 'Das ist Frau Weber. Wie heißen ___?', ans: 'Sie', opts: ['Sie', 'du', 'er', 'ihr'], icon: '🤝', tip: 'Untuk orang yang lebih tua/formal (Herr/Frau), gunakan "Sie" (huruf besar).', spoken: 'Das ist Frau Weber. Wie heißen Sie?' },
    { q: 'Wir ___ aus Deutschland.', ans: 'kommen', opts: ['komme', 'kommst', 'kommt', 'kommen'], icon: '🇩🇪', tip: 'Untuk subjek "wir" (kami), kata kerja berakhiran -en: wir kommen.', spoken: 'Wir kommen aus Deutschland.' },
    { q: 'Ich ___ 16 Jahre alt.', ans: 'bin', opts: ['bin', 'bist', 'ist', 'sind'], icon: '🎂', tip: 'Menyebutkan umur dalam bahasa Jerman memakai kata kerja "sein": ich bin.', spoken: 'Ich bin sechzehn Jahre alt.' },
    { q: 'Wie ___ es dir? — Danke, gut!', ans: 'geht', opts: ['geht', 'gehe', 'gehst', 'gehen'], icon: '😊', tip: 'Ungkapan menanyakan kabar: "Wie geht es dir?" (informal).', spoken: 'Wie geht es dir? Danke, gut!' },
    { q: 'Wann sagt man "Guten Abend"?', ans: 'am Abend', opts: ['am Abend', 'am Morgen', 'am Mittag', 'in der Nacht'], icon: '🌆', tip: 'Guten Morgen (pagi), Guten Tag (siang), Guten Abend (sore/malam).', spoken: 'Guten Abend!' }
  ],
  alltag: [
    { q: 'Nach Montag kommt ___.', ans: 'Dienstag', opts: ['Dienstag', 'Mittwoch', 'Sonntag', 'Freitag'], icon: '📅', tip: 'Urutan hari: Montag, Dienstag, Mittwoch, Donnerstag, Freitag, Samstag, Sonntag.', spoken: 'Nach Montag kommt Dienstag.' },
    { q: 'Wie spät ist es? (08:30) — Es ist ___ neun.', ans: 'halb', opts: ['halb', 'Viertel nach', 'Viertel vor', 'Punkt'], icon: '🕣', tip: '08:30 = halb neun (setengah sembilan, mengacu ke jam berikutnya).', spoken: 'Es ist halb neun.' },
    { q: 'Welche Zahl ist "vierundzwanzig"?', ans: '24', opts: ['24', '42', '14', '40'], icon: '🔢', tip: 'Dalam bahasa Jerman satuan disebut dulu: vier (4) + und + zwanzig (20) = 24.', spoken: 'vierundzwanzig' },
    { q: 'Wann hast du Deutsch? — ___ Dienstag.', ans: 'Am', opts: ['Am', 'Um', 'Im', 'In'], icon: '🗓️', tip: 'Untuk nama hari dan waktu dalam hari, gunakan preposisi "am" (am Dienstag).', spoken: 'Am Dienstag habe ich Deutsch.' },
    { q: 'Der Unterricht beginnt ___ 07:30 Uhr.', ans: 'um', opts: ['um', 'am', 'im', 'auf'], icon: '⏰', tip: 'Untuk jam/pukul yang tepat, selalu gunakan preposisi "um".', spoken: 'Der Unterricht beginnt um sieben Uhr dreißig.' },
    { q: 'Um 6 Uhr ___ ich auf. (aufstehen)', ans: 'stehe', opts: ['stehe', 'stehst', 'steht', 'stehen'], icon: '🛏️', tip: '"aufstehen" adalah kata kerja terpisah (trennbares Verb): Ich stehe ... auf.', spoken: 'Um sechs Uhr stehe ich auf.' },
    { q: 'Welche Zahl ist "siebenunddreißig"?', ans: '37', opts: ['37', '73', '17', '70'], icon: '💯', tip: 'sieben (7) + und + dreißig (30) = 37.', spoken: 'siebenunddreißig' },
    { q: 'Am ___ habe ich frei. (Akhir pekan)', ans: 'Wochenende', opts: ['Wochenende', 'Montag', 'Morgen', 'Unterricht'], icon: '🎉', tip: 'das Wochenende = akhir pekan (Samstag & Sonntag).', spoken: 'Am Wochenende habe ich frei.' }
  ],
  familie: [
    { q: 'Das ist ___ Mutter. Sie heißt Anna.', ans: 'meine', opts: ['meine', 'mein', 'dein', 'sein'], icon: '👩', tip: '"die Mutter" berjenis feminin, maka kata ganti milik memakai -e: meine Mutter.', spoken: 'Das ist meine Mutter.' },
    { q: 'Das ist ___ Vater. Er ist Lehrer.', ans: 'mein', opts: ['mein', 'meine', 'deine', 'ihre'], icon: '👨', tip: '"der Vater" berjenis maskulin, maka memakai: mein Vater.', spoken: 'Das ist mein Vater.' },
    { q: 'Ich ___ gern Fußball.', ans: 'spiele', opts: ['spiele', 'spielst', 'spielt', 'spielen'], icon: '⚽', tip: 'Konjugasi "spielen": ich spiele, du spielst, er/sie spielt.', spoken: 'Ich spiele gern Fußball.' },
    { q: 'Mein Bruder ___ gern Bücher. (lesen)', ans: 'liest', opts: ['liest', 'lese', 'lest', 'lesen'], icon: '📚', tip: '"lesen" mengalami perubahan vokal (e → ie) untuk du/er/sie/es: er liest.', spoken: 'Mein Bruder liest gern Bücher.' },
    { q: 'Ich möchte ___ Apfel, bitte. (der Apfel)', ans: 'einen', opts: ['einen', 'ein', 'eine', 'einem'], icon: '🍎', tip: 'Objek langsung (Akkusativ) untuk maskulin (der): ein → einen.', spoken: 'Ich möchte einen Apfel, bitte.' },
    { q: 'Was ___ du gern? — Pizza! (essen)', ans: 'isst', opts: ['isst', 'esse', 'esst', 'essen'], icon: '🍕', tip: '"essen" mengalami perubahan vokal (e → i) untuk du/er/sie/es: du isst.', spoken: 'Was isst du gern? Pizza!' },
    { q: 'Trinkst du Kaffee? — Nein, ich ___ lieber Tee.', ans: 'trinke', opts: ['trinke', 'trinkst', 'trinkt', 'trinken'], icon: '🍵', tip: 'Konjugasi "trinken" untuk "ich": ich trinke.', spoken: 'Nein, ich trinke lieber Tee.' },
    { q: 'Was ___ das Brot? — Zwei Euro.', ans: 'kostet', opts: ['kostet', 'koste', 'kostest', 'kosten'], icon: '🍞', tip: 'Menanyakan harga benda tunggal: "Was kostet ...?"', spoken: 'Was kostet das Brot? Zwei Euro.' }
  ]
};

const BRAWL_CHAR_OPTS = {
  hair: [
    { name: 'Pendek', style: 'short' },
    { name: 'Kuncir', style: 'ponytail' },
    { name: 'Spiky', style: 'spiky' },
    { name: 'Bob', style: 'bob' }
  ],
  outfit: [
    { name: 'Biru SMA', top: '#2563eb', tie: '#ef4444' },
    { name: 'Merah', top: '#dc2626', tie: '#facc15' },
    { name: 'Hijau', top: '#059669', tie: '#fde047' },
    { name: 'Ungu', top: '#7c3aed', tie: '#f472b6' }
  ],
  acc: [
    { name: 'Kacamata', type: 'glasses' },
    { name: 'Headset', type: 'headset' },
    { name: 'Topi', type: 'cap' },
    { name: 'Polos', type: 'none' }
  ]
};

// --- HELPER: AUTH ---
const useAuth = () => {
  const [user, setUser] = useState(null);

  useEffect(() => {
    if (!auth) return;
    const initAuth = async () => {
      try {
        if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
          await signInWithCustomToken(auth, __initial_auth_token);
        } else {
          await signInAnonymously(auth);
        }
      } catch (e) {
        console.error('Auth init error:', e);
      }
    };
    initAuth();
    const unsubscribe = onAuthStateChanged(auth, setUser);
    return () => unsubscribe();
  }, []);

  return user;
};

// --- HELPER FUNCTIONS ---
const shuffleArray = (array) => [...array].sort(() => Math.random() - 0.5);

const formatTime = (seconds) => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins < 10 ? '0' : ''}${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

// --- CUSTOM SVG ILLUSTRATIONS (GERMAN THEME) ---
const GermanFlagBadge = ({ className = 'w-10 h-6' }) => (
  <svg viewBox="0 0 60 36" className={`${className} rounded shadow-sm overflow-hidden`} aria-label="Bendera Jerman">
    <rect width="60" height="12" y="0" fill="#111827" />
    <rect width="60" height="12" y="12" fill="#DC2626" />
    <rect width="60" height="12" y="24" fill="#FACC15" />
  </svg>
);

const BrandenburgGateSVG = ({ className = 'w-full h-40' }) => (
  <svg viewBox="0 0 400 140" fill="none" xmlns="http://www.w3.org/2000/svg" className={className} aria-hidden="true">
    <circle cx="200" cy="70" r="58" fill="url(#goldGlow)" opacity="0.28" />
    <defs>
      <radialGradient id="goldGlow" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(200 70) rotate(90) scale(58)">
        <stop stopColor="#FACC15" />
        <stop offset="1" stopColor="#FACC15" stopOpacity="0" />
      </radialGradient>
    </defs>
    <path d="M182 32 L188 18 L195 25 L200 12 L205 25 L212 18 L218 32 Z" fill="currentColor" opacity="0.9" />
    <rect x="172" y="32" width="56" height="8" rx="1" fill="currentColor" />
    <rect x="74" y="40" width="252" height="10" rx="1.5" fill="currentColor" />
    <rect x="66" y="50" width="268" height="7" rx="1" fill="currentColor" opacity="0.85" />
    <rect x="84" y="57" width="14" height="68" fill="currentColor" />
    <rect x="128" y="57" width="14" height="68" fill="currentColor" />
    <rect x="172" y="57" width="14" height="68" fill="currentColor" />
    <rect x="214" y="57" width="14" height="68" fill="currentColor" />
    <rect x="258" y="57" width="14" height="68" fill="currentColor" />
    <rect x="302" y="57" width="14" height="68" fill="currentColor" />
    <rect x="34" y="82" width="40" height="43" fill="currentColor" opacity="0.65" />
    <rect x="326" y="82" width="40" height="43" fill="currentColor" opacity="0.65" />
    <rect x="20" y="125" width="360" height="6" rx="3" fill="currentColor" />
  </svg>
);

// --- TOAST NOTIFICATION COMPONENT ---
const Toast = ({ toast, onClose }) => {
  if (!toast) return null;
  const isError = toast.type === 'error';
  return (
    <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-[90%] max-w-sm">
      <div className={`flex items-center justify-between px-4 py-3.5 rounded-2xl shadow-2xl border backdrop-blur-md transition-all ${
        isError
          ? 'bg-red-950/95 border-red-500/40 text-red-50'
          : 'bg-slate-900/95 border-yellow-400/40 text-white'
      }`}>
        <div className="flex items-center gap-3">
          {isError ? (
            <AlertTriangle className="w-5 h-5 text-red-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 text-yellow-400 shrink-0" />
          )}
          <span className="text-sm font-semibold">{toast.message}</span>
        </div>
        <button onClick={onClose} className="p-1 text-slate-400 hover:text-white rounded-lg">
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

// --- SHARED HEADER FOR STANDARD GAMES ---
const GameHeader = ({ title, subtitle, score, total, progress, onHome, onSave, soundEnabled, onToggleSound, showScore = true }) => (
  <header className="w-full bg-white/95 backdrop-blur-md sticky top-0 z-20 shadow-sm border-b border-slate-200">
    <div className="w-full h-1.5 flex">
      <div className="flex-1 bg-slate-900" />
      <div className="flex-1 bg-red-600" />
      <div className="flex-1 bg-yellow-400" />
    </div>

    <div className="max-w-5xl mx-auto px-4 py-3 flex items-center justify-between gap-2">
      <div className="flex items-center gap-1.5 sm:gap-2">
        <button
          onClick={onHome}
          className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-slate-700 hover:text-slate-950 hover:bg-slate-100 font-semibold text-sm transition-colors"
          aria-label="Kembali ke Menu"
        >
          <Home className="w-4 h-4" />
          <span className="hidden sm:inline">Menu</span>
        </button>

        {onSave && (
          <button
            onClick={onSave}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 font-semibold text-sm transition-colors"
            title="Simpan progres & keluar"
          >
            <Save className="w-4 h-4" />
            <span className="hidden sm:inline">Simpan</span>
          </button>
        )}
      </div>

      <div className="text-center min-w-0">
        <h2 className="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight truncate">{title}</h2>
        {subtitle && <p className="text-[11px] text-slate-500 font-medium hidden sm:block">{subtitle}</p>}
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={onToggleSound}
          className={`p-2 rounded-xl transition-colors ${soundEnabled ? 'text-slate-600 hover:bg-slate-100' : 'text-red-500 bg-red-50'}`}
          title={soundEnabled ? 'Matikan suara' : 'Nyalakan suara'}
          aria-label="Toggle suara"
        >
          {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
        </button>

        {showScore && (
          <div className="flex items-center gap-1.5 bg-amber-50 border border-amber-200 px-3 py-1.5 rounded-full">
            <Trophy className="w-4 h-4 text-amber-600" />
            <span className="font-extrabold text-slate-800 text-xs sm:text-sm">
              {score}<span className="text-slate-400 font-semibold">/{total}</span>
            </span>
          </div>
        )}
      </div>
    </div>

    {typeof progress === 'number' && (
      <div className="w-full h-1 bg-slate-100">
        <div
          className="h-full bg-gradient-to-r from-red-600 to-yellow-400 transition-all duration-500 ease-out"
          style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
        />
      </div>
    )}
  </header>
);

// --- SCORE SCREEN ---
const ScoreScreen = ({ score, total, customMessage, customSubtext, onBack, onRetry }) => {
  const percentage = total > 0 ? Math.round((score / total) * 100) : 100;
  const stars = percentage >= 90 ? 3 : percentage >= 60 ? 2 : 1;
  const title =
    customMessage ||
    (percentage >= 90
      ? 'Ausgezeichnet! (Luar Biasa!)'
      : percentage >= 60
      ? 'Sehr gut! (Bagus Sekali!)'
      : 'Übung macht den Meister!');

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-100 to-slate-200/70 flex flex-col items-center justify-center p-6">
      <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden border border-slate-100">
        <div className="h-2 w-full flex">
          <div className="flex-1 bg-slate-900" />
          <div className="flex-1 bg-red-600" />
          <div className="flex-1 bg-yellow-400" />
        </div>

        <div className="p-8 text-center">
          <div className="w-20 h-20 mx-auto mb-5 rounded-full bg-gradient-to-br from-amber-100 to-yellow-200 flex items-center justify-center shadow-inner">
            <Award className="w-11 h-11 text-amber-600" />
          </div>

          <div className="flex items-center justify-center gap-1.5 mb-3">
            {[1, 2, 3].map((s) => (
              <Star
                key={s}
                className={`w-7 h-7 transition-transform ${
                  s <= stars ? 'text-yellow-400 fill-yellow-400 scale-110' : 'text-slate-200 fill-slate-200'
                }`}
              />
            ))}
          </div>

          <h2 className="text-2xl font-black text-slate-900 mb-1">{title}</h2>
          <p className="text-slate-500 text-sm mb-6">
            {customSubtext || `Akurasi kamu ${percentage}% pada sesi latihan ini.`}
          </p>

          <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 mb-7 flex items-center justify-around">
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Skor</p>
              <p className="text-2xl font-black text-slate-900">{score} / {total}</p>
            </div>
            <div className="h-10 w-px bg-slate-200" />
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Nilai</p>
              <p className="text-2xl font-black text-emerald-600">{percentage}%</p>
            </div>
          </div>

          <div className="space-y-3">
            <button
              onClick={onRetry}
              className="w-full py-3.5 px-6 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold transition-all shadow-lg flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" /> Main Lagi
            </button>
            <button
              onClick={onBack}
              className="w-full py-3.5 px-6 bg-white hover:bg-slate-50 text-slate-700 border-2 border-slate-200 rounded-xl font-bold transition-all flex items-center justify-center gap-2"
            >
              <Home className="w-4 h-4" /> Kembali ke Menu
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// --- WELCOME SCREEN ---
const WelcomeScreen = ({ onStart, user }) => {
  const [inputName, setInputName] = useState('');
  const [isCheckingProfile, setIsCheckingProfile] = useState(true);

  useEffect(() => {
    let active = true;
    const loadProfile = async () => {
      if (isPreviewEnv && !user) return;
      try {
        const profile = await storageService.loadProfile(user);
        if (active && profile?.name) {
          onStart(profile.name);
          return;
        }
      } catch (e) {
        console.error('Error loading profile:', e);
      } finally {
        if (active) setIsCheckingProfile(false);
      }
    };
    loadProfile();
    return () => { active = false; };
  }, [user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = inputName.trim();
    if (!trimmed) return;
    await storageService.saveProfile(user, trimmed);
    onStart(trimmed);
  };

  return (
    <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center p-4 relative overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-2 flex z-20">
        <div className="flex-1 bg-black" />
        <div className="flex-1 bg-red-600" />
        <div className="flex-1 bg-yellow-400" />
      </div>

      <div className="absolute -top-32 -left-32 w-96 h-96 bg-red-600/20 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 bg-yellow-400/20 rounded-full blur-3xl pointer-events-none" />

      <div className="relative z-10 w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden border border-white/10">
        <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 pt-8 pb-4 px-6 text-center relative overflow-hidden">
          <div className="flex justify-center mb-3 dm-float">
            <GermanFlagBadge className="w-12 h-7 ring-2 ring-white/25 shadow-lg" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight dm-fade-slide">
            <span className="text-white">Deutsch</span>
            <span className="dm-title-gradient">Meister</span>
          </h1>
          <div className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-white/10 border border-yellow-400/40 backdrop-blur-sm dm-fade-slide">
            <Sparkles className="w-3.5 h-3.5 text-yellow-400 animate-pulse" />
            <span className="text-xs sm:text-sm font-extrabold tracking-wide text-yellow-300">
              bei Herrn Humam
            </span>
          </div>
          <p className="text-slate-300 text-xs sm:text-sm mt-2.5">
            Belajar Bahasa Jerman Pemula (A1) dengan Seru
          </p>
          <BrandenburgGateSVG className="w-full h-24 text-white/15 mt-2 -mb-5" />
        </div>

        <div className="p-7 sm:p-8">
          {isCheckingProfile ? (
            <div className="py-10 flex flex-col items-center justify-center text-slate-500 gap-3">
              <Loader2 className="w-7 h-7 animate-spin text-red-600" />
              <p className="text-sm font-medium">Menyiapkan ruang belajarmu...</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-bold text-slate-700 mb-2">
                  Wie heißt du? <span className="font-normal text-slate-400">(Siapa namamu?)</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={30}
                  value={inputName}
                  onChange={(e) => setInputName(e.target.value)}
                  placeholder="Contoh: Budi, Sarah..."
                  className="w-full px-4 py-3.5 rounded-xl border-2 border-slate-200 focus:border-slate-900 focus:ring-4 focus:ring-yellow-400/25 outline-none transition-all text-base font-semibold text-slate-800"
                />
              </div>

              <button
                type="submit"
                className="w-full py-4 bg-gradient-to-r from-slate-900 to-slate-800 hover:from-red-700 hover:to-red-600 text-white rounded-xl font-bold text-base shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2 group"
              >
                <span>Los geht&apos;s! (Mulai Belajar)</span>
                <ArrowRight className="w-5 h-5 group-hover:translate-x-1 transition-transform" />
              </button>
            </form>
          )}

          <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-center gap-2 text-xs text-slate-400 font-semibold">
            <span>GRAMMATIK</span>
            <span>•</span>
            <span>ARCADE</span>
            <span>•</span>
            <span>KI-TUTOR</span>
          </div>
        </div>
      </div>
    </div>
  );
};

// --- 1. GAME: DER DIE DAS (ARTICLES) ---
const ArticleGame = ({ data, onBack, onSave, onComplete, initialData, speak, soundEnabled, onToggleSound }) => {
  const [questions, setQuestions] = useState(initialData?.questions || []);
  const [currentIndex, setCurrentIndex] = useState(initialData?.currentIndex || 0);
  const [score, setScore] = useState(initialData?.score || 0);
  const [showFeedback, setShowFeedback] = useState(false);
  const [isCorrect, setIsCorrect] = useState(false);
  const [isFinished, setIsFinished] = useState(false);
  const timerRef = useRef(null);

  useEffect(() => {
    if (!initialData) {
      setQuestions(shuffleArray(data));
    }
    return () => clearTimeout(timerRef.current);
  }, []);

  const handleAnswer = (selectedArticle) => {
    if (showFeedback) return;
    const current = questions[currentIndex];
    const correct = selectedArticle === current.article;
    setIsCorrect(correct);

    if (correct) {
      setScore((prev) => prev + 1);
      speak(`${current.article} ${current.word}`);
    } else {
      speak(`Falsch. ${current.article} ${current.word}`);
    }

    setShowFeedback(true);
    timerRef.current = setTimeout(() => {
      setShowFeedback(false);
      if (currentIndex < questions.length - 1) {
        setCurrentIndex((prev) => prev + 1);
      } else {
        setIsFinished(true);
        onComplete();
      }
    }, 1350);
  };

  if (questions.length === 0) return null;
  if (isFinished) {
    return (
      <ScoreScreen
        score={score}
        total={questions.length}
        onBack={onBack}
        onRetry={() => {
          setScore(0);
          setCurrentIndex(0);
          setIsFinished(false);
          setQuestions(shuffleArray(data));
        }}
      />
    );
  }

  const currentQ = questions[currentIndex];
  const progress = ((currentIndex + (showFeedback ? 1 : 0)) / questions.length) * 100;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <GameHeader
        title="Der Die Das"
        subtitle={`Soal ${currentIndex + 1} dari ${questions.length}`}
        score={score}
        total={questions.length}
        progress={progress}
        onHome={onBack}
        onSave={() => onSave({ questions, currentIndex, score })}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
      />

      <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl overflow-hidden border border-slate-200/80">
          <div className="bg-gradient-to-br from-slate-900 to-slate-800 px-6 py-10 text-center relative overflow-hidden">
            <div className="absolute -top-10 -right-10 w-32 h-32 bg-yellow-400/20 rounded-full blur-2xl" />
            <div className="absolute -bottom-10 -left-10 w-32 h-32 bg-red-600/20 rounded-full blur-2xl" />

            <span className="inline-block px-3 py-1 rounded-full bg-white/10 text-yellow-300 text-xs font-bold tracking-wider uppercase mb-3">
              Kata Benda ({currentIndex + 1}/{questions.length})
            </span>
            <h2 className="text-4xl sm:text-5xl font-black text-white mb-2 tracking-tight relative z-10">
              {currentQ.word}
            </h2>
            <p className="text-slate-300 font-medium text-base relative z-10">({currentQ.meaning})</p>

            <button
              onClick={() => speak(currentQ.word)}
              className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors relative z-10"
            >
              <Volume2 className="w-4 h-4" /> Dengarkan
            </button>
          </div>

          <div className="p-6 sm:p-7">
            {showFeedback ? (
              <div className={`text-center py-6 px-4 rounded-2xl border-2 transition-all ${
                isCorrect
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}>
                {isCorrect ? (
                  <CheckCircle2 className="w-12 h-12 mx-auto mb-2 text-emerald-600" />
                ) : (
                  <XCircle className="w-12 h-12 mx-auto mb-2 text-red-600" />
                )}
                <p className="text-sm font-bold uppercase tracking-wider opacity-75">
                  {isCorrect ? 'Richtig!' : 'Kurang Tepat'}
                </p>
                <p className="text-2xl font-black mt-1">
                  {currentQ.article} {currentQ.word}
                </p>
              </div>
            ) : (
              <>
                <p className="text-center text-xs font-bold uppercase tracking-wider text-slate-400 mb-4">
                  Pilih Artikel yang Tepat
                </p>
                <div className="grid grid-cols-3 gap-3">
                  {[
                    { art: 'Der', label: 'Maskulin', style: 'bg-blue-50 hover:bg-blue-100 text-blue-800 border-blue-200 hover:border-blue-400' },
                    { art: 'Die', label: 'Feminin', style: 'bg-rose-50 hover:bg-rose-100 text-rose-800 border-rose-200 hover:border-rose-400' },
                    { art: 'Das', label: 'Netral', style: 'bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border-emerald-200 hover:border-emerald-400' }
                  ].map((item) => (
                    <button
                      key={item.art}
                      onClick={() => handleAnswer(item.art)}
                      className={`py-5 px-2 rounded-2xl border-2 shadow-sm hover:shadow-md active:scale-95 transition-all flex flex-col items-center ${item.style}`}
                    >
                      <span className="text-2xl font-black">{item.art}</span>
                      <span className="text-[11px] font-semibold opacity-70 mt-1">{item.label}</span>
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};

// --- 2. GAME: ZAHLEN-BLITZ (NUMBERS 0-100 WITH 5S TIMER) ---
const NumberGame = ({ data, onBack, onSave, onComplete, initialData, speak, soundEnabled, onToggleSound }) => {
  const [target, setTarget] = useState(null);
  const [options, setOptions] = useState([]);
  const [score, setScore] = useState(initialData?.score || 0);
  const [round, setRound] = useState(initialData?.round || 1);
  const [timeLeft, setTimeLeft] = useState(initialData?.timeLeft || 5);
  const maxRounds = 10;
  const [isFinished, setIsFinished] = useState(false);
  const [status, setStatus] = useState('playing');
  const [selectedChoice, setSelectedChoice] = useState(null);
  const timeoutRef = useRef(null);

  const generateRound = () => {
    const targetItem = data[Math.floor(Math.random() * data.length)];
    const distractors = shuffleArray(data.filter((n) => n.digit !== targetItem.digit)).slice(0, 2);
    setTarget(targetItem);
    setOptions(shuffleArray([targetItem, ...distractors]));
    setStatus('playing');
    setSelectedChoice(null);
    setTimeLeft(5);
  };

  useEffect(() => {
    if (initialData && initialData.target) {
      setTarget(initialData.target);
      setOptions(initialData.options);
    } else {
      generateRound();
    }
    return () => clearTimeout(timeoutRef.current);
  }, []);

  useEffect(() => {
    if (status !== 'playing' || isFinished || !target) return;
    if (timeLeft <= 0) {
      handleAnswer(null, true);
      return;
    }
    const timerId = setInterval(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timerId);
  }, [timeLeft, status, isFinished, target]);

  const handleAnswer = (selectedGerman, isTimeout = false) => {
    if (status !== 'playing') return;
    setSelectedChoice(selectedGerman);

    if (isTimeout) {
      setStatus('wrong');
      speak('Zu langsam!');
    } else if (selectedGerman === target.german) {
      setScore((prev) => prev + 1);
      setStatus('correct');
      speak(target.german);
    } else {
      setStatus('wrong');
      speak('Falsch');
    }

    timeoutRef.current = setTimeout(() => {
      if (round < maxRounds) {
        setRound((prev) => prev + 1);
        generateRound();
      } else {
        setIsFinished(true);
        onComplete();
      }
    }, 1150);
  };

  if (!target) return null;
  if (isFinished) {
    return (
      <ScoreScreen
        score={score}
        total={maxRounds}
        onBack={onBack}
        onRetry={() => {
          setScore(0);
          setRound(1);
          setIsFinished(false);
          generateRound();
        }}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <GameHeader
        title="Zahlen-Blitz (0–100)"
        subtitle={`Ronde ${round} dari ${maxRounds}`}
        score={score}
        total={maxRounds}
        progress={(round / maxRounds) * 100}
        onHome={onBack}
        onSave={() => onSave({ score, round, timeLeft, target, options })}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
      />

      <div className="w-full bg-slate-200 h-2">
        <div
          className={`h-full transition-all duration-1000 ease-linear ${
            timeLeft <= 2 ? 'bg-red-600' : 'bg-amber-400'
          }`}
          style={{ width: `${(timeLeft / 5) * 100}%` }}
        />
      </div>

      <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-200/80 p-6 sm:p-8">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Ronde {round}/{maxRounds}
            </span>
            <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold ${
              timeLeft <= 2 ? 'bg-red-100 text-red-700 animate-pulse' : 'bg-slate-100 text-slate-700'
            }`}>
              <Clock className="w-3.5 h-3.5" /> {timeLeft} detik
            </span>
          </div>

          <div className="text-center py-4 mb-6 bg-slate-50 rounded-2xl border border-slate-100">
            <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Pilih bahasa Jermannya</p>
            <button
              onClick={() => speak(target.german)}
              className="mt-2 text-7xl sm:text-8xl font-black text-slate-900 hover:scale-105 transition-transform inline-flex items-center gap-2"
              title="Klik untuk mendengar pelafalan"
            >
              {target.digit}
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3">
            {options.map((opt, idx) => {
              let btnClass = 'bg-white border-2 border-slate-200 text-slate-800 hover:border-slate-900 hover:bg-slate-50';
              if (status !== 'playing') {
                if (opt.german === target.german) {
                  btnClass = 'bg-emerald-600 border-emerald-600 text-white shadow-md';
                } else if (opt.german === selectedChoice) {
                  btnClass = 'bg-red-500 border-red-500 text-white';
                } else {
                  btnClass = 'bg-slate-50 border-slate-100 text-slate-300';
                }
              }

              return (
                <button
                  key={idx}
                  onClick={() => handleAnswer(opt.german)}
                  disabled={status !== 'playing'}
                  className={`p-4 rounded-2xl text-lg sm:text-xl font-bold transition-all active:scale-98 ${btnClass}`}
                >
                  {opt.german}
                </button>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
};

// --- 3. GAME: MEMO-MATCH (GRÜßEN & VERABSCHIEDEN WITH STOPWATCH) ---
const MemoryCard = ({ item, isFlipped, isMatched, onClick }) => (
  <button
    type="button"
    onClick={() => !isFlipped && !isMatched && onClick(item)}
    disabled={isFlipped || isMatched}
    className={`relative h-24 sm:h-28 w-full rounded-2xl transition-all duration-300 flex items-center justify-center p-2.5 text-center border-2 select-none ${
      isMatched
        ? 'bg-emerald-50 border-emerald-400 text-emerald-900 shadow-sm scale-[0.98]'
        : isFlipped
        ? 'bg-white border-amber-400 text-slate-900 shadow-md -translate-y-0.5'
        : 'bg-gradient-to-br from-slate-800 to-slate-900 border-slate-700 hover:border-yellow-400 text-yellow-400 shadow-md hover:-translate-y-0.5 cursor-pointer'
    }`}
  >
    {isFlipped || isMatched ? (
      <div className="flex flex-col items-center justify-center gap-1">
        <span className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
          item.type === 'de' ? 'bg-slate-900 text-yellow-400' : 'bg-red-100 text-red-700'
        }`}>
          {item.type === 'de' ? 'DE' : 'ID'}
        </span>
        <span className={`font-bold leading-tight ${item.content.length > 14 ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'}`}>
          {item.content}
        </span>
      </div>
    ) : (
      <div className="flex flex-col items-center justify-center opacity-70">
        <Star className="w-6 h-6 text-yellow-400" />
      </div>
    )}
  </button>
);

const MemoryGame = ({ data, onBack, onSave, onComplete, initialData, speak, soundEnabled, onToggleSound }) => {
  const [cards, setCards] = useState(initialData?.cards || []);
  const [flippedCards, setFlippedCards] = useState([]);
  const [matchedPairs, setMatchedPairs] = useState(initialData?.matchedPairs || []);
  const [moves, setMoves] = useState(initialData?.moves || 0);
  const [isLocked, setIsLocked] = useState(false);
  const [secondsElapsed, setSecondsElapsed] = useState(initialData?.secondsElapsed || 0);
  const [isGameActive, setIsGameActive] = useState(false);
  const mismatchTimerRef = useRef(null);

  const startNewGame = () => {
    const selectedPairs = shuffleArray([...data]).slice(0, 6);
    const generatedCards = [];
    selectedPairs.forEach((pair, index) => {
      generatedCards.push({ id: `de-${index}`, content: pair.de, type: 'de', pairId: index });
      generatedCards.push({ id: `id-${index}`, content: pair.id, type: 'id', pairId: index });
    });
    setCards(shuffleArray(generatedCards));
    setFlippedCards([]);
    setMatchedPairs([]);
    setMoves(0);
    setSecondsElapsed(0);
    setIsLocked(false);
    setIsGameActive(true);
  };

  useEffect(() => {
    if (!initialData) {
      startNewGame();
    } else {
      setIsGameActive(true);
    }
    return () => clearTimeout(mismatchTimerRef.current);
  }, []);

  useEffect(() => {
    if (!isGameActive) return;
    const interval = setInterval(() => {
      setSecondsElapsed((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isGameActive]);

  const handleCardClick = (card) => {
    if (isLocked) return;
    if (card.type === 'de') speak(card.content);
    const newFlipped = [...flippedCards, card];
    setFlippedCards(newFlipped);

    if (newFlipped.length === 2) {
      setIsLocked(true);
      setMoves((prev) => prev + 1);
      const [card1, card2] = newFlipped;
      if (card1.pairId === card2.pairId) {
        const newMatched = [...matchedPairs, card1.pairId];
        setMatchedPairs(newMatched);
        setFlippedCards([]);
        setIsLocked(false);
        const deWord = card1.type === 'de' ? card1.content : card2.content;
        speak(`Richtig! ${deWord}`);
        if (newMatched.length === 6) {
          setIsGameActive(false);
          onComplete();
        }
      } else {
        mismatchTimerRef.current = setTimeout(() => {
          setFlippedCards([]);
          setIsLocked(false);
        }, 900);
      }
    }
  };

  if (!isGameActive && matchedPairs.length === 6) {
    return (
      <ScoreScreen
        score={6}
        total={6}
        customMessage={`Selesai dalam ${formatTime(secondsElapsed)}!`}
        customSubtext={`Kamu berhasil mencocokkan semua 6 pasang kartu dalam ${moves} langkah.`}
        onBack={onBack}
        onRetry={startNewGame}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <GameHeader
        title="Memo-Match: Grüßen"
        subtitle="Cocokkan kata Jerman & Indonesia"
        score={matchedPairs.length}
        total={6}
        progress={(matchedPairs.length / 6) * 100}
        onHome={onBack}
        onSave={() => onSave({ cards, matchedPairs, moves, secondsElapsed })}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
      />

      <div className="bg-slate-900 text-white py-2.5 px-4 flex justify-center items-center gap-6 shadow-sm">
        <div className="flex items-center gap-2">
          <Timer className="w-4 h-4 text-yellow-400" />
          <span className="font-mono text-lg font-bold tracking-wider">{formatTime(secondsElapsed)}</span>
        </div>
        <div className="h-4 w-px bg-slate-700" />
        <div className="text-sm font-semibold text-slate-300">
          Langkah: <span className="text-white font-bold">{moves}</span>
        </div>
      </div>

      <main className="flex-1 p-4 sm:p-6 max-w-3xl mx-auto w-full flex flex-col justify-center">
        <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 sm:gap-4">
          {cards.map((card) => (
            <MemoryCard
              key={card.id}
              item={card}
              isFlipped={flippedCards.some((c) => c.id === card.id)}
              isMatched={matchedPairs.includes(card.pairId)}
              onClick={handleCardClick}
            />
          ))}
        </div>
      </main>
    </div>
  );
};

// --- 4. GAME: SATZ-BAUMEISTER (SENTENCE BUILDER) ---
const SentenceBuilderGame = ({ data, onBack, onSave, onComplete, initialData, speak, soundEnabled, onToggleSound }) => {
  const [currentRound, setCurrentRound] = useState(initialData?.currentRound || 0);
  const [selectedWords, setSelectedWords] = useState([]);
  const [availableWords, setAvailableWords] = useState([]);
  const [score, setScore] = useState(initialData?.score || 0);
  const [feedback, setFeedback] = useState(null);
  const timerRef = useRef(null);

  const initializeRound = (roundIdx) => {
    if (roundIdx < data.length) {
      setAvailableWords(shuffleArray([...data[roundIdx].parts]).map((word, idx) => ({ id: `${roundIdx}-${idx}`, text: word })));
      setSelectedWords([]);
      setFeedback(null);
    }
  };

  useEffect(() => {
    if (initialData && initialData.availableWords) {
      setAvailableWords(initialData.availableWords);
      setSelectedWords(initialData.selectedWords || []);
    } else {
      initializeRound(currentRound);
    }
    return () => clearTimeout(timerRef.current);
  }, []);

  const handleWordSelect = (wordObj) => {
    if (feedback === 'correct') return;
    setAvailableWords((prev) => prev.filter((w) => w.id !== wordObj.id));
    setSelectedWords((prev) => [...prev, wordObj]);
    speak(wordObj.text);
  };

  const handleWordRemove = (wordObj) => {
    if (feedback === 'correct') return;
    setSelectedWords((prev) => prev.filter((w) => w.id !== wordObj.id));
    setAvailableWords((prev) => [...prev, wordObj]);
  };

  const handleResetWords = () => {
    if (feedback === 'correct') return;
    initializeRound(currentRound);
  };

  const checkSentence = () => {
    const constructed = selectedWords.map((w) => w.text).join(' ');
    const target = data[currentRound].text;
    if (constructed === target) {
      setFeedback('correct');
      setScore((prev) => prev + 1);
      speak(`Sehr gut! ${target}`);
      timerRef.current = setTimeout(() => {
        if (currentRound < data.length - 1) {
          const next = currentRound + 1;
          setCurrentRound(next);
          initializeRound(next);
        } else {
          setCurrentRound(data.length);
          onComplete();
        }
      }, 1500);
    } else {
      setFeedback('wrong');
      speak('Nein, versuch es noch einmal.');
      timerRef.current = setTimeout(() => setFeedback(null), 1000);
    }
  };

  if (currentRound >= data.length) {
    return (
      <ScoreScreen
        score={score}
        total={data.length}
        onBack={onBack}
        onRetry={() => {
          setScore(0);
          setCurrentRound(0);
          initializeRound(0);
        }}
      />
    );
  }

  const currentData = data[currentRound];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <GameHeader
        title="Satz-Baumeister"
        subtitle={`Kalimat ${currentRound + 1} dari ${data.length}`}
        score={score}
        total={data.length}
        progress={(currentRound / data.length) * 100}
        onHome={onBack}
        onSave={() => onSave({ currentRound, score, availableWords, selectedWords })}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
      />

      <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6 max-w-2xl mx-auto w-full">
        <div className="w-full bg-white rounded-3xl shadow-xl border border-slate-200/80 p-6 sm:p-8">
          <div className="text-center mb-6 pb-5 border-b border-slate-100">
            <span className="inline-block px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold uppercase tracking-wider mb-2">
              Susun Kalimat ({currentRound + 1}/{data.length})
            </span>
            <h3 className="text-xl sm:text-2xl font-extrabold text-slate-900">
              &ldquo;{currentData.meaning}&rdquo;
            </h3>
          </div>

          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Susunan Kalimatmu</span>
            {selectedWords.length > 0 && feedback !== 'correct' && (
              <button
                onClick={handleResetWords}
                className="text-xs font-semibold text-slate-500 hover:text-red-600 flex items-center gap-1"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Ulangi
              </button>
            )}
          </div>

          <div
            className={`w-full min-h-[84px] rounded-2xl p-3.5 flex flex-wrap items-center gap-2 mb-6 transition-all border-2 ${
              feedback === 'correct'
                ? 'border-emerald-500 bg-emerald-50'
                : feedback === 'wrong'
                ? 'border-red-500 bg-red-50'
                : 'border-dashed border-slate-300 bg-slate-50'
            }`}
          >
            {selectedWords.length === 0 ? (
              <span className="text-slate-400 text-sm italic mx-auto">Klik kata di bawah untuk menyusun kalimat...</span>
            ) : (
              selectedWords.map((word) => (
                <button
                  key={word.id}
                  onClick={() => handleWordRemove(word)}
                  className="bg-white px-4 py-2 rounded-xl shadow-sm border-2 border-slate-200 hover:border-red-300 font-bold text-slate-800 transition-all"
                >
                  {word.text}
                </button>
              ))
            )}
          </div>

          <div className="flex flex-wrap gap-2.5 justify-center min-h-[56px] mb-8">
            {availableWords.map((word) => (
              <button
                key={word.id}
                onClick={() => handleWordSelect(word)}
                className="bg-slate-900 hover:bg-slate-800 text-white px-5 py-2.5 rounded-xl shadow-md font-bold active:scale-95 transition-all"
              >
                {word.text}
              </button>
            ))}
          </div>

          <button
            onClick={checkSentence}
            disabled={availableWords.length > 0 || feedback === 'correct'}
            className={`w-full py-4 rounded-2xl font-bold text-base shadow-lg transition-all flex items-center justify-center gap-2 ${
              availableWords.length > 0
                ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                : 'bg-gradient-to-r from-emerald-600 to-emerald-500 hover:from-emerald-500 hover:to-emerald-400 text-white'
            }`}
          >
            {availableWords.length > 0 ? (
              'Gunakan Semua Kata Terlebih Dahulu'
            ) : (
              <>
                <span>Periksa Jawaban</span>
                <ArrowRight className="w-5 h-5" />
              </>
            )}
          </button>
        </div>
      </main>
    </div>
  );
};

// --- 5. GAME: QUIZ ENGINE (KENNENLERNEN, KONJUGATION, PRONOMEN) ---
const QuizGame = ({ title, subtitle, data, onBack, onSave, onComplete, initialData, speak, soundEnabled, onToggleSound }) => {
  const [questions, setQuestions] = useState(initialData?.q || []);
  const [idx, setIdx] = useState(initialData?.idx || 0);
  const [score, setScore] = useState(initialData?.sc || 0);
  const [selectedOpt, setSelectedOpt] = useState(null);
  const [isFinished, setIsFinished] = useState(false);
  const timerRef = useRef(null);

  const prepareQuestions = (rawData) =>
    shuffleArray([...rawData]).map((item) => ({
      ...item,
      options: shuffleArray([...item.options])
    }));

  useEffect(() => {
    if (!initialData) {
      setQuestions(prepareQuestions(data));
    }
    return () => clearTimeout(timerRef.current);
  }, [data]);

  const handleSelect = (opt) => {
    if (selectedOpt !== null) return;
    setSelectedOpt(opt);

    const current = questions[idx];
    const isCorrect = opt === current.correct;

    if (isCorrect) {
      setScore((prev) => prev + 1);
      if (opt.includes('Richtig')) speak('Richtig!');
      else if (opt.includes('Falsch')) speak('Richtig, das ist falsch!');
      else speak(current.correct);
    } else {
      speak('Falsch');
    }

    timerRef.current = setTimeout(() => {
      setSelectedOpt(null);
      if (idx < questions.length - 1) {
        setIdx((prev) => prev + 1);
      } else {
        setIsFinished(true);
        onComplete();
      }
    }, 1150);
  };

  if (questions.length === 0) return null;
  if (isFinished) {
    return (
      <ScoreScreen
        score={score}
        total={questions.length}
        onBack={onBack}
        onRetry={() => {
          setScore(0);
          setIdx(0);
          setSelectedOpt(null);
          setIsFinished(false);
          setQuestions(prepareQuestions(data));
        }}
      />
    );
  }

  const currentQ = questions[idx];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <GameHeader
        title={title}
        subtitle={subtitle || `Soal ${idx + 1} dari ${questions.length}`}
        score={score}
        total={questions.length}
        progress={((idx + (selectedOpt ? 1 : 0)) / questions.length) * 100}
        onHome={onBack}
        onSave={() => onSave({ q: questions, idx, sc: score })}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
      />

      <main className="flex-1 flex flex-col items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-lg bg-white p-6 sm:p-8 rounded-3xl shadow-xl border border-slate-200/80">
          <div className="flex items-center justify-between mb-5">
            <span className="px-3 py-1 rounded-full bg-amber-100 text-amber-800 text-xs font-extrabold uppercase tracking-wider">
              Soal {idx + 1} / {questions.length}
            </span>
            {currentQ.options.length === 2 && (
              <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Benar / Salah</span>
            )}
          </div>

          <h3 className="text-lg sm:text-xl font-extrabold text-slate-900 mb-7 leading-snug">
            {currentQ.question}
          </h3>

          <div className="grid grid-cols-1 gap-3">
            {currentQ.options.map((opt, i) => {
              let style = 'bg-white border-slate-200 text-slate-700 hover:border-slate-900 hover:bg-slate-50';
              if (selectedOpt !== null) {
                if (opt === currentQ.correct) {
                  style = 'bg-emerald-50 border-emerald-500 text-emerald-900 shadow-sm';
                } else if (opt === selectedOpt) {
                  style = 'bg-red-50 border-red-500 text-red-900';
                } else {
                  style = 'bg-slate-50 border-slate-100 text-slate-400';
                }
              }

              return (
                <button
                  key={i}
                  onClick={() => handleSelect(opt)}
                  disabled={selectedOpt !== null}
                  className={`p-4 rounded-2xl border-2 text-left font-bold transition-all flex items-center justify-between ${style}`}
                >
                  <span>{opt}</span>
                  {selectedOpt !== null && opt === currentQ.correct && (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                  )}
                  {selectedOpt !== null && opt === selectedOpt && opt !== currentQ.correct && (
                    <XCircle className="w-5 h-5 text-red-600 shrink-0" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
};

// --- 6. GAME: KI-TUTOR HERR HUMAM (AI CHAT) ---
const STARTER_PROMPTS = [
  'Hallo Herr Humam!',
  'Ich komme aus Indonesien.',
  'Wie geht es Ihnen?',
  'Apa bedanya der, die, das?'
];

const AIChatGame = ({ onBack, userName, speak, soundEnabled, onToggleSound }) => {
  const [messages, setMessages] = useState([
    {
      role: 'model',
      text: `Hallo ${userName || 'Freund'}! 👋 Ich bin Herr Humam, guru bahasa Jermanmu.\nAyo latihan ngobrol santai level A1! Wie geht es dir heute?`
    }
  ]);
  const [inputText, setInputText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const sendMessage = async (textToSend) => {
    const clean = textToSend.trim();
    if (!clean || isLoading) return;

    const updatedHistory = [...messages, { role: 'user', text: clean }];
    setMessages(updatedHistory);
    setInputText('');
    setIsLoading(true);

    const responseText = await callGemini(updatedHistory, userName);
    setMessages((prev) => [...prev, { role: 'model', text: responseText }]);
    setIsLoading(false);
    speak(responseText);
  };

  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      <GameHeader
        title="KI-Tutor: Herr Humam"
        subtitle="Latihan percakapan Jerman A1"
        showScore={false}
        onHome={onBack}
        soundEnabled={soundEnabled}
        onToggleSound={onToggleSound}
      />

      <div className="flex-1 overflow-y-auto px-4 py-5 pb-40 max-w-3xl w-full mx-auto space-y-4">
        {messages.map((msg, idx) => (
          <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div
              className={`max-w-[85%] sm:max-w-[78%] p-4 rounded-2xl shadow-sm ${
                msg.role === 'user'
                  ? 'bg-slate-900 text-white rounded-br-sm'
                  : 'bg-white text-slate-800 border border-slate-200 rounded-bl-sm'
              }`}
            >
              {msg.role === 'model' && (
                <div className="flex items-center justify-between gap-4 mb-1.5">
                  <span className="flex items-center gap-1.5 text-[11px] font-extrabold text-amber-600 uppercase tracking-wider">
                    <Bot className="w-3.5 h-3.5" /> Herr Humam
                  </span>
                  <button
                    onClick={() => speak(msg.text)}
                    className="p-1 text-slate-400 hover:text-slate-700 rounded-md transition-colors"
                    title="Putar suara"
                  >
                    <Volume2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              <p className="text-sm sm:text-base leading-relaxed whitespace-pre-wrap">{msg.text}</p>
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex justify-start">
            <div className="bg-white px-4 py-3 rounded-2xl rounded-bl-sm border border-slate-200 shadow-sm flex items-center gap-2.5">
              <Loader2 className="w-4 h-4 animate-spin text-red-600" />
              <span className="text-slate-500 text-sm font-medium">Herr Humam sedang mengetik...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="fixed bottom-0 left-0 w-full bg-white/95 backdrop-blur-md border-t border-slate-200 p-3 sm:p-4 z-30">
        <div className="max-w-3xl mx-auto space-y-2.5">
          {messages.length <= 2 && (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {STARTER_PROMPTS.map((prompt, i) => (
                <button
                  key={i}
                  onClick={() => sendMessage(prompt)}
                  disabled={isLoading}
                  className="shrink-0 text-xs font-semibold px-3 py-1.5 rounded-full bg-slate-100 hover:bg-amber-100 text-slate-700 hover:text-slate-900 border border-slate-200 transition-colors"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(inputText);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Ketik pesan dalam Bahasa Jerman atau Indonesia..."
              className="flex-1 px-4 py-3 rounded-xl border-2 border-slate-200 focus:border-slate-900 outline-none text-sm sm:text-base"
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={isLoading || !inputText.trim()}
              className="px-4 py-3 bg-slate-900 hover:bg-red-600 text-white rounded-xl shadow-md disabled:opacity-40 transition-all flex items-center justify-center"
              aria-label="Kirim pesan"
            >
              <Send className="w-5 h-5" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};

// --- 7. GAME: SCHULSACHEN BRAWL (CHIBI 3D SURVIVAL GAME) ---
const drawChibiStudentCanvas = (c, x, y, scale, bobPhase, isMoving, custom) => {
  const hair = BRAWL_CHAR_OPTS.hair[custom.hair];
  const outfit = BRAWL_CHAR_OPTS.outfit[custom.outfit];
  const acc = BRAWL_CHAR_OPTS.acc[custom.acc];
  const bounce = isMoving ? Math.abs(Math.sin(bobPhase * 0.28)) * -5 : Math.sin(bobPhase * 0.08) * -2;

  c.save();
  c.translate(x, y);
  c.scale(scale, scale);

  c.fillStyle = 'rgba(15, 23, 42, 0.22)';
  c.beginPath();
  c.ellipse(0, 26, 20, 7, 0, 0, Math.PI * 2);
  c.fill();

  c.translate(0, bounce);

  const legSwing = isMoving ? Math.sin(bobPhase * 0.28) * 4 : 0;
  c.fillStyle = '#1e293b';
  c.beginPath(); c.arc(-7, 21 + legSwing, 5.5, 0, Math.PI * 2); c.fill();
  c.beginPath(); c.arc(7, 21 - legSwing, 5.5, 0, Math.PI * 2); c.fill();

  const bodyGrad = c.createRadialGradient(-4, 6, 2, 0, 10, 18);
  bodyGrad.addColorStop(0, outfit.top);
  bodyGrad.addColorStop(1, '#0f172a');
  c.fillStyle = bodyGrad;
  c.beginPath();
  c.roundRect(-13, 3, 26, 17, 8);
  c.fill();
  c.lineWidth = 2;
  c.strokeStyle = '#0f172a';
  c.stroke();

  c.fillStyle = '#ffffff';
  c.beginPath();
  c.moveTo(-6, 4); c.lineTo(0, 10); c.lineTo(6, 4); c.closePath();
  c.fill();
  c.fillStyle = outfit.tie;
  c.beginPath();
  c.moveTo(-2.5, 7); c.lineTo(2.5, 7); c.lineTo(3.5, 15); c.lineTo(0, 18); c.lineTo(-3.5, 15); c.closePath();
  c.fill();

  c.fillStyle = custom.skin;
  c.beginPath(); c.arc(-15, 12 - legSwing * 0.5, 4.5, 0, Math.PI * 2); c.fill(); c.stroke();
  c.beginPath(); c.arc(15, 12 + legSwing * 0.5, 4.5, 0, Math.PI * 2); c.fill(); c.stroke();

  if (hair.style === 'ponytail') {
    c.fillStyle = custom.hairColor;
    c.beginPath();
    c.arc(14, -14, 9, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }

  const headGrad = c.createRadialGradient(-6, -16, 3, 0, -10, 22);
  headGrad.addColorStop(0, '#ffffff');
  headGrad.addColorStop(0.22, custom.skin);
  headGrad.addColorStop(1, '#c28558');
  c.fillStyle = headGrad;
  c.beginPath();
  c.arc(0, -10, 18, 0, Math.PI * 2);
  c.fill();
  c.lineWidth = 2.2;
  c.strokeStyle = '#1e293b';
  c.stroke();

  c.fillStyle = 'rgba(244, 63, 94, 0.35)';
  c.beginPath();
  c.ellipse(-10, -5, 3.8, 2.2, 0, 0, Math.PI * 2);
  c.ellipse(10, -5, 3.8, 2.2, 0, 0, Math.PI * 2);
  c.fill();

  c.fillStyle = '#0f172a';
  c.beginPath();
  c.ellipse(-6.5, -8, 3, 4.2, 0, 0, Math.PI * 2);
  c.ellipse(6.5, -8, 3, 4.2, 0, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = '#ffffff';
  c.beginPath();
  c.arc(-7.5, -9.8, 1.4, 0, Math.PI * 2);
  c.arc(5.5, -9.8, 1.4, 0, Math.PI * 2);
  c.fill();

  c.strokeStyle = '#7f1d1d';
  c.lineWidth = 1.8;
  c.beginPath();
  c.arc(0, -4.5, 3.2, 0.15 * Math.PI, 0.85 * Math.PI);
  c.stroke();

  c.fillStyle = custom.hairColor;
  c.beginPath();
  c.arc(0, -13, 18.5, Math.PI, 0);
  if (hair.style === 'spiky') {
    c.lineTo(14, -8); c.lineTo(7, -15); c.lineTo(0, -7); c.lineTo(-7, -15); c.lineTo(-14, -8);
  } else if (hair.style === 'bob') {
    c.lineTo(19, 1); c.lineTo(13, -11); c.lineTo(0, -13); c.lineTo(-13, -11); c.lineTo(-19, 1);
  } else {
    c.lineTo(15, -9); c.lineTo(5, -14); c.lineTo(-4, -10); c.lineTo(-15, -9);
  }
  c.closePath();
  c.fill();
  c.stroke();

  if (acc.type === 'glasses') {
    c.strokeStyle = '#1e293b';
    c.lineWidth = 2;
    c.strokeRect(-11.5, -12, 9, 7);
    c.strokeRect(2.5, -12, 9, 7);
    c.beginPath(); c.moveTo(-2.5, -9); c.lineTo(2.5, -9); c.stroke();
  } else if (acc.type === 'headset') {
    c.strokeStyle = '#38bdf8';
    c.lineWidth = 3.5;
    c.beginPath(); c.arc(0, -12, 20, Math.PI * 1.05, -0.05 * Math.PI); c.stroke();
    c.fillStyle = '#0284c7';
    c.fillRect(-22, -14, 5, 10);
    c.fillRect(17, -14, 5, 10);
  } else if (acc.type === 'cap') {
    c.fillStyle = '#f59e0b';
    c.beginPath(); c.arc(0, -21, 14, Math.PI, 0); c.fill(); c.stroke();
    c.fillRect(-2, -25, 20, 4);
  }

  c.restore();
};

const SchulsachenBrawlGame = ({ onBack, speak, soundEnabled, onToggleSound }) => {
  const gameCanvasRef = useRef(null);
  const confettiCanvasRef = useRef(null);
  const previewCanvasRef = useRef(null);
  const audioCtxRef = useRef(null);

  const [phase, setPhase] = useState('start');
  const [showSheet, setShowSheet] = useState(false);
  const [arena, setArena] = useState('schule');
  const [quizTheme, setQuizTheme] = useState('alle');
  const [custom, setCustom] = useState({
    hair: 0,
    hairColor: '#1e293b',
    outfit: 0,
    acc: 0,
    skin: '#fde0c8'
  });

  const [hud, setHud] = useState({
    lvl: 1,
    kills: 0,
    streak: 0,
    projectiles: 1,
    xpPct: 0,
    timer: '00:00'
  });

  const [upgradeCards, setUpgradeCards] = useState([]);
  const [quizState, setQuizState] = useState(null);
  const [endStats, setEndStats] = useState({ isDefeat: false, lvl: 1, kills: 0, correctAnswers: 0 });

  const phaseRef = useRef(phase);
  const arenaRef = useRef(arena);
  const quizThemeRef = useRef(quizTheme);
  const customRef = useRef(custom);
  const soundRef = useRef(soundEnabled);

  useEffect(() => { phaseRef.current = phase; }, [phase]);
  useEffect(() => { arenaRef.current = arena; }, [arena]);
  useEffect(() => { quizThemeRef.current = quizTheme; }, [quizTheme]);
  useEffect(() => { customRef.current = custom; }, [custom]);
  useEffect(() => { soundRef.current = soundEnabled; }, [soundEnabled]);

  const gRef = useRef({
    player: null,
    enemies: [],
    bullets: [],
    gems: [],
    props: [],
    confetti: [],
    particles: [],
    dmgTexts: [],
    keys: {},
    pointerPos: null,
    pointerOrigin: null,
    correctAnswers: 0,
    streak: 0,
    damageVignette: 0,
    elapsedFrames: 0,
    frame: 0
  });

  const playTone = (freq, dur = 0.09, type = 'sine', vol = 0.08) => {
    if (!soundRef.current) return;
    try {
      if (!audioCtxRef.current) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) audioCtxRef.current = new AudioCtx();
      }
      const ctx = audioCtxRef.current;
      if (!ctx) return;
      if (ctx.state === 'suspended') ctx.resume();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(vol, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch (e) {}
  };

  const syncHud = () => {
    const g = gRef.current;
    if (!g.player) return;
    const secs = Math.floor(g.elapsedFrames / 60);
    setHud({
      lvl: g.player.lvl,
      kills: g.player.kills,
      streak: g.streak,
      projectiles: g.player.projectiles,
      xpPct: Math.min(100, (g.player.xp / g.player.maxXp) * 100),
      timer: formatTime(secs)
    });
  };

  const spawnCubeSlime = () => {
    const g = gRef.current;
    if (!g.player || g.enemies.length > 26) return;
    const vocabList = BRAWL_VOCAB_BY_ARENA[arenaRef.current];
    const v = vocabList[Math.floor(Math.random() * vocabList.length)];
    const W = window.innerWidth;
    const H = window.innerHeight;
    const ang = Math.random() * Math.PI * 2;
    const dist = Math.max(W, H) * 0.55 + 60 + Math.random() * 120;
    g.enemies.push({
      ...v,
      x: g.player.x + Math.cos(ang) * dist,
      y: g.player.y + Math.sin(ang) * dist,
      hp: 24 + g.player.lvl * 5,
      maxHp: 24 + g.player.lvl * 5,
      speed: 1.15 + Math.random() * 0.4 + g.player.lvl * 0.04,
      hitFlash: 0,
      hopPhase: Math.random() * Math.PI * 2
    });
  };

  const spawnConfettiBurst = () => {
    const g = gRef.current;
    const W = window.innerWidth;
    const palette = ['#ef4444', '#3b82f6', '#10b981', '#f59e0b', '#a855f7', '#ec4899'];
    for (let i = 0; i < 90; i++) {
      g.confetti.push({
        x: Math.random() * W,
        y: -20 - Math.random() * 160,
        vx: (Math.random() - 0.5) * 5,
        vy: 3.5 + Math.random() * 4.5,
        size: 7 + Math.random() * 7,
        col: palette[i % palette.length],
        rot: Math.random() * Math.PI
      });
    }
  };

  const spawnHitParticles = (x, y, col, count = 8) => {
    const g = gRef.current;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.5 + Math.random() * 3.5;
      g.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        r: 3 + Math.random() * 3.5,
        col,
        life: 18 + Math.random() * 12,
        maxLife: 30
      });
    }
  };

  const initGameState = () => {
    const g = gRef.current;
    g.player = {
      x: 0, y: 0, size: 42, speed: 4.1,
      hp: 100, maxHp: 100, xp: 0, maxXp: 35, lvl: 1, kills: 0,
      fireRate: 28, fireCd: 0, projectiles: 1, orbitals: 0, orbitAngle: 0,
      isMoving: false
    };
    g.enemies = [];
    g.bullets = [];
    g.gems = [];
    g.confetti = [];
    g.particles = [];
    g.dmgTexts = [];
    g.props = [];
    g.streak = 0;
    g.correctAnswers = 0;
    g.damageVignette = 0;
    g.elapsedFrames = 0;
    g.pointerPos = null;
    g.pointerOrigin = null;

    for (let i = 0; i < 42; i++) {
      g.props.push({
        x: (Math.random() - 0.5) * 3200,
        y: (Math.random() - 0.5) * 3200,
        variant: i % 2
      });
    }
    syncHud();
  };

  const startBrawl = () => {
    initGameState();
    for (let i = 0; i < 6; i++) spawnCubeSlime();
    setPhase('playing');
  };

  const openEndSummary = (isDefeat) => {
    const g = gRef.current;
    setEndStats({
      isDefeat,
      lvl: g.player?.lvl || 1,
      kills: g.player?.kills || 0,
      correctAnswers: g.correctAnswers
    });
    setPhase('ended');
  };

  const openQuizScreen = () => {
    const vocabList = BRAWL_VOCAB_BY_ARENA[arenaRef.current];
    const activeTheme = quizThemeRef.current;

    const themePool = ['schule', 'kennenlernen', 'alltag', 'familie'];
    const pickedTheme = activeTheme === 'alle'
      ? themePool[Math.floor(Math.random() * themePool.length)]
      : activeTheme;

    const themeMeta = BRAWL_A1_THEMES.find((t) => t.key === pickedTheme) || BRAWL_A1_THEMES[1];

    let prompt = '';
    let correct = '';
    let opts = [];
    let emoji = '🎒';
    let learningTip = '';
    let spokenText = '';

    if (pickedTheme === 'schule') {
      const mode = Math.floor(Math.random() * 3);
      if (mode === 0) {
        const v = vocabList[Math.floor(Math.random() * vocabList.length)];
        emoji = v.icon;
        prompt = `Was ist das? — Das ist ___ ${v.word}.`;
        correct = `${v.indef} ${v.word}`;
        opts = shuffleArray([`ein ${v.word}`, `eine ${v.word}`, `kein ${v.word}`, `keine ${v.word}`]);
        const capArt = v.art.charAt(0).toUpperCase() + v.art.slice(1);
        learningTip = `💡 Das ist ${v.indef} ${v.word}. ${capArt} ${v.word} ist ${v.adj}.`;
        spokenText = `Was ist das? Das ist ${v.indef} ${v.word}.`;
      } else if (mode === 1) {
        const v1 = vocabList[Math.floor(Math.random() * vocabList.length)];
        let v2 = vocabList[Math.floor(Math.random() * vocabList.length)];
        if (v2.word === v1.word) v2 = vocabList[0];
        emoji = v2.icon;
        prompt = `Ist das ${v1.indef} ${v1.word}? — Nein, das ist ___ ${v1.word}.`;
        correct = v1.neg;
        opts = shuffleArray(['kein', 'keine', 'ein', 'eine']);
        learningTip = `💡 Nein, das ist ${v1.neg} ${v1.word}. Das ist ${v2.indef} ${v2.word}.`;
        spokenText = `Nein, das ist ${v1.neg} ${v1.word}.`;
      } else {
        const h = BRAWL_HABEN_QUESTIONS[Math.floor(Math.random() * BRAWL_HABEN_QUESTIONS.length)];
        emoji = h.icon;
        prompt = h.q;
        correct = h.ans;
        opts = shuffleArray([...h.opts]);
        learningTip = `💡 ${h.q.replace('___', h.ans)}`;
        spokenText = h.q.replace('___', h.ans);
      }
    } else {
      const bank = BRAWL_A1_QUIZ_BANK[pickedTheme];
      const item = bank[Math.floor(Math.random() * bank.length)];
      emoji = item.icon;
      prompt = item.q;
      correct = item.ans;
      opts = shuffleArray([...item.opts]);
      learningTip = `💡 ${item.tip}`;
      spokenText = item.spoken;
    }

    setQuizState({
      themeLabel: themeMeta.label,
      prompt,
      correct,
      opts,
      emoji,
      learningTip,
      spokenText,
      answered: false,
      selectedIdx: null,
      isRight: false
    });
    setPhase('quiz');
  };

  const triggerLevelUp = () => {
    const p = gRef.current.player;
    playTone(660, 0.16, 'triangle', 0.1);
    setUpgradeCards([
      {
        id: 'proj',
        name: 'Bleistift-Feuer',
        lvl: p.projectiles + 1,
        desc: 'Tembak +1 pensil ekstra',
        icon: '✏️',
        bg: 'bg-[#06b6d4]',
        apply: () => { p.projectiles++; }
      },
      {
        id: 'orbit',
        name: 'Zirkel-Schild',
        lvl: p.orbitals + 1,
        desc: 'Tambah +1 jangka pelindung',
        icon: '📐',
        bg: 'bg-[#f59e0b]',
        apply: () => { p.orbitals++; }
      },
      {
        id: 'speed',
        name: 'Schnellfeuer',
        lvl: Math.max(1, Math.round((30 - p.fireRate) / 4) + 1),
        desc: 'Serangan & lari +15% lebih cepat',
        icon: '⚡',
        bg: 'bg-[#8b5cf6]',
        apply: () => {
          p.fireRate = Math.max(11, p.fireRate - 4);
          p.speed += 0.35;
        }
      }
    ]);
    setPhase('upgrade');
  };

  const handleChooseUpgrade = (up) => {
    up.apply();
    syncHud();
    openQuizScreen();
  };

  const handleQuizAnswer = (opt, idx) => {
    if (!quizState || quizState.answered) return;
    const isRight = opt === quizState.correct;
    const g = gRef.current;

    if (isRight) {
      g.correctAnswers++;
      g.streak++;
      g.player.hp = Math.min(g.player.maxHp, g.player.hp + 25);
      playTone(784, 0.14, 'sine', 0.12);
      setTimeout(() => playTone(1046, 0.22, 'sine', 0.12), 110);
      spawnConfettiBurst();
    } else {
      g.streak = 0;
      playTone(210, 0.25, 'sawtooth', 0.1);
    }

    syncHud();
    speak(quizState.spokenText);
    setQuizState((prev) => ({
      ...prev,
      answered: true,
      selectedIdx: idx,
      isRight
    }));
  };

  const finishQuizStep = () => {
    setQuizState(null);
    setPhase('playing');
  };

  const cycleCustom = (key, dir) => {
    setCustom((prev) => ({
      ...prev,
      [key]: (prev[key] + dir + BRAWL_CHAR_OPTS[key].length) % BRAWL_CHAR_OPTS[key].length
    }));
  };

  const randomizeChar = () => {
    const hairColors = ['#1e293b', '#78350f', '#d97706', '#be185d', '#2563eb'];
    const skins = ['#fde0c8', '#f1c27d', '#c68642', '#8d5524'];
    setCustom({
      hair: Math.floor(Math.random() * BRAWL_CHAR_OPTS.hair.length),
      outfit: Math.floor(Math.random() * BRAWL_CHAR_OPTS.outfit.length),
      acc: Math.floor(Math.random() * BRAWL_CHAR_OPTS.acc.length),
      hairColor: hairColors[Math.floor(Math.random() * hairColors.length)],
      skin: skins[Math.floor(Math.random() * skins.length)]
    });
  };

  useEffect(() => {
    if (phase !== 'start') return;
    let rafId;
    let tick = 0;
    const animatePrev = () => {
      rafId = requestAnimationFrame(animatePrev);
      const canvas = previewCanvasRef.current;
      if (!canvas) return;
      const pCtx = canvas.getContext('2d');
      tick++;
      pCtx.clearRect(0, 0, 136, 136);
      drawChibiStudentCanvas(pCtx, 68, 72, 1.6, tick, true, customRef.current);
    };
    animatePrev();
    return () => cancelAnimationFrame(rafId);
  }, [phase]);

  useEffect(() => {
    initGameState();
    const canvas = gameCanvasRef.current;
    const confettiCanvas = confettiCanvasRef.current;
    if (!canvas || !confettiCanvas) return;

    const ctx = canvas.getContext('2d');
    const cCtx = confettiCanvas.getContext('2d');
    let W = (canvas.width = confettiCanvas.width = window.innerWidth);
    let H = (canvas.height = confettiCanvas.height = window.innerHeight);

    const onResize = () => {
      W = canvas.width = confettiCanvas.width = window.innerWidth;
      H = canvas.height = confettiCanvas.height = window.innerHeight;
    };
    const onKeyDown = (e) => { gRef.current.keys[e.key.toLowerCase()] = true; };
    const onKeyUp = (e) => { gRef.current.keys[e.key.toLowerCase()] = false; };
    const onPointerDown = (e) => {
      gRef.current.pointerOrigin = { x: e.clientX, y: e.clientY };
      gRef.current.pointerPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerMove = (e) => {
      if (gRef.current.pointerPos) gRef.current.pointerPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = () => {
      gRef.current.pointerPos = null;
      gRef.current.pointerOrigin = null;
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const drawArena = (camX, camY) => {
      const cell = 160;
      const sx = Math.floor(camX / cell) * cell - cell;
      const sy = Math.floor(camY / cell) * cell - cell;
      const ex = camX + W + cell * 2;
      const ey = camY + H + cell * 2;
      const curArena = arenaRef.current;

      if (curArena === 'schule') {
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(camX, camY, W, H);
        for (let x = sx; x < ex; x += cell) {
          for (let y = sy; y < ey; y += cell) {
            const checker = (Math.round(x / cell) + Math.round(y / cell)) % 2 === 0;
            ctx.fillStyle = checker ? '#fde68a' : '#fef9c3';
            ctx.fillRect(x, y, cell, cell);
            ctx.strokeStyle = 'rgba(217, 119, 6, 0.14)';
            ctx.lineWidth = 2;
            ctx.strokeRect(x, y, cell, cell);
          }
        }
      } else if (curArena === 'kantine') {
        ctx.fillStyle = '#ecfdf5';
        ctx.fillRect(camX, camY, W, H);
        for (let x = sx; x < ex; x += cell) {
          for (let y = sy; y < ey; y += cell) {
            const checker = (Math.round(x / cell) + Math.round(y / cell)) % 2 === 0;
            ctx.fillStyle = checker ? '#d1fae5' : '#ffffff';
            ctx.fillRect(x, y, cell, cell);
          }
        }
      } else {
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(camX, camY, W, H);
        for (let x = sx; x < ex; x += cell) {
          for (let y = sy; y < ey; y += cell) {
            const checker = (Math.round(x / cell) + Math.round(y / cell)) % 2 === 0;
            ctx.fillStyle = checker ? '#bae6fd' : '#f0f9ff';
            ctx.fillRect(x, y, cell, cell);
            ctx.strokeStyle = 'rgba(2, 132, 199, 0.12)';
            ctx.strokeRect(x + 8, y + 8, cell - 16, cell - 16);
          }
        }
      }

      gRef.current.props.forEach((p) => {
        if (p.x < camX - 100 || p.x > camX + W + 100 || p.y < camY - 100 || p.y > camY + H + 100) return;
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.14)';
        ctx.beginPath(); ctx.ellipse(0, 22, 34, 11, 0, 0, Math.PI * 2); ctx.fill();

        if (curArena === 'schule') {
          if (p.variant === 0) {
            ctx.fillStyle = '#b45309';
            ctx.beginPath(); ctx.roundRect(-28, -14, 56, 32, 8); ctx.fill();
            ctx.fillStyle = '#d97706';
            ctx.beginPath(); ctx.roundRect(-26, -18, 52, 26, 7); ctx.fill();
          } else {
            ctx.font = '38px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText('🪴', 0, 0);
          }
        } else if (curArena === 'kantine') {
          if (p.variant === 0) {
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath(); ctx.ellipse(0, 0, 30, 22, 0, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#ffe4e6';
            ctx.beginPath(); ctx.ellipse(0, -4, 26, 18, 0, 0, Math.PI * 2); ctx.fill();
          } else {
            ctx.font = '38px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText('🧃', 0, 0);
          }
        } else {
          if (p.variant === 0) {
            ctx.fillStyle = '#0369a1';
            ctx.beginPath(); ctx.roundRect(-32, -14, 64, 30, 10); ctx.fill();
            ctx.fillStyle = '#38bdf8';
            ctx.beginPath(); ctx.roundRect(-28, -18, 56, 22, 8); ctx.fill();
          } else {
            ctx.font = '38px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
            ctx.fillText('☕', 0, 0);
          }
        }
        ctx.restore();
      });
    };

    let rafId;
    const loop = () => {
      rafId = requestAnimationFrame(loop);
      const g = gRef.current;
      const player = g.player;
      if (!player) return;

      const isPlaying = phaseRef.current === 'playing';

      if (isPlaying) {
        g.frame++;
        g.elapsedFrames++;
        if (g.elapsedFrames % 30 === 0) syncHud();
        if (g.damageVignette > 0) g.damageVignette = Math.max(0, g.damageVignette - 0.03);

        let dx = 0;
        let dy = 0;
        if (g.keys.w || g.keys.arrowup) dy -= 1;
        if (g.keys.s || g.keys.arrowdown) dy += 1;
        if (g.keys.a || g.keys.arrowleft) dx -= 1;
        if (g.keys.d || g.keys.arrowright) dx += 1;
        if (g.pointerPos && g.pointerOrigin) {
          const tx = g.pointerPos.x - g.pointerOrigin.x;
          const ty = g.pointerPos.y - g.pointerOrigin.y;
          const d = Math.hypot(tx, ty);
          if (d > 8) { dx = tx / d; dy = ty / d; }
        }
        const len = Math.hypot(dx, dy);
        player.isMoving = len > 0;
        if (len > 0) {
          player.x += (dx / len) * player.speed;
          player.y += (dy / len) * player.speed;
        }

        if (g.frame % Math.max(24, 52 - player.lvl * 3) === 0) spawnCubeSlime();

        player.fireCd--;
        if (player.fireCd <= 0 && g.enemies.length > 0) {
          let nearest = null;
          let minD = Infinity;
          g.enemies.forEach((e) => {
            const d = Math.hypot(e.x - player.x, e.y - player.y);
            if (d < minD) { minD = d; nearest = e; }
          });
          if (nearest && minD < 640) {
            const baseAng = Math.atan2(nearest.y - player.y, nearest.x - player.x);
            const spread = 0.14;
            for (let p = 0; p < player.projectiles; p++) {
              const offset = (p - (player.projectiles - 1) / 2) * spread;
              const a = baseAng + offset;
              g.bullets.push({ x: player.x, y: player.y, vx: Math.cos(a) * 9, vy: Math.sin(a) * 9, ang: a, life: 68 });
            }
            player.fireCd = player.fireRate;
            playTone(460, 0.04, 'sine', 0.04);
          }
        }
      }

      const camX = player.x - W / 2;
      const camY = player.y - H / 2;

      ctx.save();
      ctx.translate(-camX, -camY);

      drawArena(camX, camY);

      for (let i = g.gems.length - 1; i >= 0; i--) {
        const gem = g.gems[i];
        const d = Math.hypot(player.x - gem.x, player.y - gem.y);
        if (isPlaying && d < 120) {
          gem.x += (player.x - gem.x) * 0.16;
          gem.y += (player.y - gem.y) * 0.16;
        }

        ctx.save();
        ctx.translate(gem.x, gem.y);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = '#0ea5e9';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.fillRect(-5, -5, 10, 10);
        ctx.strokeRect(-5, -5, 10, 10);
        ctx.restore();

        if (isPlaying && d < 28) {
          player.xp += gem.val;
          g.gems.splice(i, 1);
          playTone(820, 0.04, 'sine', 0.04);
          if (player.xp >= player.maxXp) {
            player.xp -= player.maxXp;
            player.lvl++;
            player.maxXp = Math.round(player.maxXp * 1.25);
            syncHud();
            triggerLevelUp();
          } else {
            syncHud();
          }
        }
      }

      drawChibiStudentCanvas(ctx, player.x, player.y, 1.05, g.frame, player.isMoving, customRef.current);

      ctx.save();
      const barW = 48;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(player.x - barW / 2 - 1, player.y + 30, barW + 2, 7);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(player.x - barW / 2, player.y + 31, barW * Math.max(0, player.hp / player.maxHp), 5);
      ctx.restore();

      if (player.orbitals > 0) {
        if (isPlaying) player.orbitAngle += 0.065;
        for (let i = 0; i < player.orbitals; i++) {
          const a = player.orbitAngle + (i * Math.PI * 2) / player.orbitals;
          const ox = player.x + Math.cos(a) * 68;
          const oy = player.y + Math.sin(a) * 68;
          ctx.font = '22px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('📐', ox, oy);
          if (isPlaying) {
            g.enemies.forEach((e) => {
              if (Math.hypot(e.x - ox, e.y - oy) < 28 && g.frame % 12 === 0) {
                e.hp -= 12;
                e.hitFlash = 5;
                g.dmgTexts.push({ x: e.x, y: e.y - 24, txt: '-12', life: 24 });
              }
            });
          }
        }
      }

      for (let i = g.bullets.length - 1; i >= 0; i--) {
        const b = g.bullets[i];
        if (isPlaying) {
          b.x += b.vx;
          b.y += b.vy;
          b.life--;
        }

        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.ang + Math.PI / 4);
        ctx.font = '18px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('✏️', 0, 0);
        ctx.restore();

        let hit = false;
        if (isPlaying) {
          for (let j = g.enemies.length - 1; j >= 0; j--) {
            const e = g.enemies[j];
            if (Math.hypot(b.x - e.x, b.y - e.y) < 26) {
              e.hp -= 16;
              e.hitFlash = 5;
              g.dmgTexts.push({ x: e.x + (Math.random() - 0.5) * 14, y: e.y - 24, txt: '-16', life: 24 });
              spawnHitParticles(b.x, b.y, '#facc15', 4);
              hit = true;
              break;
            }
          }
        }
        if (hit || b.life <= 0) g.bullets.splice(i, 1);
      }

      const curArena = arenaRef.current;
      for (let i = g.enemies.length - 1; i >= 0; i--) {
        const e = g.enemies[i];
        const baseCol = e.art === 'der' ? '#3b82f6' : e.art === 'die' ? '#ec4899' : '#10b981';
        const darkCol = e.art === 'der' ? '#1d4ed8' : e.art === 'die' ? '#9d174d' : '#047857';

        if (e.hp <= 0) {
          player.kills++;
          g.gems.push({ x: e.x, y: e.y, val: 5 });
          spawnHitParticles(e.x, e.y, baseCol, 12);
          playTone(620, 0.05, 'triangle');
          syncHud();
          g.enemies.splice(i, 1);
          continue;
        }

        if (isPlaying) {
          const ang = Math.atan2(player.y - e.y, player.x - e.x);
          e.x += Math.cos(ang) * e.speed;
          e.y += Math.sin(ang) * e.speed;
          if (e.hitFlash > 0) e.hitFlash--;

          if (Math.hypot(player.x - e.x, player.y - e.y) < 34) {
            player.hp -= 0.35;
            g.damageVignette = Math.min(0.45, g.damageVignette + 0.08);
            if (player.hp <= 0) openEndSummary(true);
          }
        }

        const hop = Math.abs(Math.sin(g.frame * 0.14 + e.hopPhase)) * -4;
        const hitScaleX = e.hitFlash > 0 ? 1.18 : 1;
        const hitScaleY = e.hitFlash > 0 ? 0.86 : 1;

        ctx.save();
        ctx.fillStyle = 'rgba(15, 23, 42, 0.2)';
        ctx.beginPath();
        ctx.ellipse(e.x, e.y + 21, 18, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.translate(e.x, e.y + hop);
        ctx.scale(hitScaleX, hitScaleY);

        const mGrad = ctx.createRadialGradient(-7, -8, 2, 0, 0, 24);
        mGrad.addColorStop(0, '#ffffff');
        mGrad.addColorStop(0.25, e.hitFlash > 0 ? '#ffffff' : baseCol);
        mGrad.addColorStop(1, e.hitFlash > 0 ? '#e2e8f0' : darkCol);
        ctx.fillStyle = mGrad;
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = darkCol;

        if (curArena === 'schule') {
          ctx.beginPath();
          ctx.roundRect(-19, -19, 38, 38, 10);
          ctx.fill();
          ctx.stroke();
        } else if (curArena === 'kantine') {
          ctx.beginPath();
          ctx.ellipse(0, 2, 21, 18, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#fef08a';
          ctx.beginPath(); ctx.arc(0, -15, 7, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.beginPath();
          ctx.roundRect(-20, -16, 40, 34, 15);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath(); ctx.moveTo(0, -16); ctx.lineTo(0, -23); ctx.stroke();
          ctx.fillStyle = '#facc15';
          ctx.beginPath(); ctx.arc(0, -24, 3.5, 0, Math.PI * 2); ctx.fill();
        }

        ctx.font = '18px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(e.icon, 0, -22);

        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.arc(-7, 1, 3.2, 0, Math.PI * 2);
        ctx.arc(7, 1, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(-8, -0.5, 1.3, 0, Math.PI * 2);
        ctx.arc(6, -0.5, 1.3, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 8, 3.5, Math.PI, 0);
        ctx.stroke();
        ctx.restore();

        if (e.hp < e.maxHp) {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.7)';
          ctx.fillRect(e.x - 17, e.y - 38, 34, 5);
          ctx.fillStyle = baseCol;
          ctx.fillRect(e.x - 16, e.y - 37, 32 * Math.max(0, e.hp / e.maxHp), 3);
        }

        ctx.save();
        ctx.font = '800 11px sans-serif';
        const labelTxt = `${e.art} ${e.word}`;
        const tw = ctx.measureText(labelTxt).width + 14;
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.strokeStyle = baseCol;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(e.x - tw / 2, e.y + 23, tw, 17, 9);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#0f172a';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(labelTxt, e.x, e.y + 32);
        ctx.restore();
      }

      for (let i = g.particles.length - 1; i >= 0; i--) {
        const p = g.particles[i];
        if (isPlaying) {
          p.x += p.vx; p.y += p.vy; p.vx *= 0.92; p.vy *= 0.92; p.life--;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
        ctx.fillStyle = p.col;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (p.life <= 0) g.particles.splice(i, 1);
      }

      for (let i = g.dmgTexts.length - 1; i >= 0; i--) {
        const d = g.dmgTexts[i];
        if (isPlaying) { d.y -= 0.9; d.life--; }
        ctx.save();
        ctx.globalAlpha = Math.max(0, d.life / 24);
        ctx.font = '900 13px sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 3;
        ctx.strokeText(d.txt, d.x, d.y);
        ctx.fillStyle = '#ef4444';
        ctx.fillText(d.txt, d.x, d.y);
        ctx.restore();
        if (d.life <= 0) g.dmgTexts.splice(i, 1);
      }

      ctx.restore();

      if (isPlaying && g.pointerOrigin && g.pointerPos) {
        const dx = g.pointerPos.x - g.pointerOrigin.x;
        const dy = g.pointerPos.y - g.pointerOrigin.y;
        const dist = Math.min(34, Math.hypot(dx, dy));
        const ang = Math.atan2(dy, dx);
        ctx.save();
        ctx.beginPath();
        ctx.arc(g.pointerOrigin.x, g.pointerOrigin.y, 40, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.12)';
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 2.5;
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(g.pointerOrigin.x + Math.cos(ang) * dist, g.pointerOrigin.y + Math.sin(ang) * dist, 16, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(56, 189, 248, 0.75)';
        ctx.fill();
        ctx.restore();
      }

      if (g.damageVignette > 0.01) {
        const vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.32, W / 2, H / 2, Math.max(W, H) * 0.72);
        vig.addColorStop(0, 'rgba(239, 68, 68, 0)');
        vig.addColorStop(1, `rgba(239, 68, 68, ${g.damageVignette})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, W, H);
      }

      cCtx.clearRect(0, 0, W, H);
      for (let i = g.confetti.length - 1; i >= 0; i--) {
        const c = g.confetti[i];
        c.x += c.vx;
        c.y += c.vy;
        c.rot += 0.1;
        cCtx.save();
        cCtx.translate(c.x, c.y);
        cCtx.rotate(c.rot);
        cCtx.fillStyle = c.col;
        cCtx.fillRect(-c.size / 2, -c.size / 2, c.size, c.size * 0.6);
        cCtx.restore();
        if (c.y > H + 30) g.confetti.splice(i, 1);
      }
    };

    loop();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const arenaBadgeLabel = arena === 'schule' ? '🏫 Schule' : arena === 'kantine' ? '🍔 Mensa' : '☕ Lehrerzimmer';
  const blookColors = [
    { bg: '#f59e0b', sym: '▲' },
    { bg: '#3b82f6', sym: '◆' },
    { bg: '#10b981', sym: '●' },
    { bg: '#ef4444', sym: '■' }
  ];

  return (
    <div className="fixed inset-0 w-screen h-screen overflow-hidden select-none bg-slate-200">
      <style>{`
        .blook-btn {
          box-shadow: 0 6px 0 rgba(0,0,0,0.24);
          transition: transform 0.08s ease, filter 0.12s ease;
        }
        .blook-btn:hover:not(:disabled) { filter: brightness(1.06); transform: translateY(-2px); }
        .blook-btn:active:not(:disabled) { transform: translateY(4px); box-shadow: 0 2px 0 rgba(0,0,0,0.24); }
        .upgrade-card {
          box-shadow: 0 8px 0 rgba(15, 23, 42, 0.35);
          transition: transform 0.12s ease, box-shadow 0.12s ease;
        }
        .upgrade-card:hover { transform: translateY(-4px) scale(1.02); box-shadow: 0 12px 0 rgba(15, 23, 42, 0.35); }
      `}</style>

      <canvas ref={gameCanvasRef} className="block w-full h-full touch-none" />
      <canvas ref={confettiCanvasRef} className="fixed inset-0 z-[60] pointer-events-none" />

      <div className="fixed top-3 left-3 z-20">
        <button
          onClick={onBack}
          className="px-3 py-2 rounded-xl bg-white/90 hover:bg-white shadow-md border-2 border-slate-300 flex items-center gap-1.5 text-xs sm:text-sm font-extrabold text-slate-700 transition active:scale-95"
        >
          <Home className="w-4 h-4" />
          <span className="hidden sm:inline">DeutschMeister</span>
        </button>
      </div>

      <div className="fixed top-3 left-1/2 -translate-x-1/2 z-20 pointer-events-none">
        <div className="px-3.5 py-1.5 rounded-2xl bg-white/95 border-2 border-slate-300 shadow-md flex items-center gap-3 text-xs sm:text-sm font-black text-slate-700">
          <span className="flex items-center gap-1">⏱️ {hud.timer}</span>
          <span className="text-slate-300">|</span>
          <span className="flex items-center gap-1 text-rose-600">💀 {hud.kills}</span>
          <span className="text-slate-300">|</span>
          <span className="flex items-center gap-1 text-amber-500">🔥 {hud.streak}</span>
        </div>
      </div>

      <div className="fixed top-3 right-3 z-20 flex items-center gap-2">
        <button
          onClick={() => setShowSheet(true)}
          title="Spickzettel / Materi"
          className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/90 hover:bg-white shadow-md border-2 border-slate-300 flex items-center justify-center text-lg sm:text-xl transition active:scale-95"
        >
          📖
        </button>
        <button
          onClick={() => openEndSummary(false)}
          title="Selesai"
          className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/90 hover:bg-white shadow-md border-2 border-slate-300 flex items-center justify-center text-lg sm:text-xl transition active:scale-95"
        >
          🏁
        </button>
        <button
          onClick={() => setPhase((p) => (p === 'playing' ? 'paused' : p === 'paused' ? 'playing' : p))}
          title="Pause"
          className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-white/90 hover:bg-white shadow-md border-2 border-slate-300 flex items-center justify-center text-lg sm:text-xl transition active:scale-95"
        >
          ⚙️
        </button>
      </div>

      <div className="fixed bottom-4 left-4 z-20 flex flex-col gap-1.5 pointer-events-none">
        <div className="flex items-center gap-1.5 text-slate-800 font-black text-xs sm:text-sm bg-white/90 px-2.5 py-0.5 rounded-lg w-fit shadow-sm border border-slate-300">
          <span>✏️ {hud.projectiles}</span>
          <span className="text-slate-400">•</span>
          <span className="text-sky-700">{arenaBadgeLabel}</span>
        </div>
        <div className="w-44 sm:w-56 h-5 bg-slate-600/80 rounded-full p-1 shadow-inner border-2 border-white">
          <div
            className="h-full bg-[#22d3ee] rounded-full transition-all duration-150"
            style={{ width: `${hud.xpPct}%` }}
          />
        </div>
      </div>

      <div className="fixed bottom-4 right-4 z-20 pointer-events-none">
        <div className="px-4 py-1.5 rounded-xl bg-slate-800/90 text-white font-black text-lg sm:text-xl tracking-wide shadow-md border-2 border-white/40">
          Lvl {hud.lvl}
        </div>
      </div>

      {phase === 'upgrade' && (
        <div className="fixed inset-0 z-30 bg-slate-900/55 backdrop-blur-xs flex flex-col items-center justify-center p-4">
          <div className="text-center mb-5 drop-shadow">
            <div className="text-white font-extrabold text-base sm:text-lg">Pilih Upgrade</div>
            <h2 className="text-4xl sm:text-5xl font-black text-white tracking-tight">Level Up!</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl w-full">
            {upgradeCards.map((up) => (
              <button
                key={up.id}
                onClick={() => handleChooseUpgrade(up)}
                className={`upgrade-card ${up.bg} rounded-2xl p-5 text-white text-center border-4 border-white flex flex-col items-center justify-between`}
              >
                <div className="text-xl font-black drop-shadow">{up.name}</div>
                <div className="my-3 w-16 h-16 rounded-2xl bg-white/25 flex items-center justify-center text-4xl shadow-inner">
                  {up.icon}
                </div>
                <div className="px-3 py-0.5 rounded-full bg-black/20 text-xs font-black mb-1.5">
                  Lvl {up.lvl}
                </div>
                <div className="text-sm font-extrabold drop-shadow-sm">{up.desc}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {phase === 'quiz' && quizState && (
        <div className="fixed inset-0 z-40 bg-slate-50 flex flex-col">
          <div
            className={`w-full py-3.5 px-4 text-white flex items-center justify-between shadow-md transition-colors ${
              !quizState.answered
                ? 'bg-[#6d28d9]'
                : quizState.isRight
                ? 'bg-emerald-600'
                : 'bg-red-600'
            }`}
          >
            <button
              onClick={() => speak(quizState.spokenText)}
              className="w-10 h-10 rounded-lg bg-white/15 hover:bg-white/25 flex items-center justify-center text-xl"
            >
              🔊
            </button>
            <div className="text-lg sm:text-2xl font-black tracking-wider uppercase text-center">
              {!quizState.answered
                ? (quizState.themeLabel || 'A1 Deutsch Quiz')
                : quizState.isRight
                ? 'CORRECT (+25 ❤️ HP)'
                : 'INCORRECT'}
            </div>
            <div className="w-10" />
          </div>

          <div className="flex-1 flex flex-col items-center justify-center px-4 py-3 text-center max-w-4xl mx-auto w-full">
            <div className="text-5xl sm:text-6xl mb-2">{quizState.emoji}</div>
            <div className="text-2xl sm:text-4xl font-black text-slate-800 leading-snug">
              {quizState.prompt}
            </div>

            {quizState.answered && (
              <>
                <div className="mt-3 px-4 py-1.5 rounded-xl bg-indigo-50 border-2 border-indigo-200 text-indigo-800 font-extrabold text-sm sm:text-base">
                  {quizState.learningTip}
                </div>
                <div className="mt-5 px-5 py-2.5 rounded-xl bg-white border-2 border-slate-300 shadow-lg flex items-center gap-3 animate-bounce">
                  <span
                    className={`w-7 h-7 rounded-md text-white font-black flex items-center justify-center ${
                      quizState.isRight ? 'bg-emerald-500' : 'bg-red-600'
                    }`}
                  >
                    {quizState.isRight ? '✓' : '✕'}
                  </span>
                  <span className="font-extrabold text-slate-700 text-base sm:text-lg">
                    Klik di mana saja untuk lanjut
                  </span>
                </div>
              </>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 sm:p-4 h-[45vh] min-h-[240px] w-full">
            {quizState.opts.map((opt, idx) => {
              const col = blookColors[idx % 4];
              let bg = col.bg;
              let textCol = '#ffffff';
              let badgeSym = col.sym;

              if (quizState.answered) {
                if (opt === quizState.correct) {
                  bg = '#16a34a';
                  badgeSym = '✓';
                } else if (idx === quizState.selectedIdx && !quizState.isRight) {
                  bg = '#dc2626';
                  badgeSym = '✕';
                } else {
                  bg = '#cbd5e1';
                  textCol = '#64748b';
                  badgeSym = '✕';
                }
              }

              return (
                <button
                  key={idx}
                  disabled={quizState.answered}
                  onClick={() => handleQuizAnswer(opt, idx)}
                  style={{ backgroundColor: bg, color: textCol }}
                  className="blook-btn rounded-2xl p-4 font-black text-2xl sm:text-3xl flex items-center justify-center relative overflow-hidden"
                >
                  <span className="absolute top-3 left-3 w-8 h-8 rounded-lg bg-black/15 flex items-center justify-center text-sm font-black">
                    {badgeSym}
                  </span>
                  <span>{opt}</span>
                </button>
              );
            })}
          </div>

          {quizState.answered && (
            <div onClick={finishQuizStep} className="fixed inset-0 z-50 cursor-pointer" />
          )}
        </div>
      )}

      {phase === 'start' && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border-4 border-sky-400 my-auto">
            <div className="flex items-center justify-between mb-3">
              <button
                onClick={onBack}
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-xs flex items-center gap-1"
              >
                <Home className="w-3.5 h-3.5" /> Menu Utama
              </button>
              <span className="px-3 py-0.5 rounded-full bg-sky-100 text-sky-700 font-extrabold text-xs">
                2. Treffen: Die Schule • Chibi 3D
              </span>
              <div className="w-16" />
            </div>

            <h1 className="text-center text-2xl sm:text-3xl font-black text-slate-800 mb-4">
              Schulsachen Brawl
            </h1>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
              <div className="bg-slate-50 rounded-2xl p-4 border-2 border-slate-200 flex flex-col items-center">
                <div className="w-full flex items-center justify-between mb-2">
                  <span className="text-xs font-black uppercase tracking-wider text-slate-400">
                    1. Karakter Chibi 3D
                  </span>
                  <button
                    onClick={randomizeChar}
                    className="px-2.5 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 text-[11px] font-black border border-amber-300"
                  >
                    🎲 Acak
                  </button>
                </div>

                <canvas
                  ref={previewCanvasRef}
                  width={136}
                  height={136}
                  className="rounded-2xl bg-gradient-to-b from-sky-100 to-indigo-100 border-2 border-sky-200 shadow-inner mb-3"
                />

                <div className="w-full space-y-2 text-xs font-extrabold text-slate-700">
                  <div className="flex items-center justify-between bg-white px-3 py-1.5 rounded-xl border border-slate-200">
                    <span>💇 Gaya</span>
                    <div className="flex items-center gap-2">
                      <button onClick={() => cycleCustom('hair', -1)} className="w-6 h-6 rounded-lg bg-slate-200 hover:bg-slate-300">◀</button>
                      <span className="w-16 text-center text-sky-600">{BRAWL_CHAR_OPTS.hair[custom.hair].name}</span>
                      <button onClick={() => cycleCustom('hair', 1)} className="w-6 h-6 rounded-lg bg-slate-200 hover:bg-slate-300">▶</button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between bg-white px-3 py-1.5 rounded-xl border border-slate-200">
                    <span>🎨 Rambut</span>
                    <div className="flex gap-1.5">
                      {['#1e293b', '#78350f', '#d97706', '#be185d', '#2563eb'].map((hex) => (
                        <button
                          key={hex}
                          onClick={() => setCustom((p) => ({ ...p, hairColor: hex }))}
                          className={`w-5 h-5 rounded-full border-2 transition ${custom.hairColor === hex ? 'border-sky-500 scale-115' : 'border-slate-300'}`}
                          style={{ background: hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="flex items-center justify-between bg-white px-3 py-1.5 rounded-xl border border-slate-200">
                    <span>👕 Seragam</span>
                    <div className="flex items-center gap-2">
                      <button onClick={() => cycleCustom('outfit', -1)} className="w-6 h-6 rounded-lg bg-slate-200 hover:bg-slate-300">◀</button>
                      <span className="w-16 text-center text-sky-600">{BRAWL_CHAR_OPTS.outfit[custom.outfit].name}</span>
                      <button onClick={() => cycleCustom('outfit', 1)} className="w-6 h-6 rounded-lg bg-slate-200 hover:bg-slate-300">▶</button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between bg-white px-3 py-1.5 rounded-xl border border-slate-200">
                    <span>✨ Aksesoris</span>
                    <div className="flex items-center gap-2">
                      <button onClick={() => cycleCustom('acc', -1)} className="w-6 h-6 rounded-lg bg-slate-200 hover:bg-slate-300">◀</button>
                      <span className="w-16 text-center text-sky-600">{BRAWL_CHAR_OPTS.acc[custom.acc].name}</span>
                      <button onClick={() => cycleCustom('acc', 1)} className="w-6 h-6 rounded-lg bg-slate-200 hover:bg-slate-300">▶</button>
                    </div>
                  </div>

                  <div className="flex items-center justify-between bg-white px-3 py-1.5 rounded-xl border border-slate-200">
                    <span>🧑 Kulit</span>
                    <div className="flex gap-1.5">
                      {['#fde0c8', '#f1c27d', '#c68642', '#8d5524'].map((hex) => (
                        <button
                          key={hex}
                          onClick={() => setCustom((p) => ({ ...p, skin: hex }))}
                          className={`w-5 h-5 rounded-full border-2 transition ${custom.skin === hex ? 'border-sky-500 scale-115' : 'border-slate-400'}`}
                          style={{ background: hex }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>

              <div className="bg-slate-50 rounded-2xl p-4 border-2 border-slate-200 flex flex-col justify-between">
                <div>
                  <div className="text-xs font-black uppercase tracking-wider text-slate-400 mb-2 text-center">
                    2. Pilih Arena & Monster
                  </div>
                  <div className="space-y-2.5">
                    {[
                      { key: 'schule', icon: '🏫', title: 'Die Schule (Kelas)', desc: 'Rucksack, Bleistift, Tafel, Buch', bg: 'bg-amber-100 border-amber-300' },
                      { key: 'kantine', icon: '🍔', title: 'Die Mensa (Kantin)', desc: 'Apfel, Saft, Brot, Teller, Tasse', bg: 'bg-emerald-100 border-emerald-300' },
                      { key: 'lehrer', icon: '☕', title: 'Lehrerzimmer (R. Guru)', desc: 'Kaffee, Brille, Computer, Uhr', bg: 'bg-sky-100 border-sky-300' }
                    ].map((a) => (
                      <button
                        key={a.key}
                        onClick={() => setArena(a.key)}
                        className={`w-full text-left p-2.5 rounded-2xl transition flex items-center gap-3 ${
                          arena === a.key
                            ? 'border-4 border-sky-500 bg-sky-50 shadow-sm'
                            : 'border-2 border-slate-200 bg-white hover:bg-slate-100'
                        }`}
                      >
                        <div className={`w-12 h-12 rounded-xl border-2 flex items-center justify-center text-2xl shrink-0 ${a.bg}`}>
                          {a.icon}
                        </div>
                        <div>
                          <div className="font-black text-sm sm:text-base text-slate-800">{a.title}</div>
                          <div className="text-[11px] font-bold text-slate-500">{a.desc}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="mt-3 bg-white p-2.5 rounded-xl border border-slate-200 text-center text-[11px] font-extrabold text-slate-500">
                  🖱️ Klik / Geser Layar • ⌨️ WASD / Panah
                </div>
              </div>
            </div>

            <div className="bg-slate-50 rounded-2xl p-3.5 border-2 border-slate-200 mb-4">
              <div className="text-xs font-black uppercase tracking-wider text-slate-400 mb-2 text-center">
                3. Pilih Tema Soal Pembelajaran A1
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {BRAWL_A1_THEMES.map((t) => (
                  <button
                    key={t.key}
                    onClick={() => setQuizTheme(t.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-extrabold transition border-2 ${
                      quizTheme === t.key
                        ? 'bg-indigo-600 text-white border-indigo-700 shadow-sm scale-[1.02]'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-indigo-50 hover:border-indigo-300'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={startBrawl}
              className="blook-btn w-full py-3.5 rounded-2xl bg-[#10b981] text-white font-black text-2xl tracking-wide"
            >
              PLAY
            </button>
          </div>
        </div>
      )}

      {showSheet && (
        <div className="fixed inset-0 z-50 bg-slate-900/65 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-xl w-full max-h-[85vh] overflow-y-auto p-6 shadow-2xl border-4 border-sky-400">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-black text-slate-800">📖 Spickzettel ({arenaBadgeLabel})</h2>
              <button
                onClick={() => setShowSheet(false)}
                className="px-3 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 font-extrabold text-slate-700 text-sm"
              >
                ✖
              </button>
            </div>
            <div className="bg-sky-50 border-2 border-sky-200 rounded-2xl p-3 mb-4 text-xs font-bold text-slate-700 space-y-1">
              <div>🔵 <b className="text-blue-700">der / ein / kein</b> (Maskulin)</div>
              <div>🩷 <b className="text-pink-700">die / eine / keine</b> (Feminin)</div>
              <div>🟢 <b className="text-emerald-700">das / ein / kein</b> (Neutral)</div>
            </div>
            <div className="space-y-3 text-xs">
              {['der', 'die', 'das'].map((art) => {
                const pill =
                  art === 'der'
                    ? 'bg-blue-100 text-blue-800'
                    : art === 'die'
                    ? 'bg-pink-100 text-pink-800'
                    : 'bg-emerald-100 text-emerald-800';
                const grp = BRAWL_VOCAB_BY_ARENA[arena].filter((v) => v.art === art);
                return (
                  <div key={art}>
                    <div className="font-black uppercase text-slate-500 mb-1">{art}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {grp.map((v) => (
                        <button
                          key={v.word}
                          onClick={() => speak(`${v.art} ${v.word}`)}
                          className={`px-2.5 py-1 rounded-lg font-bold ${pill} hover:brightness-95`}
                        >
                          {v.icon} {v.word}
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {phase === 'paused' && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-sm w-full p-6 text-center shadow-2xl border-4 border-slate-300">
            <h2 className="text-3xl font-black text-slate-800 mb-4">Pause</h2>
            <div className="space-y-3">
              <button onClick={() => setPhase('playing')} className="blook-btn w-full py-3 rounded-xl bg-[#10b981] text-white font-black text-lg">
                Lanjutkan (Weiter)
              </button>
              <button onClick={onToggleSound} className="blook-btn w-full py-3 rounded-xl bg-[#3b82f6] text-white font-black text-lg">
                {soundEnabled ? '🔊 Suara: AKTIF' : '🔇 Suara: MATI'}
              </button>
              <button onClick={() => setPhase('start')} className="blook-btn w-full py-3 rounded-xl bg-[#f59e0b] text-white font-black text-lg">
                🎨 Ganti Karakter & Arena
              </button>
              <button onClick={startBrawl} className="blook-btn w-full py-3 rounded-xl bg-[#ef4444] text-white font-black text-lg">
                Mulai Ulang (Neustart)
              </button>
              <button onClick={onBack} className="w-full py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold text-sm">
                Kembali ke DeutschMeister
              </button>
            </div>
          </div>
        </div>
      )}

      {phase === 'ended' && (
        <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 text-center shadow-2xl border-4 border-amber-400">
            <div className="text-5xl mb-2">🏆</div>
            <h2 className="text-3xl font-black text-slate-800 mb-1">
              {endStats.isDefeat ? 'Oh nein! Game Over' : 'Runde Beendet!'}
            </h2>
            <p className="text-slate-500 font-bold text-sm mb-4">
              {(BRAWL_A1_THEMES.find((t) => t.key === quizTheme) || BRAWL_A1_THEMES[0]).label}
            </p>
            <div className="grid grid-cols-3 gap-2.5 mb-5">
              <div className="bg-sky-50 border-2 border-sky-200 rounded-2xl p-3">
                <div className="text-xs font-extrabold text-sky-600 uppercase">Level</div>
                <div className="text-2xl font-black text-slate-800">{endStats.lvl}</div>
              </div>
              <div className="bg-emerald-50 border-2 border-emerald-200 rounded-2xl p-3">
                <div className="text-xs font-extrabold text-emerald-600 uppercase">Besiegt</div>
                <div className="text-2xl font-black text-slate-800">{endStats.kills}</div>
              </div>
              <div className="bg-amber-50 border-2 border-amber-200 rounded-2xl p-3">
                <div className="text-xs font-extrabold text-amber-600 uppercase">Richtig</div>
                <div className="text-2xl font-black text-slate-800">{endStats.correctAnswers}</div>
              </div>
            </div>
            <div className="space-y-2.5">
              <button onClick={startBrawl} className="blook-btn w-full py-3.5 rounded-2xl bg-[#10b981] text-white font-black text-xl">
                PLAY AGAIN
              </button>
              <button onClick={() => setPhase('start')} className="blook-btn w-full py-2.5 rounded-2xl bg-slate-200 text-slate-700 font-black text-base">
                Ganti Karakter / Arena
              </button>
              <button onClick={onBack} className="w-full py-2.5 rounded-xl text-slate-500 hover:bg-slate-100 font-extrabold text-sm">
                Kembali ke DeutschMeister
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// --- MAIN MENU COMPONENTS ---
const MenuSection = ({ title, subtitle, icon, children }) => (
  <section className="w-full max-w-5xl mb-8">
    <div className="flex items-center gap-3 mb-4 px-1">
      <div className="p-2.5 bg-white rounded-xl shadow-sm border border-slate-200 text-slate-700">
        {icon}
      </div>
      <div>
        <h3 className="text-base sm:text-lg font-black text-slate-900 tracking-tight">{title}</h3>
        <p className="text-xs text-slate-500 font-medium">{subtitle}</p>
      </div>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{children}</div>
  </section>
);

const MenuCard = ({ icon, accentClass, title, desc, badge, badgeStyle, hasSaved, onClick, spanFull = false }) => (
  <button
    onClick={onClick}
    className={`group w-full bg-white p-5 rounded-2xl shadow-sm hover:shadow-xl border border-slate-200/80 hover:border-slate-300 flex items-center gap-4 transition-all hover:-translate-y-0.5 text-left relative overflow-hidden ${
      spanFull ? 'md:col-span-2' : ''
    }`}
  >
    <div className={`p-3.5 rounded-2xl ${accentClass} text-white shadow-md shrink-0 group-hover:scale-105 transition-transform`}>
      {icon}
    </div>

    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-2 flex-wrap">
        <h4 className="font-extrabold text-base sm:text-lg text-slate-900">{title}</h4>
        {badge && (
          <span className={`px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider rounded-full ${badgeStyle || 'bg-indigo-100 text-indigo-700'}`}>
            {badge}
          </span>
        )}
        {hasSaved && (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider rounded-full bg-amber-100 text-amber-800">
            <PlayCircle className="w-3 h-3" /> Lanjutkan
          </span>
        )}
      </div>
      <p className="text-sm text-slate-500 font-medium mt-0.5 truncate">{desc}</p>
    </div>

    <ArrowRight className="w-5 h-5 text-slate-300 group-hover:text-slate-900 group-hover:translate-x-1 transition-all shrink-0" />
  </button>
);

const MainMenu = ({ userName, onSelectGame, savedGameIds, onUpdateName }) => {
  const [editingName, setEditingName] = useState(false);
  const [tempName, setTempName] = useState(userName);

  const handleSaveName = (e) => {
    e.preventDefault();
    if (tempName.trim()) {
      onUpdateName(tempName.trim());
      setEditingName(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col items-center pb-14">
      <div className="w-full h-2 flex sticky top-0 z-30">
        <div className="flex-1 bg-slate-950" />
        <div className="flex-1 bg-red-600" />
        <div className="flex-1 bg-yellow-400" />
      </div>

      {/* Hero Header Banner */}
      <div className="w-full bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white px-4 sm:px-6 pt-8 pb-10 mb-8 relative overflow-hidden shadow-lg">
        <div className="absolute right-0 bottom-0 w-72 sm:w-96 opacity-15 pointer-events-none">
          <BrandenburgGateSVG className="w-full h-auto text-white" />
        </div>

        <div className="max-w-5xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-5 relative z-10">
          <div>
            <div className="inline-flex items-center gap-2 bg-white/10 backdrop-blur-sm border border-yellow-400/30 px-3.5 py-1.5 rounded-full text-xs font-bold mb-3 dm-fade-slide">
              <GermanFlagBadge className="w-5 h-3 dm-float" />
              <span className="font-black tracking-tight">
                <span className="text-white">Deutsch</span>
                <span className="dm-title-gradient">Meister</span>
              </span>
              <span className="text-yellow-300/90 font-extrabold">• bei Herrn Humam</span>
            </div>

            {editingName ? (
              <form onSubmit={handleSaveName} className="flex items-center gap-2 mt-1">
                <input
                  type="text"
                  value={tempName}
                  onChange={(e) => setTempName(e.target.value)}
                  maxLength={30}
                  autoFocus
                  className="px-3 py-1.5 rounded-xl bg-white text-slate-900 font-bold text-lg outline-none ring-2 ring-yellow-400 w-48 sm:w-64"
                />
                <button type="submit" className="p-2 bg-emerald-500 hover:bg-emerald-600 rounded-xl text-white">
                  <Check className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTempName(userName);
                    setEditingName(false);
                  }}
                  className="p-2 bg-white/10 hover:bg-white/20 rounded-xl text-white"
                >
                  <X className="w-5 h-5" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2.5">
                <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
                  Hallo, <span className="text-yellow-400">{userName}!</span>
                </h1>
                <button
                  onClick={() => {
                    setTempName(userName);
                    setEditingName(true);
                  }}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 hover:text-white transition-colors"
                  title="Ganti nama"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              </div>
            )}

            <p className="text-slate-300 text-sm sm:text-base mt-1.5 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-red-400 shrink-0" />
              <span>Pilih materi latihan atau survival game seru hari ini!</span>
            </p>
          </div>

          <div className="flex items-center gap-3 bg-white/10 backdrop-blur-md border border-white/15 px-4 py-3 rounded-2xl self-start sm:self-center">
            <GermanFlagBadge className="w-11 h-7" />
            <div>
              <p className="text-[10px] font-bold uppercase tracking-widest text-slate-300">Level Aktif</p>
              <p className="text-sm font-black text-white flex items-center gap-1.5">
                DEUTSCH A1
                <Cloud className="w-3.5 h-3.5 text-yellow-400" title="Cloud Sync Siap" />
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Menu Grid Sections */}
      <div className="w-full px-4 sm:px-6 flex flex-col items-center">
        <MenuSection
          title="Permainan Aksi (Arcade Survival)"
          subtitle="Belajar kosakata sekolah & materi A1 sambil bertahan hidup!"
          icon={<Gamepad2 className="w-5 h-5 text-emerald-600" />}
        >
          <MenuCard
            spanFull
            icon={<Swords className="w-6 h-6" />}
            accentClass="bg-gradient-to-br from-emerald-500 to-teal-600"
            title="Schulsachen Brawl – 2. Treffen: Die Schule"
            desc="Survival Game Chibi 3D • 3 Arena • Kuis Multi-Tema Bahasa Jerman A1"
            badge="ARCADE BARU"
            badgeStyle="bg-emerald-100 text-emerald-800"
            onClick={() => onSelectGame('brawl')}
          />
        </MenuSection>

        <MenuSection
          title="Tata Bahasa (Grammatik)"
          subtitle="Kuasai artikel, struktur kalimat, konjugasi, dan kata ganti"
          icon={<Layers className="w-5 h-5" />}
        >
          <MenuCard
            icon={<BookOpen className="w-6 h-6" />}
            accentClass="bg-amber-500"
            title="Der Die Das"
            desc="Tebak artikel 30 kata benda dasar"
            hasSaved={savedGameIds.includes('articles')}
            onClick={() => onSelectGame('articles')}
          />
          <MenuCard
            icon={<Move className="w-6 h-6" />}
            accentClass="bg-emerald-600"
            title="Satz-Baumeister"
            desc="Susun kata acak menjadi kalimat benar"
            hasSaved={savedGameIds.includes('sentences')}
            onClick={() => onSelectGame('sentences')}
          />
          <MenuCard
            icon={<PenTool className="w-6 h-6" />}
            accentClass="bg-pink-600"
            title="Konjugation-Training"
            desc="Sich vorstellen: latihan konjugasi kata kerja"
            hasSaved={savedGameIds.includes('konjugation')}
            onClick={() => onSelectGame('konjugation')}
          />
          <MenuCard
            icon={<UserCheck className="w-6 h-6" />}
            accentClass="bg-cyan-600"
            title="Pronomen-Mix"
            desc="Andere vorstellen: kata ganti & kepemilikan"
            hasSaved={savedGameIds.includes('pronomen')}
            onClick={() => onSelectGame('pronomen')}
          />
        </MenuSection>

        <MenuSection
          title="Kosakata (Wortschatz)"
          subtitle="Perkuat ingatan salam, perpisahan, dan angka 0–100"
          icon={<Brain className="w-5 h-5" />}
        >
          <MenuCard
            icon={<Grid className="w-6 h-6" />}
            accentClass="bg-purple-600"
            title="Memo-Match"
            desc="Cocokkan kartu Grüßen & Verabschieden"
            hasSaved={savedGameIds.includes('memory')}
            onClick={() => onSelectGame('memory')}
          />
          <MenuCard
            icon={<Hash className="w-6 h-6" />}
            accentClass="bg-red-600"
            title="Zahlen-Blitz"
            desc="Tantangan angka cepat 0–100 (5 detik/soal)"
            hasSaved={savedGameIds.includes('numbers')}
            onClick={() => onSelectGame('numbers')}
          />
        </MenuSection>

        <MenuSection
          title="Percakapan (Konversation)"
          subtitle="Latihan perkenalan dan obrolan interaktif bersama AI"
          icon={<MessageSquare className="w-5 h-5" />}
        >
          <MenuCard
            icon={<Users className="w-6 h-6" />}
            accentClass="bg-blue-600"
            title="Kennenlernen"
            desc="20 soal pilihan ganda & Benar/Salah"
            hasSaved={savedGameIds.includes('kennenlernen')}
            onClick={() => onSelectGame('kennenlernen')}
          />
          <MenuCard
            icon={<Sparkles className="w-6 h-6" />}
            accentClass="bg-gradient-to-br from-indigo-600 to-violet-600"
            title="KI-Tutor: Herr Humam"
            desc="Ngobrol bebas & koreksi grammar otomatis"
            badge="AI"
            onClick={() => onSelectGame('aichat')}
          />
        </MenuSection>
      </div>
    </div>
  );
};

// --- MAIN APP CONTROLLER ---
export default function App() {
  const [userName, setUserName] = useState('');
  const [view, setView] = useState('welcome');
  const [savedData, setSavedData] = useState(null);
  const [savedGameIds, setSavedGameIds] = useState([]);
  const [showResumeModal, setShowResumeModal] = useState(false);
  const [targetView, setTargetView] = useState('');
  const [gameContent, setGameContent] = useState(defaultContent);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [toast, setToast] = useState(null);

  const user = useAuth();
  const toastTimerRef = useRef(null);

  const showToast = (message, type = 'success') => {
    clearTimeout(toastTimerRef.current);
    setToast({ message, type });
    toastTimerRef.current = setTimeout(() => setToast(null), 3200);
  };

  const speak = (text) => {
    if (!soundEnabled || !text) return;
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const cleanText = text
        .replace(/\s*\(.*?\)\s*/g, '')
        .replace(/[\u{1F300}-\u{1FAFF}]/gu, '');
      const utterance = new SpeechSynthesisUtterance(cleanText);
      utterance.lang = 'de-DE';
      utterance.rate = 0.92;
      window.speechSynthesis.speak(utterance);
    }
  };

  const refreshSavedGames = async () => {
    const ids = await storageService.listSavedGameIds(user);
    setSavedGameIds(ids);
  };

  useEffect(() => {
    if (isPreviewEnv && !user) return;
    if (isPreviewEnv && user && db) {
      const fetchCustomContent = async () => {
        try {
          const docRef = doc(db, 'artifacts', appId, 'public', 'data', 'gameData', 'gameContent');
          const docSnap = await getDoc(docRef);
          if (docSnap.exists()) {
            setGameContent((prev) => ({ ...prev, ...docSnap.data() }));
          }
        } catch (e) {
          console.error('Using default content:', e);
        }
      };
      fetchCustomContent();
    }
    refreshSavedGames();
  }, [user]);

  const handleStart = (name) => {
    setUserName(name);
    setView('menu');
  };

  const handleUpdateName = async (newName) => {
    setUserName(newName);
    await storageService.saveProfile(user, newName);
    showToast(`Nama diperbarui menjadi ${newName}!`);
  };

  const handleSelectGame = async (gameId) => {
    if (gameId === 'aichat' || gameId === 'brawl') {
      setSavedData(null);
      setView(gameId);
      return;
    }

    const existing = await storageService.getGameProgress(user, gameId);
    if (existing) {
      setSavedData(existing);
      setTargetView(gameId);
      setShowResumeModal(true);
      return;
    }

    setSavedData(null);
    setView(gameId);
  };

  const handleResumeChoice = async (choice) => {
    setShowResumeModal(false);
    if (choice === 'resume') {
      setView(targetView);
    } else {
      setSavedData(null);
      await storageService.deleteGameProgress(user, targetView);
      refreshSavedGames();
      setView(targetView);
    }
  };

  const saveGameProgress = async (gameData) => {
    if (view === 'menu') return;
    try {
      const result = await storageService.saveGameProgress(user, view, gameData);
      await refreshSavedGames();
      const label =
        result.mode === 'cloudflare'
          ? 'Progres tersimpan di Cloudflare Cloud!'
          : result.mode === 'firebase'
          ? 'Progres tersimpan di Cloud!'
          : 'Progres tersimpan di perangkat ini!';
      showToast(label);
      setView('menu');
    } catch (e) {
      console.error('Error saving game:', e);
      showToast('Gagal menyimpan progres. Coba lagi.', 'error');
    }
  };

  const clearSavedProgressOnComplete = async (gameId) => {
    await storageService.deleteGameProgress(user, gameId);
    refreshSavedGames();
  };

  const commonProps = {
    onBack: () => setView('menu'),
    onSave: saveGameProgress,
    initialData: savedData,
    speak,
    soundEnabled,
    onToggleSound: () => setSoundEnabled((prev) => !prev)
  };

  return (
    <div className="font-sans text-slate-900 bg-slate-50 min-h-screen antialiased">
      <style>{`
        @keyframes dmShimmer {
          0% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        @keyframes dmFloat {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-4px); }
        }
        @keyframes dmFadeSlide {
          0% { opacity: 0; transform: translateY(8px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        .dm-title-gradient {
          background: linear-gradient(90deg, #facc15 0%, #ffffff 35%, #f87171 65%, #facc15 100%);
          background-size: 240% auto;
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
          animation: dmShimmer 4.5s ease-in-out infinite;
        }
        .dm-float {
          animation: dmFloat 3s ease-in-out infinite;
        }
        .dm-fade-slide {
          animation: dmFadeSlide 0.65s ease-out both;
        }
      `}</style>

      {showResumeModal && (
        <div className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl p-6 sm:p-7 max-w-sm w-full shadow-2xl border border-slate-100">
            <div className="text-center mb-6">
              <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-amber-100 flex items-center justify-center">
                <AlertTriangle className="w-7 h-7 text-amber-600" />
              </div>
              <h3 className="text-xl font-black text-slate-900">Lanjutkan Permainan?</h3>
              <p className="text-slate-500 text-sm mt-2 leading-relaxed">
                Kamu punya progres yang tersimpan di permainan ini. Mau melanjutkan dari posisi terakhir atau mulai baru?
              </p>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => handleResumeChoice('new')}
                className="py-3 px-4 border-2 border-slate-200 rounded-xl font-bold text-slate-600 hover:bg-slate-50 transition-colors"
              >
                Mulai Baru
              </button>
              <button
                onClick={() => handleResumeChoice('resume')}
                className="py-3 px-4 bg-slate-900 hover:bg-slate-800 text-white rounded-xl font-bold transition-colors shadow-lg"
              >
                Lanjutkan
              </button>
            </div>
          </div>
        </div>
      )}

      {view === 'welcome' && <WelcomeScreen onStart={handleStart} user={user} />}
      {view === 'menu' && (
        <MainMenu
          userName={userName}
          onSelectGame={handleSelectGame}
          savedGameIds={savedGameIds}
          onUpdateName={handleUpdateName}
        />
      )}

      {view === 'brawl' && (
        <SchulsachenBrawlGame
          onBack={() => setView('menu')}
          speak={speak}
          soundEnabled={soundEnabled}
          onToggleSound={() => setSoundEnabled((prev) => !prev)}
        />
      )}

      {view === 'articles' && (
        <ArticleGame
          {...commonProps}
          data={gameContent.articles}
          onComplete={() => clearSavedProgressOnComplete('articles')}
        />
      )}
      {view === 'sentences' && (
        <SentenceBuilderGame
          {...commonProps}
          data={gameContent.sentences}
          onComplete={() => clearSavedProgressOnComplete('sentences')}
        />
      )}
      {view === 'memory' && (
        <MemoryGame
          {...commonProps}
          data={gameContent.memory}
          onComplete={() => clearSavedProgressOnComplete('memory')}
        />
      )}
      {view === 'numbers' && (
        <NumberGame
          {...commonProps}
          data={gameContent.numbers}
          onComplete={() => clearSavedProgressOnComplete('numbers')}
        />
      )}
      {view === 'kennenlernen' && (
        <QuizGame
          {...commonProps}
          title="Kennenlernen"
          subtitle="Perkenalan diri & orang lain"
          data={gameContent.kennenlernen}
          onComplete={() => clearSavedProgressOnComplete('kennenlernen')}
        />
      )}
      {view === 'konjugation' && (
        <QuizGame
          {...commonProps}
          title="Konjugation-Training"
          subtitle="Sich vorstellen (Kata Kerja)"
          data={gameContent.konjugation}
          onComplete={() => clearSavedProgressOnComplete('konjugation')}
        />
      )}
      {view === 'pronomen' && (
        <QuizGame
          {...commonProps}
          title="Pronomen-Mix"
          subtitle="Andere vorstellen (Kata Ganti)"
          data={gameContent.pronomen}
          onComplete={() => clearSavedProgressOnComplete('pronomen')}
        />
      )}
      {view === 'aichat' && (
        <AIChatGame
          onBack={() => setView('menu')}
          userName={userName}
          speak={speak}
          soundEnabled={soundEnabled}
          onToggleSound={() => setSoundEnabled((prev) => !prev)}
        />
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}