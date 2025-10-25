#!/usr/bin/env node
import * as cdk from 'aws-cdk-lib';
import { InfrastructureStack } from '../lib/stacks/infrastructure-stack';
import { getConfig } from '../config/environment';

const app = new cdk.App();

// Get environment from context or default to 'dev'
const environment = app.node.tryGetContext('environment') || 'dev';

if (environment !== 'dev' && environment !== 'prod') {
  throw new Error('Environment must be either "dev" or "prod"');
}

// Get configuration for the specified environment
const config = getConfig(environment);

// Get AWS account and region from environment variables or CDK context
const account = process.env.CDK_DEFAULT_ACCOUNT || process.env.AWS_ACCOUNT_ID;
const region = config.region;

// Create the infrastructure stack
new InfrastructureStack(app, `RabbitsPlayground-${environment}`, {
  env: {
    account: account,
    region: region,
  },
  config: config,
  description: `Rabbits Playground infrastructure for ${environment} environment`,
  stackName: `rabbits-playground-${environment}`,
});

app.synth();
