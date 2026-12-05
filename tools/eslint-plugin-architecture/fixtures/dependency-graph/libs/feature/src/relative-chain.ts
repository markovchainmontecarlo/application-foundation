// Rejected: relative path into a neutral file that imports bare `fs`.
import { exists } from '../../neutral/src/relative-fs';

export const present = exists('settings.json');
