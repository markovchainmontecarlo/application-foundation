import pg from 'pg';

export type Row = { id: string };
export const pool = new pg.Pool();
