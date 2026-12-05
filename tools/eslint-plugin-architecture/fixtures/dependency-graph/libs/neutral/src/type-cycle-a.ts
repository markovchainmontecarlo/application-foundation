// Permitted: the edge back from type-cycle-b is type-only.
import { describe } from './type-cycle-b';

export type Shape = { name: string };
export const shape = describe({ name: 'shape' });
