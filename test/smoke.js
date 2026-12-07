// test/smoke.js — calls every main endpoint once and checks the reply.

// Run with server up. npm test (or: docker compose exec app npm test)

const BASE = process.env.BASE_URL || 'http://localhost:3000/v1';
let failures = 0;

async function call(method, path, body) {
    const res = await fetch(BASE + path, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
    });
    return res.json();
}

function check(name, condition, reply) {
    console.log(`${condition ? 'PASS' : 'FAIL'} ${name}`);
    if (!condition) {
        failures++;
        console.log(' got:', JSON.stringify(reply));
    }
}


    //======== Client API Student side (routes/student.js) ========

(async () => {
    
    let r = await call('POST', '/login/', { username: 'sam', password: 'password' });
    check('student login', r.status === 200 && r.user_id === 2, r);
    const sid = r.user_id;

    r = await call('POST', '/login/', { username: 'sam', password: 'wrong' });
    check('bad password rejected', r.status === 401, r);

    r = await call('GET', `/students/${sid}`);
    check('get student', r.fname === 'Sam', r);

    r = await call('GET', `/students/${sid}/scenarios/`);
    check('list my scenarios', r.array.length >= 1, r);
    const scenario = r.array[0].scenario_id;

    r = await call('GET', `/students/${sid}/scenarios/${scenario}`);
    check('scenario detail', r.name === 'Orders' && 'startdata' in r, r);

    r = await call('POST', '/questions/next/', {
        scenario_id: scenario,
        current_question_id: 0,
        answer_id: 0,
        student_id: sid,
        attempt_id: 0,
    });
    check('start attempt → first question', r.question_id === 1 && r.array.length === 2, r);
    const attempt = r.attempt_id;

    r = await call('POST', '/questions/next/', {
        scenario_id: scenario,
        current_question_id: 1,
        answer_id: 1,
        student_id: sid,
        attempt_id: attempt,
    });
    check('answer 1 → branch to question 2', r.question_id === 2 && r.finished === false, r);

    r = await call('POST', '/questions/next/', {
        scenario_id: scenario,
        current_question_id: 2,
        answer_id: 3,
        student_id: sid,
        attempt_id: attempt,
    });
    check('answer 3 → finished', r.finished === true, r);

    r = await call('POST', `/results/${scenario}`, {
        student_id: sid,
        attempt_id: attempt,
    });
    check('results scores', r.scores && r.scores['Customer service'] === 15 && r.scores['Company hierarchy'] === 3, r);


    //======== Faculty side (routes/cms.js) ========

    r = await call('POST', '/cms/login/', { username: 'prof', password: 'password' });
    check('faculty login', r.faculty_id === 1, r);
    const fid = r.faculty_id;

    r = await call('POST', '/cms/simulations/', {
        faculty_id: fid,
        title: 'Smoke test sim',
    });
    check('create simulation', r.simulation_id > 0, r);
    const sim = r.simulation_id;

    r = await call('POST', `/cms/simulations/${sim}/categories/`, { name: 'Technical' });
    const cat = r.category_id;

    r = await call('POST', `/cms/simulations/${sim}/messages/`, {
        sender_name: 'Boss',
        subject: 'Hello',
        body: 'Reply please',
    });
    check('create message', r.message_id > 0, r);
    const msg = r.message_id;

    r = await call('POST', `/cms/messages/${msg}/responses/`, {
        answer_text: 'Sure',
        next_message_id: null,
        scores: [{ category_id: cat, points: 5 }],
    });
    check('create response with score', r.response_id > 0, r);

    r = await call('PATCH', `/cms/messages/${msg}`, { subject: 'Hello again' });
    r = await call('GET', `/cms/simulations/${sim}`);
    check(
        'simulation tree + patch worked',
        r.messages[0].subject === 'Hello again' && r.first_message_id === msg,
        r
    );

    r = await call('POST', '/cms/sections/', {
        faculty_id: fid,
        name: 'Smoke section',
    });
    const sec = r.section_id;

    r = await call('POST', `/cms/sections/${sec}/students/`, { student_ids: [2, 3] });
    check('add students to section', r.student_ids.length === 2, r);

    r = await call('POST', '/cms/assignments/', {
        simulation_id: sim,
        section_id: sec,
        title: 'Smoke assignment',
    });
    check('create assignment', r.assignment_id > 0, r);

    r = await call('GET', `/cms/assignments/${scenario}/results/`);
    const sam = r.students && r.students.find((s) => s.student_id === sid);
    check('results per student', sam && sam.status === 'completed' && sam.total === 18, r);

    r = await call('GET', `/cms/attempts/${attempt}`);
    check('attempt detail', r.steps.length === 2 && r.steps[0].subject === 'Where is my order?', r);

    console.log(failures === 0 ? '\nAll checks passed.' : `\n${failures} check(s) failed.`);
    process.exit(failures === 0 ? 0 : 1);
})().catch((e) => {
    console.error('Could not reach the server:', e.message);
    process.exit(1);
});
