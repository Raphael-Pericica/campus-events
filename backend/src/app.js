require('dotenv').config(); //load the secret settings from the .env file (brevo login etc), has to be first

const express = require('express'); //loaded express
const path = require('path');
const app = express();  //create server

const opportunitiesRouter = require('./routes/opportunities');

app.use(express.json()); //let it read json

//GET /health reply with ok to check if server is alive
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

//email verification routes (send code + confirm code)
app.use('/api/auth/verify-email', require('./routes/emailVerification'));

//password reset routes (forgot password + reset password)
app.use('/api/auth', require('./routes/passwordReset'));

// account routes (register, login, logout, me)
app.use('/api/auth', require('./routes/auth'));

app.use('/api/opportunities', opportunitiesRouter);

//events, societies, organiser applications, admin and notifications
app.use('/api/events', require('./routes/events'));
app.use('/api/societies', require('./routes/societies'));
app.use('/api/organiser-applications', require('./routes/applications'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/notifications', require('./routes/notifications'));
// ---- add new routes ABOVE this line ----
app.use(express.static(path.join(__dirname, '../public')));
//Error catches
// whenever no route matched 404 status code instead of Express's HTML cannot GET page we return "not found"
app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

//this catches crashes in a safe handled way, rather than unexpectedly crashing
//It logs the error to the developer and replies with JSON in the terminal
app.use((err, req, res, next) => {  
  console.error(err);
  const status = err.status || 500;
  res.status(status).json({ //figures out if the error is an okay error to expose or not
    error: err.expose ? err.message : 'Internal server error',
  });
});

// Export the app so server.js can start it and the tests can load it
// without opening a real port. The server is started in server.js.
module.exports = app;
