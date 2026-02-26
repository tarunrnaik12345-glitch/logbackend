require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const app = express();
const PORT = process.env.PORT || 3000;

// MongoDB Connection String
// Replace with your MongoDB connection string or use local MongoDB
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/chandanagroups';

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Serve static files from the current directory
app.use(express.static(__dirname));

// ==================== MONGOOSE USER MODEL ====================
const userSchema = new mongoose.Schema({
    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true
    },
    password: {
        type: String,
        required: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    createdAt: {
        type: Date,
        default: Date.now
    }
});

const User = mongoose.model('User', userSchema);

// Demo users (works without MongoDB)
const demoUsers = [
    { email: 'admin@chandana.com', password: 'admin123', name: 'Admin User' },
    { email: 'user@chandana.com', password: 'user123', name: 'Regular User' }
];

// ==================== DATABASE CONNECTION ====================
mongoose.connect(MONGO_URI)
    .then(() => {
        console.log('✓ Connected to MongoDB successfully');
        seedDefaultUsers();
    })
    .catch(err => {
        console.error('✗ MongoDB connection error:', err.message);
        console.log('Running in demo mode (without database)');
    });

// Function to seed default users (only runs if database is empty)
async function seedDefaultUsers() {
    try {
        const count = await User.countDocuments();
        if (count === 0) {
            const defaultUsers = [
                { email: 'admin@chandana.com', password: 'admin123', name: 'Admin User' },
                { email: 'user@chandana.com', password: 'user123', name: 'Regular User' }
            ];

            for (const user of defaultUsers) {
                const hashedPassword = await bcrypt.hash(user.password, 10);
                await User.create({
                    email: user.email,
                    password: hashedPassword,
                    name: user.name
                });
            }
            console.log('✓ Default users seeded successfully');
        }
    } catch (error) {
        console.error('Error seeding default users:', error);
    }
}

// ==================== API ROUTES ====================

// Login endpoint with MongoDB
app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;
    
    // Basic validation
    if (!email || !password) {
        return res.status(400).json({ 
            success: false, 
            message: 'Email and password are required' 
        });
    }
    
    try {
        // Try database login first
        let user = null;
        let fromDb = false;
        try {
            user = await User.findOne({ email: email.toLowerCase() });
            fromDb = true;
        } catch (dbError) {
            // Database not available, use demo mode
            console.log('Database not available, using demo mode');
        }
        
        // If no database user, check demo users (case-insensitive)
        if (!user || !fromDb) {
            const inputEmail = email.toLowerCase().trim();
            const demoUser = demoUsers.find(u => u.email.toLowerCase() === inputEmail);
            console.log('Checking demo user:', inputEmail, demoUser ? 'found' : 'not found');
            if (demoUser && demoUser.password === password) {
                return res.json({ 
                    success: true, 
                    message: 'Login successful (Demo Mode)',
                    user: { email: demoUser.email, name: demoUser.name }
                });
            }
            // For demo mode, also accept any login with non-empty credentials
            if (email && password) {
                return res.json({ 
                    success: true, 
                    message: 'Login successful (Demo Mode)',
                    user: { email: email, name: 'Demo User' }
                });
            }
            return res.status(401).json({ 
                success: false, 
                message: 'Invalid email or password' 
            });
        }
        
        // Compare passwords
        const isMatch = await bcrypt.compare(password, user.password);
        
        if (isMatch) {
            res.json({ 
                success: true, 
                message: 'Login successful',
                user: { email: user.email, name: user.name }
            });
        } else {
            res.status(401).json({ 
                success: false, 
                message: 'Invalid email or password' 
            });
        }
    } catch (error) {
        console.error('Login error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Server error during login' 
        });
    }
});

// Register endpoint with MongoDB
app.post('/api/register', async (req, res) => {
    const { email, password, name } = req.body;
    
    if (!email || !password || !name) {
        return res.status(400).json({ 
            success: false, 
            message: 'Email, password, and name are required' 
        });
    }
    
    try {
        // Check if user already exists
        const existingUser = await User.findOne({ email: email.toLowerCase() });
        
        if (existingUser) {
            return res.status(400).json({ 
                success: false, 
                message: 'Email already registered' 
            });
        }
        
        // Hash password
        const hashedPassword = await bcrypt.hash(password, 10);
        
        // Create new user
        const newUser = await User.create({
            email: email.toLowerCase(),
            password: hashedPassword,
            name: name
        });
        
        res.json({ 
            success: true, 
            message: 'Registration successful. Please login.',
            user: { email: newUser.email, name: newUser.name }
        });
    } catch (error) {
        console.error('Registration error:', error);
        res.status(500).json({ 
            success: false, 
            message: 'Server error during registration' 
        });
    }
});

// Get all users (admin endpoint - for testing)
app.get('/api/users', async (req, res) => {
    try {
        const users = await User.find().select('-password');
        res.json({ success: true, users });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Error fetching users' });
    }
});

// Delete user (admin endpoint)
app.delete('/api/users/:id', async (req, res) => {
    try {
        await User.findByIdAndDelete(req.params.id);
        res.json({ success: true, message: 'User deleted successfully' });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Error deleting user' });
    }
});

// Google OAuth endpoint (placeholder)
app.post('/api/google-login', (req, res) => {
    // In production, implement proper Google OAuth
    res.json({ 
        success: true, 
        message: 'Google login initiated' 
    });
});

// Serve index.html for root route
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// Start server
app.listen(PORT, () => {
    console.log(`\n🚀 Server running at http://localhost:${PORT}`);
    console.log(`📊 MongoDB URI: ${MONGO_URI}`);
    console.log(`\n📌 API endpoints:`);
    console.log(`   POST /api/login - User login`);
    console.log(`   POST /api/register - User registration`);
    console.log(`   POST /api/google-login - Google OAuth login`);
    console.log(`   GET  /api/users - Get all users (admin)`);
    console.log(`   DELETE /api/users/:id - Delete user (admin)\n`);
});

// Handle graceful shutdown
process.on('SIGINT', async () => {
    await mongoose.connection.close();
    console.log('MongoDB connection closed');
    process.exit(0);
});
