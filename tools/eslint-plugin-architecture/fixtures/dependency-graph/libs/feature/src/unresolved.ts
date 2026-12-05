// Rejected: an unresolvable specifier hides the rest of the graph.
// Permitted: stylesheet and query-suffixed asset specifiers belong to the bundler.
import { missing } from '@fixture/missing';
import './missing.css';
import logo from './missing.svg?url';

export const values = [missing, logo];
