// Permitted: type-only edges are erased before the browser bundle exists.
import type { Pool } from 'pg';
import type { Row } from '../../neutral/src/db';

export type Settings = { pool?: Pool; row?: Row };
