import { useState } from 'react';

export async function api(path, method = 'GET', body) {
  const res = await fetch('/api' + path, {
    method,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${localStorage.token}` },
    body: body && JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Cannot reach the server');
  return data;
}

export function Button({ kind = '', onClick, children, confirm, ...rest }) {
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);
  async function click(e) {
    if (!onClick) return;
    if (confirm && !armed) return setArmed(true);
    setBusy(true);
    try { await onClick(e); } catch (err) { window.dispatchEvent(new CustomEvent('toast', { detail: err.message })); }
    setBusy(false); setArmed(false);
  }
  return <button className={`btn ${kind}`} disabled={busy} onClick={click} onBlur={() => setArmed(false)} {...rest}>
    {busy ? <span className="spin" aria-label="Working" /> : armed ? 'Tap to confirm' : children}
  </button>;
}

export const Modal = ({ title, close, children }) => (
  <div className="overlay" onClick={close}>
    <div className="modal" role="dialog" aria-label={title} onClick={(e) => e.stopPropagation()}>
      <header><h2>{title}</h2><button className="btn ghost" onClick={close}>Close</button></header>
      {children}
    </div>
  </div>
);

export function Form({ fields, label, submit }) {
  const [values, setValues] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function send(e) {
    e.preventDefault(); setBusy(true); setError('');
    try { await submit(values); } catch (err) { setError(err.message); }
    setBusy(false);
  }
  return <form onSubmit={send}>
    {fields.map(([key, name, type = 'text', options]) => {
      const props = { value: values[key] || '', required: key !== 'detail', onChange: (e) => setValues({ ...values, [key]: e.target.value }) };
      return <label key={key}>{name}
        {type === 'select' ? <select {...props}><option value="">Choose a member</option>{options.map((o) => <option key={o._id} value={o._id}>{o.name} ({o.email})</option>)}</select>
          : type === 'textarea' ? <textarea rows="4" {...props} /> : <input type={type} {...props} />}
      </label>;
    })}
    {error && <p className="error" role="alert">{error}</p>}
    <button className="btn" disabled={busy}>{busy ? <span className="spin" /> : label}</button>
  </form>;
}
