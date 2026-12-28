(() => {
  const manifest = window.QUIZ_MANIFEST || { title: 'Тесты', total: 0, modes: {} };
  const dataStore = window.QUIZ_DATA = window.QUIZ_DATA || {};

  const state = {
    mode: 'all',
    pool: [],
    quiz: [],
    index: 0,
    score: 0,
    started: false,
    locked: false,
    currentOrder: [],
    count: 10,
    // Exam mode
    examMode: false,
    examTimerSec: 0,
    examTimerInterval: null,
    examTimeLimit: 3600 // 60 minutes in seconds
  };

  const el = {};
  const $ = (id) => document.getElementById(id);

  function escapeHtml(text) {
    return String(text)
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;');
  }

  function figure(src, label) {
    if (!src || !/^data:image\/webp;base64,[a-zA-Z0-9+/=]+$/.test(src)) return '';
    return `<button type="button" class="figure" aria-label="Увеличить — ${escapeHtml(label)}">
      <img src="${src}" alt="${escapeHtml(label)}"><span aria-hidden="true">⤢</span>
    </button>`;
  }

  function setScreen(html) {
    window.MathJax?.typesetClear?.([el.app]);
    el.app.innerHTML = html;
    window.scrollTo(0, 0);
  }

  function renderMath(container) {
    window.MathJax?.typesetPromise?.([container]).catch(console.error);
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      if (dataStore[src]) return resolve();
      const existing = document.querySelector(`script[data-src="${CSS.escape(src)}"]`);
      if (existing) {
        existing.addEventListener('load', resolve, { once: true });
        existing.addEventListener('error', reject, { once: true });
        return;
      }
      const s = document.createElement('script');
      s.src = src+'?v=32';
      s.async = false;
      s.dataset.src = src;
      s.onload = resolve;
      s.onerror = () => {
        s.remove();
        reject(new Error(`Не удалось загрузить ${src}`));
      };
      document.head.appendChild(s);
    });
  }

  const verified = new WeakSet();
  async function verifyBlock(src) {
    const rows=dataStore[src]
    if(!Array.isArray(rows))throw Error('Нет блока вопросов')
    if(verified.has(rows))return
    const bytes=new TextEncoder().encode(JSON.stringify(rows))
    const digest=await crypto.subtle.digest('SHA-256',bytes)
    const actual=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('')
    if(actual!==bankDigests[subject+'/'+src])throw Error('Неверная база предмета')
    verified.add(rows)
  }

  async function loadMode(mode) {
    if(['errors','selection','smart'].includes(mode))mode='all';
    const cfg = manifest.modes[mode]
    if(!cfg||manifest.total!==subjects.find(s=>s.id===subject).n||
      !cfg.chunks.every(k=>/^data\/[\w-]+\.js$/.test(k)&&manifest.modes.all.chunks.includes(k)))
      throw Error('Некорректный блок вопросов')
    const chunks = cfg.chunks || [];
    if(manifest.legacy){
      if(!dataStore['data/all.js']){
        const {questions}=await loadClassicData(subject)
        dataStore['data/all.js']=questions
      }
    }else await Promise.all(chunks.map(loadScript));
    await Promise.all(chunks.map(verifyBlock));
    const loaded = chunks.flatMap(src => (dataStore[src]||[]).map(q=>({...q,src})));
    if(loaded.length!==cfg.count||
       loaded.some(q=>!q.options?.[q.answerIndex]))throw Error('Проверьте базу предмета')
    return loaded.map(q=>({...q,key: subject==="quiz_phl_1"?q.id:q.number??q.id??q.question}));
  }

  function shuffle(array) {
    const arr = array.slice();
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function sample(array, count) {
    const arr = shuffle(array);
    return arr.slice(0, count);
  }

  function letterFromIndex(i) {
    return ['A', 'B', 'C', 'D', 'E', 'F'][i] || '?';
  }

  function formatTime(sec) {
    const m = String(Math.floor(sec / 60)).padStart(2, '0');
    const s = String(sec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  // ══════════════════════════════════════════
  //  HOME SCREEN
  // ══════════════════════════════════════════
  const storageKey='study.v1.'+subjects.find(s=>location.pathname.split('/').includes(s.id)).id;
  const subject=storageKey.split('.').pop()
  const favorites=Study.bookmarks(subject)
  const runKey='ff.run.'+subject
  function checkpoint(){
    save(runKey,{subject,mode:state.mode,exam:state.examMode,begin:state.begin,index:state.index,time:Date.now(),
      rows:state.quiz.map(q=>[q.key,q.userSelected,q.visited])})
  }
  async function resume(){
    const d=read(runKey)
    if(!d)return renderHome()
    renderLoading()
    try{
      if(d.subject && d.subject!==subject)throw Error()
      const pool=await loadMode(d.mode)
      const byKey=new Map(pool.map(q=>[q.key,q]))
      state.quiz=d.rows.map(([key,a,visited])=>{
        const q=byKey.get(key)
        if(!q||a!=null&&!q.options[a])throw Error()
        return {...q,visited,userSelected:a??undefined}
      })
      Object.assign(state,{pool,index:d.index,mode:d.mode,count:d.rows.length,examMode:d.exam,started:true})
      if(d.mode==='selection')state.pool=state.quiz.slice()
      prepareCurrentOrder()
      if(d.exam){
        startExamTimer(d.begin)
        if(Date.now()>=state.deadline)return finishQuiz()
      }
      renderQuestion()
    }catch{resetState();renderHome('Не удалось восстановить попытку. Проверьте доступ к базе вопросов.')}
  }
  function readStats() {
    try {
      const data = JSON.parse(localStorage.getItem(storageKey));
      if (Array.isArray(data?.history) && Array.isArray(data.seen)) return data;
    } catch {}
    return {history: [], seen: []};
  }

  function recordAttempt(result) {
    const data = readStats();
    const seen = new Set(data.seen);
    for (const q of state.quiz) {
      if (q.userSelected !== undefined) seen.add(q.key);
    }
    data.seen = [...seen];
    const wrong=new Set(data.wrong||[])
    for(const q of state.quiz){
      if(q.userSelected===undefined)continue
      if(q.userSelected===q.answerIndex)wrong.delete(q.key)
      else wrong.add(q.key)
    }
    data.wrong=[...wrong]
    Study.record(data,state.quiz)
    data.history.unshift({ ...result, time: Date.now(), mode:state.mode, exam: state.examMode });
    try { localStorage.setItem(storageKey, JSON.stringify(data)); return true; }
    catch { return false; }
  }

  function statsPanel() {
    const {history, seen} = readStats();
    const best = history.reduce((v,r) => Math.max(v,Math.round(100*r.correct/r.total)),0);
    return `<section class="study-stats">
      <h3>Мой прогресс</h3>
      <p>Пройдено вопросов: ${seen.length} из ${manifest.total}</p>
      <progress value="${seen.length}" max="${manifest.total}"></progress>
      <details><summary>История · ${history.length} ${history.length ? ' · Лучший результат ' + best + '%' : ''}</summary>
      <div class="history-list">${history.map(r => `<div><span>${r.exam?'Экзамен':r.mode==='smart'?'Повторение':'Тренировка'} · ${new Date(r.time).toLocaleString('ru-RU',{dateStyle:'short',timeStyle:'short'})}</span>
      <b>${Number(r.correct)}/${Number(r.total)} · ${Math.round(100*r.correct/r.total)}%</b></div>`).join('')}</div>
      <p>Завершённые попытки сохраняются в этом браузере.</p></details></section>`;
  }

  function renderHome(error = '') {
    const stats=readStats()
    const missed=stats.wrong||[]
    const due=stats.seen.filter(k=>!stats.schedule?.[k]||stats.schedule[k].due<=Date.now()).length
    if(!manifest.modes[state.mode])state.mode='all'

    setScreen(`
      <section class="hero card">
        <div class="hero__top">
          <div>
            <p class="eyebrow">Подготовка к сессии</p>
            <h1>${escapeHtml(manifest.title || 'Тест')}</h1>
          </div>
        </div>

        ${read(runKey)?'<button class="primary-btn" id="resume">Продолжить попытку →</button>':''}
        <p class="hero__lead">${manifest.total} вопросов · Ответы с проверкой</p>
        ${subject==='electronics'?'<p class="bankNote">В базе есть основы электротехники, электронные компоненты, цифровая логика и 77 заданий со схемами.</p>':''}
        <div class="tools">
          <button id="openBank">${icon('book')}<span>Вся база<small>Поиск и избранное</small></span></button>
          <button id="smart">${icon('stack')}<span>Умное повторение<small>${due?'Пора повторить · '+due:'Подборка на 10 вопросов'}</small></span></button>
        </div>
        <details class="how"><summary>Как работает повторение?</summary>До 10 вопросов за раз. Сначала ошибки, затем задания, которые пора повторить, и новые вопросы. Если их мало, добавим ближайшие по сроку. После верного ответа перерыв растёт от 1 до 3, 7, 14 и 30 дней. Ошибка возвращает вопрос в начало очереди. Учитываются завершённые попытки.</details>
        <h3>Тренировка</h3>
        <div class="mode-grid">
          ${Object.entries(manifest.modes || {}).map(([key, cfg]) => `
            <button class="mode-card" data-mode="${key}">
              <span class="mode-card__title">${escapeHtml(cfg.label)}</span>
              <span class="mode-card__meta">${cfg.count} вопросов</span>
            </button>
          `).join('')}
        </div>

        <div class="presets">${[10,20,30,50].map(n=>'<button data-count="'+n+'">'+n+'</button>').join('')}</div>
        <div class="launch-row">
          <label class="field">
            <span class="field__label">Количество вопросов</span>
            <input id="countInput" required type="number" min="1" max="${manifest.modes[state.mode]?.count || 100}" value="${state.count}" inputmode="numeric">
          </label>

          <button class="primary-btn" id="startBtn" type="button">Начать тест</button>
        </div>

        <div class="exam-section">
          <div class="exam-divider">
            <span>или</span>
          </div>
          <button class="exam-btn" id="examBtn" type="button">
            <span class="exam-btn__icon">${icon("cap")}</span>
            <span class="exam-btn__content">
              <span class="exam-btn__title">Режим экзамена</span>
              <span class="exam-btn__meta">${manifest.examTypes ? Object.keys(manifest.examTypes).length + ' вопросов · 60 минут · по одному на тему' : '25 вопросов · 60 минут · все темы'}</span>
            </span>
          </button>
        </div>
        <p class="muted">На экзамене можно менять ответы до сдачи. Проверка — в конце.</p>
        ${missed.length?'<button class="ghost-btn" id="retry">Повторить ошибки · '+missed.length+'</button>':''}
        ${statsPanel()}
        ${manifest.review?`<details class="study-stats"><summary>Самостоятельный разбор · ${manifest.review.length}</summary><p>В исходной базе нет однозначного ключа. Эти задания не влияют на результат.</p>${manifest.review.map(q=>'<p><b>№ '+q.number+' · '+escapeHtml(q.question)+'</b></p>'+q.options.map(o=>'<p>'+o.letter+' · '+escapeHtml(o.text)+'</p>').join('')).join('')}</details>`:''}
        ${['phy-1','phy-2','dsa','quiz_phl_2'].includes(subject)?'<p><a href="classic.html">Прежний тренажёр · отдельный режим</a></p>':''}
        ${error ? `<p role="alert">${escapeHtml(error)}</p>` : ''}
      </section>
    `);

    const modes = el.app.querySelectorAll('.mode-card');
    function updateMode() {
      modes.forEach(btn => {
        const active = btn.dataset.mode === state.mode;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-pressed', String(active));
      });
      const input = $('countInput');
      input.max = manifest.modes[state.mode]?.count || 100;
      if (input.valueAsNumber > Number(input.max)) input.value = input.max;
    }
    updateMode();
    modes.forEach(btn => {
      btn.addEventListener('click', () => {
        state.mode = btn.dataset.mode;
        updateMode();
      });
    });

    function launch(fn){
      if(!read(runKey))return fn()
      ask('Начать заново?', 'Текущая попытка по этому предмету будет заменена.', 'Начать заново', fn)
    }
    el.app.querySelectorAll('[data-count]').forEach(b=>b.onclick=()=>{
      $('countInput').value=Math.min(Number(b.dataset.count),Number($('countInput').max))
    })
    $('smart').onclick=()=>read(runKey)?.mode==='smart'?resume():launch(()=>{state.mode='smart';startQuiz()})
    $('openBank').onclick=async()=>{
      renderLoading()
      try{
        const pool=await loadMode('all')
        Study.browse({manifest,pool,stats,favorites,escapeHtml,figure,setScreen,renderMath,
          back:()=>renderHome(),train:rows=>launch(()=>beginTraining('selection',rows))})
      }catch(e){console.error(e);renderHome('Не удалось открыть базу. Попробуй ещё раз.')}
    }
    if($('retry'))$('retry').onclick=()=>launch(()=>{state.mode='errors';startQuiz()})
    if($('resume'))$('resume').onclick=resume
    $('startBtn').onclick = ()=>{
      const field=$('countInput')
      if(!field.value || !field.checkValidity()){field.focus();field.reportValidity();return}
      launch(startQuiz)
    };
    if ($('examBtn')) $('examBtn').onclick = ()=>launch(startExam);
  }

  // ══════════════════════════════════════════
  //  LOADING
  // ══════════════════════════════════════════
  function renderLoading(text = 'Загрузка вопросов…') {
    setScreen(`
      <section class="card center">
        <div class="spinner"></div>
        <h2>${escapeHtml(text)}</h2>
        <p class="muted">Подождите немного, идет подготовка теста.</p>
      </section>
    `);
  }

  // ══════════════════════════════════════════
  //  QUIZ QUESTION
  // ══════════════════════════════════════════
  function renderQuestion() {
    const q = state.quiz[state.index];
    const total = state.quiz.length;
    q.visited = true; checkpoint();
    const answered = state.quiz.filter(x => x.userSelected !== undefined).length;
    const correct = state.quiz.filter(x => x.userSelected !== undefined && x.userSelected === x.answerIndex).length;

    const timerHtml = state.examMode ? `
      <div class="exam-timer ${getTimerClass()}" id="examTimer">
        <span class="exam-timer__dot"></span>
        <span class="exam-timer__value" id="examTimerVal">${formatTime(Math.max(0, state.examTimeLimit - state.examTimerSec))}</span>
      </div>
    ` : '';

    setScreen(`
      <section class="card">
        <div class="subjectName"><span>${escapeHtml(manifest.title)} · № ${escapeHtml(q.number??q.id)}</span><div id="fav">${Study.star(favorites.has(q.key))}</div></div><div class="quiz-top">
          <div>
            <p class="eyebrow">${state.examMode ? 'Экзамен · ' : state.mode==='smart'?'Повторение · ':''}Вопрос ${state.index + 1} из ${total}</p>

          </div>
          <button class="ghost-btn" id="endEarlyBtn" type="button">Завершить</button>
        </div>

        <h2 class="quiz-question">${escapeHtml(q.question)}</h2>
        <div class="progress-wrap">
          <div class="progress-bar">
            <div class="progress-bar__fill" style="width:${100 * answered / total}%"></div>
          </div>
          <div class="progress-meta">
            <span id="answeredCount">Отвечено: ${answered}</span>
            ${timerHtml}
            ${state.examMode ? '' : '<span id="correctCount">Верно: ' + correct + '</span>'}
          </div>
        </div>

        ${figure(q.image, 'Схема к вопросу ' + q.number)}
        <div class="options-grid" id="optionsGrid">
          ${state.currentOrder.map((opt, idx) => `
            ${opt.image ? '<div class="picture-option">' : ''}
            <button class="option-btn" data-idx="${idx}" type="button">
              <span class="option-btn__letter">${opt.letter}</span>
              <span class="option-btn__text">${opt.image ? 'Выбрать ' + opt.letter : escapeHtml(opt.text)}</span>
            </button> 
            ${opt.image ? figure(opt.image, 'Вариант ' + opt.letter) + '</div>' : ''}
          `).join('')}
        </div>

        <div class="feedback" id="feedback" hidden></div>

        <nav class="question-nav" aria-label="Переход между вопросами">
          <button class="ghost-btn" id="prevBtn" type="button" ${state.index === 0 ? 'disabled' : ''}>← Назад</button>
          <button class="ghost-btn" id="questionJump" aria-expanded="false" aria-controls="mapPanel">Вопросы ▦</button>
          <button class="primary-btn" id="nextBtn" type="button">Вперёд →</button>
        </nav>
        <section id="mapPanel" hidden>
          <p>${state.examMode ? '● Отвечено' : '✓ Верно · × Ошибка'} · ◇ Пропущено · Рамка — текущий</p>
          <div id="numberGrid"></div>
        </section>
        <button class="ghost-btn" id="backHomeBtn" type="button">К настройкам теста</button>
      </section>
    `);

    $('fav').onclick=e=>{
      const btn=e.target.closest('.bookmark')
      if(btn)favorites.toggle(q.key,btn)
    }
    $('backHomeBtn').onclick = () => {
      const leave=()=>{resetState();renderHome()}
      if(state.examMode)ask('Выйти из экзамена?', 'Ответы сохранятся. Таймер продолжит отсчёт.', 'Выйти', leave)
      else leave()
    };

    $('endEarlyBtn').onclick = requestFinish;
    $('questionJump').onclick = () => {
      const panel = $('mapPanel');
      panel.hidden = !panel.hidden;
      $('questionJump').setAttribute('aria-expanded', String(!panel.hidden));
      if (!panel.hidden) {
        drawMap();
        $('numberGrid').children[state.index].scrollIntoView({block:'nearest'});
      }
    };
    $('numberGrid').onclick = e => {
      const button = e.target.closest('button[data-index]');
      if (button) goToQuestion(Number(button.dataset.index));
    };
    updateNavigation();
    $('nextBtn').onclick = nextQuestion;
    $('prevBtn').onclick = prevQuestion;

    document.querySelectorAll('.option-btn').forEach(btn => {
      btn.onclick = () => chooseAnswer(Number(btn.dataset.idx));
    });

    // Если мы вернулись к уже отвеченному вопросу - восстанавливаем его состояние
    if (q.userSelected !== undefined) {
      state.locked = !state.examMode;
      const chosenIdx = state.currentOrder.findIndex(o => o.originalIndex === q.userSelected);
      applyAnswerVisuals(chosenIdx);
    } else {
      state.locked = false;
    }
    renderMath(el.app);
  }

  function getTimerClass() {
    const remaining = state.examTimeLimit - state.examTimerSec;
    if (remaining <= 60) return 'danger';
    if (remaining <= 300) return 'warning';
    return '';
  }

  // Вынес визуализацию ответа в отдельную функцию для переиспользования
  function applyAnswerVisuals(chosenIdx) {
    const q = state.quiz[state.index];
    const chosen = state.currentOrder[chosenIdx];

    const buttons = [...document.querySelectorAll('.option-btn')];
    if (state.examMode) {
      buttons.forEach((btn,i) => btn.setAttribute('aria-pressed', String(i === chosenIdx)));
      return;
    }
    buttons.forEach((btn, i) => {
      btn.disabled = true; // Блокируем кнопки, если ответ уже дан
      if (i === q.shuffledAnswerIndex) btn.classList.add('correct');
      if (i === chosenIdx && chosenIdx !== q.shuffledAnswerIndex) btn.classList.add('wrong');
    });

    const feedback = $('feedback');
    feedback.hidden = false;

    if (chosen && chosen.isCorrect) {
      feedback.innerHTML = `<strong>Верно.</strong> ${escapeHtml(chosen.text)}`;
    } else {
      const correctOpt = state.currentOrder[q.shuffledAnswerIndex];
      feedback.innerHTML = `<strong>Неверно.</strong> Правильный ответ: <b>${correctOpt.letter}</b>${correctOpt.text ? ' — ' + escapeHtml(correctOpt.text) : ''}`;
    }
    if (q.explanation) feedback.insertAdjacentHTML('beforeend', `<p>${escapeHtml(q.explanation)}</p>`);

  }

  function chooseAnswer(idx) {
    if (state.locked || !state.started) return;
    if (state.examMode && Date.now() >= state.deadline) return finishQuiz();
    state.locked = !state.examMode;

    const q = state.quiz[state.index];
    const chosen = state.currentOrder[idx];

    // Сохраняем оригинальный индекс для истории
    q.userSelected = chosen.originalIndex; checkpoint();

    applyAnswerVisuals(idx);
    const { answered, correct } = computeResults();
    $('answeredCount').textContent = `Отвечено: ${answered}`;
    if (!state.examMode) $('correctCount').textContent = `Верно: ${correct}`;
    updateNavigation();
    el.app.querySelector('.progress-bar__fill').style.width = (100 * answered / state.quiz.length) + '%';
    renderMath($('feedback'));
    if (!state.examMode) $('nextBtn').focus({preventScroll:true});
  }

  // ══════════════════════════════════════════
  //  NAVIGATION
  // ══════════════════════════════════════════
  function drawMap() {
    $('numberGrid').innerHTML = state.quiz.map((q,i) => {
      const status = q.userSelected !== undefined
        ? (state.examMode ? 'answered' : q.userSelected === q.answerIndex ? 'right' : 'wrong')
        : q.visited && i !== state.index ? 'skip' : 'empty';
      const symbol = {answered:'●',right:'✓',wrong:'×',skip:'◇',empty:''}[status];
      return `<button type="button" data-index="${i}" class="${status}" aria-current="${i === state.index}">${i+1} ${symbol}</button>`;
    }).join('');
  }

  function firstSkipped() {
    return state.quiz.findIndex((item, i) => i !== state.index && item.userSelected === undefined);
  }

  function updateNavigation() {
    if (!$('mapPanel').hidden) drawMap();
    if (state.index === state.quiz.length - 1) {
      $('nextBtn').textContent = firstSkipped() >= 0 ? 'К пропущенным' : 'Результат';
    }
  }

  function ask(title, body, label, accept) {
    if($('decision'))return
    const dialog=document.createElement('dialog')
    dialog.id='decision'
    dialog.setAttribute('aria-labelledby','decisionTitle')
    dialog.setAttribute('aria-describedby','decisionBody')
    dialog.innerHTML=`<h2 id="decisionTitle">${escapeHtml(title)}</h2>
      <p id="decisionBody">${escapeHtml(body)}</p>
      <div><button type="button" id="cancelAction" autofocus>Отмена</button>
      <button type="button" id="acceptAction">${escapeHtml(label)}</button></div>`
    document.body.append(dialog)
    const dismiss=()=>{dialog.close?.();dialog.remove()}
    dialog.oncancel=e=>{e.preventDefault();dismiss()}
    $('cancelAction').onclick=dismiss
    $('acceptAction').onclick=()=>{dismiss();accept()}
    if(typeof dialog.showModal==='function')dialog.showModal()
    else dialog.setAttribute('open','')
  }

  function requestFinish() {
    if(!state.started)return
    const {answered,total,skipped}=computeResults()
    if(!skipped&&!state.examMode)return finishQuiz()
    ask(state.examMode?'Сдать экзамен?':'Завершить тест?',
        'Отвечено '+answered+' из '+total+'. Пропущено '+skipped+'. После завершения изменить ответы нельзя.',
        state.examMode?'Сдать экзамен':'Завершить',finishQuiz)
  }

  function goToQuestion(index) {
    if (!Number.isInteger(index) || index < 0 || index >= state.quiz.length) return;
    state.index = index;
    prepareCurrentOrder();
    renderQuestion();
    const heading = el.app.querySelector('.quiz-question');
    heading.tabIndex = -1;
    heading.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function nextQuestion() {
    if (state.index + 1 < state.quiz.length) return goToQuestion(state.index + 1);
    const skipped = firstSkipped();
    if (skipped >= 0) return goToQuestion(skipped);
    requestFinish();
  }

  function prevQuestion() {
    goToQuestion(state.index - 1);
  }

  function prepareCurrentOrder() {
    const q = state.quiz[state.index];
    const opts = q.options.map((opt, idx) => ({
      ...opt,
      originalIndex: idx,
      isCorrect: idx === q.answerIndex,
      letter: opt.letter || letterFromIndex(idx)
    }));

    // Ответы всегда остаются в оригинальном порядке
    state.currentOrder = opts;
    q.shuffledAnswerIndex = state.currentOrder.findIndex(o => o.isCorrect);
  }

  // ══════════════════════════════════════════
  //  RESULTS
  // ══════════════════════════════════════════
  function computeResults() {
    const answered = state.quiz.filter(x => x.userSelected !== undefined);
    const correct = answered.filter(x => x.userSelected === x.answerIndex).length;
    const skipped = state.quiz.length - answered.length;
    return { answered: answered.length, correct, skipped, total: state.quiz.length };
  }

  function finishQuiz() {
    if (!state.started) return;
    state.started = false;
    if (state.examMode) state.examTimerSec = Math.min(state.examTimeLimit, Math.floor((Date.now()-state.begin)/1000));
    const saved = recordAttempt(computeResults()); if(saved)save(runKey,null);
    $('decision')?.remove();
    document.querySelector('dialog[open]')?.close?.();
    window.scrollTo(0,0);
    stopExamTimer();
    const { answered, correct, skipped, total } = computeResults();
    const percent = total ? Math.round((correct / total) * 100) : 0;
    const timeUsed = state.examMode ? formatTime(state.examTimerSec) : null;
    const timeExpired = state.examMode && state.examTimerSec >= state.examTimeLimit;

    const mistakes = state.quiz
      .filter(q => state.examMode || (q.userSelected !== undefined && q.userSelected !== q.answerIndex))
      .map(q => ({
        number: state.quiz.indexOf(q) + 1, source:escapeHtml(q.number??q.id),
        question: q.question,
        image: q.image, correctImage: q.options[q.answerIndex].image, chosenImage: q.options[q.userSelected]?.image,
        correctLetter: q.options[q.answerIndex].letter || letterFromIndex(q.answerIndex),
        correctText: q.options[q.answerIndex].text,
        explanation: q.explanation,
        chosenLetter: q.userSelected === undefined ? 'Пропущено' : letterFromIndex(q.userSelected),
        chosenText: q.options[q.userSelected]?.text,
      }));

    setScreen(`
      <section class="card result-card">
        <p class="eyebrow">${state.examMode ? 'Экзамен · ' : state.mode==='smart'?'Повторение · ':''}Результат</p>
        <h2>${correct} из ${total}</h2>
        ${saved ? '' : '<p role="alert">Не удалось сохранить результат в браузере.</p>'}
        <p class="result-percentage">${percent}%${timeExpired ? ' · Время вышло!' : ''}</p>

        <div class="stats-grid stats-grid--result">
          <div class="stat">
            <span class="stat__value">${answered}</span>
            <span class="stat__label">отвечено</span>
          </div>
          <div class="stat">
            <span class="stat__value">${correct}</span>
            <span class="stat__label">верно</span>
          </div>
          <div class="stat">
            <span class="stat__value">${skipped}</span>
            <span class="stat__label">пропущено</span>
          </div>
          ${timeUsed ? `
          <div class="stat">
            <span class="stat__value">${timeUsed}</span>
            <span class="stat__label">время</span>
          </div>` : ''}
        </div>

        ${mistakes.length ? `
          <div class="mistakes">
            <h3>${state.examMode ? 'Разбор экзамена' : 'Ошибки'}</h3>
            <div class="mistakes-list">
              ${mistakes.slice(0, 25).map(m => `
                <article class="mistake">
                  <div class="mistake__head">
                    <strong>Вопрос ${m.number} · № ${m.source}</strong>
                    <span>${m.chosenLetter} → ${m.correctLetter}</span>
                  </div>
                  <p>${escapeHtml(m.question)}</p>
                  ${figure(m.image, 'Схема к вопросу ' + m.number)}
                  ${m.chosenText && m.chosenLetter !== m.correctLetter ? '<p>Ваш ответ: ' + escapeHtml(m.chosenText) + '</p>' : ''}
                  ${m.chosenImage && m.chosenLetter !== m.correctLetter ? '<p>Ваш ответ ' + m.chosenLetter + '</p>' + figure(m.chosenImage, 'Ваш ответ') : ''}
                  <p class="mistake__answer"><b>Правильно:</b> ${m.correctLetter}${m.correctText ? ' — ' + escapeHtml(m.correctText) : ''}</p>
                  ${figure(m.correctImage, 'Правильный ответ')}
                  ${m.explanation ? `<p>${escapeHtml(m.explanation)}</p>` : ''}
                </article>
              `).join('')}
            </div>
            ${mistakes.length > 25 ? `<p class="muted">Показаны первые 25 ошибок.</p>` : ''}
          </div>
        ` : `
          ${answered === total ? '<div class="success-note">Отличный результат — ошибок нет.</div>' : ''}
        `}

        <div class="actions-row">
          <button class="primary-btn" id="restartBtn" type="button">Пройти заново</button>
          <a class="ghost-btn" href="../errors.html">Мои ошибки</a><button class="ghost-btn" id="homeFromResultBtn" type="button">К настройкам теста</button>
        </div>
      </section>
    `);
    renderMath(el.app);

    if(state.mode==='errors' && !state.examMode && !readStats().wrong?.length)$('restartBtn').remove()
    else $('restartBtn').onclick = restartQuiz;
    $('homeFromResultBtn').onclick = () => {
      resetState();
      renderHome();
    };
  }

  function resetState() {
    stopExamTimer();
    state.started = false;
    state.quiz = [];
    state.index = 0;
    state.score = 0;
    state.locked = false;
    state.examMode = false;
    state.examTimerSec = 0;
  }

  function restartQuiz() {
    const wasExam = state.examMode;
    state.started = false;
    state.quiz = [];
    state.index = 0;
    state.score = 0;
    state.locked = false;
    state.examTimerSec = 0;
    stopExamTimer();
    if(state.mode==='selection')return beginTraining('selection',state.pool)
    if (wasExam) {
      startExam();
    } else {
      startQuiz();
    }
  }

  // ══════════════════════════════════════════
  //  EXAM MODE
  // ══════════════════════════════════════════
  function startExamTimer(begin=Date.now()) {
    stopExamTimer();
    state.examTimerSec = Math.floor((Date.now()-begin)/1000);
    state.begin = begin;
    state.deadline = state.begin + state.examTimeLimit * 1000;
    state.examTimerInterval = setInterval(() => {
      state.examTimerSec = Math.floor((Date.now()-state.begin)/1000);
      const timerEl = $('examTimerVal');
      const timerWrap = $('examTimer');
      if (timerEl) {
        const remaining = Math.max(0, state.examTimeLimit - state.examTimerSec);
        timerEl.textContent = formatTime(remaining);
      }
      if (timerWrap) {
        timerWrap.className = 'exam-timer ' + getTimerClass();
      }
      // Auto-finish when time runs out
      if (state.examTimerSec >= state.examTimeLimit) {
        finishQuiz();
      }
    }, 1000);
  }

  function stopExamTimer() {
    if (state.examTimerInterval) {
      clearInterval(state.examTimerInterval);
      state.examTimerInterval = null;
    }
  }

  function selectExamQuestions(pool) {
    if (!manifest.examTypes) return sample(pool, 25);

    const byNumber = new Map(pool.map(q => [q.number, q]));
    const selected = Object.values(manifest.examTypes).map(ranges => {
      const candidates = [];
      for (const range of ranges) {
        const [first, last] = Array.isArray(range) ? range : [range, range];
        for (let number = first; number <= last; number++) {
          if (byNumber.has(number)) candidates.push(byNumber.get(number));
        }
      }
      if (!candidates.length) throw new Error('Нет вопросов для одного из типов экзамена');
      return candidates[Math.floor(Math.random() * candidates.length)];
    });
    return shuffle(selected);
  }

  async function startExam() {
    state.examMode = true;
    state.mode = 'all';
    renderLoading('Подготовка экзамена…');

    let pool, selected;
    try {
      pool = await loadMode('all');
      selected = selectExamQuestions(pool);
      if (!pool.length) throw new Error();
    } catch {
      state.examMode = false;
      return renderHome('Не удалось загрузить экзамен. Попробуйте ещё раз.');
    }
    state.pool = pool;

    state.quiz = selected.map(q => ({
      ...q,
      visited: false,
      userSelected: undefined,
    }));
    state.index = 0;
    state.locked = false;
    state.started = true;
    prepareCurrentOrder();
    startExamTimer();
    renderQuestion();
  }

  // ══════════════════════════════════════════
  //  REGULAR QUIZ
  // ══════════════════════════════════════════
  async function startQuiz() {
    state.examMode = false;
    const count = $('countInput')?.valueAsNumber ?? state.count;
    state.count = Number.isInteger(count) && count > 0 ? count : 30;

    renderLoading();

    let pool;
    try {
      pool = await loadMode(state.mode);
      if(state.mode==='errors'){
        const missed=new Set(readStats().wrong||[])
        pool=pool.filter(q=>missed.has(q.key))
        state.count=pool.length
      }
      if (!pool.length) throw new Error('Нет доступных вопросов');
    } catch {
      renderHome('Не удалось загрузить вопросы. Попробуйте начать тест ещё раз.');
      return;
    }
    const rows = state.mode==='smart' ? Study.queue(pool,readStats()).slice(0,10) : sample(pool,state.count);
    beginTraining(state.mode,rows);
  }

  function beginTraining(mode,rows){
    state.mode=mode;
    state.examMode=false;
    state.pool=rows;
    state.count=rows.length;
    state.quiz=rows.map(q=>({...q,visited:false,userSelected:undefined}));
    state.index=0;
    state.locked=false;
    state.started=true;
    prepareCurrentOrder();
    renderQuestion();
  }

  async function init() {
    el.app = $('app');
    if(manifest.legacy){
      try{
        const {questions,review}=await loadClassicData(subject)
        dataStore['data/all.js']=questions
        if(review.length)manifest.review=review
      }catch{return renderHome('Не удалось прочитать базу. Проверь подключение и обнови страницу.')}
    }
    const action=location.hash
    if(action)history.replaceState(null,'',location.pathname+location.search)
    if(action==='#resume')return resume()
    renderHome()
    if(action==='#bank')return $('openBank').click()
    if(action==='#smart')return $('smart').click()
    if(action==='#quick'&&!read(runKey))$('startBtn').click()
    if(action==='#errors'){if(read(runKey)?.mode==='errors')resume();else $('retry')?.click()}

  }

  document.addEventListener('DOMContentLoaded', init);
})();

