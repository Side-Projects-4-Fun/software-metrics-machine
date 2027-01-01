import { createVitestConfig, vitestMutate } from '../../stryker.base.config.mjs';

export default createVitestConfig((name) => import.meta.resolve(name), {
  mutate: [...vitestMutate, '!src/config/swagger.config.ts', '!src/logger/smm-nest-logger.ts'],
});
