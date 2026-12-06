
let studentId;
let cscenaraioid;
let cquestionid;
let cattemotid;
const loginForm = document.getElementById('LoginForm');

loginForm.addEventListener('submit', async function(event) {
    event.preventDefault();

    const username = document.getElementById('username').value;
    const password = document.getElementById('pw').value;
      
    try {
        const response = await fetch('/v1/login/', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                username: username,
                password: password
            })
        });

        const data = await response.json();
        



    

        if (response.ok) {
            console.log('Login successful:', data);
            studentId = data.user_id;

        document.querySelector('#LoginForm').parentElement.style.display = 'none';
        document.getElementById('dashboard').style.display = 'block';

        const assignmentsResponse = await fetch(`/v1/students/${studentId}/scenarios/`);

        const assignmentsData = await assignmentsResponse.json();

        console.log('My assignments:', assignmentsData);
        console.log(JSON.stringify(assignmentsData, null, 2));

        const assignmentList = document.getElementById('assignmentList');

        assignmentList.innerHTML = '';

        assignmentsData.array.forEach(function(assignment) {

        const card = document.createElement('div');

        card.style.backgroundColor = 'white';
        card.style.padding = '20px';
        card.style.marginTop = '15px';
        card.style.minHeight = '150px';
        card.style.boxSizing = 'border-box';

    

        card.innerHTML = `
        <h4 style="font-size: 24px; margin-top: 0;">
        ${assignment.scenario_name}
        </h4>

        <p style="font-size: 18px;">
        Practice responding to emails and handling complaints.
         </p>

    <button class="startButton">Start Assignment</button>
`;
            

        const startButton = card.querySelector('.startButton');

        startButton.addEventListener('click', function() {
        startAssignment(assignment.scenario_id);
            });

        assignmentList.appendChild(card);
    });


        

        } else {
            alert(data.error_message || 'Login failed');
        }

    } catch (error) {
        console.error(error);
        alert('Could not connect to the server');
    }
});

async function startAssignment(scenarioId) {

    try{

    const response = await fetch('/v1/questions/next/', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            student_id: studentId,
            scenario_id: scenarioId,
            current_question_id: 0,
            attempt_id: 0
        })
    });

    const data = await response.json();
        cscenaraioid= scenarioId;
        cquestionid= data.question_id;
        cattemotid = data.attempt_id;
     
        if (!response.ok) {
            
    
            alert(data.error_message || 'Could not start assignment');
            return;
        }


    console.log('First question:', data);

    if (response.ok) {

    console.log('First question:', data);

    document.getElementById('dashboard').style.display = 'none';
    document.getElementById('esim').style.display = 'block';

    const email = document.getElementById('emailContent');

    email.innerHTML = `
        <h3>New Email</h3>

        <p><strong>From:</strong> ${data.sender_name} (${data.sender_title})</p>

        <p><strong>Subject:</strong> ${data.subject}</p>

        <hr>

        <p>${data.question_text}</p>
    `;

    const answerChoices = document.getElementById('answerChoices');

    answerChoices.innerHTML = '';

    data.array.forEach(function(answer) {

    const choice = document.createElement('div');

    choice.innerHTML = `
        <input type="radio" name="answer" value="${answer.answer_id}" required>
        <label>${answer.answer_text}</label>
        <br><br>
    `;

    answerChoices.appendChild(choice);

        });


   
}

} catch (error){
    console.error(error);
    alert('cant connect too server');

}
}




const answerForm = document.getElementById('answerForm');

answerForm.addEventListener('submit', async function(event) {

    event.preventDefault();

    const selectedAnswer = document.querySelector('input[name="answer"]:checked');

    if (!selectedAnswer) {
        alert('Please select an answer!');
        return;
    }

    try {

        const response = await fetch('/v1/questions/next/', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                student_id: studentId,
                scenario_id: cscenaraioid,
                current_question_id: cquestionid,
                answer_id: Number(selectedAnswer.value),
                attempt_id: cattemotid
            })
        });

        const data = await response.json();

        if (!response.ok) {
            alert(data.error_message || 'Could not submit answer');
            return;
        }

        console.log('Next question:', data);

        if (data.finished) {
            console.log('Simulation completed!');
            const resultsResponse = await fetch(`/v1/results/${cscenaraioid}`, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            student_id: studentId,
            attempt_id: cattemotid
        })
    });

    const resultsData = await resultsResponse.json();

    console.log('Final Results:', resultsData);

    if (!resultsResponse.ok) {
        alert(resultsData.error_message || 'Could not retrieve results');
        return;



    }
    const scores = resultsData.scores;

let total = 0;

const scoreBreakdown = document.getElementById('scoreBreakdown');

scoreBreakdown.innerHTML = '';

for (const category in scores) {

    total += scores[category];

    const score = document.createElement('p');

    score.textContent = `${category}: ${scores[category]} points`;

    scoreBreakdown.appendChild(score);
}

document.getElementById('totalScore').textContent = total + ' Points';

document.getElementById('esim').style.display = 'none';

document.getElementById('results').style.display = 'block';


    

            return;
        }

        cquestionid = data.question_id;

        const email = document.getElementById('emailContent');

        email.innerHTML = `
            <h3>New Email</h3>
            <p><strong>From:</strong> ${data.sender_name} (${data.sender_title})</p>
            <p><strong>Subject:</strong> ${data.subject}</p>
            <hr>
            <p>${data.question_text}</p>
        `;

        const answerChoices = document.getElementById('answerChoices');

        answerChoices.innerHTML = '';

        data.array.forEach(function(answer) {

            const choice = document.createElement('div');

            choice.innerHTML = `
                <input type="radio" name="answer" value="${answer.answer_id}" required>
                <label>${answer.answer_text}</label>
                <br><br>
            `;

            answerChoices.appendChild(choice);

        });

    } catch (error) {
        console.error(error);
        alert('Could not connect to the server');
    }

});

const returnButton = document.getElementById('returnDashboard');

returnButton.addEventListener('click', function() {

    document.getElementById('results').style.display = 'none';

    document.getElementById('dashboard').style.display = 'block';

});      

