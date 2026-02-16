const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static('public'));

// Create uploads directory if it doesn't exist
if (!fs.existsSync('./uploads')) {
    fs.mkdirSync('./uploads');
}

// Configure multer for file uploads
const storage = multer.diskStorage({
    destination: './uploads/',
    filename: (req, file, cb) => {
        cb(null, Date.now() + '-' + file.originalname);
    }
});

const upload = multer({ 
    storage: storage,
    fileFilter: (req, file, cb) => {
        const allowedTypes = /pdf|doc|docx|jpg|jpeg|png/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        if (extname) {
            return cb(null, true);
        }
        cb(new Error('Only PDF, DOC, and image files are allowed!'));
    }
});

// In-memory storage for simplicity
let printQueue = [];
let queueCounter = 1;

// Shop configuration
const shopConfig = {
    name: "City Stationery",
    upiId: "city@okaxis",
    bwRate: 5,
    colorRate: 10
};

// Routes

// Home page - QR scan landing
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Get shop details
app.get('/api/shop-info', (req, res) => {
    res.json(shopConfig);
});

// File upload and page counting
app.post('/api/upload', upload.single('file'), (req, res) => {
    if (!req.file) {
        return res.status(400).json({ error: 'No file uploaded' });
    }

    // Simulate page counting (in real app, you'd use pdf-parse or similar)
    const randomPages = Math.floor(Math.random() * 25) + 1;
    
    if (randomPages > 20) {
        // Delete the file
        fs.unlinkSync(req.file.path);
        return res.status(400).json({ 
            error: 'File exceeds 20 pages limit',
            pages: randomPages 
        });
    }

    res.json({
        success: true,
        tempId: req.file.filename,
        filename: req.file.originalname,
        pages: randomPages,
        fileSize: req.file.size
    });
});

// Calculate cost
app.post('/api/calculate-cost', (req, res) => {
    const { pages, color, copies, doubleSided } = req.body;
    
    const rate = color === 'color' ? shopConfig.colorRate : shopConfig.bwRate;
    const totalPages = doubleSided ? Math.ceil(pages / 2) : pages;
    const amount = totalPages * rate * copies;

    res.json({ amount });
});

// Create print job after payment
app.post('/api/create-job', (req, res) => {
    const { tempId, filename, pages, color, copies, doubleSided, amount, paymentMethod } = req.body;

    const jobId = 'Q' + String(queueCounter++).padStart(3, '0');
    
    const job = {
        requestId: jobId,
        filename: filename,
        tempId: tempId,
        pages: pages,
        mode: color,
        copies: copies,
        doubleSided: doubleSided,
        amount: amount,
        paymentMethod: paymentMethod,
        status: 'pending',
        timestamp: new Date()
    };

    printQueue.push(job);

    res.json({
        success: true,
        jobId: jobId,
        queuePosition: printQueue.filter(j => j.status === 'pending').length
    });
});

// Get queue status
app.get('/api/queue', (req, res) => {
    res.json({
        queue: printQueue,
        total: printQueue.length
    });
});

// Shop admin - get next job to print
app.get('/api/next-job', (req, res) => {
    const nextJob = printQueue.find(job => job.status === 'pending');
    
    if (!nextJob) {
        return res.json({ message: 'No pending jobs' });
    }

    res.json(nextJob);
});

// Update job status
app.post('/api/update-status', (req, res) => {
    const { requestId, status } = req.body;
    
    const job = printQueue.find(j => j.requestId === requestId);
    
    if (!job) {
        return res.status(404).json({ error: 'Job not found' });
    }

    job.status = status;

    // If completed, delete the file after 1 minute (for demo purposes)
    if (status === 'completed' && job.tempId) {
        setTimeout(() => {
            const filePath = path.join(__dirname, 'uploads', job.tempId);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
                console.log(`File ${job.tempId} deleted`);
            }
        }, 60000);
    }

    res.json({ success: true, job });
});

app.get('/admin', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'admin.html'));
});

app.listen(PORT, () => {
    console.log(`Print Server and Customer page running on http://localhost:${PORT}`);
    console.log(`Shop Admin: http://localhost:${PORT}/admin`);
});
