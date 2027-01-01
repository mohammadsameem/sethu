import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createApi } from './src/api';

const app = express();
const dist = path.resolve('dist');
app.disable('x-powered-by');
app.use('/api', createApi());
app.use(express.static(dist));
app.get('*', (_req, res) => res.sendFile(path.join(dist, 'index.html')));

const port = Number(process.env.PORT || 3000);
app.listen(port, '127.0.0.1', () => {
  console.log(`Sethu is running at http://127.0.0.1:${port}`);
});
