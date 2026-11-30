/**
 * Typewriter: reveals text at `msPerChar`; complete() reveals everything instantly (tap-to-complete).
 * Punctuation gets a short extra pause so lines breathe like voiced dialogue.
 */
const PAUSE = /[，。！？、；：…—,.!?;]/;

export function typewrite(node, text, msPerChar = 38) {
  const chars = Array.from(String(text ?? ''));
  let i = 0;
  let timer = 0;
  let finished = false;
  let resolveDone;
  const done = new Promise((r) => (resolveDone = r));

  function finish() {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    node.textContent = chars.join('');
    resolveDone();
  }

  function step() {
    if (finished) return;
    i += 1;
    node.textContent = chars.slice(0, i).join('');
    if (i >= chars.length) return finish();
    const extra = PAUSE.test(chars[i - 1]) ? msPerChar * 5 : 0;
    timer = setTimeout(step, msPerChar + extra);
  }

  if (!msPerChar || chars.length === 0) finish();
  else {
    node.textContent = '';
    timer = setTimeout(step, msPerChar);
  }

  return {
    done,
    complete: finish,
    get finished() {
      return finished;
    },
  };
}
