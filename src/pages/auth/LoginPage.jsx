import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LockKeyhole, UserRound, ArrowRight, LogIn, ConciergeBell, UsersRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { Brand, BrandFooter } from '../../components/layout/Brand.jsx';
import { Button, ErrorMessage, Field } from '../../components/common/UI.jsx';
import ThemeToggle from '../../components/common/ThemeToggle.jsx';
import admins from '../../data/admins.json';
import './login.css';

export default function LoginPage() {
  const { admin, login, passwordChanged } = useAuth();
  const [username,setUsername] = useState('');
  const [password,setPassword] = useState('');
  const [remember,setRemember] = useState(false);
  const [visible,setVisible] = useState(false);
  const [error,setError] = useState('');
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const navigate = useNavigate();
  const location = useLocation();
  if (admin && !busy) return <Navigate to="/dashboard" replace/>;
  async function submit(e) {
    e.preventDefault(); setError(''); setNotice(''); setBusy(true);
    try {
      await login(username,password,remember);
      const destination = location.state?.from;
      navigate(typeof destination === 'string' && destination.startsWith('/') && !destination.startsWith('//') && destination !== '/login' ? destination : '/dashboard', { replace: true });
    } catch (err) { setError(err.message); setBusy(false); }
  }
  return <div className="login-page">
    <section className="login-story">
      <div className="login-story-overlay" aria-hidden="true"/>
      <div className="login-brand"><Brand onDark/></div>
      <div className="login-story-content">
        <span className="login-story-rule" aria-hidden="true"/>
        <h1>Banquet &amp; Kitchen<br/> <span>Stock Management</span></h1>
        <span className="login-story-flourish" aria-hidden="true"/>
      </div>
    </section>
    <section className="login-form-side">
      <div className="login-form-wrap">
        <div className="login-form-top">
          <Brand/>
          <ThemeToggle/>
        </div>
        <div className="login-welcome">
          <h2>Welcome Back</h2>
          <div className="login-divider" aria-hidden="true"><span/><ConciergeBell size={22}/><span/></div>
          <p className="login-subtitle">Sign in to the Green Rio stock workspace.</p>
        </div>
        <form onSubmit={submit} className="login-form">
          <Field label="Username" required><div className="input-with-icon"><UserRound size={18}/><input className="control" autoComplete="username" required
            value={username} onChange={e => setUsername(e.target.value)} placeholder="Enter your username"/></div></Field>
          <Field label="Password" required><div className="input-with-icon"><LockKeyhole size={18}/><input className="control" type={visible ? 'text' : 'password'}
            autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password"/>
            <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(v => !v)}>{visible ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div></Field>
          <label className="check-label"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)}/> Remember me</label>
          <ErrorMessage>{error}</ErrorMessage>{notice && <p className="field-hint">{notice}</p>}
          <Button type="submit" disabled={busy} className="login-submit"><LogIn size={20}/> {busy ? 'Signing in...' : 'Sign In'} <ArrowRight size={20}/></Button>
        </form>
        <div className="demo-accounts"><strong><UsersRound size={19} aria-hidden="true"/> Demo accounts</strong><p>Select an account to fill its demo credentials.</p>
          <div>{admins.map(a => <button key={a.id} type="button" onClick={() => { setUsername(a.username); setPassword(passwordChanged(a.id) ? '' : a.password); setError('');
            setNotice(passwordChanged(a.id) ? 'Enter the updated demo password for this account.' : ''); }}>
            <UserRound size={15}/> {a.name}</button>)}</div></div>
        <div className="login-footer"><BrandFooter/></div>
      </div>
    </section>
  </div>;
}
