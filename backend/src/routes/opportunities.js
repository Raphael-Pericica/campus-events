const express = require('express');

const router = express.Router();

const opportunities = [
    { id: 1, title: "Computer Science Tutor", category: "Campus Job" },
    { id: 2, title: "Lab Demonstrator", category: "Campus Job" },
    { id: 3, title: "Software Developer Intern", category: "Internship" }
];

router.get('/', (req, res) => {

    const category = req.query.category;

    if (category) {
        const filtered = opportunities.filter(
            job => job.category.toLowerCase().includes(category.toLowerCase())
        );

        return res.status(200).json(filtered);
    }

   
	
		const id = req.query.id;
		if (id) {
		const filtered = opportunities.filter(
		    job => job.id === Number(id)
		);
		return res.status(200).json(filtered);
		}
		
		const title = req.query.title;

		if (title) {
		    const filtered = opportunities.filter(
		        job => job.title.toLowerCase().includes(title.toLowerCase())
		    );

		    return res.status(200).json(filtered);
		}


		res.status(200).json(opportunities);

});

router.post('/', (req, res) => {

    const { title, category } = req.body;

    if (!title || !category) {
        return res.status(400).json({
            error: "Title and category are required"
        });
    }

    const newJob = {
        id: Math.max(0, ...opportunities.map(job => job.id)) + 1,
        title: title,
        category: category
    };

    opportunities.push(newJob);

    return res.status(201).json(newJob);

});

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

    const { title, category } = req.body;

    if (title !== undefined) {
        job.title = title;
    }

    if (category !== undefined) {
        job.category = category;
    }

    return res.status(200).json(job);

});

module.exports = router;