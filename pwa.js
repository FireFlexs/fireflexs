(() => {
  const base = new URL('.', document.currentScript.src);
  let promptEvent;
  let status = 'Сохраняем вопросы для работы без сети…';
  let failed = false;
  let registration;
  function update() {
    const line = document.querySelector('#cacheState');
    if (line) line.textContent = failed ? 'Офлайн-режим пока недоступен' : status;
    const retry = document.querySelector('#retryCache');
    if (retry) retry.hidden = !failed;
    const install = document.querySelector('#installNow');
    if (install) install.hidden = !promptEvent;
  }
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    promptEvent = e;
    update();
  });
  window.addEventListener('appinstalled', () => {
    promptEvent=null;
    update();
  });
  async function register() {
    failed=false;
    update();
    try {
      if(!('serviceWorker' in navigator))throw Error();
      registration=await navigator.serviceWorker.register(new URL('sw.js',base),{updateViaCache:'none'});
      const first=registration.installing;
      if(first)first.addEventListener('statechange',()=>{
        if(first.state==='redundant'&&!registration.active){failed=true;update()}
      });
      const ready=await navigator.serviceWorker.ready;
      failed=false;
      status='Готово к работе без сети';
      const updated=()=>{
        status='Обновление готово. Закрой все вкладки FireFlexs и открой снова.';
        update();
      };
      if(ready.waiting)updated();
      ready.addEventListener('updatefound',()=>{
        const worker=ready.installing;
        worker?.addEventListener('statechange',()=>{if(worker.state==='installed')updated()});
      });
      update();
    }catch{failed=true;update()}
  }
  window.addEventListener('DOMContentLoaded',()=>{
    const panel=document.querySelector('#offlinePanel');
    if(panel){
      const installed=window.matchMedia('(display-mode: standalone)').matches||navigator.standalone;
      panel.innerHTML=`<details class="offline"><summary><span>${installed?'FireFlexs · Офлайн':'Установить FireFlexs'}<small id="cacheState" aria-live="polite"></small></span></summary>
        <button hidden id="installNow">Установить приложение</button>
        ${installed?'':'<p><b>iPhone и iPad</b> · Открой сайт в Safari, нажми «Поделиться» → «На экран „Домой“» и подтверди добавление.</p><p><b>Android и ПК</b> · Выбери установку приложения в меню браузера.</p>'}
        <p>Открой приложение с интернетом и дождись готовности. Вопросы, схемы и формулы сохранятся на этом устройстве. Прогресс остаётся локальным.</p>
        <button hidden id="retryCache">Повторить загрузку</button>
      </details>`;
      document.querySelector('#installNow').onclick=async()=>{
        if(!promptEvent)return;
        await promptEvent.prompt();
        promptEvent=null;update();
      };
      document.querySelector('#retryCache').onclick=register;
    }
    register();
  });
})();
