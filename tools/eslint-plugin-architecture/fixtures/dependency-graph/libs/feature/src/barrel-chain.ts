// Rejected: re-export barrel whose member opens a PostgreSQL pool.
import { pool } from '../../neutral/src/db';

export const connection = pool;
