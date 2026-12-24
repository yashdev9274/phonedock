const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;

const LIFETIME_SECONDS = 120;
const title = document.getElementById('title');
const note = document.getElementById('note');
const code = document.getElementById('code');
const timer = document.getElementById('timer');
const again = document.getElementById('again');

let countdown;
let waiting = false;

function finish(heading, text, canRetry) {
  clearInterval(countdown);
  waiting = false;
  code.hidden = true;
  code.removeAttribute('src');
  timer.textContent = '';
  title.textContent = heading;
  note.textContent = text;
  again.hidden = !canRetry;
}

async function showCode() {
  try {
    const svg = await invoke('pairing_code');
    code.src = `data:image/svg+xml;base64,${btoa(svg)}`;
  } catch (error) {
    finish('Something went wrong', String(error), true);
    return;
  }
  title.textContent = 'Scan with Phone Dock';
  note.textContent = 'Open Phone Dock on your phone and tap Scan code. Both need to be on the same Wi-Fi.';
  code.hidden = false;
  again.hidden = true;
  waiting = true;

  const end = Date.now() + LIFETIME_SECONDS * 1000;
  const tick = () => {
    const left = Math.ceil((end - Date.now()) / 1000);
    if (left <= 0) {
      finish('This code has expired', 'Codes work for 2 minutes.', true);
      return;
    }
    timer.textContent = `Expires in ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  };
  clearInterval(countdown);
  countdown = setInterval(tick, 1000);
  tick();
}

await listen('status', ({ payload }) => {
  if (!waiting || payload.pairing) return;
  const phone = payload.phones.findLast(({ connected }) => connected);
  if (phone) finish('Paired', `${phone.name} is connected. You can close this window.`, false);
});
again.addEventListener('click', showCode);
await showCode();
