import React from 'react';
import FileUpload, { DraftMediaContext } from './FileUpload.jsx';
const blankOption=()=>({label_bn:'',label_en:'',image_url:'',is_correct:false});
export const quizForm=(q,options=[])=>({id:q?.id??null,question_bn:q?.question_bn??'',question_en:q?.question_en??'',explanation_bn:q?.explanation_bn??'',explanation_en:q?.explanation_en??'',image_url:q?.image_url??'',activity_id:q?.activity_id??'',options:q?options.filter(o=>o.question_id===q.id).sort((a,b)=>a.option_order-b.option_order).map(o=>({label_bn:o.label_bn??'',label_en:o.label_en??'',image_url:o.image_url??'',is_correct:o.is_correct})):Array.from({length:4},blankOption)});
export default function RevisionQuizBuilder({draft,form,setForm,choose,busy,canEdit,mediaContext,onSave,onRemove,onClose}){
 const set=(k,v)=>setForm(f=>({...f,[k]:v}));
 const opt=(i,k,v)=>setForm(f=>({...f,options:f.options.map((o,j)=>j===i?{...o,[k]:v}:o)}));
 const original=draft.questions.find(q=>q.id===form?.id)?.original_question_id;
 const disabled=busy||!canEdit||!!original;
 return <section className="cms-panel"><div className="cms-line"><h3>Quiz Builder ({draft.questions.length})</h3><button type="button" className="ghost-btn" disabled={busy} onClick={onClose}>Back to activities</button></div>
 <p className="muted">Create new draft MCQs. Existing live questions are read-only. New questions can be published after admin approval.</p>
 <button type="button" className="primary-btn" disabled={busy||!canEdit} onClick={()=>choose(null)}>+ New question</button>
 {draft.questions.map(q=><button type="button" key={q.id} className="ghost-btn" disabled={busy} onClick={()=>choose(q)}>{q.order_index}. {q.question_bn} {q.original_question_id?'(live)':'(new)'}</button>)}
 {form&&<form className="cms-form" onSubmit={e=>{e.preventDefault();onSave();}}><fieldset disabled={disabled} className="cms-form"><legend>{original?'Existing question (read-only)':'Question details'}</legend>
 {['question_bn','question_en','explanation_bn','explanation_en'].map(k=><label key={k}>{k.replace('_bn',' (Bengali)').replace('_en',' (English)')}<textarea required={k==='question_bn'} value={form[k]} onChange={e=>set(k,e.target.value)}/></label>)}
 <label>Linked activity (optional)<select value={form.activity_id} onChange={e=>set('activity_id',e.target.value)}><option value="">Chapter quiz</option>{draft.activities.filter(a=>a.status!=='archived').map(a=><option key={a.id} value={a.id}>{a.order_index}. {a.title_bn||a.title_en||a.activity_type}</option>)}</select></label>
 <DraftMediaContext.Provider value={mediaContext}><FileUpload label="Question image" value={form.image_url} onChange={v=>set('image_url',v)}/>
 {form.options.map((o,i)=><section key={i} className="cms-panel"><h4>Option {i+1}</h4><label>Bengali text<input value={o.label_bn} onChange={e=>opt(i,'label_bn',e.target.value)}/></label><label>English text<input value={o.label_en} onChange={e=>opt(i,'label_en',e.target.value)}/></label><FileUpload label="Option image" value={o.image_url} onChange={v=>opt(i,'image_url',v)}/><label style={{display:"flex",alignItems:"center",gap:8,cursor:"pointer"}}><input style={{width:18,height:18,minWidth:18,padding:0,margin:0,appearance:"auto",flex:"0 0 auto"}} type="radio" name="correct-option" checked={o.is_correct} onChange={()=>setForm(f=>({...f,options:f.options.map((x,j)=>({...x,is_correct:j===i}))}))}/> <span>{o.is_correct?"Selected correct answer":"Mark as correct answer"}</span></label><button type="button" disabled={form.options.length<=2} onClick={()=>setForm(f=>({...f,options:f.options.filter((_,j)=>j!==i)}))}>Remove option</button></section>)}
 </DraftMediaContext.Provider><button type="button" disabled={form.options.length>=6} onClick={()=>setForm(f=>({...f,options:[...f.options,blankOption()]}))}>+ Add option</button></fieldset>
 <button className="primary-btn" disabled={disabled}>Save question</button>{form.id&&!original&&<button type="button" className="ghost-btn" disabled={disabled} onClick={onRemove}>Remove draft question</button>}
 <h4>Preview</h4><p>{form.question_bn||form.question_en}</p>{form.options.map((o,i)=><p key={i}>{i+1}. {o.label_bn||o.label_en||(o.image_url?'Image option':'[Empty]')} {o.is_correct?'✓ Correct':''}</p>)}</form>}
 </section>;
}
