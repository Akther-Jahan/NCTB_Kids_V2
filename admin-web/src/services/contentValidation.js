function categoryLabel(category) {
  if (typeof category === "string") return category;
  return category?.label_bn ?? category?.label ?? category?.name ?? "";
}

function normalizedCategories(payload) {
  const values = Array.isArray(payload?.categories) ? payload.categories.map(categoryLabel) : [];
  return values.length >= 2 ? values : ["", ""];
}

function normalizedSortItems(payload) {
  const values = Array.isArray(payload?.items) ? payload.items : [];
  if (values.length >= 2) return values;
  return [
    { id: "missing", emoji: "", label: "", label_bn: "", target: "", category: "", image_url: "" },
    { id: "missing", emoji: "", label: "", label_bn: "", target: "", category: "", image_url: "" },
  ];
}

function sameItems(a, b) {
  const left = [...a].map(String).sort();
  const right = [...b].map(String).sort();
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function validatePuzzlePayload(payload) {
  const mode = payload?.mode ?? "missing_letter";
  const correct = String(payload?.correct_answer ?? "").trim();

  if (mode === "missing_letter") {
    const pattern = String(payload?.pattern ?? "").trim();
    const options = (Array.isArray(payload?.options) ? payload.options : []).map((x) => String(x ?? "").trim()).filter(Boolean);
    if (!pattern) return "Missing Letter: add the word/pattern before publishing.";
    if (!correct) return "Missing Letter: add the correct answer before publishing.";
    if (options.length < 2) return "Missing Letter: add at least 2 answer options.";
    if (!options.includes(correct)) return "Missing Letter: the correct answer must also be one of the options.";
    return "";
  }

  if (mode === "word_order" || mode === "ordering") {
    const words = (Array.isArray(payload?.words) ? payload.words : []).map((x) => String(x ?? "").trim()).filter(Boolean);
    const correctOrder = (Array.isArray(payload?.correct_order) ? payload.correct_order : []).map((x) => String(x ?? "").trim()).filter(Boolean);
    const label = mode === "ordering" ? "Ordering" : "Word Order";
    if (words.length < 2) return `${label}: add at least 2 tiles.`;
    if (correctOrder.length !== words.length) return `${label}: Correct order must contain the same number of items.`;
    if (!sameItems(words, correctOrder)) return `${label}: Correct order must use the same items as the tiles.`;
    return "";
  }

  if (mode === "category_sort") {
    const categories = normalizedCategories(payload).map((value) => value.trim()).filter(Boolean);
    const uniqueCategories = new Set(categories.map((value) => value.toLowerCase()));
    const items = normalizedSortItems(payload);
    if (categories.length < 2) return "Category Sort: add at least 2 categories.";
    if (uniqueCategories.size !== categories.length) return "Category Sort: category names must be unique.";
    if (items.length < 2) return "Category Sort: add at least 2 sortable items.";
    for (const [index, item] of items.entries()) {
      const label = String(item?.label ?? item?.label_bn ?? "").trim();
      const target = String(item?.target ?? item?.category ?? "").trim();
      if (!label && !item?.image_url && !item?.emoji) return `Category Sort: Item ${index + 1} needs text, emoji, or image.`;
      if (!target) return `Category Sort: choose a target category for Item ${index + 1}.`;
      if (!categories.includes(target)) return `Category Sort: Item ${index + 1} points to a category that no longer exists.`;
    }
    return "";
  }

  if (mode === "numeric_answer") {
    if (!String(payload?.prompt ?? "").trim()) return "Numeric Answer: add the question.";
    if (!correct) return "Numeric Answer: add the correct number.";
    if (!Number.isFinite(Number(correct))) return "Numeric Answer: the correct answer must be a number.";
    return "";
  }

  if (mode === "equation") {
    if (!String(payload?.expression ?? "").trim()) return "Equation: add the math expression.";
    if (!correct) return "Equation: add the correct answer.";
    return "";
  }

  if (mode === "missing_number") {
    if (!String(payload?.pattern ?? "").trim()) return "Missing Number: add the number pattern.";
    if (!correct) return "Missing Number: add the correct answer.";
    return "";
  }

  if (mode === "number_sequence") {
    if (!String(payload?.sequence_text ?? "").trim()) return "Number Sequence: add the sequence.";
    if (!correct) return "Number Sequence: add the missing/next number.";
    return "";
  }

  if (mode === "fill_blank") {
    if (!String(payload?.pattern ?? "").trim()) return "Fill in the Blank: add the sentence or expression with a blank.";
    if (!correct) return "Fill in the Blank: add the correct answer.";
    return "";
  }

  if (mode === "counting") {
    const quantity = Number(payload?.quantity ?? 0);
    if (!String(payload?.prompt ?? "").trim()) return "Counting: add the question.";
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) return "Counting: quantity must be between 1 and 50.";
    if (!correct) return "Counting: add the correct answer.";
    return "";
  }

  if (mode === "true_false") {
    if (!String(payload?.statement ?? "").trim()) return "True / False: add the statement.";
    if (payload?.correct_answer !== "true" && payload?.correct_answer !== "false") return "True / False: choose the correct answer.";
    return "";
  }

  return "Unknown puzzle mode.";
}

function legacyValidation(activityType, payload, title) {
  if (!String(title ?? "").trim()) return "Add an activity title before publishing.";
  if (activityType === "puzzle") return validatePuzzlePayload(payload);

  if (activityType === "story_snippet") {
    const slides = Array.isArray(payload?.slides) ? payload.slides : [];
    const usableSlides = slides.filter((slide) =>
      Boolean(
        String(slide?.text ?? slide?.text_bn ?? "").trim() ||
          String(slide?.speech ?? slide?.speech_bn ?? "").trim() ||
          String(slide?.image_url ?? "").trim(),
      ),
    );
    if (!usableSlides.length) return "Story / Guided Lesson: add at least one slide with text, voice text, or an image.";
  }

  if (activityType === "letter") {
    if (!String(payload?.letter ?? "").trim()) return "Letter / Symbol: add the letter or symbol before publishing.";
  }

  if (activityType === "snippet") {
    const lines = Array.isArray(payload?.lines) ? payload.lines : [];
    if (!lines.some((line) => String(line ?? "").trim())) return "Reading / Explanation: add at least one line.";
  }

  if (activityType === "word_build") {
    const letters = (Array.isArray(payload?.letters) ? payload.letters : [])
      .map((item) => String(item ?? "").trim())
      .filter(Boolean);
    if (!String(payload?.answer ?? "").trim()) return "Word Builder: add the correct word / answer.";
    if (letters.length < 2) return "Word Builder: add at least 2 letter or character tiles.";
  }

  if (activityType === "picture_choice") {
    const options = Array.isArray(payload?.options) ? payload.options : [];
    if (!String(payload?.question ?? "").trim()) return "Picture Choice: add the question.";
    if (options.length < 2) return "Picture Choice: add at least 2 options.";
    if (options.some((item) => !String(item?.label ?? item?.label_bn ?? "").trim() && !item?.image_url && !item?.emoji)) {
      return "Picture Choice: every option needs text, emoji, or image.";
    }
    const answer = payload?.answer === "" || payload?.answer == null ? NaN : Number(payload.answer);
    if (!Number.isInteger(answer) || answer < 0 || answer >= options.length) return "Picture Choice: choose a valid correct answer.";
  }

  if (activityType === "audio_lesson") {
    const items = Array.isArray(payload?.items) ? payload.items : [];
    if (!items.some((item) => String(item?.text ?? item?.text_bn ?? "").trim())) return "Listen & Repeat: add at least one sentence.";
  }

  if (activityType === "flashcard") {
    const cards = Array.isArray(payload?.cards) ? payload.cards : [];
    if (!cards.some((card) => String(card?.text ?? card?.word_bn ?? "").trim() || card?.image_url || card?.emoji)) return "Flashcards: add at least one card.";
  }

  if (activityType === "matching") {
    const pairs = Array.isArray(payload?.pairs) ? payload.pairs : [];
    if (pairs.length < 2) return "Matching: add at least 2 pairs.";
    for (const [index, pair] of pairs.entries()) {
      const leftReady = Boolean(String(pair?.left_text ?? pair?.word_bn ?? "").trim() || pair?.left_image_url);
      const rightReady = Boolean(String(pair?.right_text ?? "").trim() || pair?.right_image_url || pair?.image_url || pair?.emoji);
      if (!leftReady || !rightReady) return `Matching: Pair ${index + 1} needs content on both the left and right side.`;
    }
  }

  if (activityType === "tap") {
    const items = Array.isArray(payload?.items) ? payload.items : [];
    if (!String(payload?.prompt ?? "").trim()) return "Tap & Learn: add the prompt.";
    if (!items.length) return "Tap & Learn: add at least one tappable item.";
    if (items.some((item) => !String(item?.label ?? item?.label_bn ?? "").trim() && !item?.image_url && !item?.emoji)) {
      return "Tap & Learn: every item needs text, emoji, or image.";
    }
  }

  if (activityType === "drag_game") {
    const items = Array.isArray(payload?.items) ? payload.items : [];
    if (!String(payload?.prompt ?? "").trim()) return "Drag / Sort: add the prompt.";
    if (items.length < 2) return "Drag / Sort: add at least 2 items.";
    for (const [index, item] of items.entries()) {
      const visual = String(item?.label ?? item?.label_bn ?? "").trim() || item?.image_url || item?.emoji;
      if (!visual) return `Drag / Sort: Item ${index + 1} needs text, emoji, or image.`;
      if (!String(item?.target ?? "").trim()) return `Drag / Sort: Item ${index + 1} needs a target / group.`;
    }
  }

  if (activityType === "image_lesson" && !String(payload?.image_url ?? "").trim()) {
    return "Image Lesson: upload or add an image before publishing.";
  }

  if (activityType === "video_lesson" && !String(payload?.video_url ?? "").trim()) {
    return "Video Lesson: add the video URL before publishing.";
  }

  return "";
}


const text = v => String(v ?? "").trim();
const normalized = v => text(v).normalize("NFC").replace(/[০-৯]/g, d => String("০১২৩৪৫৬৭৮৯".indexOf(d))).replace(/\s+/g, " ").toLowerCase();
const array = v => Array.isArray(v) ? v : [];
const visual = item => [item?.label, item?.label_bn, item?.image_url, item?.emoji].some(v => text(v));
const duplicate = values => new Set(values).size !== values.length;
export function activityIssues(type, p, title, order) {
  const errors = [];
  if (!p || typeof p !== "object" || Array.isArray(p)) return ["Activity payload must be an object."];
  const legacy = legacyValidation(type, p, title);
  if (legacy) errors.push(legacy);
  if (order !== undefined && (!Number.isInteger(Number(order)) || Number(order) < 1)) errors.push("Order must be a positive integer.");
  for (const [key, min, max] of [["reward_xp",0,Infinity],["max_attempts",1,Infinity]]) {
    if (p[key] != null && (text(p[key]) === "" || !Number.isInteger(Number(p[key])) || Number(p[key]) < min || Number(p[key]) > max)) errors.push(`${key} must be an integer of at least ${min}.`);
  }
  if (type === "picture_choice") {
    const options = array(p.options);
    const keys = options.map(o => [normalized(o?.label || o?.label_bn),text(o?.image_url),text(o?.emoji)].join("|"));
    if (duplicate(keys)) errors.push("Picture Choice: duplicate visible options.");
  }
  if (type === "word_build") {
    const tiles = array(p.letters).map(normalized).filter(Boolean);
    let target = normalized(p.answer).replace(/\s/g, "");
    const counts = new Map();
    for (const c of tiles.join("").replace(/\s/g,"")) counts.set(c,(counts.get(c)||0)+1);
    for (const c of target) counts.set(c,(counts.get(c)||0)-1);
    if ([...counts.values()].some(n=>n<0)) errors.push("Word Builder: tiles do not contain all characters of the answer.");
  }
  if (type === "story_snippet" && array(p.slides).some(s => ![s?.text,s?.text_bn,s?.speech,s?.speech_bn,s?.image_url].some(v=>text(v)))) errors.push("Story: remove or fill empty slides.");
  if (type === "audio_lesson" && array(p.items).some(i => !text(i?.text) && !text(i?.text_bn))) errors.push("Listen & Repeat: every item needs speaking text.");
  if (type === "flashcard" && array(p.cards).some(c=>![c?.text,c?.word_bn,c?.image_url,c?.emoji].some(v=>text(v)))) errors.push("Flashcards: remove or fill empty cards.");
  if (type === "puzzle" && p.mode === "missing_letter" && duplicate(array(p.options).map(normalized).filter(Boolean))) errors.push("Puzzle: duplicate answer options.");
  if (type === "puzzle" && p.mode === "counting" && normalized(p.correct_answer) !== String(Number(p.quantity))) errors.push("Counting: correct answer must equal the displayed quantity.");
  return [...new Set(errors)];
}
export function quizIssues(question, options) {
  const errors=[];
  if (!text(question)) errors.push("Question is required.");
  if (!Array.isArray(options) || options.length<2 || options.length>6) errors.push("Quiz needs 2–6 options.");
  const rows=array(options);
  if (rows.some(o=>!text(o?.labelBn))) errors.push("Every option needs a label.");
  if (rows.filter(o=>o?.isCorrect===true).length!==1) errors.push("Select exactly one correct answer.");
  if (duplicate(rows.map(o=>[normalized(o?.labelBn),text(o?.imageUrl)].join("|")))) errors.push("Quiz contains duplicate visible options.");
  return errors;
}
