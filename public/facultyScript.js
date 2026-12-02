// HELPER FUNCTIONS

let facultyId = 0;

const val = id =>
    document.getElementById(id).value.trim();

const ids = text =>
    text.split(',')
        .map(s => Number(s.trim()))
        .filter(Boolean);

function parseScores(text) {
    if (!text) return [];

    return text.split(',')
        .filter(s => s.includes(':'))
        .map(pair => {
            const [category, points] = pair.split(':');

            return {
                category_id: Number(category),
                points: Number(points)
            };
        });
}

function formatDate(value) {
    return value ? new Date(value).toISOString() : null;
}

// API REQUEST FUNCTION

async function api(method, path, body) {

    // Prevent faculty actions through the UI before login
    if (!facultyId && path !== '/login/') {
        document.getElementById('raw').textContent =
            'Please log in first.';

        return {
            status: 401,
            error_message: 'Please log in first'
        };
    }

    try {
        const res = await fetch('/v1/cms' + path, {
            method,

            headers: {
                'Content-Type': 'application/json'
            },

            body: body
                ? JSON.stringify(body)
                : undefined
        });

        const data = await res.json();

        document.getElementById('raw').textContent =
            method + ' /v1/cms' + path + '\n\n' +
            JSON.stringify(data, null, 2);

        return data;

    } catch (error) {
        document.getElementById('raw').textContent =
            'Connection error: ' + error.message;

        return {
            status: 500,
            error_message: error.message
        };
    }
}

// AUTHENTICATION

async function login() {
    facultyId = 0;

    const data = await api('POST', '/login/', {
        username: val('username'),
        password: document.getElementById('password').value
    });

    if (data.status === 200) {
        facultyId = data.faculty_id;

        document.getElementById('who').textContent =
            'Logged in as faculty ' + facultyId;

    } else {
        document.getElementById('who').textContent =
            'Login failed';
    }
}

function logout() {
    facultyId = 0;

    document.getElementById('who').textContent =
        'Not logged in';

    document.getElementById('resultsTable').innerHTML = '';

    document.getElementById('raw').textContent =
        'Logged out.';
}

// SIMULATIONS

const createSim = () =>
    api('POST', '/simulations/', {
        faculty_id: facultyId,
        title: val('simTitle'),
        description: val('simDescription')
    });

const listSims = () =>
    api('GET', `/simulations/?faculty_id=${facultyId}`);

const viewSim = () =>
    api('GET', `/simulations/${val('simId')}`);

function updateSim() {
    const body = {};

    if (val('simNewTitle')) {
        body.title = val('simNewTitle');
    }

    if (val('simNewDescription')) {
        body.description = val('simNewDescription');
    }

    if (val('simFirstMessage')) {
        body.first_message_id =
            Number(val('simFirstMessage'));
    }

    return api(
        'PATCH',
        `/simulations/${val('simId')}`,
        body
    );
}

const deleteSim = () =>
    api('DELETE', `/simulations/${val('simId')}`);

// CATEGORIES

const addCategory = () =>
    api(
        'POST',
        `/simulations/${val('catSim')}/categories/`,
        { name: val('catName') }
    );

// MESSAGES

const addMessage = () =>
    api(
        'POST',
        `/simulations/${val('msgSim')}/messages/`,
        {
            sender_name: val('msgSender'),
            sender_title: val('msgSenderTitle'),
            subject: val('msgSubject'),
            body: val('msgBody')
        }
    );

function updateMessage() {
    const body = {};

    if (val('msgNewSubject')) {
        body.subject = val('msgNewSubject');
    }

    if (val('msgNewBody')) {
        body.body = val('msgNewBody');
    }

    return api(
        'PATCH',
        `/messages/${val('msgId')}`,
        body
    );
}

const deleteMessage = () =>
    api('DELETE', `/messages/${val('msgId')}`);

// RESPONSES

function addResponse() {
    return api(
        'POST',
        `/messages/${val('respMsg')}/responses/`,
        {
            answer_text: val('respText'),

            next_message_id: val('respNext')
                ? Number(val('respNext'))
                : null,

            scores: parseScores(val('respScores'))
        }
    );
}

function updateResponse() {
    const body = {};

    if (val('respNewText')) {
        body.answer_text = val('respNewText');
    }

    if (val('respNewNext')) {
        const nextId = Number(val('respNewNext'));

        body.next_message_id =
            nextId === 0 ? null : nextId;
    }

    if (val('respNewScores')) {
        body.scores = parseScores(val('respNewScores'));
    }

    return api(
        'PATCH',
        `/responses/${val('respId')}`,
        body
    );
}

const deleteResponse = () =>
    api('DELETE', `/responses/${val('respId')}`);

// CLASS SECTIONS

const createSection = () =>
    api('POST', '/sections/', {
        faculty_id: facultyId,
        name: val('secName')
    });

const listSections = () =>
    api('GET', `/sections/?faculty_id=${facultyId}`);

const addStudents = () =>
    api(
        'POST',
        `/sections/${val('secId')}/students/`,
        {
            student_ids: ids(val('secStudents'))
        }
    );

const removeStudent = () =>
    api(
        'DELETE',
        `/sections/${val('secId')}/students/` +
        val('removeStudentId')
    );

// ASSIGNMENTS

const createAssignment = () =>
    api('POST', '/assignments/', {
        simulation_id: Number(val('asgSim')),
        section_id: Number(val('asgSec')),
        title: val('asgTitle'),
        start_date: formatDate(val('asgStart')),
        due_date: formatDate(val('asgDue')),
        max_grade: Number(val('asgGrade') || 100)
    });

const listAssignments = () =>
    api(
        'GET',
        `/sections/${val('asgSec')}/assignments/`
    );

// STUDENT RESULTS

async function showResults() {
    const data = await api(
        'GET',
        `/assignments/${val('resAsg')}/results/`
    );

    const out = document.getElementById('resultsTable');

    out.innerHTML = '';

    if (data.status !== 200) {
        out.textContent = data.error_message;
        return;
    }

    const table = document.createElement('table');
    const head = table.insertRow();

    const headers = [
        'Student',
        'Status',
        'Attempts',
        ...data.categories,
        'Total'
    ];

    for (const h of headers) {
        const th = document.createElement('th');

        th.textContent = h;
        head.appendChild(th);
    }

    for (const s of data.students) {
        const row = table.insertRow();

        const cells = [
            s.name,
            s.status,
            s.attempts,
            ...s.scores,
            s.total
        ];

        for (const cell of cells) {
            row.insertCell().textContent = cell;
        }
    }

    out.appendChild(table);
}

// ATTEMPT HISTORY

const viewAttempt = () =>
    api('GET', `/attempts/${val('attemptId')}`);