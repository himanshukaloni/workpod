import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api, Button, Modal, Form } from './ui.jsx';
import Board from './Board.jsx';
import './style.css';

function Auth({ done }) {
  const [join, setJoin] = useState(false);
  async function submit(v) {
    if (join && v.password !== v.confirm) throw new Error('Passwords do not match');
    const data = await api(join ? '/register' : '/login', 'POST', v);
    localStorage.token = data.token; done(data.user);
  }
  return <main className="auth">
    <h1>workpod</h1>
    <h2>{join ? 'Register' : 'Log in'}</h2>
    <Form key={String(join)} submit={submit} label={join ? 'Create account' : 'Log in'} fields={[
      ...(join ? [['name', 'Name']] : []), ['email', 'Email', 'email'], ['password', 'Password', 'password'],
      ...(join ? [['confirm', 'Confirm password', 'password']] : [])]} />
    <button className="btn ghost" onClick={() => setJoin(!join)}>{join ? 'Already have an account?' : 'No account yet?'}</button>
  </main>;
}

function Home({ me, open }) {
  const [list, setList] = useState(null);
  const [users, setUsers] = useState([]);
  const [creating, setCreating] = useState(false);
  const [query, setQuery] = useState('');
  const load = async () => {
    setList(await api('/communities'));
    if (me.isAdmin) setUsers(await api('/users'));
  };
  const act = async (...args) => { await api(...args); await load(); };
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, []);
  if (!list) return <p>Loading communities…</p>;
  return <>
    <div className="bar"><h1>Communities</h1>
      <input aria-label="Search communities" placeholder="Search" value={query} onChange={(e) => setQuery(e.target.value)} />
      <Button onClick={() => setCreating(true)}>Create community</Button>
    </div>
    {!list.length && <p className="empty">No communities yet. Create the first one.</p>}
    {list.filter((c) => c.name.toLowerCase().includes(query.toLowerCase())).map((c) => <section className="community" key={c._id}>
      <div className="row">
        <span><b>{c.name}</b><small>Led by {c.leader?.name}, {c.count} members</small></span>
        {c.status === 'pending' ? <>
          <em>Waiting for approval</em>
          {me.isAdmin && <Button onClick={() => act(`/communities/${c._id}`, 'PATCH', { approve: true })}>Approve</Button>}
        </> : c.member ? <Button onClick={() => open(c._id)}>Open board</Button>
          : c.asked ? <em>Request sent</em>
          : <Button onClick={() => act(`/communities/${c._id}/join`, 'POST')}>Join</Button>}
        {me.isAdmin && <Button kind="danger" confirm onClick={() => act(`/communities/${c._id}`, 'DELETE')}>{c.status === 'pending' ? 'Reject' : 'Delete'}</Button>}
      </div>
      {c.requests.map((u) => <div className="row request" key={u._id}>
        <span>{u.name}<small>{u.email} wants to join</small></span>
        <Button onClick={() => act(`/communities/${c._id}/requests/${u._id}`, 'POST', { accept: true })}>Accept</Button>
        <Button kind="ghost" onClick={() => act(`/communities/${c._id}/requests/${u._id}`, 'POST', { accept: false })}>Reject</Button>
      </div>)}
    </section>)}
    {me.isAdmin && <><h2>All users</h2>{users.map((u) => <div className="row community" key={u._id}>
      <span>{u.name}<small>{u.email}{u.isAdmin && ', super admin'}</small></span>
      {u._id !== me._id && <>
        <Button kind="ghost" confirm onClick={() => act(`/users/${u._id}`, 'PATCH', { isAdmin: !u.isAdmin })}>{u.isAdmin ? 'Remove admin' : 'Make admin'}</Button>
        <Button kind="danger" confirm onClick={() => act(`/users/${u._id}`, 'DELETE')}>Delete</Button>
      </>}
    </div>)}</>}
    {creating && <Modal title="Create community" close={() => setCreating(false)}>
      {!me.isAdmin && <p>A super admin approves it first. Then you become its leader.</p>}
      <Form label="Send request" fields={[['name', 'Community name']]} submit={async (v) => { await act('/communities', 'POST', v); setCreating(false); }} />
    </Modal>}
  </>;
}

function App() {
  const [me, setMe] = useState(null);
  const [ready, setReady] = useState(false);
  const [board, setBoard] = useState(null);
  const [toast, setToast] = useState('');
  useEffect(() => {
    api('/me').then(setMe).catch(() => {}).finally(() => setReady(true));
    const show = (e) => { setToast(e.detail); setTimeout(() => setToast(''), 4000); };
    window.addEventListener('toast', show);
    return () => window.removeEventListener('toast', show);
  }, []);
  if (!ready) return null;
  return <>
    {!me ? <Auth done={setMe} /> : <>
      <nav><b>workpod</b><span>{me.name}</span><Button kind="ghost" onClick={() => { localStorage.removeItem('token'); setMe(null); setBoard(null); }}>Log out</Button></nav>
      <main>{board ? <Board id={board} me={me} back={() => setBoard(null)} /> : <Home me={me} open={setBoard} />}</main>
    </>}
    {toast && <div className="toast" role="alert">{toast}</div>}
  </>;
}
createRoot(document.getElementById('root')).render(<App />);
