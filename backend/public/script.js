
const api = '/api/opportunities';

// retrieve all opportunities
async function loadJobs() {
    try {
        const response = await fetch(api);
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

            const editButton = document.createElement('button');
            editButton.textContent = 'Edit';
            editButton.addEventListener('click', () => editJob(job));

            const deleteButton = document.createElement('button');
            deleteButton.textContent = 'Delete';
            deleteButton.className = 'delete';
            deleteButton.addEventListener('click', () => deleteJob(job.id));

            card.append(title, category, editButton, deleteButton);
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

    const response = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title, category })
    });

    if (!response.ok) {
        alert('Could not add opportunity');
        return;
    }

    document.getElementById('jobForm').reset();
    await loadJobs();
});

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

    const response = await fetch(`${api}/${job.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim() })
    });

    if (!response.ok) {
        alert('Could not update opportunity');
        return;
    }

    await loadJobs();
}

// load opportunities when the page opens
loadJobs();
