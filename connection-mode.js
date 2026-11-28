export function connectionButtons() {
  return `<div class="tool-mode" role="group" aria-label="Modo de conexión">
    <button class="btn" type="button" data-mode="online" aria-pressed="false">Online</button>
    <button class="btn" type="button" data-mode="local" aria-pressed="false">Local</button>
  </div>`
}

export function connectionMode(panel, feature, signal, onMode, initialMode, defaultMode = 'online') {
  const buttons = [...panel.querySelectorAll('.tool-mode button')]
  const key = 'japon-2027-modo-' + feature
  let preferred, current
  try {preferred = localStorage.getItem(key)} catch {}
  function choose(mode, force = false) {
    if (mode === 'online' && !navigator.onLine) mode = 'local'
    for (const button of buttons) {
      button.setAttribute('aria-pressed',String(button.dataset.mode === mode))
      button.disabled = button.dataset.mode === 'online' && !navigator.onLine
    }
    if (!force && mode === current) return
    current = mode
    onMode(mode)
  }
  for (const button of buttons) button.addEventListener('click',() => {
    try {localStorage.setItem(key,button.dataset.mode)} catch {}
    choose(button.dataset.mode)
  },{signal})
  window.addEventListener('offline',() => choose('local'),{signal})
  window.addEventListener('online',() => choose(current,true),{signal})
  choose(initialMode ?? (['local','online'].includes(preferred) ? preferred : defaultMode))
}
