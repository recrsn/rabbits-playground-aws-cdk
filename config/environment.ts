export interface EnvironmentConfig {
  account?: string;
  region: string;
  environment: 'dev' | 'prod';

  // VPC Configuration
  vpcCidr: string;
  singleNatGateway: boolean;

  // EKS Configuration
  clusterName: string;
  kubernetesVersion: string;
  nodeInstanceTypes: string[];
  nodeCapacityType: 'SPOT' | 'ON_DEMAND';
  nodeDesiredSize: number;
  nodeMinSize: number;
  nodeMaxSize: number;
  endpointPublicAccess: boolean;
  logRetentionDays: number;

  // Bastion Configuration
  bastionInstanceType: string;
  bastionAllowedCidrs: string[];
  bastionKeyName?: string;

  // S3 Configuration
  staticBucketName: string;
  userBucketName: string;
  enableVersioning: boolean;
  enableLifecycleRules: boolean;

  // CloudFront Configuration
  cloudfrontPriceClass: string;
  costCenter?: string;

  // Route53 Configuration
  domainName: string;
  createHostedZone: boolean;
  hostedZoneId?: string;

  // RDS Configuration
  rdsInstanceClass: string;
  rdsAllocatedStorage: number;
  rdsMaxAllocatedStorage: number;
  rdsDatabaseName: string;
  rdsMasterUsername: string;

  // Tags
  tags: { [key: string]: string };
}

export const devConfig: EnvironmentConfig = {
  region: 'us-west-2',
  environment: 'dev',

  // VPC
  vpcCidr: '10.0.0.0/16',
  singleNatGateway: true,

  // EKS
  clusterName: 'rabbits-playground-dev',
  kubernetesVersion: '1.28',
  nodeInstanceTypes: ['t4g.medium'],
  nodeCapacityType: 'SPOT',
  nodeDesiredSize: 2,
  nodeMinSize: 1,
  nodeMaxSize: 3,
  endpointPublicAccess: true,
  logRetentionDays: 7,

  // Bastion
  bastionInstanceType: 't4g.micro',
  bastionAllowedCidrs: ['0.0.0.0/0'],

  // S3
  staticBucketName: 'rabbits-playground-static-dev',
  userBucketName: 'rabbits-playground-user-content-dev',
  enableVersioning: false,
  enableLifecycleRules: false,

  // CloudFront
  cloudfrontPriceClass: 'PriceClass_100',
  costCenter: 'engineering',

  // Route53
  domainName: 'dev.example.com',
  createHostedZone: false,

  // RDS
  rdsInstanceClass: 'db.t3.micro',
  rdsAllocatedStorage: 20,
  rdsMaxAllocatedStorage: 100,
  rdsDatabaseName: 'mydb',
  rdsMasterUsername: 'admin',

  tags: {
    ManagedBy: 'AWS CDK',
    Environment: 'dev',
  },
};

export const prodConfig: EnvironmentConfig = {
  region: 'us-west-2',
  environment: 'prod',

  // VPC
  vpcCidr: '10.1.0.0/16',
  singleNatGateway: false,

  // EKS
  clusterName: 'rabbits-playground-prod',
  kubernetesVersion: '1.28',
  nodeInstanceTypes: ['t4g.large', 't4g.xlarge'],
  nodeCapacityType: 'ON_DEMAND',
  nodeDesiredSize: 3,
  nodeMinSize: 3,
  nodeMaxSize: 10,
  endpointPublicAccess: false,
  logRetentionDays: 30,

  // Bastion
  bastionInstanceType: 't4g.micro',
  bastionAllowedCidrs: ['10.1.0.0/16'],

  // S3
  staticBucketName: 'rabbits-playground-static-prod',
  userBucketName: 'rabbits-playground-user-content-prod',
  enableVersioning: true,
  enableLifecycleRules: true,

  // CloudFront
  cloudfrontPriceClass: 'PriceClass_100',
  costCenter: 'engineering',

  // Route53
  domainName: 'example.com',
  createHostedZone: false,

  // RDS
  rdsInstanceClass: 'db.t3.micro',
  rdsAllocatedStorage: 20,
  rdsMaxAllocatedStorage: 100,
  rdsDatabaseName: 'mydb',
  rdsMasterUsername: 'admin',

  tags: {
    ManagedBy: 'AWS CDK',
    Environment: 'prod',
  },
};

export function getConfig(environment: 'dev' | 'prod'): EnvironmentConfig {
  return environment === 'dev' ? devConfig : prodConfig;
}
