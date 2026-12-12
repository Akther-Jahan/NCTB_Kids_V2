import React, { useState, useContext, createContext } from "react";
import { adminService } from "../services/adminService.js";
import { supabase, storageBucket } from "../lib/supabase.js";

export const DraftMediaContext = createContext(false);

async function compressImage(file) {
  if (!['image/png','image/jpeg','image/webp','image/avif'].includes(file.type)) throw new Error('Choose a PNG, JPEG, WebP or AVIF image.');
  if (file.size > 20 * 1024 * 1024) throw new Error('Source image must be under 20 MiB.');
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Image processing unavailable.');
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.85, 0.72, 0.58]) {
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', quality));
      if (blob?.type === 'image/webp' && blob.size <= 1024 * 1024) return new File([blob], 'image.webp', {type:'image/webp'});
    }
    throw new Error('Unable to compress to WebP under 1 MiB. Choose a smaller image.');
  } finally { bitmap.close(); }
}

export default function FileUpload({ value, onChange, label = 'Image' }) {
  const draft = useContext(DraftMediaContext);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [notice,setNotice] = useState('');
  async function upload(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || busy) return;
    if (draft && !draft.revisionId) return;
    if (draft && !draft.beginUpload()) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const image = await compressImage(file);
      let url;
      if (draft) {
        if (storageBucket !== 'content-assets') throw new Error('Unexpected storage bucket.');
        const { data, error } = await supabase.auth.getUser();
        if (error || !data.user) throw new Error('Sign in again.');
        const path = `drafts/${data.user.id}/${draft.revisionId}/${crypto.randomUUID()}.webp`;
        const result = await supabase.storage.from(storageBucket).upload(path,image,{upsert:false,contentType:'image/webp',cacheControl:'31536000'});
        if (result.error) throw new Error(result.error.message);
        url = supabase.storage.from(storageBucket).getPublicUrl(path).data.publicUrl;
      } else {
        url = await adminService.uploadFile(new File([image], `${crypto.randomUUID()}.webp`, {type:'image/webp'}));
      }
      onChange(url);
      setNotice(`Uploaded WebP: ${Math.ceil(image.size/1024)} KB (source ${Math.ceil(file.size/1024)} KB). Save your content to keep the URL.`);
    } catch (e) { setError(e instanceof Error ? e.message : 'Upload failed.'); }
    finally { setBusy(false); if (draft) draft.endUpload(); }
  }
  return <div className="upload-field">
    <label>{label} URL<input value={value ?? ''} onChange={e=>onChange(e.target.value)} placeholder="https://..." disabled={busy}/></label>
    <label className="upload-button">{busy?'Compressing / uploading…':'Choose image'}<input type="file" accept="image/png,image/jpeg,image/webp,image/avif" onChange={upload} disabled={busy} hidden/></label>
    {draft && <small>New images are public assets in a unique draft path. Save draft to attach the image.</small>}
    {typeof value==='string' && /^https:\/\//i.test(value) && <img className="revision-media-preview" src={value} alt="Current learning image" referrerPolicy="no-referrer" style={{maxWidth:'100%',maxHeight:240,objectFit:'contain'}}/>}
    {notice && <small role="status">{notice}</small>}{error && <small className="field-error" role="alert">{error}</small>}
  </div>;
}
