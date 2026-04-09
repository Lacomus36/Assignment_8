const express = require('express');       // load express module
const nedb = require("nedb-promises");    // load nedb module
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');

const app = express();                    // init app
const db = nedb.create('users.json');    // init db

const SECRET = "supersecretkey";

app.use(express.static('public'));        // enable static routing to "./public" folder

//TODO:
// automatically decode all requests from JSON and encode all responses into JSON
app.use(express.json());

function sanitizeUser(user) {
	const {password, authenticationToken, ...safeUser } = user;
	return safeUser;
}

//TODO:
// create route to get all user records (GET /users)
//   use db.find to get the records, then send them
//   use .catch(error=>res.send({error})) to catch and send errors
app.get('/users', (req, res) => {
	db.find({})
		.then(users => {
			const safeUsers = users.map(u => sanitizeUser(u));
			res.json(safeUsers);
		})
		.catch(error => res.json({error}));
});

app.post('/users', async (req, res) => {
	try {
		const {username, password, email, name} = req.body;

		if (!username || !password || !email || !name) {
			return res.json({error: 'Missing fields.'});
		}

		const existingUser = await db.findOne({ username });
		if (existingUser) {
			return res.json({ error: 'Username already exists.' });
		}
		// Hash password
		const hashedPassword = bcrypt.hashSync(password, 10);
		// Creates the token
		const token = jwt.sign({ username }, SECRET);
		const newUser = await db.insert({
			username,
			password: hashedPassword,
			email,
			name,
			authenticationToken: token
		});

		res.json({
			...sanitizeUser(newUser),
			authenticationToken: token
		});
	}	catch (error) {
		res.json({ error });
	}
});

app.post('/users/auth', async (req, res) => {
	try {
		const {username, password } = req.body;
		const user = await db.findOne({ username });
		if (!user) {
			return res.json({ error: 'Invalid username or password.' });
		}

		const valid = bcrypt.compareSync(password, user.password);
		if (!valid) {
			return res.json({ error: 'Invlaid username or password.' });
		}

		const token = jwt.sign({ username }, SECRET);
		await db.update({ username }, {$set: { authenticationToken: token } });

		res.json ({
			...sanitizeUser(user),
			authenticationToken: token
		});
	}	catch (error) {
			res.json({ error });
	}
});

function authenticate (req, res, next) {
	const token = req.headers.authorization;

	if (!token) {
		return res.json({ error: 'Missing token.' });
	}

	try {
		const decoded = jwt.verify(token, SECRET);
		db.findOne({ username: decoded.username })
			.then(user => {
				if (!user || user.authenticationToken !== token) {
					return res.json({ error: 'Invalid token.' });
				}

				req.user = user;
				next();
			});
	}	catch (err) {
			res.json({ error: 'Invlaid token' });
	}
}

app.patch('/users/:username', authenticate, async (req, res) => {
	const { username } = req.params;

	if (req.user.username !== username) {
		return res.json({ error: 'Unauthorized.' });
	}

	const numUpdated = await db.update(
		{ username },
		{ $set: req.body }
	);
	if (numUpdated == 0) {
		res.json({ error: 'Something went wrong.' });
	} 
	else { 
		res.json({ ok: true });
	}
});

app.delete('/users/username', authenticate, async (req, res) => {
	const { username } = req.params;

	if (req.user.username !== username) {
		return res.json({ error: 'Unauthorized.' });
	}

	const numDeleted = await db.remove({ username }, {});

	if (numDeleted === 0) {
		res.json({ error: 'Something went wrong.' });
	} 
	else {
		res.json({ ok: true });
	}
});

app.post('/users/logout', authenticate, async (req, res) => {
	await db.update(
		{ username: req.user.username},
		{ $unset: { authenticationToken: ""} }
	);

	res.json({ ok: true });
});

app.use((req, res) => {
	res.status(404).send('Invalid URL.');
});

app.listen(3000, () =>
	console.log("Server started on http://localhost:3000")
);
