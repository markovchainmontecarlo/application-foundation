// Fixture configuration: the repository derivation applied to a synthetic Nx graph.
import { dependencyCruiserConfig } from '../../dependency-cruiser.mjs';

const project = (name, root, tags) => ({ name, data: { root, tags } });

export const graph = {
  nodes: {
    root: project('root', '.', []),
    web: project('web', 'apps/web', ['scope:fixture', 'platform:frontend', 'type:app']),
    feature: project('feature', 'libs/feature', ['scope:fixture', 'platform:frontend', 'type:feature']),
    neutral: project('neutral', 'libs/neutral', ['scope:shared', 'platform:neutral', 'type:util']),
    api: project('api', 'libs/api', ['scope:fixture', 'platform:backend', 'type:api']),
    extra: project('extra', 'packages/extra', ['scope:shared', 'platform:neutral', 'type:util']),
  },
};

export default dependencyCruiserConfig({ graph });
