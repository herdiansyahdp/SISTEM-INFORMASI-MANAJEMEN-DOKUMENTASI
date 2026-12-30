import { withLambda } from '@netlify/aws-lambda-compat';
import serverless from 'serverless-http';
import app from '../../src/app.js';

const handle = serverless(app);

export const config = {
  path: '/api/*',
};

export default async function api(request, context) {
  const run = withLambda(async (event, lambdaContext) => {
    const result = await handle({
      ...event,
      requestContext: {
        identity: {
          sourceIp: context.ip,
        },
      },
    }, lambdaContext);

    if (
      [204, 205, 304].includes(result.statusCode) ||
      event.httpMethod === 'HEAD'
    ) {
      delete result.body;
    }

    return result;
  });

  return run(request, context);
}