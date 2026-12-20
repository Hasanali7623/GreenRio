import React, { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Eye, EyeOff, LockKeyhole, UserRound, ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.jsx';
import { Brand, BrandFooter } from '../../components/layout/Brand.jsx';
import { Button, ErrorMessage, Field } from '../../components/common/UI.jsx';
import ThemeToggle from '../../components/common/ThemeToggle.jsx';
import admins from '../../data/admins.json';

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
      <img className="login-hotel-photo" src="/image/Pasted%20image.png" alt="Green Rio hotel exterior"/>
      <div className="login-story-overlay" aria-hidden="true"/>
      <div className="login-brand"><Brand onDark/></div>
      <div className="login-story-content">
        <span className="login-story-rule" aria-hidden="true"/>
        <h1>Banquet &amp; Kitchen<br/> Stock Management</h1>
      </div>
    </section>
    <section className="login-form-side">
      <div className="login-form-wrap">
        <div className="login-form-top">
          <div className="login-lock"><LockKeyhole size={23}/></div>
          <ThemeToggle/>
        </div>
        <h2>Admin sign in</h2><p className="login-subtitle">Sign in to the Green Rio stock workspace.</p>
        <form onSubmit={submit} className="login-form">
          <Field label="Username" required><div className="input-with-icon"><UserRound size={18}/><input className="control" autoComplete="username" required
            value={username} onChange={e => setUsername(e.target.value)} placeholder="Enter your username"/></div></Field>
          <Field label="Password" required><div className="input-with-icon"><LockKeyhole size={18}/><input className="control" type={visible ? 'text' : 'password'}
            autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} placeholder="Enter your password"/>
            <button type="button" aria-label={visible ? 'Hide password' : 'Show password'} onClick={() => setVisible(v => !v)}>{visible ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div></Field>
          <label className="check-label"><input type="checkbox" checked={remember} onChange={e => setRemember(e.target.checked)}/> Remember me</label>
          <ErrorMessage>{error}</ErrorMessage>{notice && <p className="field-hint">{notice}</p>}
          <Button type="submit" disabled={busy} className="login-submit">{busy ? 'Signing in...' : 'Sign in'} <ArrowRight size={18}/></Button>
        </form>
        <div className="demo-accounts"><strong>Demo accounts</strong><p>Select an account to fill its demo credentials.</p>
          <div>{admins.map(a => <button key={a.id} type="button" onClick={() => { setUsername(a.username); setPassword(passwordChanged(a.id) ? '' : a.password); setError('');
            setNotice(passwordChanged(a.id) ? 'Enter the updated demo password for this account.' : ''); }}>
            <UserRound size={15}/> {a.name}</button>)}</div></div>
      </div>
      <div className="login-footer"><BrandFooter/></div>
    </section>
  </div>;
}
