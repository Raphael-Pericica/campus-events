const express = require('express');
const { requireAuth } = require('../middleware/requireAuth');
const { requireRole } = require('../middleware/requireRole');

const router = express.Router();

// who is allowed to create, edit and delete opportunities
// only employers for now, if that changes (e.g. admins too) just add the role here:
//   requireRole('employer', 'admin')
// viewing (GET) stays public so anyone can browse without logging in
const canManageOpportunities = [requireAuth, requireRole('employer')];

const opportunities = [
    { id: 1, title: "Computer Science Tutor", category: "Campus Job" },
    { id: 2, title: "Lab Demonstrator", category: "Campus Job" },
    { id: 3, title: "Software Developer Intern", category: "Internship" }
];

// turns a search value from the URL into lowercase text, or null if it isn't usable
// (?category=a&category=b gives an array instead of text, which used to crash .toLowerCase())
function searchText(value) {
    return typeof value === 'string' && value.trim() ? value.trim().toLowerCase() : null;
}

// a title or category has to be actual text, not empty, just spaces, or a number/object
function isText(value) {
    return typeof value === 'string' && value.trim() !== '';
}

router.get('/', (req, res) => {

    const category = searchText(req.query.category);
    const title = searchText(req.query.title);
    const id = req.query.id;

    // every filter that was given has to match, so they can be combined
    // e.g. ?category=campus&title=tutor
    const filtered = opportunities.filter(job =>
        (!category || job.category.toLowerCase().includes(category)) &&
        (!title || job.title.toLowerCase().includes(title)) &&
        (!id || job.id === Number(id))
    );

    res.status(200).json(filtered);

});

router.post('/', canManageOpportunities, (req, res) => {

    const { title, category } = req.body || {}; // || {} so a request with no body doesnt crash

    if (!isText(title) || !isText(category)) {
        return res.status(400).json({
            error: "Title and category are required"
        });
    }

    const newJob = {
        id: Math.max(0, ...opportunities.map(job => job.id)) + 1,
        title: title.trim(),
        category: category.trim()
    };

    opportunities.push(newJob);

    return res.status(201).json(newJob);

});

router.delete('/:id', canManageOpportunities, (req, res) => {

    const id = Number(req.params.id);

    const index = opportunities.findIndex(
        job => job.id === id
    );

    if (index === -1) {
        return res.status(404).json({
            error: "Opportunity not found"
        });
    }

    opportunities.splice(index, 1);

    return res.status(200).json({
        message: "Opportunity deleted"
    });

});

router.patch('/:id', canManageOpportunities, (req, res) => {

    const id = Number(req.params.id);

    const job = opportunities.find(
        job => job.id === id
    );

    if (!job) {
        return res.status(404).json({
            error: "Opportunity not found"
        });
    }

    const { title, category } = req.body || {}; // || {} so a request with no body doesnt crash

    // check everything before changing anything, so a bad request doesn't half update the job
    if (title !== undefined && !isText(title)) {
        return res.status(400).json({
            error: "Title cannot be empty"
        });
    }

    if (category !== undefined && !isText(category)) {
        return res.status(400).json({
            error: "Category cannot be empty"
        });
    }

    if (title !== undefined) {
        job.title = title.trim();
    }

    if (category !== undefined) {
        job.category = category.trim();
    }

    return res.status(200).json(job);

});

module.exports = router;