const express = require('express');
const bcrypt = require('bcryptjs');

const { db, save, nextId, ok, fail } = require('../db');

const router = express.Router();



function assignmentCheck(studentId, assignment) {

    const section = db.sections.find(section =>
        section.section_id === assignment.section_id
    );

    return section && section.student_ids.includes(studentId);
}


router.post('/login/', (req, res) => {

    const { username, password } = req.body;
    
    if (!username || !password) {
        return fail(res, 400, 'Username and password are needed');
    }

   
    const user = db.users.find(user => user.username === username);

    
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
        return fail(res, 401, 'Invalid username or password');
    }

    
    if (user.role !== 'student') {
        return fail(res, 403, 'Student account required');
    }

    return ok(res, {
        user_id: user.user_id,
        username: user.username,
        fname: user.fname,
        lname: user.lname,
        email: user.email,
        role: user.role
    });
});

router.get('/students/:id', (req, res) => {

    const id = Number(req.params.id);

    const student = db.users.find(user =>
        user.user_id === id && user.role === 'student'
    );

    if (!student) {
        return fail(res, 404, 'Student not found');
    }

    return ok(res, {
        user_id: student.user_id,
        fname: student.fname,
        lname: student.lname,
        email: student.email
    });

});

router.patch('/students/:id', (req, res) => {

    const id = Number(req.params.id);

    const student = db.users.find(user =>
        user.user_id === id && user.role === 'student'
    );

    if (!student) {
        return fail(res, 404, 'Student not found');
    }

    const { fname, lname, email } = req.body;

    if (fname === undefined && lname === undefined && email === undefined) {
        return fail(res, 400, 'No information provided');
    }

    if (
        (fname !== undefined && (typeof fname !== 'string' || !fname.trim())) ||
        (lname !== undefined && (typeof lname !== 'string' || !lname.trim())) ||
        (email !== undefined && (typeof email !== 'string' || !email.trim()))
    ) {
        return fail(res, 400, 'Fields cannot be empty');
    }

    if (email !== undefined) {

        const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

        if (!validEmail.test(email.trim())) {
            return fail(res, 400, 'Invalid email');
        }

        const existingEmail = db.users.find(user =>
            user.email.toLowerCase() === email.trim().toLowerCase() &&
            user.user_id !== id
        );

        if (existingEmail) {
            return fail(res, 409, 'Email already exists');
        }
    }

    if (fname !== undefined) student.fname = fname.trim();
    if (lname !== undefined) student.lname = lname.trim();

    if (email !== undefined) {
        student.email = email.trim();
        student.username = email.trim();
    }

    save();

    return ok(res, {
        user_id: student.user_id,
        fname: student.fname,
        lname: student.lname,
        email: student.email
    });

});

router.post('/students/', (req, res) => {

    const { fname, lname, email, password } = req.body;

    if (!fname || !lname || !email || !password) {
        return fail(res, 400, 'All fields are required');
    }

    if (
        typeof fname !== 'string' ||
        typeof lname !== 'string' ||
        typeof email !== 'string' ||
        typeof password !== 'string' ||
        !fname.trim() ||
        !lname.trim() ||
        !email.trim()
    ) {
        return fail(res, 400, 'Invalid information');
    }

    if (password.length < 6) {
        return fail(res, 400, 'Password must be at least 6 characters');
    }

    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!validEmail.test(email.trim())) {
        return fail(res, 400, 'Invalid email');
    }

    const existingUser = db.users.find(user =>
        user.email.toLowerCase() === email.trim().toLowerCase()
    );

    if (existingUser) {
        return fail(res, 409, 'Email already exists');
    }

    const newStudent = {
        user_id: nextId(db.users, 'user_id'),
        username: email.trim(),
        password_hash: bcrypt.hashSync(password, 10),
        fname: fname.trim(),
        lname: lname.trim(),
        email: email.trim(),
        role: 'student'
    };

    db.users.push(newStudent);

    save();

    return ok(res, {
        user_id: newStudent.user_id,
        username: newStudent.username,
        fname: newStudent.fname,
        lname: newStudent.lname,
        email: newStudent.email,
        role: newStudent.role
    });

});

router.get('/students/:id/scenarios/', (req, res) => {

    const studentId = Number(req.params.id);

    const student = db.users.find(user =>
        user.user_id === studentId && user.role === 'student'
    );

    if (!student) {
        return fail(res, 404, 'Student not found');
    }

    const array = db.assignments
        .filter(assignment => assignmentCheck(studentId, assignment))
        .map(assignment => {

            const simulation = db.simulations.find(simulation =>
                simulation.simulation_id === assignment.simulation_id
            );

            return {
                scenario_id: assignment.simulation_id,
                scenario_name: simulation.title
            };

        });

    return ok(res, { array });

});

router.get('/scenarios/', (req, res) => {

    const array = db.simulations.map(simulation => ({
        scenario_id: simulation.simulation_id,
        scenario_name: simulation.title
    }));

    return ok(res, { array });

});

function qr(message) {

    const responses = db.responses.filter(response =>
        response.message_id === message.message_id
    );

    const array = responses.map(response => ({
        answer_id: response.response_id,
        answer_text: response.answer_text
    }));

    return {
        finished: false,
        question_id: message.message_id,
        question_text: message.body,
        sender_name: message.sender_name,
        sender_title: message.sender_title,
        subject: message.subject,
        array: array
    };
}


function sf(attempt) {

    const scores = {};

    attempt.answers.forEach(answer => {

        const response = db.responses.find(response =>
            response.response_id === answer.answer_id
        );

        if (!response) return;

        response.scores.forEach(score => {

            const category = db.categories.find(category =>
                category.category_id === score.category_id
            );

            if (!category) return;

            if (scores[category.name] === undefined) {
                scores[category.name] = 0;
            }

            scores[category.name] += score.points;

        });

    });

    return scores;
}




router.post('/questions/next/', (req, res) => {

    const {
        student_id,
        scenario_id,
        current_question_id,
        answer_id,
        attempt_id
    } = req.body;

    if (
        student_id == null ||
        scenario_id == null ||
        current_question_id == null ||
        attempt_id == null
    ) {
        return fail(res, 400, 'Required information is missing');
    }

    const studentId = Number(student_id);
    const scenarioId = Number(scenario_id);
    const currentQuestionId = Number(current_question_id);
    const attemptId = Number(attempt_id);

    if (
        !Number.isInteger(studentId) ||
        !Number.isInteger(scenarioId) ||
        !Number.isInteger(currentQuestionId) ||
        !Number.isInteger(attemptId) ||
        studentId <= 0 ||
        scenarioId <= 0 ||
        currentQuestionId < 0 ||
        attemptId < 0
    ) {
        return fail(res, 400, 'Invalid request information');
    }

    const student = db.users.find(user =>
        user.user_id === studentId && user.role === 'student'
    );

    if (!student) {
        return fail(res, 404, 'Student not found');
    }

    const assignment = db.assignments.find(assignment =>
        assignment.simulation_id === scenarioId
    );

    if (!assignment || !assignmentCheck(studentId, assignment)) {
        return fail(res, 404, 'Assignment not found');
    }

    let attempt;

    if (attemptId === 0) {

        if (currentQuestionId !== 0) {
            return fail(res, 400, 'A new attempt must start with question ID 0');
        }

        attempt = {
            attempt_id: nextId(db.attempts, 'attempt_id'),
            student_id: studentId,
            assignment_id: assignment.assignment_id,
            simulation_id: scenarioId,
            status: 'in_progress',
            started_at: new Date().toISOString(),
            completed_at: null,
            answers: []
        };

        db.attempts.push(attempt);
        save();

    } else {

        attempt = db.attempts.find(attempt =>
            attempt.attempt_id === attemptId &&
            attempt.student_id === studentId &&
            attempt.simulation_id === scenarioId
        );

    }

    if (!attempt) {
        return fail(res, 404, 'Attempt not found');
    }

    if (attempt.status !== 'in_progress') {
        return fail(res, 400, 'Attempt is already completed');
    }

    if (currentQuestionId === 0) {

        if (attempt.answers.length === 0) {

            const simulation = db.simulations.find(simulation =>
                simulation.simulation_id === scenarioId
            );

            const firstMessage = db.messages.find(message =>
                message.message_id === simulation.first_message_id
            );

            if (!firstMessage) {
                return fail(res, 404, 'First question not found');
            }

            return ok(res, {
                attempt_id: attempt.attempt_id,
                ...qr(firstMessage)
            });
        }

        const lastAnswer = attempt.answers[attempt.answers.length - 1];

        const previousResponse = db.responses.find(response =>
            response.response_id === lastAnswer.answer_id
        );

        if (!previousResponse || previousResponse.next_message_id === null) {
            return fail(res, 400, 'No next question available');
        }

        const nextMessage = db.messages.find(message =>
            message.message_id === previousResponse.next_message_id
        );

        if (!nextMessage) {
            return fail(res, 404, 'Next question not found');
        }

        return ok(res, {
            attempt_id: attempt.attempt_id,
            ...qr(nextMessage)
        });
    }

    let expectedQuestionId;

    if (attempt.answers.length === 0) {

        const simulation = db.simulations.find(simulation =>
            simulation.simulation_id === scenarioId
        );

        expectedQuestionId = simulation.first_message_id;

    } else {

        const lastAnswer = attempt.answers[attempt.answers.length - 1];

        const previousResponse = db.responses.find(response =>
            response.response_id === lastAnswer.answer_id
        );

        expectedQuestionId = previousResponse?.next_message_id;
    }

    if (currentQuestionId !== expectedQuestionId) {
        return fail(res, 409, 'Unexpected question');
    }

    if (answer_id == null || !Number.isInteger(Number(answer_id))) {
        return fail(res, 400, 'Answer ID is required');
    }

    const currentMessage = db.messages.find(message =>
        message.message_id === currentQuestionId
    );

    if (!currentMessage) {
        return fail(res, 404, 'Question not found');
    }

    const selectedResponse = db.responses.find(response =>
        response.response_id === Number(answer_id) &&
        response.message_id === currentMessage.message_id
    );

    if (!selectedResponse) {
        return fail(res, 400, 'Invalid answer');
    }

    attempt.answers.push({
        question_id: currentMessage.message_id,
        answer_id: selectedResponse.response_id,
        response_id: selectedResponse.response_id
    });

    if (selectedResponse.next_message_id === null) {

        attempt.status = 'completed';
        attempt.completed_at = new Date().toISOString();

        save();

        return ok(res, {
            finished: true,
            attempt_id: attempt.attempt_id
        });
    }

    save();

    const nextMessage = db.messages.find(message =>
        message.message_id === selectedResponse.next_message_id
    );

    if (!nextMessage) {
        return fail(res, 404, 'Next question not found');
    }

    return ok(res, {
        attempt_id: attempt.attempt_id,
        ...qr(nextMessage)
    });

});

router.post('/results/:scenario_id', (req, res) => {

    const scenarioId = Number(req.params.scenario_id);
    const { student_id, attempt_id } = req.body;

    const attempt = db.attempts.find(attempt =>
        attempt.attempt_id === Number(attempt_id) &&
        attempt.student_id === Number(student_id) &&
        attempt.simulation_id === scenarioId
    );

    if (!attempt) {
        return fail(res, 404, 'Attempt not found');
    }

    if (attempt.status !== 'completed') {
        return fail(res, 400, 'Attempt is not completed');
    }

    const scores = sf(attempt);

    return ok(res, {
        scores: scores
    });

});

router.get('/students/:id/scenarios/:scenario_id', (req, res) => {

    const studentId = Number(req.params.id);
    const scenarioId = Number(req.params.scenario_id);

    const student = db.users.find(user =>
        user.user_id === studentId && user.role === 'student'
    );

    if (!student) {
        return fail(res, 404, 'Student not found');
    }

    const assignment = db.assignments.find(assignment =>
        assignment.simulation_id === scenarioId
    );

    if (!assignment || !assignmentCheck(studentId, assignment)) {
        return fail(res, 404, 'Assignment not found');
    }

    const attempts = db.attempts.filter(attempt =>
        attempt.student_id === studentId &&
        attempt.simulation_id === scenarioId
    );

    return ok(res, {
        name: assignment.title,
        progress: attempts.some(attempt => attempt.status === 'completed')
            ? 'completed'
            : attempts.some(attempt => attempt.status === 'in_progress')
                ? 'in progress'
                : 'not started',
        max_grade: assignment.max_grade,
        duedate: assignment.due_date,
        startdata: assignment.start_date,
        array: attempts
    });

});

module.exports = router;
























