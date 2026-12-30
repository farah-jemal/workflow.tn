const express = require('express');
const mongoose = require('mongoose');
const router = express.Router();
const Todo = require('../model/model');
const { requireAuth } = require('../middleware/auth.middleware');
const { processDeadlinesForUsers } = require('./notification.controller');
const { isMailerConfigured } = require('../services/mailer.service');

function triggerUserDeadlineCheck(user) {
    if (!user || !isMailerConfigured()) {
        return;
    }
    processDeadlinesForUsers([user])
        .then((summary) => {
            if (summary.emailsSent > 0) {
                console.log('[AUTO-REMINDER ON SAVE]', user.login, summary);
            }
        })
        .catch((err) => {
            console.error('[AUTO-REMINDER ON SAVE ERROR]', err.message);
        });
}

// Afficher uniquement les todos de l'utilisateur authentifié
router.get('/todos', requireAuth, async (req, res) => {
    try {
        const todos = await Todo.find({ userLogin: req.user.login });
        res.json(todos);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Afficher un todo par son identifiant (propriétaire uniquement)
router.get('/todos/:id', requireAuth, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(404).json({ message: 'Todo not found' });
        }
        const todo = await Todo.findById(req.params.id);
        if (!todo) {
            return res.status(404).json({ message: 'Todo not found' });
        }
        if (todo.userLogin !== req.user.login) {
            return res.status(403).json({ message: 'Access denied' });
        }
        res.json(todo);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Créer un nouveau todo associé strictement à l'utilisateur authentifié
router.post('/todos/new', requireAuth, async (req, res) => {
    try {
        const todo = new Todo({
            name: req.body.name,
            description: req.body.description,
            done: req.body.done,
            creation_date: req.body.creation_date,
            end_date: req.body.end_date,
            userLogin: req.user.login
        });
        const newTodo = await todo.save();
        res.status(201).json(newTodo);
        triggerUserDeadlineCheck(req.user);
    } catch (err) {
        res.status(400).json({ message: err.message });
    }
});

// Supprimer un todo (propriétaire uniquement)
router.delete('/todos/delete/:id', requireAuth, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(404).json({ message: 'Todo not found' });
        }
        const todo = await Todo.findById(req.params.id);
        if (!todo) {
            return res.status(404).json({ message: 'Todo not found' });
        }
        if (todo.userLogin !== req.user.login) {
            return res.status(403).json({ message: 'Access denied' });
        }
        await todo.deleteOne();
        res.json({ message: 'Todo deleted successfully' });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// Mettre à jour un todo (propriétaire uniquement)
router.put('/todos/update/:id', requireAuth, async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(404).json({ message: 'Todo not found' });
        }
        const todo = await Todo.findById(req.params.id);
        if (!todo) {
            return res.status(404).json({ message: 'Todo not found' });
        }
        if (todo.userLogin !== req.user.login) {
            return res.status(403).json({ message: 'Access denied' });
        }
        const prevEndTime = todo.end_date ? new Date(todo.end_date).getTime() : null;
        todo.name = req.body.name ?? todo.name;
        todo.description = req.body.description ?? todo.description;
        todo.done = req.body.done ?? todo.done;
        todo.creation_date = req.body.creation_date ?? todo.creation_date;
        todo.end_date = req.body.end_date ?? todo.end_date;
        const nextEndTime = todo.end_date ? new Date(todo.end_date).getTime() : null;
        if (prevEndTime !== nextEndTime) {
            todo.notified48h = false;
            todo.notified24h = false;
        }
        const updatedTodo = await todo.save();
        res.json(updatedTodo);
        if (!updatedTodo.done) {
            triggerUserDeadlineCheck(req.user);
        }
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

module.exports = router;
