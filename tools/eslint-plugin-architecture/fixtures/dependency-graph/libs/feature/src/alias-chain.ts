// Rejected: alias into a neutral library that reads the file system.
import { readSettings } from '@fixture/neutral';

export const settings = readSettings();
