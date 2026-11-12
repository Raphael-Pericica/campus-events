
const api = '/api/opportunities';

// Apply the saved colour theme and allow the user to switch themes.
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

// retrieve all opportunities
async function loadJobs() {
    try {
        const sortOrder = document.getElementById('sortOrder').value;
        const response = await fetch(`${api}?sort=closingDate&order=${sortOrder}`);
        if (!response.ok) throw new Error('Could not load jobs');

        const opportunities = await response.json();
        const container = document.getElementById('jobs');

        container.replaceChildren();

        opportunities.forEach(job => {
            const card = document.createElement('div');
            card.className = 'job';

            const title = document.createElement('h3');
            title.textContent = job.title;

            const category = document.createElement('p');
            category.textContent = job.category;

            const closingDate = document.createElement('p');
            closingDate.className = 'closing-date';
            closingDate.textContent = job.closingDate
                ? `Closes: ${new Date(`${job.closingDate}T00:00:00`).toLocaleDateString()}`
                : 'Closing date not specified';

            const editButton = document.createElement('button');
            editButton.textContent = 'Edit';
            editButton.addEventListener('click', () => editJob(job));

            const deleteButton = document.createElement('button');
            deleteButton.textContent = 'Delete';
            deleteButton.className = 'delete';
            deleteButton.addEventListener('click', () => deleteJob(job.id));

            card.append(title, category, closingDate, editButton, deleteButton);
            container.appendChild(card);
        });
    } catch (error) {
        alert(error.message);
    }
}

// create a new opportunity
document.getElementById('jobForm').addEventListener('submit', async (event) => {
    event.preventDefault();

    const title = document.getElementById('title').value;
    const category = document.getElementById('category').value;
    const closingDate = document.getElementById('closingDate').value;

    const response = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, category, closingDate })
    });

    if (!response.ok) {
        alert('Could not add opportunity');
        return;
    }

    document.getElementById('jobForm').reset();
    await loadJobs();
});

// Reload opportunities when the sorting selection changes.
document.getElementById('sortOrder').addEventListener('change', loadJobs);

// delete an opportunity
async function deleteJob(id) {
    if (!confirm('Delete this opportunity?')) return;

    const response = await fetch(`${api}/${id}`, {
        method: 'DELETE'
    });

    if (!response.ok) {
        alert('Could not delete opportunity');
        return;
    }

    await loadJobs();
}

// update an opportunity
async function editJob(job) {
    const title = prompt('Enter new job title:', job.title);

    if (title === null) return;
    if (!title.trim()) {
        alert('Title cannot be empty');
        return;
    }

    const closingDate = prompt(
        'Enter closing date (YYYY-MM-DD), or leave blank to remove it:',
        job.closingDate || ''
    );

    if (closingDate === null) return;
    if (closingDate && !/^\d{4}-\d{2}-\d{2}$/.test(closingDate)) {
        alert('Please enter the closing date in YYYY-MM-DD format');
        return;
    }

    const response = await fetch(`${api}/${job.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            title: title.trim(),
            closingDate: closingDate || null
        })
    });

    if (!response.ok) {
        alert('Could not update opportunity. Check that the closing date is valid.');
        return;
    }

    await loadJobs();
}

// load opportunities when the page opens
loadJobs();
