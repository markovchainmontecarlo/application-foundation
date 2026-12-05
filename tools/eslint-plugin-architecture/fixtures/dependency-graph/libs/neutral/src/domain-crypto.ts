// Permitted: platform-neutral Node use that no browser source reaches.
import { randomUUID } from 'node:crypto';

export const newId = () => randomUUID();
