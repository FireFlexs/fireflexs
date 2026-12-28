const root=document.documentElement
function read(key,def=null){try{return JSON.parse(localStorage.getItem(key))??def}catch{return def}}
function save(key,value){
 try{localStorage.setItem(key,JSON.stringify(value))}
 catch{if(!document.querySelector('#warning'))document.body.insertAdjacentHTML('afterbegin','<p id="warning">Браузер не сохранил изменения. Проверьте доступ к хранилищу.</p>')}
}
root.dataset.theme=read('ff.theme','day')
const paths={
 home:'M3 10 12 3l9 7v11h-6v-7H9v7H3Z',
 book:'M12 6Q8 3 2 5v15q6-2 10 1 4-3 10-1V5q-6-2-10 1v15',
 graph:'M5 20v-6m7 6V4m7 16V9',
 moon:'M21 14A9 9 0 0 1 10 3a9 9 0 1 0 11 11Z',
 sun:'M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2',
 cap:'M1 9 12 4l11 5-11 5ZM6 12v5q6 5 12 0v-5m4-2v7',
 stack:'M2 7l10-5 10 5-10 5ZM2 12l10 5 10-5M2 17l10 5 10-5',
 databases:'M4 6a8 3 0 1 0 16 0 8 3 0 1 0-16 0v12a8 3 0 0 0 16 0V6M4 12a8 3 0 0 0 16 0',
 'computer-networks':'M8 2h8v6H8ZM12 8v5M5 16v-3h14v3M2 16h6v5H2Zm14 0h6v5h-6Z',
 electronics:'M5 5h14v14H5ZM9 9h6v6H9ZM9 2v3m6 0V2M9 19v3m6 0v-3M2 9h3m0 6H2M19 9h3m0 6h-3',
 'linear-algebra':'M19 8V4H5l8 8-8 8h14v-4',
 'discrete-structures':'M12 2 2 20h20ZM7 11h10l-5 9Z',
 dsa:'M7 6l-5 6 5 6M17 6l5 6-5 6M14 3l-4 18',
 'phy-1':'M3 3h18M7 3v12a3 3 0 1 0 2 0L17 3',
 'phy-2':'M1 12Q6-6 12 12t11 0'
}
const icon=k=>'<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+(paths[k]||paths.book)+'"/></svg>'
Object.assign(paths,{mistakes:'M12 8v5m0 3v.2M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0',next:'m9 6 6 6-6 6',search:'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6'})
function draw(){
 const hub=document.querySelector('#hub'),base=hub?'':'../'
 document.body.insertAdjacentHTML('afterbegin',`<header class="brand"><a href="${base}index.html"><svg viewBox="0 0 36 36" width="34" height="34"><rect width="36" height="36" rx="11" fill="#344aff"/><path fill="white" d="M18 4c2 9-12 10-9 21 3 10 22 6 18-9l-3 3Q25 9 18 4Z"/><path fill="#ff883c" d="M18 18c1 4-5 5-4 9q4 7 9 0 0-6-5-9"/></svg>FireFlexs</a><button id="theme" aria-label="Сменить тему"></button></header>`)
 const theme=document.querySelector('#theme')
 function paint(){theme.innerHTML=icon(root.dataset.theme==='night'?'sun':'moon')}
 paint();theme.onclick=()=>{root.dataset.theme=root.dataset.theme==='night'?'day':'night';save('ff.theme',root.dataset.theme);paint()}
 if(!hub)return
 const path=location.pathname,course=Number(path.match(/course-([12])/)?.[1]||0)
 if(course)save('ff.course',course)
 const active=read('ff.course')===1?1:2
 const tab=path.includes('progress')?3:path.includes('errors')?2:course?1:0
 const data=subjects.map((s,i)=>({...s,color:['#9b55df','#e27a27','#df4687','#485cff','#088d80','#3188ec','#4357ff','#008e7a','#ee7626','#9052d6','#e04f77'][i],...read('study.v1.'+s.id,{history:[],seen:[],wrong:[]}),draft:read('ff.run.'+s.id)}))
 const group=data.filter(x=>x.course===active)
 const history=data.flatMap(s=>s.history.map(h=>({...h,title:s.title}))).sort((a,b)=>b.time-a.time)
 const sum=(a,fn)=>a.reduce((v,x)=>v+fn(x),0)
 const missed=sum(data,x=>x.wrong?.length||0)
 const answered=sum(history,x=>x.answered)
 const accuracy=answered?Math.round(100*sum(history,x=>x.correct)/answered)+'%':'—'
 const recent=data.filter(x=>x.draft).sort((a,b)=>b.draft.time-a.draft.time)
 const focus=recent[0]||group[0],draft=focus.draft
 const panel=`<section class="focus"><img src="spark.svg" alt=""><small>${draft?(draft.exam?'Экзамен':'Тренировка')+' · '+(draft.index+1)+' из '+draft.rows.length:'Быстрый старт · 10 вопросов'}</small><h2>${focus.title}</h2><a href="${focus.id}/index.html#${draft?'resume':'quick'}">${draft?'Продолжить':'Начать тест'} <span>→</span></a></section>`
 const stats=`<div class="numbers"><a href="progress.html"><strong>${history.length}</strong>Попытки</a><a href="progress.html"><strong>${accuracy}</strong>Точность</a><a href="errors.html"><strong>${missed}</strong>Ошибки</a></div>`
 const tabs=`<div class="switch">${[1,2].map(c=>`<a href="course-${c}.html" aria-current="${active===c}">${c} курс</a>`).join('')}</div>`
 const row=(s,kind='normal')=>`<a class="subject" style="--c:${s.color}" href="${s.id}/index.html${kind=='errors'?'#errors':kind=='draft'?'#resume':''}"><i>${icon(s.id)}</i><div><b>${s.title}</b><small>${kind=='errors'?'Повторить · '+s.wrong.length:kind=='draft'?'Продолжить · '+(s.draft.index+1)+' из '+s.draft.rows.length:s.n+' вопросов'+(s.draft?' · В процессе':'')}</small></div>${kind=='normal'&&s.seen.length?'<em>'+Math.round(s.seen.length/s.n*100)+'%</em>':''}${icon('next')}</a>`
 const list=(a,k)=>'<section class="list">'+a.map(s=>row(s,k)).join('')+'</section>'
 const time=new Date().getHours()
 const greeting=time<5?'Доброй ночи':time<12?'Доброе утро':time<18?'Добрый день':'Добрый вечер'
 const date=new Date().toLocaleDateString('ru',{weekday:'long',day:'numeric',month:'long'})
 const shortcuts=`<div class="tools quickTools"><button data-tool="bank">${icon('book')}<span>Вся база</span></button><button data-tool="smart">${icon('stack')}<span>Повторение</span></button></div>`
 if(!tab)hub.innerHTML=`<small class="date">${date}</small><h1>${greeting}!</h1><div class="columns"><div>${panel}${stats}${shortcuts}<div id="offlinePanel"></div></div><div><h2 class="bar">Предметы<a href="course-${active}.html">Все предметы ›</a></h2>${tabs}${list(group)}</div></div>`
 if(!tab)hub.querySelectorAll('[data-tool]').forEach(btn=>btn.onclick=()=>{
   const tool=btn.dataset.tool
   const picker=document.createElement('dialog')
   picker.className='picker'
   picker.innerHTML=`<div><h2>${tool==='bank'?'Вся база':'Умное повторение'}</h2><button aria-label="Закрыть">×</button></div><p>Выбери предмет · ${active} курс</p>`+
     group.map(s=>{
       const due=s.seen.filter(k=>!s.schedule?.[k]||s.schedule[k].due<=Date.now()).length
       return `<a class="subject" style="--c:${s.color}" href="${s.id}/index.html#${tool}"><i>${icon(s.id)}</i><div><b>${s.title}</b><small>${tool==='bank'?s.n+' вопросов':due?'Пора повторить · '+due:'Начать подборку'}</small></div>${icon('next')}</a>`
     }).join('')
   document.body.append(picker)
   picker.onclose=()=>picker.remove()
   picker.querySelector('button').onclick=()=>picker.close()
   picker.showModal()
 })
 if(tab===1){
 hub.innerHTML=`<h1>Предметы</h1>${tabs}<label class="search">${icon('search')}<input type="search" placeholder="Найти предмет" aria-label="Найти предмет"></label><div id="results">${list(group)}</div>`
 hub.querySelector('input').oninput=e=>{let a=group.filter(x=>x.title.toLowerCase().includes(e.target.value.trim().toLowerCase()));hub.querySelector('#results').innerHTML=a.length?list(a):'<p>На этом курсе совпадений нет.</p>'}
 }
 if(tab===2)hub.innerHTML='<h1>Работа над ошибками</h1><p>После завершения теста здесь появятся вопросы с ошибками. Ответь верно при повторении, чтобы убрать их из списка.</p>'+(missed?list(data.filter(s=>s.wrong?.length),'errors'):'<section class="empty">'+icon('book')+'<h2>Пока нет ошибок</h2><a href="course-'+active+'.html">Выбрать предмет →</a></section>')
 if(tab===3)hub.innerHTML='<h1>Мой прогресс</h1>'+stats+'<p>Данные хранятся только в этом браузере. Точность считается по данным ответам в завершённых тестах.</p>'+(recent.length?'<h2>В процессе</h2>'+list(recent,'draft'):'')+'<h2>История</h2>'+(history.length?'<section class="list">'+history.map(h=>`<div class="subject"><div><b>${h.title}</b><small>${new Date(h.time).toLocaleDateString('ru')} · ${h.exam?'Экзамен':h.mode==='smart'?'Повторение':'Тренировка'}</small></div><b>${Number(h.correct)} / ${Number(h.total)}</b></div>`).join('')+'</section>':'<p>Заверши тест, чтобы увидеть результат.</p>')
 hub.insertAdjacentHTML('afterend','<nav class="dock">'+['Главная','Предметы','Ошибки','Прогресс'].map((t,i)=>`<a href="${['index','course-'+active,'errors','progress'][i]}.html" aria-current="${tab===i}">${icon(['home','book','mistakes','graph'][i])}${t}</a>`).join('')+'</nav>')
}
document.addEventListener('DOMContentLoaded',draw)
addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
