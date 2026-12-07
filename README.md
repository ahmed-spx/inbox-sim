# Inbox Simulator API
Node.js + Express API for the Inbox Simulator. Data is stored in `data/db.json`. 
## Run it (development) 
```docker compose up --build``` Then open http://localhost:3000/v1/health 
## Run it straight from GitHub 
```docker compose -f docker-compose.github.yml up --build``` 
## Test it With the app running: 
```docker compose exec app npm test``` 
## Test pages - Student: 
http://localhost:3000/student.html 
(log in as `sam` / `password`)
- Faculty: http://localhost:3000/faculty.html 
(log in as `prof` / `password`) 
## Reset the sample data
 Stop the app, run `npm run reset`, and start it again.