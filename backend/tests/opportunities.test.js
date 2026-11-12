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

//these use a fresh copy of the app each time so the jobs added or deleted
//by the tests above dont change the results here
describe('input checks', () => {

    let freshApp;

    beforeEach(() => {
        jest.isolateModules(() => {
            freshApp = require('../src/app');
        });
    });

    test('sorts opportunities by earliest closing date first', async () => {
        await request(freshApp).post('/api/opportunities').send({
            title: 'Later role', category: 'Campus Job', closingDate: '2026-12-10'
        });
        await request(freshApp).post('/api/opportunities').send({
            title: 'Earlier role', category: 'Campus Job', closingDate: '2026-11-10'
        });

        const res = await request(freshApp).get('/api/opportunities?sort=closingDate&order=asc');

        expect(res.status).toBe(200);
        expect(res.body[0].title).toBe('Earlier role');
        expect(res.body[1].title).toBe('Later role');
    });

    test('sorts opportunities by latest closing date first', async () => {
        await request(freshApp).post('/api/opportunities').send({
            title: 'Later role', category: 'Campus Job', closingDate: '2026-12-10'
        });
        await request(freshApp).post('/api/opportunities').send({
            title: 'Earlier role', category: 'Campus Job', closingDate: '2026-11-10'
        });

        const res = await request(freshApp).get('/api/opportunities?sort=closingDate&order=desc');

        expect(res.status).toBe(200);
        expect(res.body[0].title).toBe('Later role');
        expect(res.body[1].title).toBe('Earlier role');
    });

    test('rejects an invalid closing date when creating an opportunity', async () => {
        const res = await request(freshApp)
            .post('/api/opportunities')
            .send({ title: 'Test role', category: 'Campus Job', closingDate: '2026-02-30' });

        expect(res.status).toBe(400);
    });

    test('updates an opportunity closing date', async () => {
        const res = await request(freshApp)
            .patch('/api/opportunities/1')
            .send({ closingDate: '2026-12-01' });

        expect(res.status).toBe(200);
        expect(res.body.closingDate).toBe('2026-12-01');
    });

    //these are just for the temp opportunities currently in the code to check 
    test('built-in opportunities have a closingDate of null', async () => {
        const res = await request(freshApp).get('/api/opportunities');

        expect(res.status).toBe(200);
        res.body.forEach(job => expect(job.closingDate).toBeNull());
    });

    test('opportunities without a closing date sort last in both directions', async () => {
        await request(freshApp).post('/api/opportunities').send({
            title: 'Dated role', category: 'Campus Job', closingDate: '2026-12-10'
        });

        const asc = await request(freshApp).get('/api/opportunities?sort=closingDate&order=asc');
        const desc = await request(freshApp).get('/api/opportunities?sort=closingDate&order=desc');

        expect(asc.body[0].title).toBe('Dated role');
        expect(desc.body[0].title).toBe('Dated role');
    });

    test('rejects a closing date in the wrong format when creating', async () => {
        const res = await request(freshApp)
            .post('/api/opportunities')
            .send({ title: 'Test role', category: 'Campus Job', closingDate: '11/12/2026' });

        expect(res.status).toBe(400);
    });

    test('rejects a blank closing date when creating', async () => {
        const res = await request(freshApp)
            .post('/api/opportunities')
            .send({ title: 'Test role', category: 'Campus Job', closingDate: '' });

        expect(res.status).toBe(400);
    });

    test('an opportunity can be created without a closing date', async () => {
        const res = await request(freshApp)
            .post('/api/opportunities')
            .send({ title: 'Test role', category: 'Campus Job' });

        expect(res.status).toBe(201);
        expect(res.body.closingDate).toBeNull();
    });

    test('sending null clears a closing date', async () => {
        await request(freshApp).patch('/api/opportunities/1').send({ closingDate: '2026-12-01' });

        const res = await request(freshApp).patch('/api/opportunities/1').send({ closingDate: null });

        expect(res.status).toBe(200);
        expect(res.body.closingDate).toBeNull();
    });

    test('an invalid closing date on update is rejected and changes nothing', async () => {
        await request(freshApp).patch('/api/opportunities/1').send({ closingDate: '2026-12-01' });

        const res = await request(freshApp)
            .patch('/api/opportunities/1')
            .send({ title: 'New title', closingDate: '2026-02-30' });
        const after = await request(freshApp).get('/api/opportunities?id=1');

        expect(res.status).toBe(400);
        expect(after.body[0].closingDate).toBe('2026-12-01');
        expect(after.body[0].title).not.toBe('New title');
    });

    test('filters can be combined (category and title)', async () => {
        const res = await request(freshApp)
            .get('/api/opportunities?category=Campus%20Job&title=lab');

        expect(res.status).toBe(200);
        expect(res.body.length).toBe(1);
        expect(res.body[0].title).toBe("Lab Demonstrator");
    });

    test('a repeated filter doesnt crash the server', async () => {
        const res = await request(freshApp)
            .get('/api/opportunities?category=Internship&category=Campus%20Job');

        expect(res.status).toBe(200);
    });

    test('creating with a title of just spaces is rejected', async () => {
        const res = await request(freshApp)
            .post('/api/opportunities')
            .send({ title: "   ", category: "Campus Job" });

        expect(res.status).toBe(400);
    });

    test('creating with a title that isnt text is rejected', async () => {
        const res = await request(freshApp)
            .post('/api/opportunities')
            .send({ title: 123, category: "Campus Job" });

        expect(res.status).toBe(400);
    });

    test('updating to an empty title is rejected and the job is unchanged', async () => {
        const res = await request(freshApp)
            .patch('/api/opportunities/1')
            .send({ title: "" });

        expect(res.status).toBe(400);

        const check = await request(freshApp).get('/api/opportunities?id=1');
        expect(check.body[0].title).toBe("Computer Science Tutor");
    });

    test('updating a job that doesnt exist gives 404', async () => {
        const res = await request(freshApp)
            .patch('/api/opportunities/999')
            .send({ title: "Anything" });

        expect(res.status).toBe(404);
    });

    test('deleting a job that doesnt exist gives 404', async () => {
        const res = await request(freshApp).delete('/api/opportunities/999');

        expect(res.status).toBe(404);
    });

});
