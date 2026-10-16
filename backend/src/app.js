const express = require('express'); //loaded express

const app = express();  //create server

app.use(express.json()); //let it read json

//GET /health reply with ok to check if server is alive
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

// ---- add new routes ABOVE this line ----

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

//listen on the port the host gives us, or 3000 locally
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
