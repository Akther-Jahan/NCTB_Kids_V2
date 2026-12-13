import React, { useState, useRef, useEffect } from 'react';
import { supabase } from '../lib/supabase.js';

const subjectName = id => ({
  bangla: '\u09AC\u09BE\u0982\u09B2\u09BE',
  english: 'English',
  math: '\u0997\u09A3\u09BF\u09A4'
})[id] || id;

export default function ManagerChapterModal({
  chapters,
  onClose,
  onCreated
}) {
  const eligible = chapters.filter(
    c => c.status !== 'archived'
  );

  const classes = [
    ...new Set(eligible.map(c => c.class_level))
  ].sort((a,b) => a-b);

  const [form,setForm] = useState({
    classLevel:'',
    subjectId:'',
    chapterNumber:'',
    titleBn:'',
    titleEn:'',
    summaryBn:'',
    summaryEn:''
  });

  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const lock = useRef(false);
  const [numberLoading,setNumberLoading] = useState(false);
  const [numberError,setNumberError] = useState('');

  useEffect(() => {
    let active = true;

    setNumberError('');

    if(!form.classLevel || !form.subjectId){
      setNumberLoading(false);
      return;
    }

    setNumberLoading(true);

    const classLevel = form.classLevel;
    const subjectId = form.subjectId;

    async function suggest(){
      try {
        const {data,error} = await supabase.rpc(
          'suggest_manager_chapter_number',
          {
            p_class_level:Number(classLevel),
            p_subject_id:subjectId
          }
        );

        if(error) throw new Error(error.message);

        if(!Number.isInteger(data) || data < 1){
          throw new Error('Invalid chapter number suggestion.');
        }

        if(active){
          setForm(current => {
            if(current.classLevel !== classLevel ||
               current.subjectId !== subjectId ||
               current.chapterNumber !== ''){
              return current;
            }

            return {
              ...current,
              chapterNumber:String(data)
            };
          });
        }

      } catch(e){
        if(active){
          setNumberError(
            'Could not suggest a number. Enter one manually.'
          );
        }
      } finally {
        if(active)setNumberLoading(false);
      }
    }

    suggest();

    return () => {
      active = false;
    };

  },[form.classLevel,form.subjectId]);

  const subjects = [
    ...new Set(
      eligible.filter(
        c => String(c.class_level) === form.classLevel
      ).map(c => c.subject_id)
    )
  ];

  function set(key,value) {
    setForm(current => ({
      ...current,
      [key]:value
    }));
  }

  async function save(e) {
    e.preventDefault();

    if(lock.current) return;

    setError('');

    const number = Number(form.chapterNumber);

    if(!form.classLevel || !form.subjectId) {
      setError('Select a class and subject.');
      return;
    }

    if(!subjects.includes(form.subjectId)) {
      setError('Invalid subject selection.');
      return;
    }

    if(!Number.isInteger(number) ||
       number < 1 || number > 32767) {
      setError('Enter a valid chapter number.');
      return;
    }

    if(!form.titleBn.trim()) {
      setError('Bangla chapter title is required.');
      return;
    }

    if(chapters.some(c =>
      Number(c.class_level) === Number(form.classLevel) &&
      c.subject_id === form.subjectId &&
      Number(c.chapter_number) === number
    )) {
      setError('This chapter number already exists.');
      return;
    }

    lock.current = true;
    setBusy(true);

    try {
      const {data,error:rpcError} = await supabase.rpc(
        'create_manager_chapter',
        {
          p_class_level:Number(form.classLevel),
          p_subject_id:form.subjectId,
          p_chapter_number:number,
          p_title_bn:form.titleBn.trim(),
          p_title_en:form.titleEn.trim() || null,
          p_summary_bn:form.summaryBn.trim() || null,
          p_summary_en:form.summaryEn.trim() || null
        }
      );

      if(rpcError) {
        throw new Error(
          rpcError.code === '23505'
            ? 'A chapter with this number already exists.'
            : rpcError.message
        );
      }

      if(!data?.success ||
         !data.chapter_id ||
         !data.revision_id) {
        throw new Error(
          'Unexpected response. Refresh before retrying.'
        );
      }

      onCreated({
        id:data.chapter_id,
        class_level:Number(form.classLevel),
        subject_id:form.subjectId,
        chapter_number:number,
        title_bn:form.titleBn.trim(),
        title_en:form.titleEn.trim() || null,
        summary_bn:form.summaryBn.trim() || null,
        summary_en:form.summaryEn.trim() || null,
        cover_url:null,
        status:'draft',
        activity_count:0,
        published_activity_count:0
      });

    } catch(e) {
      setError(e.message || 'Chapter creation failed.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <div className="modal-backdrop">
      <div
        className="modal-card manager-chapter-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="manager-chapter-title"
      >
        <div className="modal-head">
          <div>
            <p className="eyebrow">CONTENT MANAGER</p>
            <h2 id="manager-chapter-title">
              Add New Chapter
            </h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close"
            disabled={busy}
            onClick={onClose}
          >
            &times;
          </button>
        </div>

        <p className="muted">
          Create a chapter within your assigned curriculum.
          Admin approval is required before publishing.
        </p>

        {!classes.length && (
          <div className="error-box">
            No eligible class or subject assignment.
            Contact your administrator.
          </div>
        )}

        <form className="form-stack" onSubmit={save}>
          <fieldset disabled={busy}>
            <div className="manager-chapter-fields">
              <label>
                Class *
                <select
                  required
                  value={form.classLevel}
                  onChange={e => setForm(current => ({
                    ...current,
                    classLevel:e.target.value,
                    subjectId:'',
                    chapterNumber:''
                  }))}
                >
                  <option value="">Select class</option>
                  {classes.map(n => (
                    <option key={n} value={n}>
                      Class {n}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Subject *
                <select
                  required
                  disabled={!form.classLevel}
                  value={form.subjectId}
                  onChange={e => setForm(current => ({
                    ...current,
                    subjectId:e.target.value,
                    chapterNumber:''
                  }))}
                >
                  <option value="">Select subject</option>
                  {subjects.map(id => (
                    <option key={id} value={id}>
                      {subjectName(id)}
                    </option>
                  ))}
                </select>
              </label>

              <label>
                Chapter number *
                <input
                  required
                  type="number"
                  min="1"
                  max="32767"
                  step="1"
                  value={form.chapterNumber}
                  onChange={e =>
                    set('chapterNumber',e.target.value)
                  }
                  placeholder={numberLoading?'Finding next number...':'Chapter number'}
                />
              </label>
            </div>

            <label>
              Chapter title (Bangla) *
              <input
                required
                value={form.titleBn}
                onChange={e =>
                  set('titleBn',e.target.value)
                }
                placeholder="Bangla chapter title"
              />
            </label>

            <label>
              Chapter title (English)
              <input
                value={form.titleEn}
                onChange={e =>
                  set('titleEn',e.target.value)
                }
                placeholder="English chapter title"
              />
            </label>

            <label>
              Summary (Bangla)
              <textarea
                rows="3"
                value={form.summaryBn}
                onChange={e =>
                  set('summaryBn',e.target.value)
                }
              />
            </label>

            <label>
              Summary (English)
              <textarea
                rows="3"
                value={form.summaryEn}
                onChange={e =>
                  set('summaryEn',e.target.value)
                }
              />
            </label>
          </fieldset>

          {numberLoading&&(
  <small role="status">
    Checking next chapter number...
  </small>
)}

{numberError&&(
  <small className="cover-unsaved" role="status">
    {numberError}
  </small>
)}

<div className="manager-chapter-info">
            <strong>Publication status: Draft</strong>
            <p>
              Add activities and quizzes, then submit
              the chapter for administrator review.
            </p>
          </div>

          {error && (
            <div role="alert" className="error-box">
              {error}
            </div>
          )}

          <div className="modal-actions">
            <button
              type="button"
              className="ghost-btn"
              disabled={busy}
              onClick={onClose}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="primary-btn"
              disabled={busy || !classes.length}
            >
              {busy ? 'Creating...' : 'Create Draft Chapter'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}