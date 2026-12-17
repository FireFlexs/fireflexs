(() => {
  const viewer = document.createElement('dialog');
  viewer.className = 'viewer';
  viewer.setAttribute('aria-label', 'Просмотр схемы');
  viewer.innerHTML = '<header><strong></strong><button type="button" aria-label="Уменьшить">−</button><button type="button" aria-label="Увеличить">+</button><button type="button" aria-label="Закрыть">×</button></header><div><img alt=""></div>';
  document.body.append(viewer);
  const image = viewer.querySelector('img');
  const [minus, plus, close] = viewer.querySelectorAll('button');
  let scale;
  function resize(value) {
    scale = Math.max(1, Math.min(4, value));
    image.style.width = scale * 100 + '%';
    image.style.maxHeight = scale === 1 ? '72dvh' : 'none';
    minus.disabled = scale === 1;
    plus.disabled = scale === 4;
  }
  minus.onclick = () => resize(scale - .5);
  plus.onclick = () => resize(scale + .5);
  close.onclick = () => viewer.close();
  viewer.onclick = e => { if (e.target === viewer) viewer.close(); };
  document.addEventListener('click', e => {
    const target = e.target.closest('.figure img, .figure');
    if (!target) return;
    const source = target.closest('.figure').querySelector('img');
    image.src = source.src;
    viewer.querySelector('strong').textContent = image.alt = source.alt;
    resize(1);
    viewer.showModal();
    image.parentElement.scrollTo(0, 0);
    close.focus();
  });
})();
