// Read the arrays already embedded in the first-year trainers. Never execute legacy scripts.
async function loadClassicData(bank) {
  const response = await fetch('classic.html');
  if (!response.ok) throw Error('База недоступна');
  const markup = await response.text();
  let array = markup.split(/const (?:ALL_)?QUESTIONS = /)[1].split(/;\s*\n/)[0];
  if (bank === 'quiz_phl_2') {
    array = array.replace(/([,{]\s*)(q|opts|correct):/g,'$1"$2":').replace(/,\s*\]$/g,']');
  }
  const rows = JSON.parse(array).map((q,index) => ({
    number:index+1, question:q.question||q.text||q.q,
    options:(q.opts||q.options).map((a,k)=>({letter:'ABCDEFGH'[k],text:a.text??a})),
    keys:q.options?.filter(a=>a.correct).length,
    answerIndex:q.correct??q.options.findIndex(a=>a.correct), explanation:q.solution
  }));
  const graded = row => !bank.startsWith('phy-') || row.keys===1;
  return {review:rows.filter(q=>!graded(q)), questions:rows.filter(graded)};
}
