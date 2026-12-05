import { readFileSync } from 'node:fs';

export const readSettings = () => readFileSync('settings.json', 'utf8');
