import React, { createContext, useContext, useState } from 'react';
import admins from '../data/admins.json';

const AuthContext = createContext(null);
const SESSION = 'halitech.demo.session';
const PASSWORDS = 'halitech.demo.passwords';

function readJson(storage, key, fallback) {
  try { return JSON.parse(storage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function initialSession() {
  const saved = sessionStorage.getItem(SESSION) || localStorage.getItem(SESSION);
  return saved ? admins.find(a => a.id === saved) || null : null;
}
async function digest(password, salt) {
  if (!crypto.subtle) throw new Error('Demo password changes require HTTPS or localhost.');
  const bytes = new TextEncoder().encode(salt + ':' + password);
  const hash = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, '0')).join('');
}
async function verify(admin, password) {
  const entry = readJson(localStorage, PASSWORDS, {})[admin.id];
  return entry ? await digest(password, entry.salt) === entry.hash : admin.password === password;
}
export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(initialSession);
  const [loggedOut, setLoggedOut] = useState(false);
  async function login(username, password, remember) {
    const found = admins.find(a => a.username.toLowerCase() === username.trim().toLowerCase());
    if (!found || !(await verify(found, password))) throw new Error('Incorrect username or password.');
    localStorage.removeItem(SESSION); sessionStorage.removeItem(SESSION);
    (remember ? localStorage : sessionStorage).setItem(SESSION, found.id);
    setLoggedOut(false);
    setAdmin(found);
    return found;
  }
  function logout() {
    localStorage.removeItem(SESSION); sessionStorage.removeItem(SESSION);
    setLoggedOut(true);
    setAdmin(null);
  }
  function passwordChanged(id) { return Boolean(readJson(localStorage, PASSWORDS, {})[id]); }
  const profile = admin ? { id: admin.id, name: admin.name, username: admin.username } : null;
  return <AuthContext.Provider value={{ admin: profile, login, logout, passwordChanged, loggedOut }}>{children}</AuthContext.Provider>;
}
export function useAuth() { return useContext(AuthContext); }
