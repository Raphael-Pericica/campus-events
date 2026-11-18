const express = require('express');
const { requireAuth } = require('../middleware/requireAuth');
const { requireRole } = require('../middleware/requireRole');

const router = express.Router();

// who is allowed to create, edit and delete opportunities
// only organisers for now, if that changes (e.g. admins too) just add the role here:
//   requireRole('organiser', 'admin')
// viewing (GET) stays public so anyone can browse without logging in
const canManageOpportunities = [requireAuth, requireRole('organiser')];

const opportunities = [
    {
        id: 1,
        title: "Computer Science Tutor",
        category: "Campus Job",
        description: "Help students understand programming concepts.",
        requirements: "Good knowledge of programming.",
        location: "Maynooth University",
        applicationLink: "",
        closingDate: null
    },
    {
        id: 2,
        title: "Lab Demonstrator",
        category: "Campus Job",
        description: "Assist students during computer science labs.",
        requirements: "Experience with Java or Python.",
        location: "Maynooth University",
        applicationLink: "",
        closingDate: null
    },
    {
        id: 3,
        title: "Software Developer Intern",
        category: "Internship",
        description: "Help develop and test software applications.",
        requirements: "Basic programming and problem-solving skills.",
        location: "Maynooth, Co. Kildare",
        applicationLink: "",
        closingDate: null
    }
];

// Limits so one opportunity can't hold a huge amount of text
const MAX_DETAIL_LENGTH = 2000; // description and requirements
const MAX_SHORT_LENGTH = 200; // title, category and location
const MAX_LINK_LENGTH = 500;

// convert search text to lowercase
function searchText(value) {
    return typeof value === 'string' && value.trim()
        ? value.trim().toLowerCase()
        : null;
}

// check that a value is non-empty text
function isText(value) {
    return typeof value === 'string' && value.trim() !== '';
}

// check that optional fields contain text
function validText(value) {
    return value === undefined || typeof value === 'string';
}

// true if the text is too long (missing values count as fine)
function tooLong(value, max) {
    return typeof value === 'string' && value.trim().length > max;
}

// Checks every field that has a length limit. Returns an error message, or null if all are fine.
function lengthProblem({ title, category, location, description, requirements, applicationLink }) {
    if ([title, category, location].some(value => tooLong(value, MAX_SHORT_LENGTH))) {
        return `Title, category and location must be ${MAX_SHORT_LENGTH} characters or less`;
    }
    if ([description, requirements].some(value => tooLong(value, MAX_DETAIL_LENGTH))) {
        return `Description and requirements must be ${MAX_DETAIL_LENGTH} characters or less`;
    }
    if (tooLong(applicationLink, MAX_LINK_LENGTH)) {
        return `Application link must be ${MAX_LINK_LENGTH} characters or less`;
    }
    return null;
}

// Accept only real calendar dates in YYYY-MM-DD format.
function isValidDate(value) {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

// check that an application link is valid
function validLink(link) {
    if (link === undefined || link === "") {
        return true;
    }

    if (typeof link !== "string") {
        return false;
    }

    try {
        const url = new URL(link);

        return url.protocol === "https:" ||
               url.protocol === "http:";
    } catch {
        return false;
    }
}

// GET - view and filter opportunities
router.get('/', (req, res) => {

    const category = searchText(req.query.category);
    const title = searchText(req.query.title);
    const id = req.query.id;

    const filtered = opportunities.filter(job =>
        (!category || job.category.toLowerCase().includes(category)) &&
        (!title || job.title.toLowerCase().includes(title)) &&
        (!id || job.id === Number(id))
    );

    // Sorting is optional, so existing API requests keep their original order.
    if (req.query.sort === 'closingDate') {
        const direction = req.query.order === 'desc' ? -1 : 1;
        filtered.sort((a, b) => {
            // Opportunities without a date always appear after dated opportunities.
            if (!a.closingDate && !b.closingDate) return 0;
            if (!a.closingDate) return 1;
            if (!b.closingDate) return -1;
            return a.closingDate.localeCompare(b.closingDate) * direction;
        });
    }

    return res.status(200).json(filtered);
});

// POST - create an opportunity
router.post('/', canManageOpportunities, (req, res) => {

    const {
        title,
        category,
        description,
        requirements,
        location,
        applicationLink,
        closingDate
    } = req.body || {};

    if (!isText(title) || !isText(category)) {
        return res.status(400).json({
            error: "Title and category are required"
        });
    }

    if (![description, requirements, location, applicationLink].every(validText)) {
        return res.status(400).json({
            error: "Job details must be text"
        });
    }

    if (!validLink(applicationLink)) {
        return res.status(400).json({
            error: "Application link must be a valid HTTP or HTTPS URL"
        });
    }

    const tooLongError = lengthProblem(req.body || {});
    if (tooLongError) {
        return res.status(400).json({ error: tooLongError });
    }

    if (closingDate !== undefined && closingDate !== null && !isValidDate(closingDate)) {
        return res.status(400).json({
            error: "Closing date must be a valid date in YYYY-MM-DD format"
        });
    }

    const newJob = {
        id: Math.max(0, ...opportunities.map(job => job.id)) + 1,
        title: title.trim(),
        category: category.trim(),
        description: (description || "").trim(),
        requirements: (requirements || "").trim(),
        location: (location || "").trim(),
        applicationLink: (applicationLink || "").trim(),
        closingDate: closingDate || null
    };

    opportunities.push(newJob);

    return res.status(201).json(newJob);
});

// DELETE - remove an opportunity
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

// PATCH - update an existing opportunity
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

    const {
        title,
        category,
        description,
        requirements,
        location,
        applicationLink,
        closingDate
    } = req.body || {};

    // validate title and category before updating
    if (title !== undefined && !isText(title)) {
        return res.status(400).json({
            error: "Title must be text"
        });
    }

    if (category !== undefined && !isText(category)) {
        return res.status(400).json({
            error: "Category must be text"
        });
    }

    // validate the additional job details
    if (![description, requirements, location, applicationLink].every(validText)) {
        return res.status(400).json({
            error: "Job details must be text"
        });
    }

    if (!validLink(applicationLink)) {
        return res.status(400).json({
            error: "Application link must be a valid HTTP or HTTPS URL"
        });
    }

    const tooLongError = lengthProblem(req.body || {});
    if (tooLongError) {
        return res.status(400).json({ error: tooLongError });
    }

    if (closingDate !== undefined && closingDate !== null && !isValidDate(closingDate)) {
        return res.status(400).json({
            error: "Closing date must be a valid date in YYYY-MM-DD format"
        });
    }

    // update only the fields provided
    if (title !== undefined) {
        job.title = title.trim();
    }

    if (category !== undefined) {
        job.category = category.trim();
    }

    if (description !== undefined) {
        job.description = description.trim();
    }

    if (requirements !== undefined) {
        job.requirements = requirements.trim();
    }

    if (location !== undefined) {
        job.location = location.trim();
    }

    if (applicationLink !== undefined) {
        job.applicationLink = applicationLink.trim();
    }

    if (closingDate !== undefined) {
        job.closingDate = closingDate;
    }

    return res.status(200).json(job);
});

module.exports = router;
