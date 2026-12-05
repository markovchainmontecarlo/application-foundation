// Rejected: a project under a new top-level directory participates through Nx metadata.
import { y } from './cycle-y';

export const x = () => y;
