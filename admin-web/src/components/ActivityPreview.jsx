import React, { useEffect, useState } from 'react';
import { adminService } from '../services/adminService.js';
import './ActivityPreview.css';

const arr = v => Array.isArray(v) ? v : [];
const first = (...v) => v.find(x => typeof x === 'string' && x.trim()) || '';
function Media({url}) {
  const [failed,setFailed] = useState(false);
  useEffect(()=>setFailed(false),[url]);
  if (!url) return null;
  if (!/^https?:\/\//i.test(url) || failed) return <p className="np-warning">Image unavailable in preview</p>;
  return <img src={url} alt="Learning content" onError={()=>setFailed(true)} referrerPolicy="no-referrer" />;
}
function Card({item={}}) {
  return <div className="np-card"><Media url={first(item.image_url,item.imageUrl)}/>{item.emoji && <span className="np-emoji">{item.emoji}</span>}<strong>{first(item.text,item.text_bn,item.label,item.label_bn,item.labelBn,item.labelEn,item.word,item.word_bn,item.speech,item.speech_bn) || (!item.image_url&&!item.imageUrl&&!item.emoji?'[Empty item]':'')}</strong>{first(item.description,item.description_bn) && <p>{first(item.description,item.description_bn)}</p>}</div>;
}
function Choices({items,correct}) {
  const [selected,setSelected] = useState(null);
  return <><div className="np-options">{items.map((item,i)=><button type="button" key={i} aria-pressed={selected===i} onClick={()=>setSelected(i)}><Card item={typeof item==='object'&&item!==null?item:{text:String(item??'')}}/></button>)}</div>{selected!==null && <p role="status">{correct===null?'Choice selected (no configured answer)':selected===correct?'✓ Correct configured answer':'Try another option'}</p>}</>;
}
function Tiles({items,answer}) {
  const [selected,setSelected]=useState([]); const [checked,setChecked]=useState(false);
  const values=selected.map(i=>String(items[i]??''));
  const valid=Array.isArray(answer)?values.length===answer.length&&values.every((v,i)=>v===String(answer[i])):values.join('')===String(answer??'');
  return <><div className="np-tiles">{selected.map((i,j)=><button type="button" key={i} onClick={()=>{setSelected(s=>s.filter((_,k)=>k!==j));setChecked(false)}}>{items[i]}</button>)}</div><div className="np-tiles">{items.map((v,i)=><button key={i} type="button" disabled={selected.includes(i)} onClick={()=>{setSelected(s=>[...s,i]);setChecked(false)}}>{v||'?'}</button>)}</div><button type="button" onClick={()=>setChecked(true)} disabled={!selected.length}>Check preview answer</button> <button type="button" onClick={()=>{setSelected([]);setChecked(false)}}>Reset</button>{checked&&<p role="status">{valid?'✓ Correct configured answer':'Try again'}</p>}</>;
}
function Content({form,questions,loading,error}) {
  const p=form.payload||{}; const type=form.activityType;
  switch(type){
    case 'picture_choice': return <><h3>{p.question||'[Question missing]'}</h3><Choices items={arr(p.options)} correct={Number.isInteger(p.answer)&&p.answer>=0&&p.answer<arr(p.options).length?p.answer:null}/></>;
    case 'multiple_choice': return <>{loading?<p>Loading saved quiz questions…</p>:error?<p className="np-warning">Unable to load quiz questions.</p>:!form.id?<p>Save the activity first, then add quiz questions.</p>:!questions.length?<p>No published questions for this activity.</p>:questions.map(q=><section key={q.id}><h3>{first(q.question_bn,q.question_en)}</h3><Media url={q.image_url}/><Choices items={arr(q.options)} correct={arr(q.options).filter(o=>o.isCorrect).length===1?arr(q.options).findIndex(o=>o.isCorrect):null}/></section>)}</>;
    case 'word_build': return <Tiles items={arr(p.letters)} answer={p.answer}/>;
    case 'matching': return <>{arr(p.pairs).map((x,i)=><div className="np-pair" key={i}><Card item={{text:first(x.left_text,x.word_bn),image_url:x.left_image_url}}/><span>↔</span><Card item={{text:x.right_text,emoji:x.emoji,image_url:first(x.right_image_url,x.image_url)}}/></div>)}<small>Pair configuration view (not shuffled).</small></>;
    case 'story_snippet': return arr(p.slides).map((x,i)=><Card key={i} item={x}/>);
    case 'letter': return <><h2>{p.letter}</h2><p>{p.sound}</p>{arr(p.examples).map((x,i)=><Card key={i} item={x}/>)}</>;
    case 'snippet': return <><span className="np-emoji">{p.imageEmoji}</span>{arr(p.lines).map((x,i)=><p key={i}>{x}</p>)}</>;
    case 'flashcard': return arr(p.cards).map((x,i)=><Card key={i} item={x}/>);
    case 'tap': case 'audio_lesson': case 'drag_game': return <><p>{p.prompt}</p>{arr(p.items).map((x,i)=><React.Fragment key={i}><Card item={x}/>{type==='drag_game'&&<small>Target: {x.target||'[Missing]'}</small>}</React.Fragment>)}</>;
    case 'image_lesson': return p.image_url?<Media url={p.image_url}/>:<p>[Image missing]</p>;
    case 'video_lesson': return <p>{p.video_url?'Video configured (playback not included in preview)':'[Video missing]'}</p>;
    case 'puzzle': return <><h3>{first(p.prompt,p.expression,p.pattern,p.sequence_text,p.statement)}</h3>{['ordering','word_order'].includes(p.mode)?<Tiles items={arr(p.words)} answer={arr(p.correct_order)}/>:p.mode==='category_sort'?arr(p.items).map((x,i)=><div key={i}><Card item={x}/><small>Target: {first(x.target,x.category)}</small></div>):<>{p.mode==='counting'&&<div className="np-tiles">{Array.from({length:Math.max(0,Math.min(50,Math.floor(Number(p.quantity)||0)))},(_,i)=><Card key={i} item={p.count_item}/>)}</div>}{arr(p.options).length?<Choices items={p.options} correct={p.options.findIndex(v=>String(v)===String(p.correct_answer))===-1?null:p.options.findIndex(v=>String(v)===String(p.correct_answer))}/>:<p className="np-card">Configured answer: {String(p.correct_answer??'[Missing]')}</p>}</>}</>;
    default:return <p>Preview not available for this format.</p>;
  }
}
export default function ActivityPreview({form,chapterId}){
 const [open,setOpen]=useState(false),[wide,setWide]=useState(false),[questions,setQuestions]=useState([]),[loading,setLoading]=useState(false),[error,setError]=useState(false);
 useEffect(()=>{let live=true;setQuestions([]);setError(false);setLoading(false);if(open&&form.activityType==='multiple_choice'&&form.id){setLoading(true);adminService.listQuizQuestions(chapterId).then(q=>{if(live)setQuestions(q.filter(x=>x.activity_id===form.id&&x.status==='published'))}).catch(()=>{if(live)setError(true)}).finally(()=>{if(live)setLoading(false)});}return()=>{live=false};},[open,form.activityType,form.id,chapterId]);
 return <section className="np-preview"><button type="button" className="secondary-btn" aria-expanded={open} onClick={()=>setOpen(x=>!x)}>{open?'Hide mobile preview':'Open mobile preview'}</button>{open&&<><p>Approximate web preview of current draft. No progress, rewards or publishing actions are triggered.</p><button type="button" className="ghost-btn" onClick={()=>setWide(x=>!x)}>{wide?'Phone width':'Tablet width'}</button><div className="np-phone" style={{maxWidth:wide?640:380}}><header><strong>{form.titleBn||'[Untitled activity]'}</strong><small>ধাপ {form.orderIndex} · {form.activityType}</small></header><p>{form.instructionBn}</p><Content key={JSON.stringify([form.activityType,form.payload,form.id,questions])} form={form} questions={questions} loading={loading} error={error}/></div></>}</section>;
}
