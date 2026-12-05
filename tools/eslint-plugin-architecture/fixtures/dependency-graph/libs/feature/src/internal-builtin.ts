// Rejected: internal Node built-ins are still server runtime dependencies.
import * as server from '_http_server';

export const runtime = server;
