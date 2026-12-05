import { existsSync } from 'fs';

export const exists = (path: string) => existsSync(path);
