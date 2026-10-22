const request = require('supertest');
const app = require('../src/app');

describe('GET /api/opportunities', () => {

    test('returns a list of opportunities', async () => {

        const res = await request(app).get('/api/opportunities');

        expect(res.status).toBe(200);
        expect(Array.isArray(res.body)).toBe(true);

    });

    test('returns three opportunities', async () => {

        const res = await request(app).get('/api/opportunities');

        expect(res.body.length).toBe(3);

    });

    test('first opportunity has the correct title', async () => {

        const res = await request(app).get('/api/opportunities');

        expect(res.body[0].title).toBe("Computer Science Tutor");

    });
	
	test('filters opportunities by category', async () => {

	    const res = await request(app)
	        .get('/api/opportunities?category=Internship');

	    expect(res.status).toBe(200);
	    expect(res.body.length).toBe(1);
	    expect(res.body[0].category).toBe("Internship");

	});
	
	test('filters opportunities by category', async () => {

	    const res = await request(app)
	        .get('/api/opportunities?category=Campus%20Job');

	    expect(res.status).toBe(200);
	    expect(res.body.length).toBe(2);
	    expect(res.body[0].category).toBe("Campus Job");

	});
	
	test('filters opportunities by id', async () => {

	    const res = await request(app)
	        .get('/api/opportunities?id=1');

	    expect(res.status).toBe(200);
	    expect(res.body.length).toBe(1);
	    expect(res.body[0].id).toBe(1);

	});
	
	test('filters opportunities by title', async () => {

	    const res = await request(app)
	        .get('/api/opportunities?title=Lab%20Demonstrator');

			expect(res.status).toBe(200);
			expect(res.body.length).toBe(1);
			expect(res.body[0].id).toBe(2);
			expect(res.body[0].title).toBe("Lab Demonstrator");

	});
	
	test('searches titles using partial matches', async () => {

	    const res = await request(app)
	        .get('/api/opportunities?title=tutor');

	    expect(res.status).toBe(200);
	    expect(res.body.length).toBe(1);
	    expect(res.body[0].title).toBe("Computer Science Tutor");

	});
	
	test('creates a new opportunity', async () => {

	    const newJob = {
	        title: "Mathematics Tutor",
	        category: "Campus Job"
	    };

	    const res = await request(app)
	        .post('/api/opportunities')
	        .send(newJob);

	    expect(res.status).toBe(201);
	    expect(res.body.title).toBe("Mathematics Tutor");
	    expect(res.body.category).toBe("Campus Job");
	    expect(res.body.id).toEqual(expect.any(Number));

	});

});

describe('DELETE /api/opportunities/:id', () => {

    test('deletes an opportunity by id', async () => {

        const res = await request(app)
            .delete('/api/opportunities/2');

        expect(res.status).toBe(200);
        expect(res.body.message).toBe("Opportunity deleted");

    });

});

describe('PATCH /api/opportunities/:id', () => {

    test('updates an opportunity title', async () => {

        const newJob = {
            title: "Mathematics Tutor",
            category: "Campus Job"
        };

        const created = await request(app)
            .post('/api/opportunities')
            .send(newJob);

        const id = created.body.id;

        const res = await request(app)
            .patch(`/api/opportunities/${id}`)
            .send({
                title: "Senior Mathematics Tutor"
            });

        expect(res.status).toBe(200);
        expect(res.body.title).toBe("Senior Mathematics Tutor");
        expect(res.body.category).toBe("Campus Job");

    });

});