import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';
import { configureDockerDevelopment } from './dockerDevelopment.js';

// Deployment variables take precedence; production never loads development secrets.
if (process.env.BETIK_DOCKER_DEV === 'true') {
  configureDockerDevelopment();
} else if (process.env.NODE_ENV !== 'test') {
  dotenv.config({ path: fileURLToPath(new URL(process.env.NODE_ENV === 'production' ? '../../.env.prod' : '../../.env', import.meta.url)) });
}
