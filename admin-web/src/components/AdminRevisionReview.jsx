import React, {useEffect,useState,useRef} from 'react';
import {supabase} from '../lib/supabase.js';
import { activityIssues } from '../services/contentValidation.js';
import ActivityPreview from './ActivityPreview.jsx';

export default function AdminRevisionReview(){
 const [rows,setRows]=useState([]),[total,setTotal]=useState(0),[offset,setOffset]=useState(0),[search,setSearch]=useState(''),[detail,setDetail]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const request=useRef(0), actionLock=useRef(false);
 const [feedback,setFeedback]=useState('');
 const [liveCover,setLiveCover]=useState(null);
 const [liveMetadata,setLiveMetadata]=useState(null);
 const [liveCoverError,setLiveCoverError]=useState('');
 async function transition(action){
   if(busy||actionLock.current||!detail)return;
   if(action==='request_changes'&&!feedback.trim()){setError('Enter feedback first.');return;}
   if(!window.confirm(action==='approve'?'Approve this revision? Live content will not change.':'Return revision to manager?'))return;
   actionLock.current=true;setBusy(true);setError('');
   try{const {error}=await supabase.rpc('transition_chapter_revision',{p_revision_id:detail.revision.id,p_expected_version:detail.revision.version,p_action:action,p_feedback:feedback.trim()||null});if(error)throw error;setFeedback('');await open(detail.revision.id);}catch(e){setError(e.message||'Review failed');}finally{actionLock.current=false;setBusy(false);}
 }

 async function publish(){
   if(busy||actionLock.current||!detail||detail.revision.status!=='approved')return;
   const issues=detail.activities.filter(a=>a.status==='published'||!a.original_activity_id).flatMap(a=>activityIssues(a.activity_type,a.payload,a.title_bn||a.title_en,a.order_index));
   if(issues.length){setError(issues.join(' | '));return;}
   if(!window.confirm('Publish this approved revision, including new quiz questions, to the live curriculum? Check content and correct answers before continuing.'))return;
   actionLock.current=true;setBusy(true);setError('');
   try{const {error}=await supabase.rpc('publish_chapter_revision',{p_revision_id:detail.revision.id,p_expected_version:detail.revision.version});if(error)throw error;await open(detail.revision.id);}catch(e){setError(e.message||'Publishing failed');}finally{actionLock.current=false;setBusy(false);}
 }
 async function load(next=0){const token=++request.current;setBusy(true);setError('');setDetail(null);try{const {data,error}=await supabase.rpc('list_admin_chapter_revisions',{p_offset:next});if(error)throw error;if(token!==request.current)return;setRows(data.rows||[]);setTotal(data.total||0);setOffset(next);}catch(e){if(token===request.current){setRows([]);setTotal(0);setError(e.message||'Could not load revisions');}}finally{if(token===request.current)setBusy(false);}}
 async function open(id){
   const token=++request.current;
   setBusy(true);
   setError('');
   setLiveCoverError('');
   setLiveCover(null);
   setLiveMetadata(null);

   try {
     const {data,error}=await supabase.rpc(
       'get_chapter_revision',
       {p_revision_id:id}
     );

     if(error)throw error;

     const chapter=await supabase
       .from('chapters')
       .select('cover_url,title_bn,title_en,summary_bn,summary_en')
       .eq('id',data.revision.chapter_id)
       .single();

     if(token===request.current){
       setDetail(data);
       setFeedback('');

       if(chapter.error){
         setLiveCoverError('Could not load current chapter cover.');
       }else{
         setLiveCover(chapter.data.cover_url??null);
         setLiveMetadata(chapter.data);
       }
     }
   }catch(e){
     if(token===request.current){
       setError(e.message||'Could not load revision');
     }
   }finally{
     if(token===request.current)setBusy(false);
   }
 }
 useEffect(()=>{load();return()=>{request.current++;};},[]);
 const visible=rows.filter(r=>[r.title_bn,r.title_en,r.manager_name,r.subject_id,r.status].filter(Boolean).join(' ').toLowerCase().includes(search.trim().toLowerCase()));
 return <section className="cms-panel"><h2>Content Review</h2><p className="muted">View manager drafts and uploaded learning content. Review submitted drafts. Approval does not publish live content. Publishing preserves existing IDs and adds approved new quiz questions.</p><button className="ghost-btn" disabled={busy} onClick={()=>load(offset)}>Refresh revisions</button>{error&&<p role="alert" className="error-box">{error}</p>}{busy&&<p role="status">Loading…</p>}
 {detail?<><button className="ghost-btn" disabled={busy} onClick={()=>setDetail(null)}>Back to revisions</button><h2>{detail.revision.title_bn}</h2><p>{detail.revision.status} · Version {detail.revision.version}</p><p>{detail.revision.summary_bn}</p>{detail.activities.some(a=>a.status==='archived')&&<p className="draft-note">Archived / pending removal activities are hidden from mobile after publication. Existing history is retained.</p>}

<section className="admin-cover-comparison">
  <h3>Chapter Information Review</h3>
  {!liveMetadata?<p className="error-box">Current chapter information unavailable. Reload before reviewing.</p>:<div className="admin-cover-grid">{[['Current chapter',liveMetadata],['Proposed revision',detail.revision]].map(([label,record])=><div className="admin-cover-item" key={label}><h4>{label}</h4>{[['title_bn','Bangla name'],['title_en','English name'],['summary_bn','Bangla summary'],['summary_en','English summary']].map(([k,title])=><p key={k}><strong>{title}: </strong>{record[k]||'Not set'}</p>)}</div>)}</div>}
</section>
<section className="admin-cover-comparison">
  <h3>Chapter Cover Review</h3>

  {liveCoverError?(
    <p className="error-box">{liveCoverError}</p>
  ):(
    <p className="muted">
      {liveCover===(detail.revision.cover_url??null)
        ? 'No cover image change.'
        : 'A cover image change is included in this revision.'}
    </p>
  )}

  <div className="admin-cover-grid">

    <div className="admin-cover-item">
      <h4>Current Chapter Cover</h4>

      {liveCoverError?(
        <p>Current cover unavailable.</p>
      ):liveCover&&/^https:\/\//i.test(liveCover)?(
        <img
          src={liveCover}
          alt="Current chapter cover"
          referrerPolicy="no-referrer"
        />
      ):(
        <div className="admin-cover-empty">
          No current cover
        </div>
      )}
    </div>

    <div className="admin-cover-item">
      <h4>Revision Cover</h4>

      {detail.revision.cover_url&&
       /^https:\/\//i.test(detail.revision.cover_url)?(
        <img
          src={detail.revision.cover_url}
          alt="Proposed chapter cover"
          referrerPolicy="no-referrer"
        />
      ):(
        <div className="admin-cover-empty">
          No cover selected
        </div>
      )}
    </div>

  </div>

  <small>
    Review the proposed cover before approval and publishing.
  </small>
</section>
 {['submitted','approved'].includes(detail.revision.status)&&<div className="cms-form"><label>Review feedback<textarea maxLength={2000} value={feedback} disabled={busy} onChange={e=>setFeedback(e.target.value)}/></label><div className="row-actions">{detail.revision.status==='approved'&&<button className="primary-btn" disabled={busy||!liveMetadata||!detail.activities.length} onClick={publish}>Publish to mobile app</button>}{detail.revision.status==='submitted' &&<button className="primary-btn" disabled={busy||!liveMetadata} onClick={()=>transition('approve')}>Approve</button>}<button className="ghost-btn" disabled={busy||!feedback.trim()} onClick={()=>transition('request_changes')}>Request changes</button></div></div>}
 {detail.review_events?.map(e=><p key={e.id}>{e.action}{e.feedback?`: ${e.feedback}`:''}</p>)}<h3>Activities ({detail.activities.length})</h3>{detail.activities.map(a=><section className="cms-panel" key={a.id}><h3>{a.order_index}. {a.title_bn||a.title_en||'[Untitled activity]'}</h3><p>{a.activity_type} · {a.status}</p><p>{a.instruction_bn}</p><p>{a.instruction_en}</p>{a.activity_type!=='multiple_choice'&&<ActivityPreview form={{activityType:a.activity_type,payload:a.payload,titleBn:a.title_bn||a.title_en,instructionBn:a.instruction_bn,orderIndex:a.order_index}} chapterId={detail.revision.chapter_id}/>}<details><summary>Activity data</summary><pre style={{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}}>{JSON.stringify(a.payload,null,2)}</pre></details></section>)}<h3>Quiz questions ({detail.questions.length})</h3>{detail.questions.some(q=>!q.original_question_id)&&<p className="draft-note">New quiz questions will publish after approval and publishing.</p>}{detail.questions.map(q=><section className="cms-panel" key={q.id}><strong>{q.question_bn}</strong><p>{q.question_en}</p>{q.image_url&&/^https:\/\//i.test(q.image_url)&&<img src={q.image_url} alt="Question" referrerPolicy="no-referrer" style={{maxWidth:240,display:'block'}}/>}<p>{q.explanation_bn}</p><p>{q.explanation_en}</p>{detail.options.filter(o=>o.question_id===q.id).map(o=><div key={o.id}>{o.is_correct?'✓ ':''}{o.label_bn||o.label_en||'Image option'}{o.image_url&&/^https:\/\//i.test(o.image_url)&&<img src={o.image_url} alt="Option" referrerPolicy="no-referrer" style={{maxWidth:160,display:'block'}}/>}</div>)}</section>)}</>:<><label className="cms-search">Search loaded revisions<input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Manager, chapter or status"/></label><p>Showing {visible.length} of {rows.length} loaded revisions · {total} total</p>{!busy&&!visible.length&&<p>No matching revisions.</p>}{visible.map(r=><div className="cms-line" key={r.id}><div><strong>{r.title_bn}</strong><small>{r.manager_name||'Unknown manager'} · Class {r.class_level} · {r.subject_id} · {r.status} · Version {r.version}</small><small>{r.activity_count} activities · {r.question_count} questions</small></div><button className="ghost-btn" disabled={busy} onClick={()=>open(r.id)}>View draft</button></div>)}<div className="row-actions"><button className="ghost-btn" disabled={busy||offset===0} onClick={()=>load(Math.max(0,offset-100))}>Previous</button><button className="ghost-btn" disabled={busy||offset+100>=total} onClick={()=>load(offset+100)}>Next</button></div></>}
 </section>;
}
