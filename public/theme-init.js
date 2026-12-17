(() => {
  let savedTheme
  try {
    savedTheme = localStorage.getItem('gencko_theme')
  } catch {
    // Use the default theme when browser storage is unavailable.
  }
  document.documentElement.classList.toggle('day-mode', savedTheme !== 'dark')
})()
