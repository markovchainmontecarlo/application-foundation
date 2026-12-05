// Rejected: imports a project's compiled output instead of the @fixture/neutral source alias.
import { readSettings } from '../../neutral/out-tsc/index.js';

export const compiled = readSettings;
