BEGIN;
CREATE OR REPLACE FUNCTION public.save_revision_metadata(
 p_revision_id uuid, p_expected_version integer, p_title_bn text,
 p_title_en text, p_summary_bn text, p_summary_en text
) RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $function$
DECLARE r public.chapter_revisions%ROWTYPE;
BEGIN
 r := private.require_revision_access(p_revision_id);
 IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id=auth.uid() AND role::text='content_creator') OR r.created_by IS DISTINCT FROM auth.uid() THEN
  RAISE EXCEPTION 'Content Manager access required' USING ERRCODE='42501';
 END IF;
 IF r.status NOT IN ('draft','changes_requested') OR r.version IS DISTINCT FROM p_expected_version THEN
  RAISE EXCEPTION 'Draft locked or version changed. Reload draft';
 END IF;
 IF NOT EXISTS (SELECT 1 FROM public.chapters WHERE id=r.chapter_id AND status IN ('draft','published')) THEN RAISE EXCEPTION 'Chapter unavailable'; END IF;
 IF nullif(btrim(p_title_bn),'') IS NULL OR length(btrim(p_title_bn))>200 OR length(btrim(p_title_en))>200 OR length(btrim(p_summary_bn))>4000 OR length(btrim(p_summary_en))>4000 THEN RAISE EXCEPTION 'Invalid chapter metadata'; END IF;
 UPDATE public.chapter_revisions SET title_bn=btrim(p_title_bn),title_en=nullif(btrim(p_title_en),''),summary_bn=nullif(btrim(p_summary_bn),''),summary_en=nullif(btrim(p_summary_en),''),version=version+1,updated_at=now() WHERE id=r.id RETURNING * INTO r;
 RETURN jsonb_build_object('success',true,'version',r.version,'title_bn',r.title_bn,'title_en',r.title_en,'summary_bn',r.summary_bn,'summary_en',r.summary_en);
END;$function$;
REVOKE ALL ON FUNCTION public.save_revision_metadata(uuid,integer,text,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_revision_metadata(uuid,integer,text,text,text,text) TO authenticated;
CREATE OR REPLACE FUNCTION public.publish_chapter_revision(p_revision_id uuid, p_expected_version integer)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET lock_timeout TO '5s'
AS $function$
DECLARE
 r public.chapter_revisions%ROWTYPE;
 c public.chapters%ROWTYPE;
 a public.revision_activities%ROWTYPE;
 old_a public.lesson_activities%ROWTYPE;
 v_spare integer;
 v_key text;
 v_role text;
 v_count integer;
 v_metadata_changed boolean;
 v_metadata_only boolean;
 v_prefix constant text := 'https://tbhkihpwjijbjkhrjjuc.supabase.co/storage/v1/object/public/content-assets/';
 v_url text;
 v_path text;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Authentication required' USING ERRCODE='42501'; END IF;
 SELECT role::text INTO v_role FROM public.profiles WHERE id=auth.uid() FOR SHARE;
 IF v_role IS DISTINCT FROM 'admin' THEN RAISE EXCEPTION 'Admin access required' USING ERRCODE='42501'; END IF;
 r := private.require_revision_access(p_revision_id);
 IF r.status <> 'approved' THEN RAISE EXCEPTION 'Only approved revisions can be published'; END IF;
 IF p_expected_version IS DISTINCT FROM r.version THEN RAISE EXCEPTION 'Revision changed. Refresh before publishing'; END IF;
 -- Short transaction-wide locks prevent concurrent live curriculum writes during this initial publish.
 LOCK TABLE public.chapters, public.lesson_activities, public.quiz_questions, public.quiz_options, private.quiz_answer_keys IN SHARE ROW EXCLUSIVE MODE;
 SELECT * INTO c FROM public.chapters WHERE id=r.chapter_id FOR UPDATE;
 IF NOT FOUND OR c.status NOT IN ('draft','published') THEN RAISE EXCEPTION 'Chapter unavailable'; END IF;
 IF ((r.base_snapshot -> 'chapter') - 'updated_at'::text)
        IS DISTINCT FROM
        (to_jsonb(c) - 'updated_at'::text) THEN RAISE EXCEPTION 'Live chapter changed after draft creation'; END IF;
 IF
        (
            SELECT coalesce(
                jsonb_agg(
                    item - 'updated_at'
                    ORDER BY (item->>'id')::uuid
                ),
                '[]'::jsonb
            )
            FROM jsonb_array_elements(
                r.base_snapshot->'activities'
            ) AS t(item)
        )
        IS DISTINCT FROM
        (
            SELECT coalesce(
                jsonb_agg(
                    to_jsonb(x) - 'updated_at'
                    ORDER BY x.id
                ),
                '[]'::jsonb
            )
            FROM public.lesson_activities x
            WHERE x.chapter_id = c.id
        )

 OR (
            SELECT COALESCE(
                jsonb_agg(
                    item - 'updated_at'::text
                    ORDER BY (item->>'id')::uuid
                ),
                '[]'::jsonb
            )
            FROM jsonb_array_elements(
                r.base_snapshot->'questions'
            ) AS t(item)
        )
        IS DISTINCT FROM
        (
            SELECT COALESCE(
                jsonb_agg(
                    to_jsonb(x) - 'updated_at'::text
                    ORDER BY x.id
                ),
                '[]'::jsonb
            )
            FROM public.quiz_questions x
            WHERE x.chapter_id=c.id
        )
 OR r.base_snapshot->'options' IS DISTINCT FROM coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.id) FROM public.quiz_options x JOIN public.quiz_questions q ON q.id=x.question_id WHERE q.chapter_id=c.id),'[]'::jsonb)
 OR r.base_snapshot->'answer_keys' IS DISTINCT FROM coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.question_id) FROM private.quiz_answer_keys x JOIN public.quiz_questions q ON q.id=x.question_id WHERE q.chapter_id=c.id),'[]'::jsonb)
 THEN RAISE EXCEPTION 'Live curriculum changed after draft creation'; END IF;
 IF NOT EXISTS (SELECT 1 FROM public.staff_chapter_assignments s JOIN public.profiles p ON p.id=s.user_id WHERE s.user_id=r.created_by AND s.chapter_id=c.id AND p.role::text='content_creator' FOR SHARE OF s,p) THEN RAISE EXCEPTION 'Manager assignment is no longer active'; END IF;


    IF nullif(btrim(r.title_bn),'') IS NULL OR length(r.title_bn)>200 OR length(r.title_en)>200 OR length(r.summary_bn)>4000 OR length(r.summary_en)>4000 THEN
        RAISE EXCEPTION 'Invalid chapter metadata';
    END IF;
    v_metadata_changed := (r.title_bn,r.title_en,r.summary_bn,r.summary_en) IS DISTINCT FROM (c.title_bn,c.title_en,c.summary_bn,c.summary_en);
    IF r.cover_url IS DISTINCT FROM c.cover_url THEN

        IF c.status::text <> 'draft' THEN
            RAISE EXCEPTION
                'Cover editing is limited to unpublished chapters';
        END IF;

        IF r.cover_url IS NOT NULL THEN

            IF left(r.cover_url,length(v_prefix)) <> v_prefix THEN
                RAISE EXCEPTION 'Invalid cover image URL';
            END IF;

            v_path := substr(
                r.cover_url,
                length(v_prefix)+1
            );

            IF v_path !~ '^drafts/[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}[.]webp$'
               OR split_part(v_path,'/',2)
                  IS DISTINCT FROM r.created_by::text
               OR split_part(v_path,'/',3)
                  IS DISTINCT FROM r.id::text
            THEN
                RAISE EXCEPTION
                    'Invalid cover image path';
            END IF;

            PERFORM 1
            FROM storage.objects
            WHERE bucket_id = 'content-assets'
              AND name = v_path
              AND metadata->>'mimetype' = 'image/webp'
            FOR SHARE;

            IF NOT FOUND THEN
                RAISE EXCEPTION
                    'Cover image missing or invalid';
            END IF;

        END IF;

    END IF;


 -- Preserve all original quiz rows and correct-answer mappings; accept only new draft questions.
 IF EXISTS (SELECT 1 FROM public.revision_quiz_questions q LEFT JOIN public.quiz_questions l ON l.id=q.original_question_id AND l.chapter_id=c.id WHERE q.revision_id=r.id AND q.original_question_id IS NOT NULL AND (l.id IS NULL OR q.id<>l.id OR (q.activity_id,q.order_index,q.question_bn,q.question_en,q.explanation_bn,q.explanation_en,q.image_url,q.status) IS DISTINCT FROM (l.activity_id,l.order_index,l.question_bn,l.question_en,l.explanation_bn,l.explanation_en,l.image_url,l.status)))
 OR (SELECT count(*) FROM public.revision_quiz_questions WHERE revision_id=r.id AND original_question_id IS NOT NULL)<>(SELECT count(*) FROM public.quiz_questions WHERE chapter_id=c.id)
 OR EXISTS (SELECT 1 FROM public.revision_quiz_options o JOIN public.revision_quiz_questions q ON q.revision_id=o.revision_id AND q.id=o.question_id LEFT JOIN public.quiz_options l ON l.id=o.original_option_id LEFT JOIN private.quiz_answer_keys k ON k.question_id=l.question_id WHERE o.revision_id=r.id AND q.original_question_id IS NOT NULL AND (l.id IS NULL OR o.id<>l.id OR (o.question_id,o.option_order,o.label_bn,o.label_en,o.image_url,o.is_correct) IS DISTINCT FROM (l.question_id,l.option_order,l.label_bn,l.label_en,l.image_url,coalesce(l.id=k.correct_option_id,false))))
 OR (SELECT count(*) FROM public.revision_quiz_options o JOIN public.revision_quiz_questions q ON q.revision_id=o.revision_id AND q.id=o.question_id WHERE o.revision_id=r.id AND q.original_question_id IS NOT NULL)<>(SELECT count(*) FROM public.quiz_options o JOIN public.quiz_questions q ON q.id=o.question_id WHERE q.chapter_id=c.id)
 THEN RAISE EXCEPTION 'Existing quiz changes or deletion are not supported'; END IF;
 -- Validate new question IDs, order, activity references and options before writing anything.
 IF EXISTS (SELECT 1 FROM public.revision_quiz_questions q WHERE q.revision_id=r.id AND q.original_question_id IS NULL AND (
 q.status<>'draft' OR nullif(btrim(q.question_bn),'') IS NULL
 OR EXISTS(SELECT 1 FROM public.quiz_questions l WHERE l.id=q.id OR (l.chapter_id=c.id AND l.order_index=q.order_index))
 OR (q.activity_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.revision_activities a3 WHERE a3.revision_id=r.id AND a3.id=q.activity_id AND a3.status IN ('published','draft')))
 OR (SELECT count(*) FROM public.revision_quiz_options o WHERE o.revision_id=r.id AND o.question_id=q.id) NOT BETWEEN 2 AND 6
 OR (SELECT count(*) FROM public.revision_quiz_options o WHERE o.revision_id=r.id AND o.question_id=q.id AND o.is_correct)<>1
 )) THEN RAISE EXCEPTION 'Invalid new quiz question, order, activity or correct answer'; END IF;
 IF EXISTS(SELECT 1 FROM public.revision_quiz_options o JOIN public.revision_quiz_questions q ON q.revision_id=o.revision_id AND q.id=o.question_id WHERE o.revision_id=r.id AND q.original_question_id IS NULL AND (o.original_option_id IS NOT NULL OR EXISTS(SELECT 1 FROM public.quiz_options l WHERE l.id=o.id) OR coalesce(nullif(btrim(o.label_bn),''),nullif(btrim(o.label_en),''),nullif(btrim(o.image_url),'')) IS NULL)) THEN RAISE EXCEPTION 'Invalid new quiz option'; END IF;
 FOR v_url IN
 SELECT nullif(btrim(q.image_url),'') FROM public.revision_quiz_questions q WHERE q.revision_id=r.id AND q.original_question_id IS NULL
 UNION ALL
 SELECT nullif(btrim(o.image_url),'') FROM public.revision_quiz_options o JOIN public.revision_quiz_questions q ON q.revision_id=o.revision_id AND q.id=o.question_id WHERE o.revision_id=r.id AND q.original_question_id IS NULL
 LOOP
 IF v_url IS NOT NULL AND (left(v_url,length(v_prefix))<>v_prefix OR NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='content-assets' AND name=substr(v_url,length(v_prefix)+1))) THEN RAISE EXCEPTION 'Quiz image missing or invalid'; END IF;
 END LOOP;
 IF EXISTS (SELECT 1 FROM public.lesson_activities l WHERE l.chapter_id=c.id AND NOT EXISTS (SELECT 1 FROM public.revision_activities x WHERE x.revision_id=r.id AND x.original_activity_id=l.id AND x.id=l.id)) THEN RAISE EXCEPTION 'Live activity deletion is not supported'; END IF;
 SELECT count(*) INTO v_count FROM public.revision_activities WHERE revision_id=r.id;
 IF v_count=0 THEN RAISE EXCEPTION 'No activities to publish'; END IF;
 -- Metadata-only revisions must not promote intentionally hidden activities.
 v_metadata_only := c.status='published' AND v_metadata_changed AND r.cover_url IS NOT DISTINCT FROM c.cover_url
   AND NOT EXISTS (SELECT 1 FROM public.revision_quiz_questions WHERE revision_id=r.id AND original_question_id IS NULL)
   AND NOT EXISTS (SELECT 1 FROM public.revision_activities x LEFT JOIN public.lesson_activities l ON l.id=x.original_activity_id AND l.chapter_id=c.id
       WHERE x.revision_id=r.id AND (l.id IS NULL OR x.id<>l.id OR
       (x.order_index,x.activity_type,x.title_bn,x.title_en,x.instruction_bn,x.instruction_en,x.payload,x.status)
       IS DISTINCT FROM (l.order_index,l.activity_type,l.title_bn,l.title_en,l.instruction_bn,l.instruction_en,l.payload,l.status)));
 IF v_metadata_only THEN
   UPDATE public.chapters SET title_bn=r.title_bn,title_en=r.title_en,summary_bn=r.summary_bn,summary_en=r.summary_en,updated_at=now() WHERE id=c.id;
   UPDATE public.chapter_revisions SET status='published',version=version+1,published_at=now(),updated_at=now() WHERE id=r.id RETURNING * INTO r;
   INSERT INTO public.revision_review_events(revision_id,actor_id,action) VALUES(r.id,auth.uid(),'published');
   RETURN jsonb_build_object('success',true,'status',r.status,'version',r.version,'activities_published',0,'new_quiz_questions',0,'metadata_only',true);
 END IF;
 IF v_metadata_changed AND EXISTS (
   SELECT 1 FROM public.revision_activities x JOIN public.lesson_activities l ON l.id=x.original_activity_id AND l.chapter_id=c.id
   WHERE x.revision_id=r.id AND l.status='draft' AND
   (x.title_bn,x.title_en,x.instruction_bn,x.instruction_en,x.payload) IS NOT DISTINCT FROM
   (l.title_bn,l.title_en,l.instruction_bn,l.instruction_en,l.payload)
 ) THEN RAISE EXCEPTION 'Metadata and content changes would publish existing unchanged drafts. Submit these changes separately.'; END IF;
 FOR a IN SELECT * FROM public.revision_activities WHERE revision_id=r.id ORDER BY order_index LOOP
   IF a.original_activity_id IS NOT NULL THEN
     SELECT * INTO old_a FROM public.lesson_activities WHERE id=a.original_activity_id AND chapter_id=c.id;
     IF NOT FOUND OR a.id<>old_a.id OR a.activity_type<>old_a.activity_type OR a.status<>old_a.status THEN RAISE EXCEPTION 'Invalid original activity mapping'; END IF;
     IF old_a.status <> 'draft'
        AND (a.title_bn,a.title_en,a.instruction_bn,a.instruction_en,a.payload)
        IS NOT DISTINCT FROM
        (old_a.title_bn,old_a.title_en,old_a.instruction_bn,old_a.instruction_en,old_a.payload)
        THEN CONTINUE; END IF;
     IF old_a.status NOT IN ('draft','published') THEN
            RAISE EXCEPTION
                'Editing archived activities is not supported';
        END IF;
   ELSE
     IF a.status<>'draft' OR EXISTS(SELECT 1 FROM public.lesson_activities WHERE id=a.id) THEN RAISE EXCEPTION 'Invalid new activity'; END IF;
   END IF;
   IF a.activity_type::text NOT IN ('story_snippet','letter','snippet','word_build','picture_choice','flashcard','matching','tap','drag_game','audio_lesson','image_lesson','video_lesson','puzzle') THEN RAISE EXCEPTION 'Unsupported changed activity type'; END IF;
   IF coalesce(nullif(btrim(a.title_bn),''),nullif(btrim(a.title_en),'')) IS NULL THEN RAISE EXCEPTION 'Every changed activity needs a title'; END IF;
   IF jsonb_typeof(a.payload) IS DISTINCT FROM 'object' OR octet_length(a.payload::text)>1048576 THEN RAISE EXCEPTION 'Invalid activity payload'; END IF;
   v_key := CASE a.activity_type::text WHEN 'flashcard' THEN 'cards' WHEN 'story_snippet' THEN 'slides' WHEN 'snippet' THEN 'lines' WHEN 'word_build' THEN 'letters' WHEN 'matching' THEN 'pairs' WHEN 'picture_choice' THEN 'options' WHEN 'tap' THEN 'items' WHEN 'drag_game' THEN 'items' WHEN 'audio_lesson' THEN 'items' ELSE NULL END;
   IF v_key IS NOT NULL THEN
     IF jsonb_typeof(a.payload->v_key) IS DISTINCT FROM 'array' THEN RAISE EXCEPTION 'Missing activity content: %',v_key; END IF;
     IF jsonb_array_length(a.payload->v_key)<(CASE WHEN a.activity_type::text IN ('word_build','matching','picture_choice','drag_game') THEN 2 ELSE 1 END) THEN RAISE EXCEPTION 'Insufficient activity content: %',v_key; END IF;
   END IF;
   v_key := CASE a.activity_type::text WHEN 'image_lesson' THEN 'image_url' WHEN 'video_lesson' THEN 'video_url' WHEN 'letter' THEN 'letter' WHEN 'word_build' THEN 'answer' WHEN 'picture_choice' THEN 'question' WHEN 'tap' THEN 'prompt' WHEN 'drag_game' THEN 'prompt' ELSE NULL END;
   IF v_key IS NOT NULL AND nullif(btrim(a.payload->>v_key),'') IS NULL THEN RAISE EXCEPTION 'Missing activity content: %',v_key; END IF;
   -- Check every image_url field, including nested cards and pairs.
   FOR v_url IN SELECT value #>> '{}' FROM jsonb_path_query(a.payload, 'strict $.** ? (@.type() == "object").keyvalue() ? (@.key like_regex "(^|_)image_url$").value') AS t(value) WHERE jsonb_typeof(value)='string' AND btrim(value #>> '{}')<>'' LOOP
     IF left(v_url,length(v_prefix))<>v_prefix THEN RAISE EXCEPTION 'Use an NCTB Storage image URL'; END IF;
     v_path:=substr(v_url,length(v_prefix)+1);
     IF NOT EXISTS(SELECT 1 FROM storage.objects WHERE bucket_id='content-assets' AND name=v_path) THEN RAISE EXCEPTION 'Learning image missing'; END IF;
   END LOOP;
 END LOOP;
 -- Move existing rows to unused positive positions first, avoiding unique order collisions.
 SELECT coalesce(max(order_index),0) INTO v_spare FROM (SELECT order_index FROM public.lesson_activities WHERE chapter_id=c.id UNION ALL SELECT order_index FROM public.revision_activities WHERE revision_id=r.id) z;
 IF v_spare+v_count>32767 THEN RAISE EXCEPTION 'Insufficient spare order indexes'; END IF;
 FOR old_a IN SELECT * FROM public.lesson_activities WHERE chapter_id=c.id ORDER BY id LOOP
   v_spare:=v_spare+1;
   UPDATE public.lesson_activities SET order_index=v_spare WHERE id=old_a.id;
 END LOOP;
 UPDATE public.lesson_activities l SET order_index=a2.order_index,title_bn=a2.title_bn,title_en=a2.title_en,instruction_bn=a2.instruction_bn,instruction_en=a2.instruction_en,payload=a2.payload,
        status=CASE
            WHEN l.status='draft'
                 AND a2.status='draft'
            THEN 'published'::public.publication_status
            ELSE l.status
        END,
        updated_at=now()
 FROM public.revision_activities a2 WHERE a2.revision_id=r.id AND a2.original_activity_id=l.id AND l.chapter_id=c.id;
 INSERT INTO public.lesson_activities(id,chapter_id,order_index,activity_type,title_bn,title_en,instruction_bn,instruction_en,payload,status,created_by)
 SELECT id,c.id,order_index,activity_type,title_bn,title_en,instruction_bn,instruction_en,payload,'published'::public.publication_status,r.created_by
 FROM public.revision_activities WHERE revision_id=r.id AND original_activity_id IS NULL;
 -- Insert new quiz questions only. Correct answers are never exposed through public options.
 INSERT INTO public.quiz_questions(id,chapter_id,activity_id,order_index,question_bn,question_en,explanation_bn,explanation_en,image_url,status,created_by)
 SELECT q.id,c.id,q.activity_id,q.order_index,q.question_bn,q.question_en,q.explanation_bn,q.explanation_en,q.image_url,'published'::public.publication_status,r.created_by FROM public.revision_quiz_questions q WHERE q.revision_id=r.id AND q.original_question_id IS NULL;
 INSERT INTO public.quiz_options(id,question_id,option_order,label_bn,label_en,image_url,is_correct)
 SELECT o.id,o.question_id,o.option_order,o.label_bn,o.label_en,o.image_url,false FROM public.revision_quiz_options o JOIN public.revision_quiz_questions q ON q.revision_id=o.revision_id AND q.id=o.question_id WHERE o.revision_id=r.id AND q.original_question_id IS NULL;
 INSERT INTO private.quiz_answer_keys(question_id,correct_option_id)
 SELECT o.question_id,o.id FROM public.revision_quiz_options o JOIN public.revision_quiz_questions q ON q.revision_id=o.revision_id AND q.id=o.question_id WHERE o.revision_id=r.id AND q.original_question_id IS NULL AND o.is_correct;
 UPDATE public.chapters SET status='published',cover_url=r.cover_url,title_bn=r.title_bn,title_en=r.title_en,summary_bn=r.summary_bn,summary_en=r.summary_en,updated_at=now() WHERE id=c.id;
 UPDATE public.chapter_revisions SET status='published',version=version+1,published_at=now(),updated_at=now() WHERE id=r.id RETURNING * INTO r;
 INSERT INTO public.revision_review_events(revision_id,actor_id,action) VALUES(r.id,auth.uid(),'published');
 RETURN jsonb_build_object('success',true,'status',r.status,'version',r.version,'activities_published',v_count,'new_quiz_questions',(SELECT count(*) FROM public.revision_quiz_questions WHERE revision_id=r.id AND original_question_id IS NULL));
END;
$function$;

COMMIT;
