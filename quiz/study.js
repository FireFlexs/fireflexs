'use strict';
const Study = (() => {
  const day = 86400000;
  const intervals = [1, 3, 7, 14, 30];

  // Update once on submission. Edits during an exam do not change the schedule.
  function record(stats, quiz, now = Date.now()) {
    stats.schedule ??= {};
    for (const q of quiz) {
      if (q.userSelected === undefined) continue;
      const old = stats.schedule[q.key] || {level: 0, misses: 0};
      const correct = q.userSelected === q.answerIndex;
      const level = correct ? Math.min(old.level + 1, intervals.length) : 0;
      stats.schedule[q.key] = {
        level, misses: old.misses + (correct ? 0 : 1),
        due: correct ? now + intervals[level - 1] * day : now
      };
    }
  }

  function queue(pool, stats, now = Date.now()) {
    const wrong = new Set(stats.wrong);
    const seen = new Set(stats.seen);
    const ranked = pool.map(q => {
      const entry = stats.schedule?.[q.key];
      const group = wrong.has(q.key) ? 0 :
        !seen.has(q.key) ? 2 : !entry || entry.due <= now ? 1 : 3;
      return {q, group, due: entry?.due || 0, misses: entry?.misses || 0, tie: Math.random()};
    });
    return ranked.sort((a,b) => a.group - b.group ||
      (a.group === 0 ? b.misses - a.misses : 0) || a.due - b.due || a.tie - b.tie)
      .map(r => r.q);
  }

  function star(active) {
    return `<button type="button" class="bookmark" aria-pressed="${active}" aria-label="Избранное" title="Избранное"><svg viewBox="0 0 24 24" width="21" height="21" fill="${active?'currentColor':'none'}" stroke="currentColor" stroke-linejoin="round" stroke-width="1.8"><path d="M6 3h12v18l-6-4-6 4Z"/></svg></button>`;
  }

  function bookmarks(id) {
    const name = 'ff.stars.' + id;
    const items = new Set(read(name, []));
    return {
      has: key => items.has(key),
      toggle(key, btn) {
        if (items.has(key)) items.delete(key); else items.add(key);
        save(name,[...items]);
        btn.outerHTML = star(items.has(key));
      }
    };
  }

  function normalize(text) {
    return text.toLowerCase().replaceAll('ё','е').replace(/\s+/g,' ').trim();
  }

  function browse({manifest, pool, stats, favorites, escapeHtml, figure, setScreen, renderMath, back, train}) {
    const pageSize = 10;
    const byId = id => document.getElementById(id);
    const wrong = new Set(stats.wrong);
    const indexed = pool.map((q,i) => ({
      q, i, text: normalize([q.question,...q.options.map(o=>o.text)].join(' '))
    }));
    let page = 0, results = [];
    const modes = Object.entries(manifest.modes);
    const blocks = new Map();
    for (const [id, cfg] of modes) {
      for(const src of cfg.chunks) if(id !== 'all') blocks.set(src,cfg.label);
    }
    setScreen(`<section class="card library">
      <button id="bankBack" class="backLink">‹ К тренировке</button>
      <h1>Вся база</h1><p>${escapeHtml(manifest.title)}</p>
      <label class="search">${icon('search')}<input id="lookup" type="search" placeholder="Вопрос или вариант ответа" aria-label="Поиск по вопросам и ответам"></label>
      <div class="filters">
        <select aria-label="Блок" id="block">${modes.map(([id,c])=>`<option value="${id}">${escapeHtml(id==='all'?'Все блоки':c.label)}</option>`).join('')}</select>
        <select aria-label="Подборка" id="subset"><option value="all">Все вопросы</option><option value="saved">Избранное</option><option value="wrong">Ошибки</option></select>
        <input type="search" inputmode="numeric" placeholder="№" aria-label="Номер вопроса" id="number">
      </div>
      <label class="reveal"><input type="checkbox" id="showKeys">Показать правильные ответы</label>
      <div class="bankCount"><span id="found" role="status"></span><button id="trainSet">Пройти подборку</button></div>
      <div id="cards"></div>
      <div class="pagination"><button id="older">← Назад</button><span id="part"></span><button id="newer">Далее →</button></div>
    </section>`);

    function paint() {
      const show = byId('showKeys').checked;
      const pages = Math.ceil(results.length/pageSize);
      page = Math.max(0, Math.min(page, pages-1));
      const cards = byId('cards');
      window.MathJax?.typesetClear?.([cards]);
      byId('found').textContent = 'Найдено · '+results.length;
      byId('trainSet').disabled = !results.length;
      byId('part').textContent = pages ? (page+1)+' / '+pages : '';
      byId('older').disabled = page === 0;
      byId('newer').disabled = page+1 >= pages;
      cards.innerHTML = results.slice(page*pageSize,(page+1)*pageSize).map(({q,i})=>{
        const number = q.number ?? q.id;
        return `<article class="entry" data-i="${i}">
          <div><span>№ ${escapeHtml(number)} · ${escapeHtml(blocks.get(q.src)||manifest.title)}</span>${star(favorites.has(q.key))}</div>
          <h3>${escapeHtml(q.question)}</h3>${figure(q.image,'Задание '+number)}
          ${q.options.map((opt,k)=>{
            const good = show && k===q.answerIndex;
            const letter=opt.letter||String.fromCharCode(65+k);
            return `<div class="variant ${good?'rightKey':''}"><b>${escapeHtml(letter)}</b><div>${escapeHtml(opt.text||'')}${figure(opt.image,'Вариант '+letter)}${good?'<strong>✓ Верный ответ</strong>':''}</div></div>`;
          }).join('')}
          ${show && q.explanation?'<p>'+escapeHtml(q.explanation)+'</p>':''}
        </article>`;
      }).join('') || '<p>Совпадений нет. Измени фильтры или запрос.</p>';
      renderMath(cards);
    }
    function filter(reset=true) {
      const query = normalize(byId('lookup').value);
      const chunks = manifest.modes[byId('block').value].chunks;
      const number = byId('number').value.trim();
      const subset = byId('subset').value;
      results = indexed.filter(({q,text}) => chunks.includes(q.src) && text.includes(query) &&
        (!number || String(q.number??q.id)===number) &&
        (subset==='all'||(subset==='saved'?favorites.has(q.key):wrong.has(q.key))));
      if(reset)page=0;
      paint();
    }
    byId('bankBack').onclick=back;
    byId('cards').onclick=e=>{
      const btn=e.target.closest('.bookmark');
      if(!btn)return;
      favorites.toggle(pool[Number(btn.closest('article').dataset.i)].key,btn);
      if(byId('subset').value==='saved')filter(false);
    };
    for (const id of ['lookup','number','subset','block'])byId(id).oninput=()=>filter();
    byId('showKeys').onchange=paint;
    for (const [id,step] of [['older',-1],['newer',1]])byId(id).onclick=()=>{
      page+=step;paint();byId('found').scrollIntoView({block:'start'});
    };
    byId('trainSet').onclick=()=>train(results.map(r=>r.q));
    filter();
  }
  return {record,queue,browse,bookmarks,star};
})();
