import { useEffect, useState } from 'react';
import { DndContext, useDraggable, useDroppable, useSensor, useSensors, MouseSensor, TouchSensor } from '@dnd-kit/core';
import { api, Button, Modal, Form } from './ui.jsx';

const columns = { assigned: 'Assigned work', working: 'Working', done: 'Done' };

function Card({ task, can, open }) {
  const { setNodeRef, listeners, attributes, transform, isDragging } = useDraggable({ id: task._id, disabled: !can });
  const style = transform ? { transform: `translate(${transform.x}px,${transform.y}px)` } : undefined;
  return <article ref={setNodeRef} style={style} {...listeners} {...attributes} className={`card ${can ? 'movable' : ''} ${isDragging ? 'dragging' : ''}`}>
    <small>{task.assignee?.email}</small>
    <h4>{task.title}</h4>
    <button className="btn ghost" onClick={open}>Details</button>
  </article>;
}

function Column({ id, children, count }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  return <section ref={setNodeRef} className={`column ${id} ${isOver ? 'over' : ''}`}><h3>{columns[id]} <span>{count}</span></h3>{children}</section>;
}

export default function Board({ id, me, back }) {
  const [board, setBoard] = useState(null);
  const [modal, setModal] = useState(null);
  const [error, setError] = useState('');
  const load = () => api(`/communities/${id}/board`).then(setBoard).catch((e) => setError(e.message));
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, [id]);
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 300, tolerance: 8 } }),
  );
  const act = async (path, method, body) => { await api(path, method, body); setModal(null); await load(); };
  const can = (t) => board.lead || t.assignee?._id === me._id;
  async function drop({ active, over }) {
    const task = board.tasks.find((t) => t._id === active.id);
    if (!over || task.status === over.id) return;
    setBoard({ ...board, tasks: board.tasks.map((t) => (t === task ? { ...t, status: over.id } : t)) });
    try { await act(`/tasks/${task._id}`, 'PATCH', { status: over.id }); } catch (e) { setError(e.message); load(); }
  }
  if (!board) return <p>{error || 'Loading board…'}</p>;
  const open = board.tasks.find((t) => t._id === modal);

  return <>
    <div className="bar">
      <Button kind="ghost" onClick={back}>Back</Button>
      <h1>{board.name}</h1>
      <Button kind="ghost" onClick={() => setModal('team')}>Team ({board.members.length})</Button>
      {board.lead && <Button onClick={() => setModal('new')}>Assign work</Button>}
    </div>
    {error && <p className="error">{error}</p>}
    <DndContext sensors={sensors} onDragEnd={drop}>
      <div className="board">{Object.keys(columns).map((key) => {
        const list = board.tasks.filter((t) => t.status === key);
        return <Column key={key} id={key} count={list.length}>
          {list.map((t) => <Card key={t._id} task={t} can={can(t)} open={() => setModal(t._id)} />)}
          {!list.length && <p className="empty">No tasks here</p>}
        </Column>;
      })}</div>
    </DndContext>
    {modal === 'new' && <Modal title="Assign work" close={() => setModal(null)}>
      <Form label="Assign work" submit={(v) => act(`/communities/${id}/tasks`, 'POST', v)}
        fields={[['assignee', 'Member', 'select', board.members], ['title', 'Task brief'], ['detail', 'Full task', 'textarea']]} />
    </Modal>}
    {modal === 'team' && <Modal title="Team" close={() => setModal(null)}>
      {board.members.map((m) => <div className="row" key={m._id}>
        <span>{m.name}{m._id === board.leader && ' (leader)'}<small>{m.email}</small></span>
        {board.lead && m._id !== board.leader && <Button kind="danger" confirm onClick={() => act(`/communities/${id}/members/${m._id}`, 'DELETE')}>Remove</Button>}
        {me.isAdmin && m._id !== board.leader && <Button kind="ghost" onClick={() => act(`/communities/${id}`, 'PATCH', { leader: m._id })}>Make leader</Button>}
      </div>)}
    </Modal>}
    {open && <Modal title={open.title} close={() => setModal(null)}>
      <p className="detail">{open.detail || 'No further detail.'}</p>
      <p><small>Assigned to {open.assignee?.name}</small></p>
      <div className="actions">
        {can(open) && Object.keys(columns).filter((s) => s !== open.status).map((s) =>
          <Button key={s} kind="ghost" onClick={() => act(`/tasks/${open._id}`, 'PATCH', { status: s })}>Move to {columns[s]}</Button>)}
        {board.lead && <Button kind="danger" confirm onClick={() => act(`/tasks/${open._id}`, 'DELETE')}>Delete task</Button>}
      </div>
    </Modal>}
  </>;
}
