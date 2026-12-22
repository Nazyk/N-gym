import * as json from './data-json.js';
import * as supa from './data-supabase.js';
import { SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY } from '../config.js';

// Єдине місце, звідки сторінка бере дані.
// Якщо в config.js заповнено Supabase, працюємо з базою (потрібен вхід).
// Інакше це демо на JSON-файлах: лише читання, зміни живуть у пам'яті сторінки.

export const USE_SUPABASE = !!(SUPABASE_URL && SUPABASE_PUBLISHABLE_KEY);
const src = USE_SUPABASE ? supa : json;

export const getCatalog = (...a) => src.getCatalog(...a);
export const getProfile = (...a) => src.getProfile(...a);
export const getActivities = (...a) => src.getActivities(...a);

export const getSession = () => (USE_SUPABASE ? supa.getSession() : Promise.resolve({ demo: true }));
export const signIn = (email, password) => supa.signIn(email, password);
export const signInWithGoogle = () => supa.signInWithGoogle();
export const signOut = () => (USE_SUPABASE ? supa.signOut() : Promise.resolve());
export const saveActivity = (w) => (USE_SUPABASE ? supa.saveActivity(w) : Promise.resolve());
export const deleteActivity = (id) => (USE_SUPABASE ? supa.deleteActivity(id) : Promise.resolve());

// Оплати працюють лише з базою; у демо їх немає.
export const getPayments = () => (USE_SUPABASE ? supa.getPayments() : Promise.resolve([]));
export const savePayment = (p) => (USE_SUPABASE ? supa.savePayment(p) : Promise.resolve());
export const activatePayment = (id, date) => (USE_SUPABASE ? supa.activatePayment(id, date) : Promise.resolve());
export const deletePayment = (id) => (USE_SUPABASE ? supa.deletePayment(id) : Promise.resolve());
