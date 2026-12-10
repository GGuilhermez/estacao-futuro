import 'dotenv/config';
import { defineConfig } from 'prisma/config';

const datasource = process.env.DIRECT_URL
  ? { url: process.env.DIRECT_URL }
  : undefined;

export default defineConfig({
  schema: 'prisma/schema.prisma',
  ...(datasource ? { datasource } : {}),
});
