const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../src/app');
const userStore = require('../src/stores/userStore');

const PASSWORD = 'correct-horse-battery';
let accountNumber = 0;

//makes an account with the given role and logs it in
//returns an agent (like a browser) that sends the session cookie with every request
//register always makes students, so the account is put straight into the store instead
async function loginAs(role, appToUse = app, store = userStore) {
    const email = `${role}${++accountNumber}@mumail.ie`;
    const passwordHash = await bcrypt.hash(PASSWORD, 4); //4 rounds keeps the tests fast
    await store.createUser({ email, passwordHash, role });

    const agent = request.agent(appToUse);
    const res = await agent.post('/api/auth/login').send({ email, password: PASSWORD });
    expect(res.status).toBe(200);
    return agent;
}

//only employers can create, edit and delete, so the tests below use an employer
let employer;
beforeAll(async () => {
    employer = await loginAs('employer');
});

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

	    const res = await employer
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

        const res = await employer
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

        const created = await employer
            .post('/api/opportunities')
            .send(newJob);

        const id = created.body.id;

        const res = await employer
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
    let freshEmployer;

    beforeEach(async () => {
        let freshStore;
        jest.isolateModules(() => {
            freshApp = require('../src/app');
            freshStore = require('../src/stores/userStore');
        });
        freshEmployer = await loginAs('employer', freshApp, freshStore);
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
        const res = await freshEmployer
            .post('/api/opportunities')
            .send({ title: "   ", category: "Campus Job" });

        expect(res.status).toBe(400);
    });

    test('creating with a title that isnt text is rejected', async () => {
        const res = await freshEmployer
            .post('/api/opportunities')
            .send({ title: 123, category: "Campus Job" });

        expect(res.status).toBe(400);
    });

    test('updating to an empty title is rejected and the job is unchanged', async () => {
        const res = await freshEmployer
            .patch('/api/opportunities/1')
            .send({ title: "" });

        expect(res.status).toBe(400);

        const check = await request(freshApp).get('/api/opportunities?id=1');
        expect(check.body[0].title).toBe("Computer Science Tutor");
    });

    test('updating a job that doesnt exist gives 404', async () => {
        const res = await freshEmployer
            .patch('/api/opportunities/999')
            .send({ title: "Anything" });

        expect(res.status).toBe(404);
    });

    test('deleting a job that doesnt exist gives 404', async () => {
        const res = await freshEmployer.delete('/api/opportunities/999');

        expect(res.status).toBe(404);
    });

});

//checks that only employers can change opportunities (requireRole)
//fresh app each time so nothing a test adds or deletes leaks into the next one
describe('who can change opportunities', () => {

    let freshApp;
    let freshStore;

    beforeEach(() => {
        jest.isolateModules(() => {
            freshApp = require('../src/app');
            freshStore = require('../src/stores/userStore');
        });
    });

    test('anyone can still view opportunities without logging in', async () => {
        const res = await request(freshApp).get('/api/opportunities');

        expect(res.status).toBe(200);
        expect(res.body.length).toBe(3);
    });

    test('logged out users cant create, edit or delete (401)', async () => {
        const created = await request(freshApp).post('/api/opportunities').send({ title: "Tutor", category: "Campus Job" });
        const edited = await request(freshApp).patch('/api/opportunities/1').send({ title: "Changed" });
        const deleted = await request(freshApp).delete('/api/opportunities/1');

        expect(created.status).toBe(401);
        expect(edited.status).toBe(401);
        expect(deleted.status).toBe(401);
    });

    test('a student cant create an opportunity (403) and nothing is added', async () => {
        const student = await loginAs('student', freshApp, freshStore);

        const res = await student.post('/api/opportunities').send({ title: "Tutor", category: "Campus Job" });
        expect(res.status).toBe(403);

        const list = await request(freshApp).get('/api/opportunities');
        expect(list.body.length).toBe(3);
    });

    test('a student cant edit an opportunity (403) and it is unchanged', async () => {
        const student = await loginAs('student', freshApp, freshStore);

        const res = await student.patch('/api/opportunities/1').send({ title: "Hacked" });
        expect(res.status).toBe(403);

        const check = await request(freshApp).get('/api/opportunities?id=1');
        expect(check.body[0].title).toBe("Computer Science Tutor");
    });

    test('a student cant delete an opportunity (403) and it is still there', async () => {
        const student = await loginAs('student', freshApp, freshStore);

        const res = await student.delete('/api/opportunities/1');
        expect(res.status).toBe(403);

        const check = await request(freshApp).get('/api/opportunities?id=1');
        expect(check.body.length).toBe(1);
    });

    test('an employer can create, edit and delete', async () => {
        const boss = await loginAs('employer', freshApp, freshStore);

        const created = await boss.post('/api/opportunities').send({ title: "Tutor", category: "Campus Job" });
        expect(created.status).toBe(201);

        const edited = await boss.patch(`/api/opportunities/${created.body.id}`).send({ title: "Senior Tutor" });
        expect(edited.status).toBe(200);
        expect(edited.body.title).toBe("Senior Tutor");

        const deleted = await boss.delete(`/api/opportunities/${created.body.id}`);
        expect(deleted.status).toBe(200);
    });

    test('requireRole with no roles throws when the server starts instead of blocking everyone', () => {
        const { requireRole } = require('../src/middleware/requireRole');

        expect(() => requireRole()).toThrow();
        expect(() => requireRole(['employer'])).toThrow();
    });

});
