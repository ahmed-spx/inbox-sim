const express = require('express');
const bcrypt = require('bcryptjs');
const { db, save, nextId, ok, fail } = require('../db');

const router = express.Router();

// HELPER FUNCTIONS

const byId = (list, key, id) =>
    list.find(item => item[key] === Number(id));

function missing(body, fields) {
    return fields.find(f =>
        body[f] === undefined ||
        body[f] === null ||
        body[f] === ''
    ) || null;
}

function applyFields(target, body, fields) {
    for (const f of fields) {
        if (body[f] !== undefined) {
            target[f] = body[f];
        }
    }
}

// FACULTY LOGIN

// POST /v1/cms/login/
router.post('/login/', (req, res) => {
    const { username, password } = req.body || {};

    const user = db.users.find(u =>
        u.username === username &&
        u.role === 'faculty'
    );

    if (!user || !user.password_hash ||
        typeof password !== 'string' ||
        !bcrypt.compareSync(password, user.password_hash)) {

        return fail(res, 401, 'Wrong username or password');
    }

    ok(res, { faculty_id: user.user_id });
});

// SIMULATIONS

// GET /v1/cms/simulations/?faculty_id=1
router.get('/simulations/', (req, res) => {
    const facultyId = Number(req.query.faculty_id);

    const list = db.simulations.filter(s =>
        !facultyId || s.faculty_id === facultyId
    );

    ok(res, {
        simulations: list.map(s => ({
            simulation_id: s.simulation_id,
            title: s.title
        }))
    });
});

// POST /v1/cms/simulations/
router.post('/simulations/', (req, res) => {
    const gap = missing(req.body, ['faculty_id', 'title']);

    if (gap) {
        return fail(res, 400, `${gap} is required`);
    }

    const sim = {
        simulation_id: nextId(
            db.simulations, 'simulation_id'
        ),
        faculty_id: Number(req.body.faculty_id),
        title: req.body.title,
        description: req.body.description || '',
        first_message_id: null
    };

    db.simulations.push(sim);
    save();

    ok(res, { simulation_id: sim.simulation_id });
});

// GET /v1/cms/simulations/:id
router.get('/simulations/:id', (req, res) => {
    const sim = byId(
        db.simulations, 'simulation_id', req.params.id
    );

    if (!sim) {
        return fail(res, 404, 'Simulation not found');
    }

    ok(res, {
        ...sim,

        categories: db.categories.filter(c =>
            c.simulation_id === sim.simulation_id
        ),

        messages: db.messages
            .filter(m =>
                m.simulation_id === sim.simulation_id
            )
            .map(m => ({
                ...m,
                responses: db.responses.filter(r =>
                    r.message_id === m.message_id
                )
            }))
    });
});

// PATCH /v1/cms/simulations/:id
router.patch('/simulations/:id', (req, res) => {
    const sim = byId(
        db.simulations, 'simulation_id', req.params.id
    );

    if (!sim) {
        return fail(res, 404, 'Simulation not found');
    }

    applyFields(sim, req.body, [
        'title',
        'description',
        'first_message_id'
    ]);

    save();
    ok(res);
});

// DELETE /v1/cms/simulations/:id
router.delete('/simulations/:id', (req, res) => {
    const sim = byId(
        db.simulations, 'simulation_id', req.params.id
    );

    if (!sim) {
        return fail(res, 404, 'Simulation not found');
    }

    if (db.assignments.some(a =>
        a.simulation_id === sim.simulation_id
    )) {
        return fail(res, 409, 'Remove its assignments first');
    }

    const messageIds = db.messages
        .filter(m => m.simulation_id === sim.simulation_id)
        .map(m => m.message_id);

    db.responses = db.responses.filter(r =>
        !messageIds.includes(r.message_id)
    );

    db.messages = db.messages.filter(m =>
        m.simulation_id !== sim.simulation_id
    );

    db.categories = db.categories.filter(c =>
        c.simulation_id !== sim.simulation_id
    );

    db.simulations = db.simulations.filter(s => s !== sim);

    save();
    ok(res);
});

// SCORE CATEGORIES

// POST /v1/cms/simulations/:id/categories/
router.post('/simulations/:id/categories/', (req, res) => {
    const sim = byId(
        db.simulations, 'simulation_id', req.params.id
    );

    if (!sim) {
        return fail(res, 404, 'Simulation not found');
    }

    if (missing(req.body, ['name'])) {
        return fail(res, 400, 'name is required');
    }

    const category = {
        category_id: nextId(db.categories, 'category_id'),
        simulation_id: sim.simulation_id,
        name: req.body.name
    };

    db.categories.push(category);
    save();

    ok(res, { category_id: category.category_id });
});

// MESSAGES

const MESSAGE_FIELDS = [
    'sender_name',
    'sender_title',
    'subject',
    'body'
];

// POST /v1/cms/simulations/:id/messages/
router.post('/simulations/:id/messages/', (req, res) => {
    const sim = byId(
        db.simulations, 'simulation_id', req.params.id
    );

    if (!sim) {
        return fail(res, 404, 'Simulation not found');
    }

    const gap = missing(req.body, ['subject', 'body']);

    if (gap) {
        return fail(res, 400, `${gap} is required`);
    }

    const message = {
        message_id: nextId(db.messages, 'message_id'),
        simulation_id: sim.simulation_id
    };

    applyFields(message, req.body, MESSAGE_FIELDS);

    db.messages.push(message);

    // Automatically assign the first message
    if (sim.first_message_id === null) {
        sim.first_message_id = message.message_id;
    }

    save();

    ok(res, { message_id: message.message_id });
});

// PATCH /v1/cms/messages/:id
router.patch('/messages/:id', (req, res) => {
    const message = byId(
        db.messages, 'message_id', req.params.id
    );

    if (!message) {
        return fail(res, 404, 'Message not found');
    }

    applyFields(message, req.body, MESSAGE_FIELDS);

    save();
    ok(res);
});

// DELETE /v1/cms/messages/:id
router.delete('/messages/:id', (req, res) => {
    const message = byId(
        db.messages, 'message_id', req.params.id
    );

    if (!message) {
        return fail(res, 404, 'Message not found');
    }

    // Remove responses belonging to the message
    db.responses = db.responses.filter(r =>
        r.message_id !== message.message_id
    );

    // Remove branching references to the deleted message
    for (const r of db.responses) {
        if (r.next_message_id === message.message_id) {
            r.next_message_id = null;
        }
    }

    // Clear the starting message when necessary
    for (const s of db.simulations) {
        if (s.first_message_id === message.message_id) {
            s.first_message_id = null;
        }
    }

    db.messages = db.messages.filter(m => m !== message);

    save();
    ok(res);
});

// RESPONSES

// POST /v1/cms/messages/:id/responses/
router.post('/messages/:id/responses/', (req, res) => {
    const message = byId(
        db.messages, 'message_id', req.params.id
    );

    if (!message) {
        return fail(res, 404, 'Message not found');
    }

    if (missing(req.body, ['answer_text'])) {
        return fail(res, 400, 'answer_text is required');
    }

    const response = {
        response_id: nextId(db.responses, 'response_id'),
        message_id: message.message_id,
        answer_text: req.body.answer_text,
        next_message_id: req.body.next_message_id ?? null,
        scores: req.body.scores || []
    };

    db.responses.push(response);
    save();

    ok(res, { response_id: response.response_id });
});

// PATCH /v1/cms/responses/:id
router.patch('/responses/:id', (req, res) => {
    const response = byId(
        db.responses, 'response_id', req.params.id
    );

    if (!response) {
        return fail(res, 404, 'Response not found');
    }

    applyFields(response, req.body, [
        'answer_text',
        'next_message_id',
        'scores'
    ]);

    save();
    ok(res);
});

// DELETE /v1/cms/responses/:id
router.delete('/responses/:id', (req, res) => {
    const before = db.responses.length;

    db.responses = db.responses.filter(r =>
        r.response_id !== Number(req.params.id)
    );

    if (db.responses.length === before) {
        return fail(res, 404, 'Response not found');
    }

    save();
    ok(res);
});

// CLASS SECTIONS

// GET /v1/cms/sections/?faculty_id=1
router.get('/sections/', (req, res) => {
    const facultyId = Number(req.query.faculty_id);

    ok(res, {
        sections: db.sections.filter(s =>
            !facultyId || s.faculty_id === facultyId
        )
    });
});

// POST /v1/cms/sections/
router.post('/sections/', (req, res) => {
    const gap = missing(req.body, ['faculty_id', 'name']);

    if (gap) {
        return fail(res, 400, `${gap} is required`);
    }

    const section = {
        section_id: nextId(db.sections, 'section_id'),
        name: req.body.name,
        faculty_id: Number(req.body.faculty_id),
        student_ids: []
    };

    db.sections.push(section);
    save();

    ok(res, { section_id: section.section_id });
});

// POST /v1/cms/sections/:id/students/
router.post('/sections/:id/students/', (req, res) => {
    const section = byId(
        db.sections, 'section_id', req.params.id
    );

    if (!section) {
        return fail(res, 404, 'Section not found');
    }

    if (!Array.isArray(req.body.student_ids)) {
        return fail(res, 400, 'student_ids must be an array');
    }

    const ids = req.body.student_ids.map(Number);

    const unknown = ids.filter(id =>
        !db.users.some(u =>
            u.user_id === id && u.role === 'student'
        )
    );

    if (unknown.length) {
        return fail(
            res, 400, `Not students: ${unknown.join(', ')}`
        );
    }

    // Prevent duplicate student registrations
    for (const id of ids) {
        if (!section.student_ids.includes(id)) {
            section.student_ids.push(id);
        }
    }

    save();

    ok(res, { student_ids: section.student_ids });
});

// DELETE /v1/cms/sections/:id/students/:student_id
router.delete('/sections/:id/students/:student_id',
    (req, res) => {

        const section = byId(
            db.sections, 'section_id', req.params.id
        );

        if (!section) {
            return fail(res, 404, 'Section not found');
        }

        section.student_ids = section.student_ids.filter(
            id => id !== Number(req.params.student_id)
        );

        save();
        ok(res);
    }
);

// ASSIGNMENTS

// POST /v1/cms/assignments/
router.post('/assignments/', (req, res) => {
    const gap = missing(req.body, [
        'simulation_id',
        'section_id',
        'title'
    ]);

    if (gap) {
        return fail(res, 400, `${gap} is required`);
    }

    if (!byId(
        db.simulations,
        'simulation_id',
        req.body.simulation_id
    )) {
        return fail(res, 404, 'Simulation not found');
    }

    if (!byId(
        db.sections,
        'section_id',
        req.body.section_id
    )) {
        return fail(res, 404, 'Section not found');
    }

    const assignment = {
        assignment_id: nextId(
            db.assignments, 'assignment_id'
        ),
        simulation_id: Number(req.body.simulation_id),
        section_id: Number(req.body.section_id),
        title: req.body.title,
        start_date: req.body.start_date || null,
        due_date: req.body.due_date || null,
        max_grade: req.body.max_grade ?? 100
    };

    db.assignments.push(assignment);
    save();

    ok(res, { assignment_id: assignment.assignment_id });
});

// GET /v1/cms/sections/:id/assignments/
router.get('/sections/:id/assignments/', (req, res) => {
    const sectionId = Number(req.params.id);

    ok(res, {
        assignments: db.assignments.filter(a =>
            a.section_id === sectionId
        )
    });
});

// STUDENT RESULTS

// Calculate the points for each scoring category
function attemptScores(attempt, categories) {
    return categories.map(c => {
        let points = 0;

        for (const answer of attempt.answers) {
            const response = db.responses.find(r =>
                r.response_id === answer.response_id
            );

            const score = response &&
                response.scores.find(s =>
                    s.category_id === c.category_id
                );

            if (score) {
                points += score.points;
            }
        }

        return points;
    });
}

// GET /v1/cms/assignments/:id/results/
router.get('/assignments/:id/results/', (req, res) => {
    const assignment = byId(
        db.assignments, 'assignment_id', req.params.id
    );

    if (!assignment) {
        return fail(res, 404, 'Assignment not found');
    }

    const section = byId(
        db.sections, 'section_id', assignment.section_id
    );

    if (!section) {
        return fail(res, 404, 'Section not found');
    }

    const categories = db.categories.filter(c =>
        c.simulation_id === assignment.simulation_id
    );

    const students = section.student_ids.map(studentId => {

        const user = db.users.find(u =>
            u.user_id === studentId
        );

        const attempts = db.attempts.filter(t =>
            t.assignment_id === assignment.assignment_id &&
            t.student_id === studentId
        );

        const done = attempts.filter(t =>
            t.status === 'completed'
        );

        let status = 'not_started';

        if (done.length) {
            status = 'completed';
        } else if (attempts.length) {
            status = 'in_progress';
        }

        // Use the most recent completed attempt
        const latest = done.at(-1);

        const scores = latest
            ? attemptScores(latest, categories)
            : categories.map(() => 0);

        return {
            student_id: studentId,
            name: user
                ? `${user.fname} ${user.lname}`
                : 'Unknown student',
            status,
            attempts: attempts.length,
            scores,
            total: scores.reduce((a, b) => a + b, 0)
        };
    });

    ok(res, {
        categories: categories.map(c => c.name),
        students
    });
});

// GET /v1/cms/attempts/:id
router.get('/attempts/:id', (req, res) => {
    const attempt = byId(
        db.attempts, 'attempt_id', req.params.id
    );

    if (!attempt) {
        return fail(res, 404, 'Attempt not found');
    }

    ok(res, {
        attempt_id: attempt.attempt_id,
        student_id: attempt.student_id,
        status: attempt.status,

        steps: attempt.answers.map(a => ({
            subject: (
                byId(db.messages, 'message_id', a.message_id)
                || {}
            ).subject,

            answer_text: (
                byId(db.responses, 'response_id', a.response_id)
                || {}
            ).answer_text,

            answered_at: a.answered_at
        }))
    });
});

module.exports = router;