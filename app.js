(() => {
  "use strict";

  const sentenceExamples = Array.isArray(window.SENTENCES) ? window.SENTENCES : [];
  const paragraphExamples = Array.isArray(window.PARAGRAPHS) ? window.PARAGRAPHS : [];
  const PREGENERATED_AUDIO_ROOT = "./audio/tts/en-US-RyanPiper";
  const PREGENERATED_AUDIO_LIMIT = 600;
  const GEMINI_PARAGRAPH_AUDIO_ROOT = "./audio/tts/gemini-paragraphs";
  const GEMINI_PARAGRAPH_MALE_AUDIO_ROOT = "./audio/tts/gemini-paragraphs-male";
  const GEMINI_PARAGRAPH_AUDIO_LIMIT = 900;
  const GEMINI_PARAGRAPH_MALE_AUDIO_LIMIT = 1200;
  const START_INDEX_STORAGE_KEY = "english-flow-practice-start-index-v2";
  const PARAGRAPH_START_INDEX_STORAGE_KEY = START_INDEX_STORAGE_KEY + "-paragraphs";
  const PRACTICE_MODE_STORAGE_KEY = "english-flow-practice-mode-v1";

  function readPracticeMode() {
    try {
      return window.localStorage.getItem(PRACTICE_MODE_STORAGE_KEY) === "paragraphs"
        ? "paragraphs"
        : "sentences";
    } catch {
      return "sentences";
    }
  }

  function rememberPracticeMode(mode) {
    try {
      window.localStorage.setItem(PRACTICE_MODE_STORAGE_KEY, mode);
    } catch {
      // Storage may be unavailable without affecting the current practice session.
    }
  }

  let practiceMode = readPracticeMode();
  let sentences = practiceMode === "paragraphs" ? paragraphExamples : sentenceExamples;

  function activeStartIndexStorageKey() {
    return practiceMode === "paragraphs"
      ? PARAGRAPH_START_INDEX_STORAGE_KEY
      : START_INDEX_STORAGE_KEY;
  }

  function randomUnit() {
    if (window.crypto && typeof window.crypto.getRandomValues === "function") {
      const values = new Uint32Array(1);
      window.crypto.getRandomValues(values);
      return values[0] / 4294967296;
    }
    return Math.random();
  }

  function randomIndexFromPool(indexes, excludeIndexes = []) {
    const pool = Array.isArray(indexes)
      ? indexes.filter((index) => Number.isInteger(index))
      : [];
    if (!pool.length) {
      return -1;
    }
    const excluded = new Set(
      Array.isArray(excludeIndexes) ? excludeIndexes : [excludeIndexes]
    );
    const candidates = pool.filter((index) => !excluded.has(index));
    const available = candidates.length ? candidates : pool;
    return available[
      Math.min(
        available.length - 1,
        Math.floor(randomUnit() * available.length)
      )
    ];
  }

  function randomSentenceIndex(excludeIndexes = []) {
    if (sentences.length <= 1) {
      return 0;
    }
    return randomIndexFromPool(
      sentences.map((_, index) => index),
      excludeIndexes
    );
  }

  function readLastStartIndex() {
    try {
      const stored = Number.parseInt(window.localStorage.getItem(activeStartIndexStorageKey()), 10);
      return Number.isInteger(stored) && stored >= 0 && stored < sentences.length ? stored : -1;
    } catch {
      return -1;
    }
  }

  function rememberStartIndex(index) {
    try {
      window.localStorage.setItem(activeStartIndexStorageKey(), String(index));
    } catch {
      // Private browsing or a restricted storage policy should not block practice.
    }
  }

  function getInitialSentenceIndex() {
    const preselected = practiceMode === "sentences"
      ? Number(window.__INITIAL_SENTENCE_INDEX__)
      : -1;
    if (
      Number.isInteger(preselected) &&
      preselected > 0 &&
      preselected < sentences.length
    ) {
      rememberStartIndex(preselected);
      return preselected;
    }

    const stored = readLastStartIndex();
    const index = randomSentenceIndex([0, stored]);
    rememberStartIndex(index);
    return index;
  }

  const initialSentenceIndex = getInitialSentenceIndex();
  const sentenceHeading = document.getElementById("sentence-heading");
  const sentenceCount = document.getElementById("sentence-count");
  const sentenceModeButton = document.getElementById("sentence-mode-button");
  const paragraphModeButton = document.getElementById("paragraph-mode-button");
  const flowDescription = document.getElementById("flow-description");
  const flowNote = document.getElementById("flow-note");
  const recordedOnlyToggle = document.getElementById("recorded-only-toggle");
  const recordedOnlyStatus = document.getElementById("recorded-only-status");
  const recordedOnlyEmpty = document.getElementById("recorded-only-empty");
  const recordedPlayAllButton = document.getElementById("recorded-play-all-button");
  const recordedPlayAllStatus = document.getElementById("recorded-play-all-status");
  const modelPlayAllButton = document.getElementById("model-play-all-button");
  const modelPlayAllStatus = document.getElementById("model-play-all-status");
  const showAllButton = document.getElementById("show-all-button");
  const sentenceNumber = document.getElementById("sentence-number");
  const tipsList = document.getElementById("tips-list");
  const flowExample = document.getElementById("flow-example");
  const vowelAdviceList = document.getElementById("vowel-advice-list");
  const speakButton = document.getElementById("speak-button");
  const nextButton = document.getElementById("next-button");
  const recordButton = document.getElementById("record-button");
  const playSequenceButton = document.getElementById("play-sequence-button");
  const deleteRecordingButton = document.getElementById("delete-recording-button");
  const recordingAudio = document.getElementById("recording-audio");
  const recordingStatus = document.getElementById("recording-status");
  const recordingBadge = document.getElementById("recording-badge");
  const voiceStatus = document.getElementById("voice-status");
  const narrationAudio = document.getElementById("narration-audio");
  const installButton = document.getElementById("install-button");

  const functionWords = new Set([
    "a", "an", "the", "am", "is", "are", "was", "were", "be", "been",
    "being", "to", "of", "and", "or", "but", "for", "from", "in", "on",
    "at", "with", "can", "could", "will", "would", "do", "does", "did",
    "that", "this", "than", "as", "if", "it", "i", "my", "our", "we",
    "you", "they", "some", "more", "not", "so", "how", "when", "what",
    "who", "which", "their", "there", "here", "by", "into", "about",
    "after", "before", "while", "should", "must", "may", "might", "have", "has", "had"
  ]);

  // Sentence highlighting follows English sentence stress: content words are
  // prominent, while articles, pronouns, auxiliaries, conjunctions, and
  // prepositions remain unhighlighted. Keep this separate from functionWords,
  // which is also used by the advice generator's three-word focus selection.
  const stressFunctionWords = new Set([
    "a", "an", "the",
    "am", "is", "are", "was", "were", "be", "been", "being",
    "do", "does", "did", "have", "has", "had", "having",
    "can", "could", "will", "would", "shall", "should", "may", "might", "must",
    "to", "of", "and", "or", "but", "nor", "yet",
    "in", "on", "at", "by", "for", "with", "from", "about", "into", "onto", "over", "under",
    "after", "before", "between", "through", "during", "without", "within", "against",
    "around", "among", "toward", "towards", "upon", "per", "via", "off",
    "i", "me", "my", "mine", "you", "your", "yours", "he", "him", "his", "she", "her", "hers",
    "it", "its", "we", "us", "our", "ours", "they", "them", "their", "theirs",
    "this", "that", "these", "those",
    "if", "unless", "whether", "because", "although", "though", "while", "as", "than",
    "there", "here", "not", "when", "where", "what", "who", "whom", "which", "whose", "how", "why",
    "i'm", "you're", "he's", "she's", "it's", "we're", "they're",
    "i've", "you've", "we've", "they've",
    "i'd", "you'd", "he'd", "she'd", "we'd", "they'd",
    "i'll", "you'll", "he'll", "she'll", "we'll", "they'll",
    "don't", "doesn't", "didn't", "isn't", "aren't", "wasn't", "weren't",
    "haven't", "hasn't", "hadn't", "can't", "couldn't", "won't", "wouldn't",
    "shouldn't", "mustn't", "mightn't", "let's"
  ]);

  const wordTips = {
    individual: {
      label: "Individual",
      text: "アクセントは -vi-。前半を強くしすぎず、後半の -ual は力を抜いて「インディ・VI・ジュル」と流します。"
    },
    experiences: {
      label: "experiences",
      text: "ex- は弱く、-spe- を強くします。最後の -s は母音を足さず、短い /z/ を添えて閉じます。"
    },
    different: {
      label: "different",
      text: "「ディファレント」と3音節にせず、中央を弱めた2音節感覚で /DIFF-rənt/。語尾の t は破裂させすぎません。"
    },
    general: {
      label: "general",
      text: "gen- を強く、真ん中を弱くして「ジェンラル」。日本語の4拍を均等に並べないのがコツです。"
    },
    trends: {
      label: "trends",
      text: "語尾に「オ」を足さず、/dz/ を子音だけで閉じます。tr- は t と r を分けず、一息で出します。"
    }
  };

  const state = {
    index: initialSentenceIndex,
    recordedOnly: false,
    recordedSentenceIds: new Set(),
    recordedOnlyLoading: true,
    recordedOnlyError: "",
    recordedSequenceRecords: null,
    voices: [],
    selectedVoice: null,
    deferredInstall: null,
    narrationAudio: null,
    narrationToken: 0,
    speechUtterance: null,
    speechCancel: null,
    sequenceToken: 0,
    sequencePlaying: false,
    sequenceMode: "",
    sequenceCancel: null,
    recording: {
      recorder: null,
      stream: null,
      chunks: [],
      sentenceId: null,
      startedAt: 0,
      mimeType: "",
      pending: false,
      saving: false,
      objectUrl: null,
      blob: null,
      loadToken: 0
    }
  };

  function escapeHtml(value) {
    return String(value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function tokenize(text) {
    return String(text).match(/[A-Za-z]+(?:['’][A-Za-z]+)?/g) || [];
  }

  function normalizeStressWord(word) {
    return String(word)
      .trim()
      .replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, "")
      .toLowerCase();
  }

  function extractContentWords(text) {
    const words = tokenize(text)
      .map(normalizeStressWord)
      .filter(Boolean)
      .filter((word) => !stressFunctionWords.has(word));

    return [...new Set(words)];
  }

  function renderHighlightedSentence(sentenceText, stressWords) {
    const stressSet = new Set(stressWords.map(normalizeStressWord));
    const tokenPattern = /[A-Za-z]+(?:['’][A-Za-z]+)?/g;
    let output = "";
    let cursor = 0;
    let match;

    while ((match = tokenPattern.exec(sentenceText))) {
      output += escapeHtml(sentenceText.slice(cursor, match.index));
      const token = match[0];
      output += stressSet.has(normalizeStressWord(token))
        ? '<span class="stress-word">' + escapeHtml(token) + "</span>"
        : escapeHtml(token);
      cursor = match.index + token.length;
    }

    return output + escapeHtml(sentenceText.slice(cursor));
  }

  function buildTips(text, index) {
    if (index === 296) {
      return [
        {
          label: "Individual",
          text: "「インディヴィジュアル」と音節を均等にせず、-vi- を一番強くします。後半は力を抜いて「ジュル」のように短く流します。"
        },
        {
          label: "experiences",
          text: "ex- は低く弱く入り、-spe- を強くします。語尾の -s に「イズ」と母音を足さず、短い /z/ で終えます。"
        },
        {
          label: "different / general",
          text: "different は「ディファレント」と3音節にせず、中央を弱めた2音節感覚で。general は gen- を強くして「ジェンラル」と流します。"
        },
        {
          label: "trends",
          text: "tr- は t と r を別々にせず一息で出し、語尾に「オ」を足しません。最後は /dz/ の子音で止めます。"
        },
        {
          label: "文全体の流れ",
          text: "can be は弱く短い「クン・ビー」。different の t は破裂させず from の f へつなぎ、内容語 Individual / experiences / different / general / trends を山にします。"
        }
      ];
    }

    const words = tokenize(text);
    const tips = [];
    const seen = new Set();

    for (const word of words) {
      const key = word.toLowerCase();
      if (wordTips[key] && !seen.has(key)) {
        tips.push(wordTips[key]);
        seen.add(key);
      }
      if (tips.length >= 2) {
        break;
      }
    }

    const firstWord = words[0] ? words[0].toLowerCase() : "";
    if (/[th]/i.test(text) && tips.length < 4) {
      tips.push({
        label: "th の音",
        text: "th は t や d と分けず、舌先を軽く歯の間に出して息を通します。語頭以外では力みすぎず短く。"
      });
    }
    if (words.some((word) => /s$|es$|ed$/i.test(word)) && tips.length < 4) {
      tips.push({
        label: "語尾の子音",
        text: "語尾の s / z / d に日本語の母音を足さず、最後の子音を短く閉じます。次の語があればそのままつなげます。"
      });
    }
    if (words.some((word) => /r/i.test(word)) && tips.length < 4) {
      tips.push({
        label: "r の音",
        text: "r は日本語のラ行のように弾かず、舌先をどこにも付けずに口の奥で響かせます。"
      });
    }
    if (tips.length < 3) {
      tips.push({
        label: "強勢と弱形",
        text: "名詞・動詞・形容詞などの内容語を少し強くし、a / to / and などの機能語は短く弱く読んで、文の山を作ります。"
      });
    }
    if (tips.length < 4) {
      tips.push({
        label: firstWord ? firstWord : "文のリズム",
        text: "最初から最後まで同じ強さで読まず、意味の中心になる語を一拍長くします。単語間の小さな隙間をなくして一息で言ってみましょう。"
      });
    }

    return tips.slice(0, 4);
  }

  const weakForms = {
    a: "a は /ə/ の短い曖昧母音にして、一拍にしません",
    an: "an は /ən/ のように短くし、「アン」を強く伸ばしません",
    the: "the は子音の前なら /ðə/、母音の前なら /ði/ とし、「ザ／ジー」を長くしません",
    to: "to は /tə/ に弱め、独立した「トゥ」という一拍にしません",
    and: "and は /ən/ または /n/ に縮め、前後の語を止めずにつなぎます",
    can: "can は通常 /kən/ に弱め、疑問や対比で強調するときだけ /kæn/ にします",
    of: "of は /əv/ に弱め、「オブ」と母音を二つ並べません",
    for: "for は /fər/ に弱め、強調しない限り「フォー」と長くしません",
    from: "from は /frəm/ に近づけ、強調しない限り母音を長くしません",
    are: "are は /ər/ に弱め、前の語と一つの流れにします",
    was: "was は /wəz/ に弱め、「ワズ」を強く区切りません",
    were: "were は /wər/ に弱め、前後の語を滑らかにつなぎます",
    have: "have は /həv/ に弱め、文中で「ハヴ」を強く打ちません",
    has: "has は /həz/ に弱め、語尾の z を短く添えます",
    had: "had は /həd/ に弱め、語尾の d に「ドゥ」を足しません",
    could: "could は /kəd/ に弱め、語尾の l を独立した母音にしません",
    would: "would は /wəd/ に弱め、語尾の d を短く閉じます",
    should: "should は /ʃəd/ に弱め、「シュッド」を一音ずつ区切りません",
    will: "will は /wəl/ に弱め、語尾の l を軽く添えます",
    do: "do は文中では /də/ に弱め、強調しない限り「ドゥ」を長くしません",
    does: "does は /dəz/ に弱め、最後の z を短く添えます"
  };

  const pronunciationPatterns = [
    {
      label: "th の音",
      matches: /th/i,
      text: "th は t や d、日本語の「ス／ズ」に置き換えません。舌先を上下の歯の間にほんの少し出し、/θ/ は息だけ、/ð/ は声を添えます。舌を引いたらすぐ後ろの母音へ移り、舌先を出したまま止めないでください。"
    },
    {
      label: "子音の連続",
      matches: /[bcdfghjklmnpqrstvwxyz]{2}/i,
      text: "隣り合う子音の間に「ウ」「オ」「ア」などの母音を挿入しません。前の子音を短く閉じ、口の形を次の子音へ直接移します。日本語の「ト・レ」「ンド・ズ」のように拍を分けないことが重要です。"
    },
    {
      label: "r の音",
      matches: /r/i,
      text: "r は日本語のラ行のように舌先を弾きません。舌先を上あごにつけず、少し後ろへ引いたまま口の奥を響かせ、次の母音へ滑らかに移ります。"
    },
    {
      label: "l の音",
      matches: /l/i,
      text: "l は日本語のラ行で代用せず、舌先を上の前歯のすぐ後ろへ一瞬だけ触れます。語末の l では「ル」という母音を足さず、舌を置いたまま音を閉じます。"
    },
    {
      label: "f / v の音",
      matches: /[fv]/i,
      text: "f と v は下唇を上の前歯に軽く触れさせます。f は息だけ、v は声を添え、「フ」「ブ」と母音を加えず、触れた場所から次の母音へ直行してください。"
    },
    {
      label: "w の音",
      matches: /w/i,
      text: "w は最初に唇をすぼめ、その形を一瞬でほどいて次の母音へ移します。「ウ」を独立した一拍にせず、唇の動きだけを先に置いてください。"
    },
    {
      label: "ch / sh / j",
      matches: /(?:ch|sh|j)/i,
      text: "ch・sh・j は日本語の「チ／シ／ジ」と同じ長さにしません。摩擦や破裂を短く保ち、直後の母音へ一気に移って、音の間に余分な「イ」を挟まないでください。"
    },
    {
      label: "ng の音",
      matches: /ng/i,
      text: "ng は最後に「グ」を足しません。舌の奥を上あごの奥へ近づけて鼻に響かせ、そのまま閉じます。次に子音が来る場合も「ング」と一拍にしないでください。"
    }
  ];

  const detailedWordGuides = {
    individual: {
      label: "Individual",
      text: "「インディヴィジュアル」と日本語の拍を均等に並べません。最初の in-di- は小さく速く、アクセントの -vi- だけを少し高く長くします。最後の -dual は「ジュ・アル」と二拍にせず、/dʒ/ から弱い母音へ流して「ジュル」に近く短く収めます。"
    },
    experiences: {
      label: "experiences",
      text: "ex- を「エックス」と独立させず /ɪk/ と軽く始め、-spe- を文中の山にします。/sp/ の間に「ス・ピ」と母音を挿入せず、後半の -ences も「エン・セズ」と伸ばしません。複数語尾 /ɪz/ は短く添え、語末で「イズ」を一拍にしないでください。"
    },
    different: {
      label: "different",
      text: "「ディ・ファ・レ・ン・ト」と拍を増やさず、最初の DIF- を強く、中央の /ə/ を弱くして二つのまとまりで言います。最後の t は「ト」と母音を足さず、舌先で息を止めるだけにし、次の語があればすぐつなぎます。"
    },
    general: {
      label: "general",
      text: "「ジェ・ネ・ラ・ル」と四拍にせず、GEN- を強く、-er- を曖昧母音に弱め、最後を「ラル／ル」と短く流します。/dʒ/ を「ジー」と長く引っ張らず、舌を一度だけ上あご近くへ寄せて次の母音へ移ります。"
    },
    trends: {
      label: "trends",
      text: "語頭の /tr/ を「ト・レ」と分けず、舌先を軽く止めてすぐ r の響きへ移ります。/ndz/ は「ンド・ズ」と三拍にせず、n から d、z までを一まとまりにし、最後に「ウ／オ」を足さず子音で閉じます。"
    }
  };

  function uniqueWords(words) {
    return words.filter((word, index) => words.findIndex((candidate) =>
      candidate.toLowerCase() === word.toLowerCase()
    ) === index);
  }

  function formatWords(words) {
    return words.map((word) => "“" + word + "”").join("、");
  }

  function riskScore(word) {
    const lower = word.toLowerCase();
    let score = Math.max(0, lower.length - 3);
    if (/[bcdfghjklmnpqrstvwxyz]{2}/i.test(lower)) score += 3;
    if (/[fvrlw]/i.test(lower)) score += 2;
    if (/th/i.test(lower)) score += 2;
    if (/(?:s|es|ed|ing)$/i.test(lower)) score += 2;
    if (/[aeiouy]{2}/i.test(lower)) score += 1;
    return score;
  }

  function genericWordGuide(word) {
    const lower = word.toLowerCase();
    const ending = /(s|es|ed|ing)$/i.test(lower)
      ? "語尾を「ス／ズ／ド／イング」と独立した一拍にせず、最後の子音を短く閉じます。"
      : "語末に「ウ」「オ」「ア」などを足さず、最後の子音で音を閉じます。";
    const cluster = /[bcdfghjklmnpqrstvwxyz]{2}/i.test(lower)
      ? "子音が続く箇所は間に母音を入れず、口の形を次の子音へ直接移します。"
      : "母音を一つずつ同じ長さで読まず、強い母音と弱い曖昧母音の差をつけます。";
    return {
      label: word,
      text: "“" + word + "”は日本語の拍に分解せず、最も強くする部分を一つ決めて残りを短く弱めます。" + cluster + ending
    };
  }

  function buildSpeechChunks(words) {
    const chunks = [];
    for (let i = 0; i < words.length; i += 3) {
      const chunk = words.slice(i, i + 3);
      if (chunk.length) chunks.push(chunk.join(" "));
    }
    return chunks;
  }

  function buildSentenceAnalysis(words) {
    const contentWords = words.filter((word) => !functionWords.has(word.toLowerCase()));
    const focusWords = uniqueWords(contentWords.length ? contentWords : words)
      .sort((a, b) => riskScore(b) - riskScore(a))
      .slice(0, 3);
    const weakWords = uniqueWords(words.filter((word) => weakForms[word.toLowerCase()]));
    const chunks = buildSpeechChunks(words);
    return { focusWords, weakWords, chunks };
  }

  function buildDetailedTips(text) {
    const words = tokenize(text);
    const analysis = buildSentenceAnalysis(words);
    const tips = [];
    const usedLabels = new Set();

    function add(tip) {
      if (!tip || usedLabels.has(tip.label)) return;
      tips.push(tip);
      usedLabels.add(tip.label);
    }

    analysis.focusWords
      .sort((a, b) => {
        const aKey = a.toLowerCase();
        const bKey = b.toLowerCase();
        return (detailedWordGuides[bKey] ? 1 : 0) - (detailedWordGuides[aKey] ? 1 : 0);
      })
      .slice(0, 2)
      .forEach((word) => {
        add(detailedWordGuides[word.toLowerCase()] || genericWordGuide(word));
      });

    pronunciationPatterns
      .filter((candidate) => candidate.matches.test(text))
      .slice(0, 2)
      .forEach(add);

    if (analysis.weakWords.length) {
      const weakWord = analysis.weakWords[0];
      add({
        label: "弱形とリンキング",
        text: weakForms[weakWord.toLowerCase()] + "。その語だけで止めず、次の内容語へ子音や息を渡します。“" + weakWord + "”を独立した一拍にせず、前後を一息でつないでください。"
      });
    } else {
      add({
        label: "母音を足さない",
        text: "単語の終わりや子音の間に日本語の「ウ」「オ」「ア」を足しません。口を開いたまま次の語へ進まず、語末の子音を短く閉じてから次の音へ移します。"
      });
    }

    add({
      label: "文のまとまり",
      text: analysis.chunks.map((chunk) => "“" + chunk + "”").join(" ／ ") +
        " のように、内容語を中心に意味のまとまりごとに一息で読みます。単語ごとに停止せず、まとまりの最後だけを軽く区切ってください。"
    });
    add({
      label: "強勢の置き方",
      text: formatWords(analysis.focusWords.length ? analysis.focusWords : words.slice(0, 2)) +
        "を文の山にします。それ以外の語は少し短くし、文全体を同じ音量・同じ長さで読まないことで、カタカナの均等なリズムを崩します。"
    });
    add({
      label: "仕上げ練習",
      text: "まず上の重点語だけを、母音を足さずにゆっくり確認します。次に弱い語を間へ差し込み、最後に文を一息で録音してください。聞き返すときは、語末の「ウ／オ」と単語ごとの停止が残っていないかを確認します。"
    });

    return tips.slice(0, 7);
  }

  function mergeOpeningTips(tips) {
    if (!Array.isArray(tips) || tips.length < 2) return tips;

    const [first, , ...rest] = tips;
    if (!first) return tips;

    // Advice 1 is authored as the concise, sentence-specific opening tip.
    // Keep it intact and omit the legacy second block to avoid duplicated guidance.
    return [first, ...rest];
  }

function buildFlow(text, index, stressWords = [], isParagraphSentence = false) {
  if (practiceMode === "paragraphs" && !isParagraphSentence) {
    const paragraphSentences = String(text).match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [];
    if (paragraphSentences.length > 1) {
      return paragraphSentences
        .map((part) => (
          '<span class="paragraph-flow-sentence">' +
          buildFlow(part.trim(), index, stressWords, true) +
          "</span>"
        ))
        .join("");
    }
  }

  const renderFlowChunk = (chunk, strong = false) => {
    const className = strong ? "flow-chunk strong" : "flow-chunk";
    const content = stressWords.length
      ? renderHighlightedSentence(chunk, stressWords)
      : escapeHtml(chunk);
    return '<span class="' + className + '">' + content + "</span>";
  };

    if (practiceMode === "sentences" && index === 296) {
      return [
        renderFlowChunk("Individual experiences", true),
        '<span class="flow-arrow" aria-hidden="true">／</span>',
        renderFlowChunk("can be"),
        '<span class="flow-arrow" aria-hidden="true">／</span>',
        renderFlowChunk("different", true),
        '<span class="flow-arrow" aria-hidden="true">／</span>',
        renderFlowChunk("from"),
        '<span class="flow-arrow" aria-hidden="true">／</span>',
        renderFlowChunk("general trends.", true)
      ].join(" ");
    }

    const words = tokenize(text);
    if (words.length <= 5) {
      return renderFlowChunk(text, true);
    }

    const breakAt = Math.max(2, Math.ceil(words.length / 2));
    const first = words.slice(0, breakAt).join(" ");
    const second = words.slice(breakAt).join(" ");
    return [
      renderFlowChunk(first, true),
      '<span class="flow-arrow" aria-hidden="true">／</span>',
    renderFlowChunk(second)
    ].join(" ");
  }

  function currentSentence() {
    return sentences[state.index] || null;
  }

  function getVisibleSentenceIndexes() {
    if (!state.recordedOnly) {
      return sentences.map((_, index) => index);
    }
    return sentences.reduce((indexes, sentence, index) => {
      if (state.recordedSentenceIds.has(String(sentence.id))) {
        indexes.push(index);
      }
      return indexes;
    }, []);
  }

  function formatRecordingDuration(milliseconds) {
    const seconds = Math.max(1, Math.round(milliseconds / 1000));
    const minutes = Math.floor(seconds / 60);
    const remainder = seconds % 60;
    return minutes
      ? minutes + "分" + String(remainder).padStart(2, "0") + "秒"
      : seconds + "秒";
  }

  function selectRecordingMimeType() {
    const candidates = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/mp4",
      "audio/ogg;codecs=opus"
    ];
    if (!window.MediaRecorder || typeof window.MediaRecorder.isTypeSupported !== "function") {
      return "";
    }
    return candidates.find((type) => window.MediaRecorder.isTypeSupported(type)) || "";
  }

  function setRecordingStatus(message) {
    if (recordingStatus) {
      recordingStatus.textContent = message;
    }
  }

  function updateRecordedOnlyUi() {
    const visibleCount = getVisibleSentenceIndexes().length;
    const busy = Boolean(
      state.recording &&
      (state.recording.recorder || state.recording.pending || state.recording.saving)
    );
    if (recordedOnlyToggle) {
      recordedOnlyToggle.checked = state.recordedOnly;
      recordedOnlyToggle.disabled = state.recordedOnlyLoading || busy;
      recordedOnlyToggle.setAttribute(
        "aria-checked",
        String(state.recordedOnly)
      );
    }
    if (recordedOnlyStatus) {
      if (state.recordedOnlyLoading) {
        recordedOnlyStatus.textContent = "録音を確認中…";
      } else if (state.recordedOnlyError) {
        recordedOnlyStatus.textContent = state.recordedOnlyError;
      } else {
        recordedOnlyStatus.textContent = `${visibleCount}件`;
      }
    }
    if (recordedOnlyEmpty) {
      recordedOnlyEmpty.hidden = !(
        state.recordedOnly &&
        !state.recordedOnlyLoading &&
        visibleCount === 0
      );
    }
    updateRecordedPlayAllUi();
    updateModelPlayAllUi();
  }

  function getRecordedSentenceIndexes() {
    const recordedIds = state.recordedSentenceIds;
    return sentences
      .map((sentence, index) => ({ sentence, index }))
      .filter(({ sentence }) => recordedIds.has(String(sentence.id)))
      .map(({ index }) => index)
      .sort((a, b) => a - b);
  }

  function updateRecordedPlayAllUi() {
    if (!recordedPlayAllButton) {
      return;
    }
    const indexes = getRecordedSentenceIndexes();
    const playingAll = state.sequencePlaying && state.sequenceMode === "all";
    const busy = Boolean(
      state.recording &&
      (state.recording.recorder || state.recording.pending || state.recording.saving)
    );
    recordedPlayAllButton.disabled =
      state.recordedOnlyLoading ||
      (!playingAll && (indexes.length === 0 || busy || state.sequencePlaying));
    recordedPlayAllButton.textContent = playingAll
      ? "再生を停止"
      : "録音済みの例文をすべて連続再生";
    if (recordedPlayAllStatus) {
      if (state.recordedOnlyLoading) {
        recordedPlayAllStatus.textContent = "録音済みの例文を確認中…";
      } else if (state.recordedOnlyError) {
        recordedPlayAllStatus.textContent = state.recordedOnlyError;
      } else if (!indexes.length) {
        recordedPlayAllStatus.textContent = "録音済みの例文がありません。";
      } else if (!playingAll) {
        recordedPlayAllStatus.textContent =
          `録音済みの例文を${indexes.length}件、番号順に再生します。`;
      }
    }
  }

  function updateModelPlayAllUi() {
    if (!modelPlayAllButton) {
      return;
    }
    const indexes = getVisibleSentenceIndexes();
    const playingAll =
      state.sequencePlaying && state.sequenceMode === "model-all";
    const busy = Boolean(
      state.recording &&
      (state.recording.recorder || state.recording.pending || state.recording.saving)
    );
    modelPlayAllButton.disabled =
      state.recordedOnlyLoading ||
      (!playingAll && (indexes.length === 0 || busy || state.sequencePlaying));
    modelPlayAllButton.textContent = playingAll
      ? "再生を停止"
      : "モデル音声だけをランダム順に各2回再生";
    if (modelPlayAllStatus) {
      if (state.recordedOnlyLoading) {
        modelPlayAllStatus.textContent = "再生できる例文を確認中…";
      } else if (!indexes.length) {
        modelPlayAllStatus.textContent = state.recordedOnly
          ? "録音済みの例文がありません。"
          : "再生できる例文がありません。";
      } else if (!playingAll) {
        modelPlayAllStatus.textContent =
          indexes.length +
          "文をランダム順に、モデル音声だけで各2回再生します。";
      }
    }
  }

  async function loadRecordedSentenceIds() {
    if (
      !window.PRONUNCIATION_RECORDINGS ||
      typeof window.PRONUNCIATION_RECORDINGS.listIds !== "function"
    ) {
      state.recordedOnlyLoading = false;
      state.recordedSequenceRecords = [];
      state.recordedOnlyError = "録音データを確認できません。";
      updateRecordedOnlyUi();
      render();
      return;
    }

    state.recordedOnlyLoading = true;
    state.recordedOnlyError = "";
    state.recordedSequenceRecords = null;
    updateRecordedOnlyUi();
    try {
      const [ids, records] = await Promise.all([
        window.PRONUNCIATION_RECORDINGS.listIds(),
        getRecordedSequenceRecords(),
      ]);
      const sentenceIds = new Set(
        sentences.map((sentence) => String(sentence.id))
      );
      state.recordedSentenceIds = new Set(
        (Array.isArray(ids) ? ids : [])
          .map((id) => String(id))
          .filter((id) => sentenceIds.has(id))
      );
      state.recordedSequenceRecords = Array.isArray(records) ? records : [];
    } catch {
      state.recordedSentenceIds = new Set();
      state.recordedSequenceRecords = [];
      state.recordedOnlyError = "録音データの確認に失敗しました。";
    } finally {
      state.recordedOnlyLoading = false;
      updateRecordedOnlyUi();
      render();
    }
  }

  function setRecordedOnly(enabled) {
    state.recordedOnly = Boolean(enabled);
    const visibleIndexes = getVisibleSentenceIndexes();
    if (
      state.recordedOnly &&
      visibleIndexes.length &&
      !visibleIndexes.includes(state.index)
    ) {
      state.index = randomIndexFromPool(visibleIndexes);
      rememberStartIndex(state.index);
    }
    updateRecordedOnlyUi();
    render();
  }

  function releaseRecordingUrl() {
    if (state.recording.objectUrl) {
      URL.revokeObjectURL(state.recording.objectUrl);
      state.recording.objectUrl = null;
    }
  }

  function clearRecordingAudio() {
    cancelRecordingModelSequence();
    state.recording.blob = null;
    releaseRecordingUrl();
    if (!recordingAudio) {
      updateRecordingControls();
      return;
    }
    recordingAudio.pause();
    recordingAudio.removeAttribute("src");
    recordingAudio.load();
    recordingAudio.hidden = true;
    if (recordingBadge) {
      recordingBadge.hidden = true;
    }
    if (deleteRecordingButton) {
      deleteRecordingButton.hidden = true;
    }
    updateRecordingControls();
  }

  function updateRecordingControls() {
    const active =
      state.recording.recorder &&
      state.recording.recorder.state === "recording";
    const sequenceBusy = state.sequencePlaying;
    const busy = Boolean(
      active || state.recording.pending || state.recording.saving || sequenceBusy
    );
    const visibleIndexes = getVisibleSentenceIndexes();
    const hasSentence =
      Boolean(currentSentence()) &&
      (!state.recordedOnly || visibleIndexes.includes(state.index));
    if (recordButton) {
      recordButton.disabled =
        !hasSentence ||
        state.recording.pending ||
        state.recording.saving ||
        sequenceBusy;
      recordButton.classList.toggle("is-recording", Boolean(active));
      recordButton.innerHTML = active
        ? '<span aria-hidden="true">■</span>停止して保存'
        : state.recording.saving
          ? "保存しています…"
          : '<span aria-hidden="true">●</span>録音を開始';
    }
    if (speakButton) {
      speakButton.disabled = !hasSentence || sequenceBusy;
    }
    if (nextButton) {
      nextButton.disabled = !hasSentence || busy || visibleIndexes.length < 2;
    }
    if (deleteRecordingButton) {
      deleteRecordingButton.disabled = !hasSentence || busy;
    }
    if (playSequenceButton) {
      playSequenceButton.hidden = !hasSavedRecording();
      const currentSequence =
        state.sequencePlaying && state.sequenceMode === "current";
      playSequenceButton.disabled =
        !hasSentence ||
        (state.sequencePlaying && !currentSequence) ||
        (!state.sequencePlaying &&
          (active || state.recording.pending || state.recording.saving));
      playSequenceButton.textContent = currentSequence
        ? "再生を停止"
        : "録音→モデル音声";
    }
    updateRecordedOnlyUi();
  }

  function showSavedRecording(record) {
    if (!record || !record.blob || !recordingAudio) {
      return;
    }
    state.recording.blob = record.blob;
    releaseRecordingUrl();
    state.recording.objectUrl = URL.createObjectURL(record.blob);
    recordingAudio.src = state.recording.objectUrl;
    recordingAudio.hidden = false;
    if (recordingBadge) {
      recordingBadge.hidden = false;
    }
    if (deleteRecordingButton) {
      deleteRecordingButton.hidden = false;
    }
    const duration = record.durationMs
      ? "（" + formatRecordingDuration(record.durationMs) + "）"
      : "";
    setRecordingStatus("保存済み" + duration + "。再生して確認できます。");
  }

  async function refreshRecording() {
    const token = ++state.recording.loadToken;
    clearRecordingAudio();
    const sentence = currentSentence();
    if (!sentence) {
      return;
    }
    if (!window.PRONUNCIATION_RECORDINGS) {
      setRecordingStatus("このブラウザでは録音保存を利用できません。");
      updateRecordingControls();
      return;
    }
    setRecordingStatus("録音データを確認しています…");
    try {
      const record = await window.PRONUNCIATION_RECORDINGS.get(sentence.id);
      if (token !== state.recording.loadToken) {
        return;
      }
      if (record) {
        showSavedRecording(record);
        updateRecordingControls();
        return;
      }
      setRecordingStatus("この例文の録音はまだありません。");
    } catch {
      if (token === state.recording.loadToken) {
        setRecordingStatus("録音の読み込みに失敗しました。");
      }
    }
    updateRecordingControls();
  }

  function stopRecordingStream() {
    if (state.recording.stream) {
      state.recording.stream.getTracks().forEach((track) => track.stop());
      state.recording.stream = null;
    }
  }

  async function finishRecording(recorder) {
    if (state.recording.recorder !== recorder) {
      return;
    }
    const blob = new Blob(state.recording.chunks, {
      type: recorder.mimeType || state.recording.mimeType || "audio/webm"
    });
    const sentenceId = state.recording.sentenceId;
    const durationMs = performance.now() - state.recording.startedAt;
    stopRecordingStream();
    state.recording.recorder = null;
    state.recording.chunks = [];
    state.recording.sentenceId = null;
    state.recording.startedAt = 0;
    state.recording.mimeType = "";
    if (!blob.size || sentenceId == null || !window.PRONUNCIATION_RECORDINGS) {
      state.recording.saving = false;
      setRecordingStatus("録音データを取得できませんでした。");
      updateRecordingControls();
      return;
    }
    try {
      await window.PRONUNCIATION_RECORDINGS.save({
        sentenceId,
        blob,
        durationMs,
        mimeType: blob.type
      });
      state.recordedSentenceIds.add(String(sentenceId));
      state.recording.saving = false;
      updateRecordedOnlyUi();
      if (currentSentence() && String(currentSentence().id) === String(sentenceId)) {
        await refreshRecording();
      } else {
        updateRecordingControls();
      }
    } catch {
      state.recording.saving = false;
      setRecordingStatus("録音の保存に失敗しました。ブラウザの空き容量を確認してください。");
      updateRecordingControls();
    }
  }

  function startRecording() {
    if (state.recording.pending || state.recording.saving || state.recording.recorder) {
      return;
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
      setRecordingStatus("このブラウザでは録音に対応していません。");
      return;
    }
    const sentence = currentSentence();
    if (!sentence) {
      return;
    }
    state.recording.pending = true;
    setRecordingStatus("マイクの使用を許可してください。");
    updateRecordingControls();
    navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    }).then((stream) => {
      const current = currentSentence();
      if (!current || String(current.id) !== String(sentence.id)) {
        stream.getTracks().forEach((track) => track.stop());
        state.recording.pending = false;
        updateRecordingControls();
        return;
      }
      const mimeType = selectRecordingMimeType();
      let recorder;
      try {
        recorder = mimeType
          ? new MediaRecorder(stream, { mimeType })
          : new MediaRecorder(stream);
      } catch (error) {
        stream.getTracks().forEach((track) => track.stop());
        throw error;
      }
      state.recording.pending = false;
      state.recording.recorder = recorder;
      state.recording.stream = stream;
      state.recording.chunks = [];
      state.recording.sentenceId = String(sentence.id);
      state.recording.startedAt = performance.now();
      state.recording.mimeType = recorder.mimeType || mimeType;
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data && event.data.size) {
          state.recording.chunks.push(event.data);
        }
      });
      recorder.addEventListener("error", () => {
        stopRecordingStream();
        state.recording.recorder = null;
        state.recording.pending = false;
        state.recording.saving = false;
        setRecordingStatus("録音中にエラーが発生しました。もう一度お試しください。");
        updateRecordingControls();
      });
      recorder.addEventListener("stop", () => finishRecording(recorder));
      recorder.start(250);
      setRecordingStatus("録音中です。話し終えたら「停止して保存」を押してください。");
      updateRecordingControls();
    }).catch((error) => {
      state.recording.pending = false;
      setRecordingStatus(error && error.name === "NotAllowedError"
        ? "マイクの使用が許可されませんでした。ブラウザの設定を確認してください。"
        : "マイクを利用できませんでした。");
      updateRecordingControls();
    });
  }

  function stopRecording() {
    const recorder = state.recording.recorder;
    if (!recorder || recorder.state !== "recording") {
      return;
    }
    state.recording.saving = true;
    setRecordingStatus("録音を保存しています…");
    updateRecordingControls();
    recorder.stop();
  }

  function toggleRecording() {
    if (state.recording.recorder && state.recording.recorder.state === "recording") {
      stopRecording();
    } else {
      startRecording();
    }
  }

  async function deleteCurrentRecording() {
    const sentence = currentSentence();
    if (!sentence || !window.PRONUNCIATION_RECORDINGS) {
      return;
    }
    if (!window.confirm("この例文の録音を削除しますか？")) {
      return;
    }
    state.recording.saving = true;
    setRecordingStatus("録音を削除しています…");
    updateRecordingControls();
    try {
      await window.PRONUNCIATION_RECORDINGS.remove(sentence.id);
      state.recordedSentenceIds.delete(String(sentence.id));
      state.recording.saving = false;
      updateRecordedOnlyUi();
      if (state.recordedOnly) {
        render();
      } else {
        clearRecordingAudio();
        setRecordingStatus("この例文の録音はまだありません。");
        updateRecordingControls();
      }
    } catch {
      state.recording.saving = false;
      setRecordingStatus("録音の削除に失敗しました。");
      updateRecordingControls();
    }
  }

  function render(options = {}) {
    const preserveSequence = Boolean(options.preserveSequence);
    if (!preserveSequence) {
      cancelRecordingModelSequence();
    }
    if (!sentences.length) {
      sentenceHeading.textContent = "例文を読み込めませんでした";
      return;
    }

    const visibleIndexes = getVisibleSentenceIndexes();
    if (state.recordedOnly && !visibleIndexes.length) {
      stopNarration();
      state.recording.loadToken += 1;
      sentenceHeading.textContent = "録音済みの例文はありません";
      sentenceCount.textContent = "0 / 0";
      sentenceNumber.textContent = "録音を保存すると、ここに表示されます";
      tipsList.innerHTML = "";
      if (vowelAdviceList) {
        vowelAdviceList.innerHTML = "";
      }
      flowExample.innerHTML = "";
      clearRecordingAudio();
      setRecordingStatus("保存した録音のある例文はまだありません。");
      updateRecordedOnlyUi();
      updateRecordingControls();
      return;
    }
    if (state.recordedOnly && !visibleIndexes.includes(state.index)) {
      state.index = randomIndexFromPool(visibleIndexes);
      rememberStartIndex(state.index);
    }

    const sentence = sentences[state.index];
    stopNarration();
    setNarrationSource(sentence);
    const authoredTips = window.PRONUNCIATION_TIPS && window.PRONUNCIATION_TIPS[sentence.id];
    const tips = mergeOpeningTips(authoredTips || buildDetailedTips(sentence.text));
    const stressWords = extractContentWords(sentence.text);

    sentenceHeading.innerHTML = stressWords.length
      ? renderHighlightedSentence(sentence.text, stressWords)
      : escapeHtml(sentence.text);
    sentenceHeading.classList.toggle("is-paragraph", practiceMode === "paragraphs");
    const visiblePosition = visibleIndexes.indexOf(state.index);
    const displayedPosition = state.recordedOnly
      ? visiblePosition + 1
      : state.index + 1;
    const displayedTotal = state.recordedOnly
      ? visibleIndexes.length
      : sentences.length;
    sentenceCount.textContent = displayedPosition + " / " + displayedTotal;
    sentenceNumber.textContent = practiceMode === "paragraphs"
      ? "段落 No. " + String(sentence.id).padStart(3, "0")
      : "No. " + String(sentence.id).padStart(3, "0");
    if (flowDescription) {
      flowDescription.textContent = practiceMode === "paragraphs"
        ? "段落を一文ずつ表示し、内容語を少し強く、機能語を短くつなげます。"
        : "内容語を少し強く、機能語を短くつなげます。";
    }
    if (flowNote) {
      flowNote.textContent = practiceMode === "paragraphs"
        ? "「／」で軽く区切り、文末ではひと呼吸置きながら、段落全体を自然につなげて読みましょう。"
        : "画面の「／」の位置で軽く区切り、意味のまとまりを保ちながら、単語を一つずつ同じ長さで読まないのがポイントです。";
    }
    updatePracticeModeUi();
    updateRecordedOnlyUi();

    tipsList.innerHTML = tips
      .map((tip) => {
        return "<li><strong>" + escapeHtml(tip.label) + "</strong><span>" + escapeHtml(tip.text) + "</span></li>";
      })
      .join("");

    if (vowelAdviceList) {
      const vowelAdvice = typeof buildVowelAdvice === "function"
        ? buildVowelAdvice(sentence.text)
        : [];
      vowelAdviceList.innerHTML = vowelAdvice.length
        ? vowelAdvice
            .map((item) => (
              '<article class="vowel-advice-item">' +
                '<div class="vowel-advice-word">' + escapeHtml(item.word) + '</div>' +
                '<div class="vowel-advice-meta">' +
                  escapeHtml(item.ipa) + " · " + escapeHtml(item.vowel) +
                '</div>' +
                '<p>' + escapeHtml(item.text) + '</p>' +
              '</article>'
            ))
            .join("")
        : '<p class="vowel-advice-empty">この文では、特に注意したい母音はありません。</p>';
    }

    flowExample.innerHTML = buildFlow(sentence.text, state.index, stressWords);
    if (!preserveSequence) {
      refreshRecording();
    }
    updateRecordingControls();
  }

  function nextSentence() {
    const visibleIndexes = getVisibleSentenceIndexes();
    if (
      visibleIndexes.length < 2 ||
      state.recording.pending ||
      state.recording.saving ||
      state.recording.recorder ||
      state.sequencePlaying
    ) {
      return;
    }

    cancelRecordingModelSequence();
    stopNarration();
    const nextIndex = randomIndexFromPool(visibleIndexes, state.index);
    if (nextIndex < 0) {
      return;
    }
    state.index = nextIndex;
    rememberStartIndex(nextIndex);
    render();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function updatePracticeModeUi() {
    [
      [sentenceModeButton, "sentences"],
      [paragraphModeButton, "paragraphs"],
    ].forEach(([button, mode]) => {
      if (!button) return;
      button.setAttribute("aria-pressed", String(practiceMode === mode));
      button.classList.toggle("is-active", practiceMode === mode);
    });
  }

  function switchPracticeMode(mode) {
    if (mode === practiceMode) return;
    if (![
      "sentences",
      "paragraphs",
    ].includes(mode)) return;
    if (
      state.recording.recorder ||
      state.recording.pending ||
      state.recording.saving
    ) {
      updateVoiceStatus("録音の保存が終わってから練習モードを切り替えてください。");
      return;
    }

    cancelRecordingModelSequence();
    stopNarration();
    practiceMode = mode;
    sentences = practiceMode === "paragraphs" ? paragraphExamples : sentenceExamples;
    rememberPracticeMode(practiceMode);
    state.recordedOnly = false;
    state.recordedSequenceRecords = null;
    state.index = randomSentenceIndex([0, readLastStartIndex()]);
    rememberStartIndex(state.index);
    if (recordedOnlyToggle) {
      recordedOnlyToggle.checked = false;
    }
    updatePracticeModeUi();
    render();
    void loadRecordedSentenceIds();
  }

  function updateVoiceStatus(message) {
    if (!voiceStatus) {
      return;
    }
    voiceStatus.textContent = message || "";
  }

  function getBrowserSpeechVoice() {
    const availableVoices = state.voices.length
      ? state.voices
      : typeof window.speechSynthesis === "object"
        ? window.speechSynthesis.getVoices()
        : [];
    if (typeof window.selectPreferredEnglishVoice === "function") {
      return window.selectPreferredEnglishVoice(availableVoices);
    }
    return (
      availableVoices.find((voice) => /^en-US/i.test(voice.lang)) ||
      availableVoices.find((voice) => /^en/i.test(voice.lang)) ||
      null
    );
  }

  function speakWithBrowserTts(sentence, token) {
    if (
      !("speechSynthesis" in window) ||
      typeof window.SpeechSynthesisUtterance !== "function"
    ) {
      updateVoiceStatus("英語音声を再生できませんでした。");
      const unavailable = Promise.reject(new Error("speech synthesis unavailable"));
      unavailable.catch(() => {});
      return unavailable;
    }

    let resolvePromise;
    let rejectPromise;
    let settled = false;
    const promise = new Promise((resolve, reject) => {
      resolvePromise = resolve;
      rejectPromise = reject;
    });
    const utterance = new window.SpeechSynthesisUtterance(sentence.text);
    const voice = getBrowserSpeechVoice();
    if (voice) {
      utterance.voice = voice;
    }
    utterance.lang = voice && voice.lang ? voice.lang : "en-US";
    utterance.rate = 0.88;
    utterance.pitch = 0.9;
    utterance.volume = 1;
    state.speechUtterance = utterance;
    const finish = (error) => {
      if (settled) {
        return;
      }
      settled = true;
      if (state.speechUtterance === utterance) {
        state.speechUtterance = null;
      }
      if (state.speechCancel === promise.cancel) {
        state.speechCancel = null;
      }
      if (token === state.narrationToken) {
        updateVoiceStatus(
          error
            ? "英語音声を再生できませんでした。"
            : "英語音声の再生が完了しました"
        );
      }
      if (error) {
        rejectPromise(error);
      } else {
        resolvePromise();
      }
    };
    utterance.onstart = () => {
      if (token === state.narrationToken) {
        updateVoiceStatus("英語音声を再生中");
      }
    };
    utterance.onend = () => finish();
    utterance.onerror = () => finish(new Error("speech playback failed"));
    promise.cancel = () => finish(new Error("speech playback cancelled"));
    state.speechCancel = promise.cancel;
    window.speechSynthesis.speak(utterance);
    return promise;
  }

  function getNarrationAudioUrl(sentence) {
    if (!sentence) return "";
    if (sentence.id > GEMINI_PARAGRAPH_AUDIO_LIMIT && sentence.id <= GEMINI_PARAGRAPH_MALE_AUDIO_LIMIT) {
      return GEMINI_PARAGRAPH_MALE_AUDIO_ROOT + "/" + String(sentence.id) + ".mp3";
    }
    if (sentence.id > PREGENERATED_AUDIO_LIMIT && sentence.id <= GEMINI_PARAGRAPH_AUDIO_LIMIT) {
      return GEMINI_PARAGRAPH_AUDIO_ROOT + "/" + String(sentence.id) + ".mp3";
    }
    if (sentence.id > PREGENERATED_AUDIO_LIMIT) return "";
    return PREGENERATED_AUDIO_ROOT + "/" + String(sentence.id).padStart(3, "0") + ".mp3";
  }

  function setNarrationSource(sentence) {
    if (!narrationAudio || !sentence) {
      return;
    }

    const url = getNarrationAudioUrl(sentence);
    narrationAudio.preload = "auto";
    if (!url) {
      narrationAudio.removeAttribute("src");
      delete narrationAudio.dataset.audioUrl;
      narrationAudio.load();
      return;
    }
    if (narrationAudio.dataset.audioUrl === url) {
      return;
    }

    narrationAudio.dataset.audioUrl = url;
    narrationAudio.src = url;
    narrationAudio.load();
  }

  function stopNarration() {
    state.narrationToken += 1;
    const audio = state.narrationAudio || narrationAudio;
    if (audio) {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // The audio may not have loaded metadata yet.
      }
      audio.onplay = null;
      audio.onended = null;
      audio.onerror = null;
      state.narrationAudio = null;
    }
    const cancelSpeech = state.speechCancel;
    state.speechCancel = null;
    if (cancelSpeech) {
      cancelSpeech();
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    state.speechUtterance = null;
  }

  function speakCurrentSentence() {
    const sentence = sentences[state.index];
    if (!sentence) {
      return;
    }

    cancelRecordingModelSequence();
    stopNarration();
    const token = state.narrationToken;
    const audioUrl = getNarrationAudioUrl(sentence);
    if (!audioUrl || !narrationAudio) {
      const speech = speakWithBrowserTts(sentence, token);
      if (speech && typeof speech.catch === "function") {
        speech.catch(() => {});
      }
      return;
    }
    setNarrationSource(sentence);
    state.narrationAudio = narrationAudio;
    narrationAudio.onplay = () => {
      if (token === state.narrationToken) {
        updateVoiceStatus("英文を再生中");
      }
    };
    narrationAudio.onended = () => {
      if (token === state.narrationToken) {
        state.narrationAudio = null;
        updateVoiceStatus();
      }
    };
    narrationAudio.onerror = () => {
      if (token === state.narrationToken) {
        state.narrationAudio = null;
        updateVoiceStatus("英文を再生できませんでした。通信状態を確認して、もう一度お試しください。");
      }
    };
    const playPromise = narrationAudio.play();
    if (playPromise && typeof playPromise.catch === "function") {
      playPromise.catch(() => {
        if (token === state.narrationToken) {
          updateVoiceStatus("再生できませんでした。もう一度お試しください。");
        }
      });
    }
  }

  function hasSavedRecording() {
    return Boolean(
      state.recording.blob &&
      recordingAudio &&
      !recordingAudio.hidden &&
      recordingAudio.src
    );
  }

  function playSavedRecordingForSequence(record = null) {
    const isStoredRecord = Boolean(record && record.blob);
    const temporaryUrl = isStoredRecord ? URL.createObjectURL(record.blob) : "";
    const audio = isStoredRecord ? new Audio(temporaryUrl) : recordingAudio;
    if (!audio || (!isStoredRecord && !hasSavedRecording())) {
      if (temporaryUrl) {
        URL.revokeObjectURL(temporaryUrl);
      }
      const unavailable = Promise.reject(new Error("saved recording unavailable"));
      unavailable.catch(() => {});
      return unavailable;
    }
    let resolvePromise;
    let rejectPromise;
    let settled = false;
    const promise = new Promise((resolve, reject) => {
      resolvePromise = resolve;
      rejectPromise = reject;
    });
    const cleanup = () => {
      audio.onended = null;
      audio.onerror = null;
      if (temporaryUrl) {
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
        URL.revokeObjectURL(temporaryUrl);
      }
    };
    const finish = (error) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      if (error) {
        rejectPromise(error);
      } else {
        resolvePromise();
      }
    };
    audio.pause();
    try {
      audio.currentTime = 0;
    } catch {
      // The audio may not have loaded metadata yet.
    }
    audio.onended = () => finish();
    audio.onerror = () => finish(new Error("saved recording playback failed"));
    updateVoiceStatus("自分の録音を再生中");
    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => finish(new Error("saved recording playback failed")));
      }
    } catch {
      finish(new Error("saved recording playback failed"));
    }
    promise.cancel = () => {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // The audio may not have loaded metadata yet.
      }
      finish(new Error("saved recording playback cancelled"));
    };
    return promise;
  }

  function playModelAudioForSequence(sentence) {
    const audioUrl = getNarrationAudioUrl(sentence);
    if (!audioUrl || !narrationAudio) {
      return speakWithBrowserTts(sentence, state.narrationToken);
    }
    setNarrationSource(sentence);
    const audio = narrationAudio;
    const token = state.narrationToken;
    state.narrationAudio = audio;
    let resolvePromise;
    let rejectPromise;
    let settled = false;
    const promise = new Promise((resolve, reject) => {
      resolvePromise = resolve;
      rejectPromise = reject;
    });
    const cleanup = () => {
      audio.onplay = null;
      audio.onended = null;
      audio.onerror = null;
    };
    const finish = (error) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      if (state.narrationAudio === audio) {
        state.narrationAudio = null;
      }
      if (error) {
        rejectPromise(error);
      } else {
        resolvePromise();
      }
    };
    audio.onplay = () => {
      if (token === state.narrationToken) {
        updateVoiceStatus("英文を再生中");
      }
    };
    audio.onended = () => finish();
    audio.onerror = () => finish(new Error("model playback failed"));
    try {
      audio.currentTime = 0;
    } catch {
      // The audio may not have loaded metadata yet.
    }
    try {
      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === "function") {
        playPromise.catch(() => finish(new Error("model playback failed")));
      }
    } catch {
      finish(new Error("model playback failed"));
    }
    promise.cancel = () => {
      audio.pause();
      try {
        audio.currentTime = 0;
      } catch {
        // The audio may not have loaded metadata yet.
      }
      finish(new Error("model playback cancelled"));
    };
    return promise;
  }

  function cancelRecordingModelSequence() {
    state.sequenceToken += 1;
    const cancel = state.sequenceCancel;
    state.sequenceCancel = null;
    if (cancel) {
      cancel();
    }
    if (recordingAudio) {
      recordingAudio.pause();
      try {
        recordingAudio.currentTime = 0;
      } catch {
        // The audio may not have loaded metadata yet.
      }
      recordingAudio.onended = null;
      recordingAudio.onerror = null;
    }
    state.sequencePlaying = false;
    state.sequenceMode = "";
    stopNarration();
    updateRecordingControls();
  }

  async function toggleRecordingModelSequence() {
    if (state.sequencePlaying) {
      cancelRecordingModelSequence();
      return;
    }
    const sentence = currentSentence();
    if (!sentence || !hasSavedRecording()) {
      return;
    }
    const token = ++state.sequenceToken;
    state.sequencePlaying = true;
    state.sequenceMode = "current";
    state.sequenceCancel = null;
    stopNarration();
    updateRecordingControls();
    try {
      const recordingPromise = playSavedRecordingForSequence();
      state.sequenceCancel = () => recordingPromise.cancel?.();
      await recordingPromise;
      if (token !== state.sequenceToken || !state.sequencePlaying) {
        return;
      }
      stopNarration();
      const modelPromise = playModelAudioForSequence(sentence);
      state.sequenceCancel = () => modelPromise.cancel?.();
      await modelPromise;
    } catch (error) {
      if (
        token === state.sequenceToken &&
        ![
          "saved recording playback cancelled",
          "model playback cancelled",
          "speech playback cancelled"
        ].includes(error?.message)
      ) {
        updateVoiceStatus("連続再生を完了できませんでした。");
      }
    } finally {
      if (token === state.sequenceToken) {
        state.sequenceCancel = null;
        state.sequencePlaying = false;
        state.sequenceMode = "";
        updateRecordingControls();
      }
    }
  }

  async function getRecordedSequenceRecords() {
    if (
      !window.PRONUNCIATION_RECORDINGS ||
      typeof window.PRONUNCIATION_RECORDINGS.getAll !== "function"
    ) {
      return [];
    }
    const records = await window.PRONUNCIATION_RECORDINGS.getAll();
    const sentenceById = new Map(
      sentences.map((sentence, index) => [String(sentence.id), { sentence, index }])
    );
    return (Array.isArray(records) ? records : [])
      .map((record) => ({
        record,
        meta: sentenceById.get(String(record?.sentenceId)),
      }))
      .filter(({ record, meta }) => meta?.sentence && record?.blob)
      .sort((a, b) => a.meta.index - b.meta.index)
      .map(({ record }) => record);
  }

  async function toggleModelPlayAll() {
    if (state.sequencePlaying) {
      if (state.sequenceMode === "model-all") {
        cancelRecordingModelSequence();
      }
      return;
    }
    if (state.recordedOnlyLoading) {
      return;
    }
    const indexes = getVisibleSentenceIndexes();
    if (!indexes.length) {
      updateModelPlayAllUi();
      return;
    }
    const playbackIndexes = [...indexes];
    for (let position = playbackIndexes.length - 1; position > 0; position -= 1) {
      const swapIndex = Math.floor(Math.random() * (position + 1));
      [playbackIndexes[position], playbackIndexes[swapIndex]] = [
        playbackIndexes[swapIndex],
        playbackIndexes[position],
      ];
    }
    const token = ++state.sequenceToken;
    state.sequencePlaying = true;
    state.sequenceMode = "model-all";
    state.sequenceCancel = null;
    if (recordingAudio) {
      recordingAudio.pause();
      recordingAudio.currentTime = 0;
      recordingAudio.onended = null;
      recordingAudio.onerror = null;
    }
    stopNarration();
    updateRecordingControls();
    let completed = false;
    try {
      for (let position = 0; position < playbackIndexes.length; position += 1) {
        if (token !== state.sequenceToken || !state.sequencePlaying) {
          return;
        }
        const sentenceIndex = playbackIndexes[position];
        const sentence = sentences[sentenceIndex];
        if (!sentence) {
          continue;
        }
        state.index = sentenceIndex;
        render({ preserveSequence: true });
        if (modelPlayAllStatus) {
          modelPlayAllStatus.textContent =
            (position + 1) +
            "/" +
            playbackIndexes.length +
            "文目：モデル音声を再生中…（1回目）";
        }
        let modelPromise = playModelAudioForSequence(sentence);
        state.sequenceCancel = () => modelPromise.cancel?.();
        await modelPromise;
        if (token !== state.sequenceToken || !state.sequencePlaying) {
          return;
        }
        if (modelPlayAllStatus) {
          modelPlayAllStatus.textContent =
            (position + 1) +
            "/" +
            playbackIndexes.length +
            "文目：モデル音声を再生中…（2回目）";
        }
        modelPromise = playModelAudioForSequence(sentence);
        state.sequenceCancel = () => modelPromise.cancel?.();
        await modelPromise;
      }
      completed = true;
    } catch (error) {
      if (
        token === state.sequenceToken &&
        !["model playback cancelled", "speech playback cancelled"].includes(
          error?.message
        )
      ) {
        if (modelPlayAllStatus) {
          modelPlayAllStatus.textContent =
            "モデル音声の連続再生を完了できませんでした。";
        }
        updateVoiceStatus("モデル音声の連続再生を完了できませんでした。");
      }
    } finally {
      if (token === state.sequenceToken) {
        state.sequenceCancel = null;
        state.sequencePlaying = false;
        state.sequenceMode = "";
        if (completed && modelPlayAllStatus) {
          modelPlayAllStatus.textContent =
            indexes.length + "文のモデル音声をランダム順に各2回ずつ再生しました。";
        }
        updateRecordingControls();
      }
    }
  }

  async function toggleRecordedPlayAll() {
    if (state.sequencePlaying) {
      if (state.sequenceMode === "all") {
        cancelRecordingModelSequence();
      }
      return;
    }
    if (state.recordedOnlyLoading) {
      return;
    }
    let records = state.recordedSequenceRecords;
    if (!Array.isArray(records)) {
      try {
        records = await getRecordedSequenceRecords();
        state.recordedSequenceRecords = records;
      } catch {
        if (recordedPlayAllStatus) {
          recordedPlayAllStatus.textContent =
            "録音データの読み込みに失敗しました。";
        }
        return;
      }
    }
    if (!records.length) {
      updateRecordedPlayAllUi();
      return;
    }
    const sentenceById = new Map(
      sentences.map((sentence, index) => [
        String(sentence.id),
        { sentence, index },
      ])
    );
    const token = ++state.sequenceToken;
    state.sequencePlaying = true;
    state.sequenceMode = "all";
    state.sequenceCancel = null;
    stopNarration();
    updateRecordingControls();
    let completed = false;
    try {
      for (let index = 0; index < records.length; index += 1) {
        if (token !== state.sequenceToken || !state.sequencePlaying) {
          return;
        }
        const record = records[index];
        const meta = sentenceById.get(String(record.sentenceId));
        if (!meta) {
          continue;
        }
        const { sentence } = meta;
        state.index = meta.index;
        render({ preserveSequence: true });
        showSavedRecording(record);
        if (recordedPlayAllStatus) {
          recordedPlayAllStatus.textContent =
            `${index + 1}/${records.length}件目：録音を再生中…`;
        }
        const recordingPromise = playSavedRecordingForSequence(record);
        state.sequenceCancel = () => recordingPromise.cancel?.();
        await recordingPromise;
        if (token !== state.sequenceToken || !state.sequencePlaying) {
          return;
        }
        stopNarration();
        if (recordedPlayAllStatus) {
          recordedPlayAllStatus.textContent =
            `${index + 1}/${records.length}件目：モデル音声を再生中…`;
        }
        const modelPromise = playModelAudioForSequence(sentence);
        state.sequenceCancel = () => modelPromise.cancel?.();
        await modelPromise;
      }
      completed = true;
    } catch (error) {
      if (
        token === state.sequenceToken &&
        ![
          "saved recording playback cancelled",
          "model playback cancelled",
          "speech playback cancelled",
        ].includes(error?.message)
      ) {
        if (recordedPlayAllStatus) {
          recordedPlayAllStatus.textContent =
            "連続再生を完了できませんでした。";
        }
        updateVoiceStatus("連続再生を完了できませんでした。");
      }
    } finally {
      if (token === state.sequenceToken) {
        state.sequenceCancel = null;
        state.sequencePlaying = false;
        state.sequenceMode = "";
        if (completed && recordedPlayAllStatus) {
          recordedPlayAllStatus.textContent =
            `${records.length}件の録音済み例文を再生しました。`;
        }
        updateRecordingControls();
      }
    }
  }

  function isIos() {
    return /iphone|ipad|ipod/i.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  }

  function isStandalone() {
    return window.matchMedia("(display-mode: standalone)").matches
      || window.navigator.standalone === true;
  }

  function setupInstallPrompt() {
    if (isStandalone()) {
      installButton.hidden = true;
      return;
    }

    installButton.hidden = false;

    window.addEventListener("beforeinstallprompt", (event) => {
      event.preventDefault();
      state.deferredInstall = event;
    });

    if (isIos()) {
      installButton.hidden = false;
      installButton.textContent = "追加方法";
      installButton.addEventListener("click", () => {
        updateVoiceStatus("Safariの共有ボタンから「ホーム画面に追加」を選んでください。");
      });
    } else {
      installButton.textContent = "ホーム画面に追加";
      installButton.addEventListener("click", async () => {
        if (!state.deferredInstall) {
          updateVoiceStatus("ブラウザのメニューから「ホーム画面に追加」または「アプリをインストール」を選んでください。");
          return;
        }
        try {
          state.deferredInstall.prompt();
          const { outcome } = await state.deferredInstall.userChoice;
          state.deferredInstall = null;
          if (outcome === "accepted") {
            installButton.hidden = true;
          }
        } catch {
          state.deferredInstall = null;
          updateVoiceStatus("ブラウザのメニューから「ホーム画面に追加」または「アプリをインストール」を選んでください。");
        }
      });
    }

    window.addEventListener("appinstalled", () => {
      state.deferredInstall = null;
      installButton.hidden = true;
      updateVoiceStatus("ホーム画面に追加しました。");
    });
  }

  nextButton.addEventListener("click", nextSentence);
  if (sentenceModeButton) {
    sentenceModeButton.addEventListener("click", () => switchPracticeMode("sentences"));
  }
  if (paragraphModeButton) {
    paragraphModeButton.addEventListener("click", () => switchPracticeMode("paragraphs"));
  }
  speakButton.addEventListener("click", speakCurrentSentence);
  recordButton.addEventListener("click", toggleRecording);
  deleteRecordingButton.addEventListener("click", deleteCurrentRecording);
  if (playSequenceButton) {
    playSequenceButton.addEventListener("click", toggleRecordingModelSequence);
  }
  if (recordedPlayAllButton) {
    recordedPlayAllButton.addEventListener("click", () => {
      void toggleRecordedPlayAll();
    });
  }
  if (modelPlayAllButton) {
    modelPlayAllButton.addEventListener("click", () => {
      void toggleModelPlayAll();
    });
  }
  if (recordedOnlyToggle) {
    recordedOnlyToggle.addEventListener("change", () => {
      if (
        state.recording.recorder ||
        state.recording.pending ||
        state.recording.saving
      ) {
        recordedOnlyToggle.checked = state.recordedOnly;
        return;
      }
      setRecordedOnly(recordedOnlyToggle.checked);
    });
  }
  if (showAllButton) {
    showAllButton.addEventListener("click", () => {
      setRecordedOnly(false);
      if (recordedOnlyToggle) {
        recordedOnlyToggle.focus();
      }
    });
  }
  window.addEventListener("recording-store-changed", () => {
    void loadRecordedSentenceIds();
  });
  render();
  setupInstallPrompt();
  loadRecordedSentenceIds();

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js?v=39", {
        scope: "./",
        updateViaCache: "none",
      }).then((registration) => {
        registration.update().catch(() => {});
      }).catch(() => {
        updateVoiceStatus("オフライン登録は利用できませんが、ページはそのまま使えます。");
      });
    });
  }
})();
