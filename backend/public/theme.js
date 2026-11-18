//dark mode, shared by the opportunities and manage pages


//apply the saved colour theme and allow the user to switch themes.
const themeToggle = document.getElementById('themeToggle');
const savedTheme = localStorage.getItem('muhub-theme');

if (savedTheme === 'dark') {
    document.body.classList.add('dark-mode');
}

function updateThemeToggle() {
    const isDarkMode = document.body.classList.contains('dark-mode');
    themeToggle.textContent = isDarkMode ? 'Light mode' : 'Dark mode';
    themeToggle.setAttribute('aria-label', isDarkMode ? 'Switch to light mode' : 'Switch to dark mode');
    themeToggle.setAttribute('aria-pressed', String(isDarkMode));
}

updateThemeToggle();

themeToggle.addEventListener('click', () => {
    const isDarkMode = document.body.classList.toggle('dark-mode');
    localStorage.setItem('muhub-theme', isDarkMode ? 'dark' : 'light');
    updateThemeToggle();
});
