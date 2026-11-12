
const express = require('express');
const router = express.Router();

const opportunities = [
    {
        id: 1,
        title: "Computer Science Tutor",
        category: "Campus Job",
        description: "Help students understand programming concepts.",
        requirements: "Good knowledge of programming.",
        location: "Maynooth University",
        applicationLink: ""
    },
    {
        id: 2,
        title: "Lab Demonstrator",
        category: "Campus Job",
        description: "Assist students during computer science labs.",
        requirements: "Experience with Java or Python.",
        location: "Maynooth University",
        applicationLink: ""
    },
    {
        id: 3,
        title: "Software Developer Intern",
        category: "Internship",
        description: "Help develop and test software applications.",
        requirements: "Basic programming and problem-solving skills.",
        location: "Maynooth, Co. Kildare",
        applicationLink: ""
    }
];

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

    return res.status(200).json(filtered);
});

// POST - create an opportunity
router.post('/', (req, res) => {

    const {
        title,
        category,
        description,
        requirements,
        location,
        applicationLink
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

    const newJob = {
        id: Math.max(0, ...opportunities.map(job => job.id)) + 1,
        title: title.trim(),
        category: category.trim(),
        description: (description || "").trim(),
        requirements: (requirements || "").trim(),
        location: (location || "").trim(),
        applicationLink: (applicationLink || "").trim()
    };

    opportunities.push(newJob);

    return res.status(201).json(newJob);
});

// DELETE - remove an opportunity
router.delete('/:id', (req, res) => {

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
router.patch('/:id', (req, res) => {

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
        applicationLink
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

    return res.status(200).json(job);
});

module.exports = router;
