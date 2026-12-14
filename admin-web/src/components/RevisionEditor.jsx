import RevisionQuizBuilder, {quizForm} from './RevisionQuizBuilder.jsx';
import React, { useEffect, useRef, useState } from 'react';
import { PayloadFields, TYPES, template } from './ActivityBuilder.jsx';
import FileUpload, { DraftMediaContext } from './FileUpload.jsx';
import ActivityPreview from './ActivityPreview.jsx';
import { activityIssues } from '../services/contentValidation.js';
import { supabase } from '../lib/supabase.js';

async function rpc(name, args) {
  const { data, error } = await supabase.rpc(name, args);
  if (error) throw new Error(error.message);
  return data;
}
const fields = [['title_bn','Bengali title'],['title_en','English title'],['instruction_bn','Bengali instructions'],['instruction_en','English instructions']];
const editable = r => ['draft','changes_requested'].includes(r?.status);
function formFor(a) {
  return {...Object.fromEntries(fields.map(([k])=>[k,a?.[k]??''])), payload:JSON.stringify(a?.payload??{},null,2)};
}
export default function RevisionEditor({chapter,onClose}) {
  const [draft,setDraft]=useState(null), [selected,setSelected]=useState(null), [form,setForm]=useState(null), [baseline,setBaseline]=useState(null);
  const [requestBusy,setBusy]=useState(false), [mediaBusy,setMediaBusy]=useState(false), [error,setError]=useState(''), [notice,setNotice]=useState('');
  const [quizMode,setQuizMode]=useState(false), [qForm,setQForm]=useState(null), [qBaseline,setQBaseline]=useState(null);
  const [advanced,setAdvanced]=useState(false);
  const [pendingCover,setPendingCover]=useState(undefined);
  const [pendingMetadata,setPendingMetadata]=useState(null);
  const [newType,setNewType]=useState("flashcard");
  const lock=useRef(false), mounted=useRef(true);
  const mediaLock=useRef(false);
  const busy=requestBusy||mediaBusy;
  const mediaContext={revisionId:draft?.revision.id,beginUpload:()=>{if(lock.current||mediaLock.current||!editable(draft?.revision))return false;mediaLock.current=true;setMediaBusy(true);return true;},endUpload:()=>{mediaLock.current=false;if(mounted.current)setMediaBusy(false);}};
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const contentDirty=JSON.stringify(form)!==JSON.stringify(baseline)||JSON.stringify(qForm)!==JSON.stringify(qBaseline);
  const coverValue=pendingCover===undefined?(draft?.revision.cover_url??''):pendingCover;
  const coverDirty=coverValue!==(draft?.revision.cover_url??'');
  const metadataFields=[['title_bn','Chapter name (Bangla)',200],['title_en','Chapter name (English)',200],['summary_bn','Summary (Bangla)',4000],['summary_en','Summary (English)',4000]];
  const savedMetadata=Object.fromEntries(metadataFields.map(([k])=>[k,draft?.revision[k]??'']));
  const metadata=pendingMetadata??savedMetadata;
  const metadataDirty=JSON.stringify(metadata)!==JSON.stringify(savedMetadata);
  const dirty=contentDirty||coverDirty||metadataDirty;
  function chooseQuiz(q){if(!allowDiscard())return;const f=quizForm(q,draft?.options??[]);setQForm(f);setQBaseline(f);}
  function closeQuiz(){if(!allowDiscard())return;setQuizMode(false);setQForm(null);setQBaseline(null);}
  async function saveQuiz(action){
    if(lock.current||mediaLock.current||!qForm||!editable(draft?.revision))return;
    if(action==='remove'&&!window.confirm('Remove this new draft question?'))return;
    lock.current=true;setBusy(true);setError('');setNotice('');
    try{const {id,options,...question}=qForm;const res=await rpc('manage_revision_quiz',{p_revision_id:draft.revision.id,p_expected_version:draft.revision.version,p_action:action,p_question_id:id,p_question:question,p_options:options});if(!res?.success)throw new Error('Unexpected quiz response');const fresh=await rpc('get_chapter_revision',{p_revision_id:draft.revision.id});if(mounted.current){setDraft(fresh);const q=fresh.questions.find(x=>x.id===res.question_id);const f=q?quizForm(q,fresh.options):null;setQForm(f);setQBaseline(f);setNotice('Quiz draft saved. Live content unchanged.');}}catch(e){if(mounted.current)setError(e.message);}finally{lock.current=false;if(mounted.current)setBusy(false);}
  }
  useEffect(()=>{if(!dirty)return; const warn=e=>{e.preventDefault();e.returnValue='';};window.addEventListener('beforeunload',warn);return()=>window.removeEventListener('beforeunload',warn);},[dirty]);
  function choose(a){const f=formFor(a);setSelected(a?.id??null);setForm(f);setBaseline(f);}
  function allowDiscard(){return !dirty||window.confirm('Discard unsaved changes?');}
  async function load(){
    if(mediaLock.current||lock.current||!allowDiscard())return;
    lock.current=true;setBusy(true);setError('');setNotice('');
    try{
      const id=draft?.revision.id??await rpc('create_chapter_revision',{p_chapter_id:chapter.id});
      const result=await rpc('get_chapter_revision',{p_revision_id:id});
      if(!result?.revision||!Array.isArray(result.activities))throw new Error('Invalid draft response');
      if(mounted.current){setDraft(result);setPendingMetadata(null);setPendingCover(undefined);setQForm(null);setQBaseline(null);choose(result.activities.find(a=>a.id===selected)||result.activities[0]);}
    }catch(e){if(mounted.current)setError(e.message);}
    finally{lock.current=false;if(mounted.current)setBusy(false);}
  }
  useEffect(()=>{load();},[chapter.id]);
  async function save(e){
    e.preventDefault();if(mediaLock.current||lock.current||!selected||!editable(draft?.revision)||!contentDirty)return;
    setError('');setNotice('');let payload;
    try{payload=JSON.parse(form.payload);if(!payload||typeof payload!=='object'||Array.isArray(payload))throw new Error('Payload must be a JSON object.');if(new TextEncoder().encode(JSON.stringify(payload)).length>1048576)throw new Error('Payload exceeds 1 MiB.');}catch(e){setError(e.message);return;}
    lock.current=true;setBusy(true);
    try{
      const result=await rpc('save_revision_activity',{p_revision_id:draft.revision.id,p_activity_id:selected,p_expected_version:draft.revision.version,p_title_bn:form.title_bn||null,p_title_en:form.title_en||null,p_instruction_bn:form.instruction_bn||null,p_instruction_en:form.instruction_en||null,p_payload:payload});
      if(!result?.success||!result.activity||!Number.isInteger(result.version))throw new Error('Unexpected save response. Reload draft before retrying.');
      if(mounted.current){setDraft(d=>({...d,revision:{...d.revision,version:result.version},activities:d.activities.map(a=>a.id===selected?result.activity:a)}));choose(result.activity);setNotice('Draft saved. Published content unchanged.');}
    }catch(e){if(mounted.current)setError(e.message);}
    finally{lock.current=false;if(mounted.current)setBusy(false);}
  }
  async function manage(action){
    if(mediaLock.current||lock.current||!editable(draft?.revision)||!allowDiscard())return;
    if(action==='remove'&&!window.confirm('Remove this activity? Existing content is archived only after admin publishing. New activities are deleted from the draft.'))return;
    lock.current=true;setBusy(true);setError('');setNotice('');
    try{
      const args={p_revision_id:draft.revision.id,p_expected_version:draft.revision.version,p_action:action};
      if(action==='add'){args.p_activity_type=newType;args.p_payload=template(newType,chapter.subject_id);}
      else args.p_activity_id=selected;
      const result=await rpc('manage_revision_activity',args);
      if(!result?.success)throw new Error('Unexpected response. Reload before retrying.');
      const fresh=await rpc('get_chapter_revision',{p_revision_id:draft.revision.id});
      if(mounted.current){setDraft(fresh);choose(fresh.activities.find(a=>a.id===result.activity_id)||fresh.activities[0]);setNotice('Draft updated. Published content unchanged.');}
    }catch(e){if(mounted.current)setError(e.message);}
    finally{lock.current=false;if(mounted.current)setBusy(false);}
  }
  async function saveCover() {
    if (
      lock.current ||
      mediaLock.current ||
      !coverDirty ||
      !editable(draft?.revision) ||
      chapter.status !== 'draft'
    ) return;

    lock.current=true;
    setBusy(true);
    setError('');
    setNotice('');

    try {
      const result=await rpc('save_revision_cover',{
        p_revision_id:draft.revision.id,
        p_expected_version:draft.revision.version,
        p_cover_url:coverValue.trim()||null
      });

      if(!result?.success || !Number.isInteger(result.version)){
        throw new Error('Unexpected cover response. Reload draft.');
      }

      if(mounted.current){
        setDraft(current=>({
          ...current,
          revision:{
            ...current.revision,
            cover_url:result.cover_url,
            version:result.version
          }
        }));
        setPendingCover(undefined);
        setNotice('Chapter cover saved. Admin approval is required.');
      }
    } catch(e){
      if(mounted.current)setError(e.message);
    } finally {
      lock.current=false;
      if(mounted.current)setBusy(false);
    }
  }

  async function saveMetadata(e){
    e.preventDefault();
    if(lock.current||mediaLock.current||!metadataDirty||!editable(draft?.revision))return;
    if(!metadata.title_bn.trim()){setError('Bangla chapter name is required.');return;}
    lock.current=true;setBusy(true);setError('');setNotice('');
    try{
      const result=await rpc('save_revision_metadata',{p_revision_id:draft.revision.id,p_expected_version:draft.revision.version,...Object.fromEntries(metadataFields.map(([k])=>['p_'+k,metadata[k].trim()||null]))});
      if(!result?.success||!Number.isInteger(result.version))throw new Error('Unexpected response. Reload draft.');
      if(mounted.current){setDraft(d=>({...d,revision:{...d.revision,...Object.fromEntries(metadataFields.map(([k])=>[k,result[k]])),version:result.version}}));setPendingMetadata(null);setNotice('Chapter information saved. Admin approval is required.');}
    }catch(e){if(mounted.current)setError(e.message);}finally{lock.current=false;if(mounted.current)setBusy(false);}
  }
  async function submitReview(){
    if(lock.current||mediaLock.current||dirty||!editable(draft?.revision))return;
    if(!window.confirm('Submit this saved draft for admin review? Editing will be locked.'))return;
    lock.current=true;setBusy(true);setError('');setNotice('');
    try{await rpc('transition_chapter_revision',{p_revision_id:draft.revision.id,p_expected_version:draft.revision.version,p_action:'submit'});const fresh=await rpc('get_chapter_revision',{p_revision_id:draft.revision.id});if(mounted.current){setDraft(fresh);choose(fresh.activities.find(a=>a.id===selected)||fresh.activities[0]);setNotice('Submitted for review.');}}catch(e){if(mounted.current)setError(e.message);}finally{lock.current=false;if(mounted.current)setBusy(false);}
  }
  const active=draft?.activities.find(a=>a.id===selected);
  let parsed=null;
  try { const v=JSON.parse(form?.payload??'null'); if(v && typeof v==='object' && !Array.isArray(v)) parsed=v; } catch {}
  const supported=['story_snippet','letter','snippet','word_build','picture_choice','flashcard','matching','tap','drag_game','audio_lesson','image_lesson','video_lesson','puzzle'].includes(active?.activity_type);
  const issues=parsed&&active?activityIssues(active.activity_type,parsed,form.title_bn,active.order_index):[];
  return <section className="cms-panel revision-editor">
    <div className="cms-line"><button className="ghost-btn" disabled={busy} onClick={()=>{if(allowDiscard())onClose();}}>← My Workspace</button><span>{draft?`${draft.revision.status} · Version ${draft.revision.version}`:'Draft editor'}</span></div>
    <h2>{draft?.revision.title_bn??chapter.title_bn}</h2><p className="muted">Changes are saved separately from live content. Admin can publish approved activities and new quiz questions.</p>
    {error&&<p className="error-box" role="alert">{error}</p>}{notice&&<p className="cms-notice" role="status">{notice}</p>}
    {!draft?<button className="primary-btn" disabled={busy} onClick={load}>{busy?'Opening…':'Open / Create draft'}</button>:<>
      <section className="chapter-cover-panel">
        <h3>Chapter Information</h3>
        <p className="muted">Class, subject and chapter number stay unchanged. Admin approval is required.</p>
        <form className="cms-form" onSubmit={saveMetadata}>
          {metadataFields.map(([k,label,max])=><label key={k}>{label}{k==='title_bn'?' *':''}{k.startsWith('summary')?<textarea rows={3} maxLength={max} disabled={busy||!editable(draft.revision)} value={metadata[k]} onChange={e=>setPendingMetadata({...metadata,[k]:e.target.value})}/>:<input required={k==='title_bn'} maxLength={max} disabled={busy||!editable(draft.revision)} value={metadata[k]} onChange={e=>setPendingMetadata({...metadata,[k]:e.target.value})}/>}</label>)}
          {editable(draft.revision)&&<div className="row-actions"><button type="submit" className="primary-btn" disabled={busy||!metadataDirty}>Save Chapter Information</button><button type="button" className="ghost-btn" disabled={busy||!metadataDirty} onClick={()=>setPendingMetadata(null)}>Discard name changes</button></div>}
        </form>
        {metadataDirty&&<small className="cover-unsaved">Save chapter information before submitting.</small>}
      </section>
      {chapter.status==='draft' && editable(draft.revision) && (
        <section className="chapter-cover-panel">
          <h3>Chapter Cover Image</h3>

          <p className="muted">
            Choose an image. It will be converted to WebP.
            Save the cover before submitting for review.
          </p>

          <fieldset disabled={busy}>
            <DraftMediaContext.Provider value={mediaContext}>
              <FileUpload
                label="Chapter cover"
                value={coverValue}
                onChange={setPendingCover}
              />
            </DraftMediaContext.Provider>
          </fieldset>

          <div className="row-actions">
            <button
              type="button"
              className="ghost-btn"
              disabled={busy||!coverValue}
              onClick={()=>setPendingCover('')}
            >
              Remove cover
            </button>

            <button
              type="button"
              className="primary-btn"
              disabled={busy||!coverDirty}
              onClick={saveCover}
            >
              Save Cover
            </button>
          </div>

          {coverDirty&&(
            <small className="cover-unsaved">
              Unsaved cover changes. Save before submitting.
            </small>
          )}
        </section>
      )}

      {!(chapter.status==='draft' && editable(draft.revision)) && draft.revision.cover_url && (
        <section className="chapter-cover-panel">
          <h3>Chapter Cover Image</h3>
          <img
            className="revision-media-preview"
            src={draft.revision.cover_url}
            alt="Chapter cover"
            referrerPolicy="no-referrer"
          />
        </section>
      )}

      <button className="ghost-btn" disabled={busy} onClick={load}>Reload draft</button>
      {editable(draft.revision)&&<button className="primary-btn" disabled={busy||dirty||!draft.activities.length} onClick={submitReview}>Submit for review</button>}
      {dirty&&<p>Save changes before submitting.</p>}
      {draft.review_events?.map(e=><p key={e.id}>{e.action}{e.feedback?`: ${e.feedback}`:''}</p>)}
      <button type="button" className="primary-btn" disabled={busy||dirty||quizMode} onClick={()=>setQuizMode(true)}>Quiz Builder ({draft.questions?.length??0})</button>
      {quizMode?<RevisionQuizBuilder draft={draft} form={qForm} setForm={setQForm} choose={chooseQuiz} busy={busy} canEdit={editable(draft.revision)} mediaContext={mediaContext} onSave={()=>saveQuiz('save')} onRemove={()=>saveQuiz('remove')} onClose={closeQuiz}/>:<div className="revision-grid"><aside><h3>Activities ({draft.activities.length})</h3>
      {editable(draft.revision)&&<div className="cms-form"><label>New activity type<select disabled={busy} value={newType} onChange={e=>setNewType(e.target.value)}>{TYPES.filter(([id])=>id!=='multiple_choice').map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label><button type="button" className="primary-btn" disabled={busy} onClick={()=>manage('add')}>+ Add activity</button></div>}
      {draft.activities.map(a=><button type="button" key={a.id} disabled={busy} aria-pressed={selected===a.id} className={selected===a.id?'revision-selected':''} onClick={()=>{if(selected!==a.id&&allowDiscard()){choose(a);setError('');setNotice('');}}}>{a.order_index}. {a.title_bn||a.title_en||a.activity_type}<small>{a.activity_type}{a.status==='archived'?' - Archived / pending removal':''}</small></button>)}</aside>
      {active&&form?<form className="cms-form" onSubmit={save}><h3>Edit activity</h3>{editable(draft.revision)&&<div className="cms-line"><button type="button" className="ghost-btn" disabled={busy||draft.activities[0]?.id===selected} onClick={()=>manage('up')}>↑ Move up</button><button type="button" className="ghost-btn" disabled={busy||draft.activities.at(-1)?.id===selected} onClick={()=>manage('down')}>↓ Move down</button>{active.status==='archived'?<button type="button" className="ghost-btn" disabled={busy} onClick={()=>manage('undo_remove')}>Undo Remove</button>:<button type="button" className="ghost-btn danger-outline" disabled={busy} onClick={()=>manage('remove')}>Remove Activity</button>}</div>}<p className="muted">Type: {active.activity_type}</p>{fields.map(([k,label])=><label key={k}>{label}<textarea rows={k.startsWith('instruction')?3:2} disabled={busy||!editable(draft.revision)||active.status==='archived'} value={form[k]} onChange={e=>setForm(f=>({...f,[k]:e.target.value}))}/></label>)}
      <fieldset className="revision-visual" disabled={busy||!editable(draft.revision)||active.status==='archived'}>
        <legend>Activity content</legend>
        {active.activity_type==='multiple_choice'?<p>Quiz editing is not enabled yet.</p>:supported&&parsed?<DraftMediaContext.Provider value={mediaContext}><div className="builder-zone"><PayloadFields key={active.id} type={active.activity_type} payload={parsed} subjectId={chapter.subject_id} onChange={payload=>setForm(f=>({...f,payload:JSON.stringify(payload,null,2)}))}/></div></DraftMediaContext.Provider>:<p>Visual editing is unavailable for this payload. Use advanced editing only if needed.</p>}
        <button type="button" className="ghost-btn" onClick={()=>setAdvanced(v=>!v)}>{advanced?'Hide advanced JSON':'Advanced JSON'}</button>
        {advanced&&<label>Activity payload (JSON)<textarea className="revision-json" rows={12} spellCheck={false} value={form.payload} onChange={e=>setForm(f=>({...f,payload:e.target.value}))}/></label>}
      </fieldset>
      {parsed&&supported&&<ActivityPreview form={{activityType:active.activity_type,payload:parsed,titleBn:form.title_bn,instructionBn:form.instruction_bn,orderIndex:active.order_index}} chapterId={chapter.id}/>}
      {issues.length>0&&<div className="draft-note"><strong>Content checks (before publishing)</strong><ul>{issues.map(issue=><li key={issue}>{issue}</li>)}</ul></div>}
      <button className="primary-btn" disabled={busy||!contentDirty||!editable(draft.revision)||active.status==='archived'}>{busy?'Saving…':'Save draft'}</button>{dirty&&<small>Unsaved changes</small>}</form>:<p>No activities yet. Select an activity type and click Add activity.</p>}</div>}
      <p className="muted">Quiz questions: {draft.questions?.length??0}. Save before submitting.</p>
    </>}
  </section>;
}
