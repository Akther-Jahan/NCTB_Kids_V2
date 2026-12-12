import React, { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase.js';
async function call(body) {
  const { data, error } = await supabase.functions.invoke('create-content-manager', { body });
  if (error) {
    let message = 'Request failed. Check the function deployment and account list before retrying.';
    try { const detail = await error.context?.json(); if (detail?.error) message = detail.error; } catch { /* generic message */ }
    throw new Error(message);
  }
  if (!data?.success) throw new Error(data?.error || 'Unexpected response');
  return data;
}
const passwordHint = '12+ characters, uppercase, lowercase, number and symbol.';
export function ManagerCreation({ onCreated }) {
  const [open,setOpen]=useState(false), [name,setName]=useState(''), [email,setEmail]=useState(''), [password,setPassword]=useState(''), [verified,setVerified]=useState(false), [busy,setBusy]=useState(false), [message,setMessage]=useState(''), [error,setError]=useState('');
  async function submit(e) {
    e.preventDefault(); if(busy||!verified)return;
    setBusy(true);setError('');setMessage('');
    try { await call({action:'create',name,email,password,emailVerified:verified}); setName('');setEmail('');setPassword('');setVerified(false);setOpen(false);setMessage('Manager created. Share the temporary password privately; no email was sent.'); await onCreated(); }
    catch(e){setError(e.message);}finally{setPassword('');setBusy(false);}
  }
  return <section className="cms-panel"><div className="cms-line"><div><h2>Manager accounts</h2><p className="muted">Create accounts for verified team members.</p></div><button className="primary-btn" disabled={busy} onClick={()=>{setOpen(!open);setPassword('');setVerified(false);setError('');}}> {open?'Cancel':'+ Add Content Manager'}</button></div>{message&&<p role="status" className="cms-notice">{message}</p>}{open&&<form className="cms-form" onSubmit={submit}><label>Full name<input required maxLength={100} value={name} onChange={e=>setName(e.target.value)} autoComplete="off"/></label><label>Email<input required type="email" maxLength={254} value={email} onChange={e=>setEmail(e.target.value)} autoComplete="off"/></label><label>Temporary password<input required type="password" minLength={12} value={password} onChange={e=>setPassword(e.target.value)} autoComplete="new-password"/></label><small>{passwordHint} Use a unique password.</small><label className="cms-confirm"><input type="checkbox" required checked={verified} onChange={e=>setVerified(e.target.checked)}/> I verified that this email belongs to the intended team member.</label>{error&&<p role="alert" className="error-box">{error}</p>}<button className="primary-btn" disabled={busy||!verified}>{busy?'Creating…':'Create account'}</button></form>}</section>;
}
export function ManagerPasswordGate({admin,onLogout,children}) {
  const [state,setState]=useState(admin.role==='content_creator'?'loading':'ready'), [current,setCurrent]=useState(''), [password,setPassword]=useState(''), [confirm,setConfirm]=useState(''), [busy,setBusy]=useState(false), [error,setError]=useState('');
  useEffect(()=>{let live=true;if(admin.role==='content_creator')supabase.auth.getUser().then(({data,error})=>{if(live)setState(error||data.user?.id!==admin.id?'failed':data.user.app_metadata?.must_change_manager_password===true?'change':'ready');}).catch(()=>{if(live)setState('failed');});return()=>{live=false;};},[admin.id,admin.role]);
  async function logout(){await supabase.auth.signOut({scope:'local'});onLogout();}
  async function submit(e){e.preventDefault();if(busy)return;setError('');if(password!==confirm){setError('Passwords do not match.');return;}setBusy(true);try{await call({action:'change-password',currentPassword:current,password});setState('changed');}catch(e){setError(e.message);}finally{setCurrent('');setPassword('');setConfirm('');setBusy(false);}}
  if(state==='ready')return children;
  return <main className="cms-content"><section className="cms-panel cms-form"><h2>{state==='changed'?'Password changed':state==='change'?'Set your own password':'Checking account'}</h2>{state==='loading'?<p>Checking session…</p>:state==='failed'?<p>Could not verify account. Sign in again.</p>:state==='changed'?<p>Sign in again with your new password.</p>:<form className="cms-form" onSubmit={submit}><p>Change the temporary password before opening your CMS workspace.</p><label>Temporary password<input required type="password" autoComplete="current-password" value={current} onChange={e=>setCurrent(e.target.value)}/></label><label>New password<input required type="password" autoComplete="new-password" minLength={12} value={password} onChange={e=>setPassword(e.target.value)}/></label><label>Confirm new password<input required type="password" autoComplete="new-password" value={confirm} onChange={e=>setConfirm(e.target.value)}/></label><small>{passwordHint}</small>{error&&<p role="alert" className="error-box">{error}</p>}<button className="primary-btn" disabled={busy}>{busy?'Saving…':'Change password'}</button></form>}<button className="ghost-btn" disabled={busy} onClick={logout}>Sign out</button></section></main>;
}
