// Rejected: imports dist output (the spec writes the ignored dist file before cruising).
import { readSettings } from '../../../dist/libs/neutral/index.js';

export const bundled = readSettings;
