const express = require('express');
const studentRoutes = require('./routes/student');
const cmsRoutes = require('./routes/cms');

const app = express();

// lets us read json from req.body
app.use(express.json());
// serves the html/css/js pages in the public folder
app.use(express.static('public'));

// quick check to see if the server is up
app.get('/v1/health', (req, res) => res.json({ status: 200, error_message: '' }));

// faculty stuff goes to cms.js, everything else under /v1 goes to student.js
app.use('/v1/cms', cmsRoutes);
app.use('/v1', studentRoutes);

// nothing matched the url
app.use((req, res) => res.status(404).json({ status: 404, error_message: 'No such endpoint' }));

// if something throws, send back an error instead of crashing
app.use((err, req, res, next) => {
  const code = err.status || 500;
  if (code === 500) console.error(err);
  res.status(code).json({ status: code, error_message: code === 500 ? 'Server error' : err.message });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Inbox Simulator API on http://localhost:${PORT}`));
