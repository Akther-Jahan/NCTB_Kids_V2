import React, { useEffect, useState } from 'react';
import Dashboard from './Dashboard.jsx';
import AdminRevisionReview from './AdminRevisionReview.jsx';
import RevisionEditor from './RevisionEditor.jsx';
import { adminService } from '../services/adminService.js';
import { supabase } from '../lib/supabase.js';
import './CmsWorkspace.css';
import ManagerChapterModal from './ManagerChapterModal.jsx';
import { ManagerCreation, ManagerPasswordGate } from './ManagerAccounts.jsx';

const subjectName = id => ({bangla:'বাংলা',english:'English',math:'গণিত'})[id] || id;
const title = c => `Class ${c.class_level} · ${subjectName(c.subject_id)} · ${c.title_bn}`;
function unwrap(result) { if(result.error) throw new Error(result.error.message); return result.data || []; }
export default function CmsWorkspace({admin,onLogout}) {
  const isAdmin = admin.role === 'admin';
  const [editingChapter,setEditingChapter] = useState(null);
  const [showChapterModal,setShowChapterModal] = useState(false);
  const [search,setSearch] = useState('');
  const [assignmentSearch,setAssignmentSearch] = useState('');
  const [filterManager,setFilterManager] = useState('');
  const [filterClass,setFilterClass] = useState('');
  const [filterSubject,setFilterSubject] = useState('');
  const [page,setPage] = useState(isAdmin?'overview':'workspace');
  const [chapters,setChapters] = useState([]), [managers,setManagers] = useState([]), [assignments,setAssignments] = useState([]);
  const [loading,setLoading] = useState(true), [busy,setBusy] = useState(false), [error,setError] = useState(''), [notice,setNotice] = useState('');
  const [manager,setManager] = useState(''), [level,setLevel] = useState('1'), [scope,setScope] = useState('chapter'), [subject,setSubject] = useState(''), [chapter,setChapter] = useState('');
  async function load() {
    setLoading(true); setError('');
    try {
      const [all, rows, staff] = await Promise.all([
        adminService.listChapters(),
        supabase.from('staff_chapter_assignments').select('user_id,chapter_id,created_at').order('created_at',{ascending:false}).range(0,999),
        isAdmin ? supabase.from('profiles').select('id,display_name').eq('role','content_creator').order('display_name') : Promise.resolve({data:[]})
      ]);
      const a=unwrap(rows), m=unwrap(staff);
      setAssignments(a); setManagers(m); setChapters(isAdmin?all:all.filter(c=>a.some(x=>x.user_id===admin.id&&x.chapter_id===c.id)));
    } catch(e) { setError(e.message); setChapters([]); setAssignments([]); setManagers([]); }
    finally {setLoading(false);}
  }
  useEffect(()=>{load();},[admin.id]);
  const available = chapters.filter(c=>String(c.class_level)===level && c.status!=='archived');
  const subjects = [...new Set(available.map(c=>c.subject_id))];
  const candidates = available.filter(c=>scope==='class'||(c.subject_id===subject&&(scope==='subject'||c.id===chapter)));
  const selected = candidates.filter(c=>!assignments.some(a=>a.user_id===manager&&a.chapter_id===c.id));
  const assignmentRows = assignments.map(a => ({...a,
    managerName: managers.find(m => m.id === a.user_id)?.display_name || a.user_id,
    chapterInfo: chapters.find(c => c.id === a.chapter_id)
  }));
  const filterSubjects = [...new Set(assignmentRows.filter(a => !filterClass || String(a.chapterInfo?.class_level) === filterClass).map(a => a.chapterInfo?.subject_id).filter(Boolean))].sort();
  const query = assignmentSearch.trim().toLowerCase();
  const visibleAssignments = assignmentRows.filter(a => {
    const c = a.chapterInfo;
    const searchable = [a.managerName, c?.title_bn, c?.title_en, c ? subjectName(c.subject_id) : '', c?.subject_id, c ? `Class ${c.class_level}` : ''].filter(Boolean).join(' ').toLowerCase();
    return (!filterManager || a.user_id === filterManager) &&
      (!filterClass || String(c?.class_level) === filterClass) &&
      (!filterSubject || c?.subject_id === filterSubject) &&
      (!query || searchable.includes(query));
  });
  function clearAssignmentFilters() { setAssignmentSearch(''); setFilterManager(''); setFilterClass(''); setFilterSubject(''); }
  async function assign(e) {
    e.preventDefault(); if(!isAdmin||busy||loading||error||!managers.some(m=>m.id===manager)||!selected.length)return;
    if(!window.confirm(`Assign ${selected.length} chapters to this manager?`))return;
    setBusy(true);setError('');setNotice('');
    try {unwrap(await supabase.from('staff_chapter_assignments').insert(selected.map(c=>({user_id:manager,chapter_id:c.id,assigned_by:admin.id})))); setNotice('Assignments saved.');await load();} catch(e){setError(e.message);}finally{setBusy(false);}
  }
  async function remove(a) {
    if(!isAdmin||busy||!window.confirm('Remove this assignment? Live content will not change.'))return;
    setBusy(true);setError('');setNotice('');try{const rows=unwrap(await supabase.from('staff_chapter_assignments').delete().eq('user_id',a.user_id).eq('chapter_id',a.chapter_id).select('chapter_id'));if(!rows.length)throw new Error('No assignment removed. Refresh and check permissions.');setNotice('Assignment removed.');await load();}catch(e){setError(e.message);}finally{setBusy(false);}
  }
  async function logout(){try{await adminService.logout();onLogout();}catch(e){setError(e.message);}}
  const nav=isAdmin?[['overview','Overview'],['curriculum','Curriculum'],['managers','Content Managers'],['assignments','Assignments'],['reviews','Content Review']]:[['workspace','My Workspace']];
  const published=chapters.filter(c=>c.status==='published').length;
  return <ManagerPasswordGate admin={admin} onLogout={onLogout}><div className="cms-shell"><aside className="cms-sidebar"><div className="cms-brand"><span>NK</span><div>NCTB Kids<small>Curriculum CMS</small></div></div><p className="cms-nav-label">WORKSPACE</p><nav>{nav.map(([id,label])=><button key={id} aria-current={page===id?'page':undefined} className={page===id?'selected':''} onClick={()=>{setPage(id);if(page==='curriculum')load();}}>{label}</button>)}</nav><div className="cms-account"><strong>{admin.name}</strong><small>{isAdmin?'Administrator':'Content Manager'}</small><button onClick={logout}>Sign out</button></div></aside><div className="cms-main">
  {page==='curriculum'&&isAdmin?<Dashboard admin={admin} onLogout={onLogout}/>:<main className="cms-content"><header className="cms-header"><div><p className="eyebrow">NCTB KIDS / {isAdmin?'ADMIN':'STAFF'}</p><h1>{nav.find(n=>n[0]===page)?.[1]}</h1><p className="muted">Welcome, {admin.name}</p></div><button className="ghost-btn" disabled={loading||busy||!!editingChapter} onClick={load}>Refresh</button></header>
  {error&&<div role="alert" className="error-box">{error}</div>}{notice&&<p role="status" className="cms-notice">{notice}</p>}{loading?<div className="loading-card">Loading workspace…</div>:<>
  {page==='overview'&&<><div className="cms-metrics">{[[chapters.length,'Chapters'],[published,'Published'],[chapters.filter(c=>c.status==='draft').length,'Drafts'],[chapters.reduce((s,c)=>s+c.activity_count,0),'Activities'],[managers.length,'Content Managers'],[assignments.length,'Assignments']].map(([v,l])=><div className="metric-card" key={l}><strong>{error?'—':v}</strong><span>{l}</span></div>)}</div><section className="cms-panel"><h2>Curriculum status</h2><p>{published} of {chapters.length} chapters published</p><progress value={published} max={chapters.length||1}/></section><section className="cms-panel"><h2>Quick actions</h2><div className="row-actions"><button className="primary-btn" onClick={()=>setPage('curriculum')}>Manage curriculum</button><button className="ghost-btn" onClick={()=>setPage('managers')}>Content Managers</button><button className="ghost-btn" onClick={()=>setPage('assignments')}>Assign chapters</button></div></section></>}
  {page==='managers'&&isAdmin&&<><ManagerCreation onCreated={load}/><section className="cms-panel"><h2>Content Managers ({managers.length})</h2><label className="cms-search">Search managers<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search by name"/></label>{!managers.length?<p>No content managers yet.</p>:managers.filter(m=>(m.display_name||'').toLowerCase().includes(search.toLowerCase())).map(m=><div className="cms-line" key={m.id}><div><strong>{m.display_name||'Unnamed manager'}</strong><small>{assignments.filter(a=>a.user_id===m.id).length} assigned chapters</small></div><button className="ghost-btn" onClick={()=>{setManager(m.id);setPage('assignments');}}>Assign content</button></div>)}</section></>}
  {page==='assignments'&&isAdmin&&<><form className="cms-panel cms-form" onSubmit={assign}><h2>Assign curriculum</h2><label>Content Manager<select required value={manager} onChange={e=>setManager(e.target.value)}><option value="">Select manager</option>{managers.map(m=><option key={m.id} value={m.id}>{m.display_name||m.id}</option>)}</select></label><div className="cms-fields"><label>Class<select value={level} onChange={e=>{setLevel(e.target.value);setSubject('');setChapter('');}}>{[1,2,3].map(n=><option key={n}>{n}</option>)}</select></label><label>Scope<select value={scope} onChange={e=>{setScope(e.target.value);setChapter('');}}><option value="class">Full class</option><option value="subject">Subject</option><option value="chapter">Chapter</option></select></label></div>{scope!=='class'&&<label>Subject<select required value={subject} onChange={e=>{setSubject(e.target.value);setChapter('');}}><option value="">Select subject</option>{subjects.map(s=><option key={s} value={s}>{subjectName(s)}</option>)}</select></label>}{scope==='chapter'&&<label>Chapter<select required value={chapter} onChange={e=>setChapter(e.target.value)}><option value="">Select chapter</option>{available.filter(c=>c.subject_id===subject).map(c=><option key={c.id} value={c.id}>{c.title_bn}</option>)}</select></label>}<p className="muted">{selected.length} new assignments. Class and subject scopes include current non-archived chapters only.</p><button className="primary-btn" disabled={!manager||!selected.length||busy||!!error}>Assign chapters</button></form><section className="cms-panel"><h2>Existing assignments ({assignments.length})</h2>
  <div className="cms-assignment-filters">
    <label>Search<input value={assignmentSearch} onChange={e=>setAssignmentSearch(e.target.value)} placeholder="Manager or chapter name" /></label>
    <label>Content Manager<select value={filterManager} onChange={e=>setFilterManager(e.target.value)}><option value="">All managers</option>{[...new Map(assignmentRows.map(a=>[a.user_id,a.managerName])).entries()].sort((a,b)=>a[1].localeCompare(b[1])).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
    <label>Class<select value={filterClass} onChange={e=>{setFilterClass(e.target.value);setFilterSubject('');}}><option value="">All classes</option>{[1,2,3].map(n=><option key={n} value={String(n)}>Class {n}</option>)}</select></label>
    <label>Subject<select value={filterSubject} onChange={e=>setFilterSubject(e.target.value)}><option value="">All subjects</option>{filterSubjects.map(id=><option key={id} value={id}>{subjectName(id)}</option>)}</select></label>
  </div>
  <div className="cms-filter-summary"><p className="muted" role="status">Showing {visibleAssignments.length} of {assignments.length} loaded assignments</p><button type="button" className="ghost-btn" onClick={clearAssignmentFilters}>Clear filters</button></div>
  {assignments.length>=1000&&<p className="muted">List limited to the first 1,000 assignments. Filters apply to loaded records only.</p>}
  {assignments.length===0?<p>No assignments yet.</p>:visibleAssignments.length===0?<p>No assignments match your filters.</p>:visibleAssignments.map(a=><div className="cms-line" key={`${a.user_id}/${a.chapter_id}`}><div><strong>{a.managerName}</strong><small>{a.chapterInfo?title(a.chapterInfo):a.chapter_id}</small></div><button className="ghost-btn danger-outline" disabled={busy} onClick={()=>remove(a)}>Remove</button></div>)}
  </section></>}
  {page==='reviews'&&isAdmin&&<AdminRevisionReview/>}
{!isAdmin && page === 'workspace' && showChapterModal && (
  <ManagerChapterModal
    chapters={chapters}
    onClose={() => setShowChapterModal(false)}
    onCreated={newChapter => {
      setShowChapterModal(false);
      setChapters(current => [
        ...current.filter(c => c.id !== newChapter.id),
        newChapter
      ]);
      setNotice('Chapter created successfully.');
      setEditingChapter(newChapter);
    }}
  />
)}
  {page==='workspace'&&!isAdmin&&(editingChapter?<RevisionEditor key={editingChapter.id} chapter={editingChapter} onClose={()=>{setEditingChapter(null);load();}}/>:<section className="cms-panel"><div className="manager-workspace-heading">
  <h2>My assigned chapters</h2>
  <button
    type="button"
    className="primary-btn"
    disabled={loading || busy || !!error || !chapters.some(c => c.status !== 'archived')}
    onClick={() => setShowChapterModal(true)}
  >
    + Add Chapter
  </button>
</div><p className="muted">Edit a separate draft. Published content stays unchanged.</p>{!chapters.length?<p>No chapters assigned.</p>:chapters.map(c=><div className="cms-line" key={c.id}><div><strong>{c.title_bn}</strong><small>Class {c.class_level} · {subjectName(c.subject_id)} · {c.activity_count} activities</small></div><div className="row-actions"><span className={`status ${c.status}`}>{c.status}</span><button className="ghost-btn" disabled={c.status==='archived'} onClick={()=>setEditingChapter(c)}>Open / Create draft</button></div></div>)}</section>)}
  </>}</main>}</div></div></ManagerPasswordGate>;
}
