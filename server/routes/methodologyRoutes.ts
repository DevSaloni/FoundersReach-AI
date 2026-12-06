import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';

const router = Router();

router.get('/markdown', (_req, res) => {
  const docPath = path.resolve(process.cwd(), 'docs/methodology.md');
  if (!fs.existsSync(docPath)) {
    res.status(404).json({ error: 'Methodology document not found.' });
    return;
  }
  const content = fs.readFileSync(docPath, 'utf8');
  res.json({ markdown: content });
});

router.get('/download', (_req, res) => {
  const docPath = path.resolve(process.cwd(), 'docs/methodology.md');
  if (!fs.existsSync(docPath)) {
    res.status(404).send('Methodology document not found.');
    return;
  }
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="FoundersReach-AI-Methodology.md"');
  res.send(fs.readFileSync(docPath, 'utf8'));
});

export default router;
