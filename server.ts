import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import { predictChurn } from './src/services/predictionService.js';
import { sendHighRiskAlert } from './src/services/notificationService.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ limit: '10mb', extended: true }));

  // API Routes
  app.post('/api/predict', async (req, res) => {
    try {
      const customerData = req.body;
      const prediction = predictChurn(customerData);
      
      // Trigger notification for high-risk profiles (asynchronous)
      if (prediction.risk === 'High') {
        sendHighRiskAlert(customerData, prediction).catch(err => {
          console.error('Background alert failed:', err);
        });
      }

      res.json(prediction);
    } catch (error) {
      console.error('Prediction API Error:', error);
      res.status(500).json({ error: 'Failed to generate prediction' });
    }
  });

  app.post('/api/predict/batch', (req, res) => {
    try {
      const customers = req.body;
      if (!Array.isArray(customers)) {
        return res.status(400).json({ error: 'Body must be an array of customers' });
      }
      const predictions = customers.map(c => ({
        ...c,
        prediction: predictChurn(c)
      }));
      res.json(predictions);
    } catch (error) {
      console.error('Batch Prediction API Error:', error);
      res.status(500).json({ error: 'Failed to generate batch predictions' });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ChurnGuard AI Server running on http://localhost:${PORT}`);
  });
}

startServer();
