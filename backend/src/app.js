require('dotenv').config(); //load the secret settings from the .env file (brevo login etc), has to be first

const express = require('express'); //loadded express

const app = express();  //create server

app.use(express.json()); //let it read json

//GET /health reply with ok to check if server is alive 
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

//email verification routes send code + confirm code
app.use('/api/auth/verify-email', require('./routes/emailVerification'));

//password reset routes forgot password + reset password
app.use('/api/auth', require('./routes/passwordReset'));

//listen for request on port 3000
const PORT = 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
